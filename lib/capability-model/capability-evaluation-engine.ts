/**
 * 能力评估引擎
 * 
 * 核心职责：
 * 1. 根据实训配置的能力指标进行评估
 * 2. 基于学生的对话/操作生成评估证据
 * 3. 计算各维度的得分和等级
 * 4. 生成详细的评估报告（得分依据、丢分原因、改进建议）
 * 5. 保存评估记录到数据库
 */

import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import {
  CAPABILITY_DIMENSIONS,
  getTrainingFocusDimensions,
  calculateCapabilityLevel,
  calculateOverallScore,
  getDefaultTrainingEvaluationConfig,
} from '@/lib/capability-model';
import { getQuickModelId } from '@/lib/server/model-config-service';
import type {
  CapabilityDimensionId,
  CapabilityLevel,
  CapabilityScoreDetail,
  CapabilityEvidence,
  CapabilityDeduction,
  CapabilityEvaluationReport,
  TrainingEvaluationConfig,
} from '@/lib/capability-model/types';
import type {
  TrainingScenario,
  TrainingTask,
  DialogueMessage,
} from '@/lib/training/types';
import { createLogger } from '@/lib/logger';

const log = createLogger('capability-evaluation-engine');

// ============================================
// 类型定义
// ============================================

/**
 * 评估输入
 */
export interface EvaluationInput {
  scenario: TrainingScenario;
  taskId?: string;
  dialogues: DialogueMessage[];
  studentId: string;
  sessionId: string;
  evaluationType: 'task' | 'checkpoint' | 'final';
}

/**
 * 评估结果
 */
export interface EvaluationResult {
  success: boolean;
  report?: CapabilityEvaluationReport;
  error?: string;
}

// ============================================
// 评估引擎类
// ============================================

export class CapabilityEvaluationEngine {
  private client = getSupabaseClient();
  private llmClient: LLMClient | null = null;

  constructor(customHeaders?: Record<string, string>) {
    const config = new Config();
    if (customHeaders) {
      this.llmClient = new LLMClient(config, customHeaders);
    }
  }

  /**
   * 执行评估
   */
  async evaluate(input: EvaluationInput): Promise<EvaluationResult> {
    const { scenario, taskId, dialogues, studentId, sessionId, evaluationType } = input;

    try {
      log.info('[评估开始]', {
        scenarioId: scenario.id,
        taskId,
        evaluationType,
        dialogueCount: dialogues.length,
      });

      // 1. 获取评估配置
      const evalConfig = scenario.evaluationConfig || getDefaultTrainingEvaluationConfig();

      // 2. 检查是否满足评估触发条件
      const studentDialogues = dialogues.filter(d => d.speakerId === 'student');
      if (studentDialogues.length < evalConfig.triggers.minInteractionRounds) {
        log.info('[跳过评估] 互动轮次不足', {
          current: studentDialogues.length,
          required: evalConfig.triggers.minInteractionRounds,
        });
        return {
          success: false,
          error: `互动轮次不足（当前${studentDialogues.length}，需要${evalConfig.triggers.minInteractionRounds}）`,
        };
      }

      // 3. 获取要评估的能力维度
      const focusDimensions = evalConfig.focusDimensions;
      
      // 4. 对每个维度进行评估
      const capabilityDetails: CapabilityScoreDetail[] = [];

      for (const { dimensionId, weight } of focusDimensions) {
        const detail = await this.evaluateDimension(
          dimensionId as CapabilityDimensionId,
          scenario,
          dialogues,
          taskId
        );
        capabilityDetails.push(detail);
      }

      // 5. 计算综合得分
      const dimensionScores: Record<CapabilityDimensionId, number> = {} as any;
      for (const detail of capabilityDetails) {
        dimensionScores[detail.dimensionId] = detail.score;
      }
      
      // 转换类型以匹配函数签名
      const typedFocusDimensions = focusDimensions.map(fd => ({
        dimensionId: fd.dimensionId as CapabilityDimensionId,
        weight: fd.weight,
      }));
      
      const overallScore = calculateOverallScore(dimensionScores, typedFocusDimensions);
      const overallLevel = calculateCapabilityLevel(overallScore);
      const passed = overallScore >= evalConfig.passingScore;

      // 6. 生成综合反馈
      const { summary, strengths, improvements } = await this.generateOverallFeedback(
        capabilityDetails,
        overallScore,
        overallLevel
      );

      // 7. 构建评估报告
      const report: CapabilityEvaluationReport = {
        id: `eval_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        scenarioId: scenario.id,
        sessionId,
        studentId,
        taskId,
        evaluationType,
        capabilityDetails,
        overallScore,
        overallLevel,
        summary,
        strengths,
        improvements,
        passed,
        evaluatedAt: new Date().toISOString(),
      };

      // 8. 保存评估记录
      await this.saveEvaluationReport(report);

      log.info('[评估完成]', {
        reportId: report.id,
        overallScore,
        overallLevel,
        passed,
      });

      return {
        success: true,
        report,
      };
    } catch (error: any) {
      log.error('[评估失败]', error);
      return {
        success: false,
        error: error.message || '评估过程发生错误',
      };
    }
  }

  /**
   * 评估单个能力维度
   */
  private async evaluateDimension(
    dimensionId: CapabilityDimensionId,
    scenario: TrainingScenario,
    dialogues: DialogueMessage[],
    taskId?: string
  ): Promise<CapabilityScoreDetail> {
    const dimension = CAPABILITY_DIMENSIONS[dimensionId];
    
    if (!dimension) {
      throw new Error(`未知的能力维度: ${dimensionId}`);
    }

    // 获取学生的对话内容
    const studentDialogues = dialogues.filter(d => d.speakerId === 'student');
    
    // 使用 AI 评估
    const aiEvaluation = await this.evaluateWithAI(
      dimension,
      scenario,
      studentDialogues,
      taskId
    );

    // 构建评估详情
    const level = calculateCapabilityLevel(aiEvaluation.score);

    return {
      dimensionId,
      score: aiEvaluation.score,
      level,
      indicatorScores: aiEvaluation.indicatorScores,
      evidence: aiEvaluation.evidence,
      deductions: aiEvaluation.deductions,
      strengths: aiEvaluation.strengths,
      improvements: aiEvaluation.improvements,
    };
  }

  /**
   * 使用 AI 进行评估
   */
  private async evaluateWithAI(
    dimension: typeof CAPABILITY_DIMENSIONS[CapabilityDimensionId],
    scenario: TrainingScenario,
    studentDialogues: DialogueMessage[],
    taskId?: string
  ): Promise<{
    score: number;
    indicatorScores: Record<string, number>;
    evidence: CapabilityEvidence[];
    deductions: CapabilityDeduction[];
    strengths: string[];
    improvements: string[];
  }> {
    // 如果没有 LLM 客户端，使用降级方案
    if (!this.llmClient) {
      return this.fallbackEvaluation(dimension, studentDialogues);
    }

    // 构建评估提示词
    const prompt = this.buildEvaluationPrompt(dimension, scenario, studentDialogues, taskId);

    try {
      const response = await this.llmClient.invoke([
        {
          role: 'system',
          content: `你是一位资深的教育评估专家，擅长从学生的对话记录中深入分析其知识水平和专业能力。

评估原则：
1. **循证评估**：每条评分必须有学生的具体发言作为证据，不能凭空判断
2. **知识深挖**：从学生说什么、怎么说的，推断学生掌握了什么知识、缺少什么知识、有什么误区
3. **能力映射**：将学生的行为映射到能力维度（如：主动提问→求知能力，提出方案→创新能力）
4. **公正客观**：不因发言多少而偏颇，重视发言质量而非数量
5. **建设性反馈**：给出具体、可操作的改进建议，而非笼统的评价

请以JSON格式返回评估结果。`,
        },
        {
          role: 'user',
          content: prompt,
        },
      ], {
        model: await getQuickModelId('llm'),
        temperature: 0.3,
      });

      const content = response.content || '';
      const result = this.parseEvaluationResult(content, dimension, studentDialogues);
      
      return result;
    } catch (error) {
      log.warn('[AI评估失败，使用降级方案]', error);
      return this.fallbackEvaluation(dimension, studentDialogues);
    }
  }

  /**
   * 构建评估提示词
   */
  private buildEvaluationPrompt(
    dimension: typeof CAPABILITY_DIMENSIONS[CapabilityDimensionId],
    scenario: TrainingScenario,
    studentDialogues: DialogueMessage[],
    taskId?: string
  ): string {
    const studentContent = studentDialogues
      .map(d => `[${d.timestamp}] 学生: ${d.content}`)
      .join('\n');

    const indicators = dimension.indicators
      .map(i => `- ${i.name}: ${i.description}`)
      .join('\n');

    return `## 评估任务

场景名称：${scenario.title}
场景描述：${scenario.description}
评估维度：${dimension.name}（${dimension.description}）
${taskId ? `任务ID：${taskId}` : ''}

## 能力指标

${indicators}

## 学生表现（${studentDialogues.length} 条发言）

${studentContent || '（学生尚未发言）'}

## 评估要求

请评估学生在"${dimension.name}"维度上的表现。你是一个资深教育评估专家，需要从学生的发言中深入分析其知识和能力。

### 评估步骤：

1. **提取证据**：从学生发言中找出与该维度相关的具体内容
2. **知识推断**：从学生说了什么，推断学生掌握了什么知识、缺少什么知识、有什么知识误区
3. **能力映射**：学生的哪些行为体现了该维度的能力？哪些行为暴露了能力不足？
4. **评分**：基于证据给出0-100分，确保评分有据可依
5. **改进建议**：给出具体、可操作的改进建议

### 返回JSON格式：

\`\`\`json
{
  "score": 85,
  "indicatorScores": {
    "${dimension.indicators[0]?.id}": 90,
    ...
  },
  "evidence": [
    {
      "content": "学生说的具体内容（原文引用）",
      "analysis": "这段话证明了什么能力/揭示了什么知识水平",
      "scoreContribution": 10
    }
  ],
  "deductions": [
    {
      "reason": "丢分原因（具体引用学生发言说明问题）",
      "points": 5,
      "improvement": "改进建议（具体可操作）"
    }
  ],
  "strengths": ["优势1（引用具体发言）", "优势2"],
  "improvements": ["改进建议1（具体可操作）", "改进建议2"],
  "knowledgeAnalysis": {
    "mastered": ["学生已掌握的知识（依据）"],
    "lacking": ["学生欠缺的知识（依据）"],
    "misconceptions": ["学生的知识误区（依据）"]
  }
}
\`\`\`

请进行评估：`;
  }

  /**
   * 解析 AI 评估结果
   */
  private parseEvaluationResult(
    content: string,
    dimension: typeof CAPABILITY_DIMENSIONS[CapabilityDimensionId],
    studentDialogues: DialogueMessage[]
  ): {
    score: number;
    indicatorScores: Record<string, number>;
    evidence: CapabilityEvidence[];
    deductions: CapabilityDeduction[];
    strengths: string[];
    improvements: string[];
  } {
    try {
      const parsed = JSON.parse(content);
      
      // 构建证据列表
      const evidence: CapabilityEvidence[] = (parsed.evidence || []).map((e: any, index: number) => ({
        sourceType: 'dialogue' as const,
        sourceId: studentDialogues[index]?.id || `dialogue-${index}`,
        content: e.content || '',
        analysis: e.analysis || '',
        scoreContribution: e.scoreContribution || 0,
        timestamp: studentDialogues[index]?.timestamp || new Date().toISOString(),
      }));

      // 构建丢分原因
      const deductions: CapabilityDeduction[] = (parsed.deductions || []).map((d: any) => ({
        reason: d.reason || '',
        points: d.points || 0,
        improvement: d.improvement || '',
      }));

      return {
        score: Math.min(100, Math.max(0, parsed.score || 50)),
        indicatorScores: parsed.indicatorScores || {},
        evidence,
        deductions,
        strengths: parsed.strengths || [],
        improvements: parsed.improvements || [],
      };
    } catch (error) {
      log.warn('[解析评估结果失败]', error);
      return this.fallbackEvaluation(dimension, studentDialogues);
    }
  }

  /**
   * 降级评估方案（无 AI 时使用）
   */
  private fallbackEvaluation(
    dimension: typeof CAPABILITY_DIMENSIONS[CapabilityDimensionId],
    studentDialogues: DialogueMessage[]
  ): {
    score: number;
    indicatorScores: Record<string, number>;
    evidence: CapabilityEvidence[];
    deductions: CapabilityDeduction[];
    strengths: string[];
    improvements: string[];
  } {
    // 基于发言数量和内容长度进行简单评估
    const totalContent = studentDialogues.reduce((sum, d) => sum + d.content.length, 0);
    const avgContentLength = studentDialogues.length > 0 
      ? totalContent / studentDialogues.length 
      : 0;

    // 简单的评分逻辑
    let baseScore = 40;
    
    // 根据发言次数加分
    if (studentDialogues.length >= 5) baseScore += 20;
    else if (studentDialogues.length >= 3) baseScore += 10;

    // 根据内容长度加分
    if (avgContentLength >= 100) baseScore += 20;
    else if (avgContentLength >= 50) baseScore += 10;

    // 构建证据
    const evidence: CapabilityEvidence[] = studentDialogues.slice(0, 3).map(d => ({
      sourceType: 'dialogue' as const,
      sourceId: d.id,
      content: d.content.slice(0, 100),
      analysis: '学生积极参与互动',
      scoreContribution: 5,
      timestamp: d.timestamp,
    }));

    return {
      score: Math.min(100, baseScore),
      indicatorScores: dimension.indicators.reduce((acc, i) => {
        acc[i.id] = baseScore;
        return acc;
      }, {} as Record<string, number>),
      evidence,
      deductions: [],
      strengths: ['积极参与互动'],
      improvements: ['可以尝试更深入地表达观点'],
    };
  }

  /**
   * 生成综合反馈
   * ⭐⭐ 优先使用 AI 生成深度、个性化的总结
   */
  private async generateOverallFeedback(
    capabilityDetails: CapabilityScoreDetail[],
    overallScore: number,
    overallLevel: CapabilityLevel
  ): Promise<{
    summary: string;
    strengths: string[];
    improvements: string[];
  }> {
    // 收集所有优势和改进建议
    const allStrengths = capabilityDetails.flatMap(d => d.strengths);
    const allImprovements = capabilityDetails.flatMap(d => d.improvements);

    // 去重
    const strengths = [...new Set(allStrengths)].slice(0, 5);
    const improvements = [...new Set(allImprovements)].slice(0, 5);

    // ⭐⭐ 尝试使用 AI 生成深度总结
    if (this.llmClient) {
      try {
        const dimensionSummary = capabilityDetails.map(d => 
          `- ${CAPABILITY_DIMENSIONS[d.dimensionId]?.name || d.dimensionId}: ${d.score}分（${d.strengths.slice(0, 2).join('、') || '无明显优势'}，${d.improvements.slice(0, 2).join('、') || '无明显不足'}）`
        ).join('\n');

        const response = await this.llmClient.invoke([
          {
            role: 'system',
            content: '你是一位资深教育评估专家，擅长撰写专业、客观、有建设性的评估总结。总结应：1）基于证据而非空泛；2）指出具体进步方向；3）语言温暖而严谨。',
          },
          {
            role: 'user',
            content: `请为以下实训评估结果撰写一份综合总结（200字以内）：

综合得分：${overallScore}分
能力等级：${{ 1: '入门', 2: '基础', 3: '熟练', 4: '精通', 5: '专家' }[overallLevel] || '基础'}

各维度得分：
${dimensionSummary}

主要优势：${strengths.join('、')}
改进方向：${improvements.join('、')}

要求：1）总结学生的学习表现；2）指出最突出的能力和最需要提升的方面；3）给出2-3条具体的学习建议`,
          },
        ], {
          model: await getQuickModelId('llm'),
          temperature: 0.5,
        });

        if (response.content) {
          return {
            summary: response.content.trim(),
            strengths,
            improvements,
          };
        }
      } catch (error) {
        log.warn('[AI综合反馈生成失败，使用模板]', error);
      }
    }

    // 降级：模板生成总结
    const levelText = {
      1: '入门级',
      2: '基础级',
      3: '熟练级',
      4: '精通级',
      5: '专家级',
    }[overallLevel] || '基础级';

    const summary = overallScore >= 80
      ? `综合得分${overallScore}分，达到${levelText}水平，表现优秀。${strengths.length > 0 ? `主要优势：${strengths.slice(0, 2).join('、')}。` : ''}`
      : overallScore >= 60
      ? `综合得分${overallScore}分，达到${levelText}水平，表现良好。${improvements.length > 0 ? `建议改进：${improvements.slice(0, 2).join('、')}。` : ''}`
      : `综合得分${overallScore}分，达到${levelText}水平，需要加强。建议重点关注：${improvements.slice(0, 3).join('、')}。`;

    return {
      summary,
      strengths,
      improvements,
    };
  }

  /**
   * 保存评估报告到数据库
   */
  private async saveEvaluationReport(report: CapabilityEvaluationReport): Promise<void> {
    const { error } = await this.client
      .from('capability_evaluation_records')
      .insert({
        id: report.id,
        scenario_id: report.scenarioId,
        session_id: report.sessionId,
        student_id: report.studentId,
        task_id: report.taskId,
        evaluation_type: report.evaluationType,
        capability_details: report.capabilityDetails as any,
        overall_score: report.overallScore,
        overall_level: report.overallLevel,
        summary: report.summary,
        strengths: report.strengths,
        improvements: report.improvements,
        passed: report.passed,
        evaluated_at: report.evaluatedAt,
        created_at: new Date().toISOString(),
      });

    if (error) {
      log.error('[保存评估记录失败]', error);
      throw new Error('保存评估记录失败');
    }

    log.info('[评估记录已保存]', { reportId: report.id });
  }

  /**
   * 获取历史评估记录
   */
  async getEvaluationHistory(
    studentId: string,
    options?: {
      scenarioId?: string;
      limit?: number;
    }
  ): Promise<CapabilityEvaluationReport[]> {
    let query = this.client
      .from('capability_evaluation_records')
      .select('*')
      .eq('student_id', studentId)
      .order('evaluated_at', { ascending: false });

    if (options?.scenarioId) {
      query = query.eq('scenario_id', options.scenarioId);
    }

    if (options?.limit) {
      query = query.limit(options.limit);
    }

    const { data, error } = await query;

    if (error) {
      log.error('[获取评估历史失败]', error);
      return [];
    }

    return (data || []).map(this.dbToReport);
  }

  /**
   * 将数据库记录转换为报告对象
   */
  private dbToReport(record: any): CapabilityEvaluationReport {
    return {
      id: record.id,
      scenarioId: record.scenario_id,
      sessionId: record.session_id,
      studentId: record.student_id,
      taskId: record.task_id,
      evaluationType: record.evaluation_type,
      capabilityDetails: record.capability_details,
      overallScore: record.overall_score,
      overallLevel: record.overall_level,
      summary: record.summary,
      strengths: record.strengths || [],
      improvements: record.improvements || [],
      passed: record.passed,
      evaluatedAt: record.evaluated_at,
    };
  }
}

// ============================================
// 导出便捷函数
// ============================================

/**
 * 创建评估引擎实例
 */
export function createEvaluationEngine(customHeaders?: Record<string, string>): CapabilityEvaluationEngine {
  return new CapabilityEvaluationEngine(customHeaders);
}

/**
 * 执行能力评估
 */
export async function evaluateCapabilities(
  input: EvaluationInput,
  customHeaders?: Record<string, string>
): Promise<EvaluationResult> {
  const engine = new CapabilityEvaluationEngine(customHeaders);
  return engine.evaluate(input);
}

/**
 * 获取评估历史
 */
export async function getEvaluationHistory(
  studentId: string,
  options?: {
    scenarioId?: string;
    limit?: number;
  }
): Promise<CapabilityEvaluationReport[]> {
  const engine = new CapabilityEvaluationEngine();
  return engine.getEvaluationHistory(studentId, options);
}
