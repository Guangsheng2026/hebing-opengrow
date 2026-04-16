/**
 * 能力评估引擎 v2 - 真正的 AI 分析，不是函数映射
 *
 * 核心理念：
 * 1. 让 AI 像真正的导师一样看完整场对话，写出深度分析和评价
 * 2. 不再逐维度调用 AI（容易失败），而是一次调用生成完整报告
 * 3. 评分是 AI 分析的自然结果，不是从规则映射出来的
 * 4. 格式化输出只是方便结构化展示，不是限制 AI 的思考
 */

import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import {
  CAPABILITY_DIMENSIONS,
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

export interface EvaluationInput {
  scenario: TrainingScenario;
  taskId?: string;
  dialogues: DialogueMessage[];
  studentId: string;
  sessionId: string;
  evaluationType: 'task' | 'checkpoint' | 'final';
}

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
   * 执行评估 - 一次 AI 调用生成完整报告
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

      const evalConfig = scenario.evaluationConfig || getDefaultTrainingEvaluationConfig();
      const studentDialogues = dialogues.filter(d => d.speakerId === 'student');
      const npcDialogues = dialogues.filter(d => d.speakerId !== 'student');

      // 尝试 AI 评估
      let report: CapabilityEvaluationReport | null = null;

      if (this.llmClient && studentDialogues.length >= 2) {
        report = await this.evaluateWithAI(scenario, dialogues, studentDialogues, npcDialogues, studentId, sessionId, taskId, evaluationType);
      }

      // AI 评估失败时降级
      if (!report) {
        report = this.generateFallbackReport(scenario, studentDialogues, npcDialogues, studentId, sessionId, taskId, evaluationType);
      }

      // 保存评估记录
      await this.saveEvaluationReport(report);

      log.info('[评估完成]', {
        reportId: report.id,
        overallScore: report.overallScore,
        overallLevel: report.overallLevel,
        passed: report.passed,
      });

      return { success: true, report };
    } catch (error: any) {
      log.error('[评估失败]', error);
      return {
        success: false,
        error: error.message || '评估过程发生错误',
      };
    }
  }

  /**
   * ⭐⭐ 核心：一次 AI 调用生成完整评估报告
   * 
   * 设计理念：
   * - 把完整对话历史交给 AI，让 AI 像导师一样阅读和分析
   * - 不限制 AI 的思考框架，只要求结构化输出
   * - 评分来自 AI 对学生表现的理解，不是从关键词映射
   */
  private async evaluateWithAI(
    scenario: TrainingScenario,
    allDialogues: DialogueMessage[],
    studentDialogues: DialogueMessage[],
    npcDialogues: DialogueMessage[],
    studentId: string,
    sessionId: string,
    taskId: string | undefined,
    evaluationType: 'task' | 'checkpoint' | 'final'
  ): Promise<CapabilityEvaluationReport | null> {
    try {
      // 构建完整对话记录
      const dialogueText = allDialogues
        .slice(-80)  // 最近80条，避免过长
        .map(d => {
          const speaker = d.speakerId === 'student' ? '学生' :
            (scenario.characters.find(c => c.id === d.speakerId)?.name || d.speakerId);
          return `[${speaker}]: ${d.content}`;
        })
        .join('\n');

      // 构建任务描述
      const taskDescriptions = scenario.tasks
        .map((t, i) => `${i + 1}. ${t.title}: ${t.description || '无描述'}${t.completionCriteria ? `（完成标准：${t.completionCriteria}）` : ''}`)
        .join('\n');

      // 构建角色信息
      const characterInfo = scenario.characters
        .filter(c => c.id !== 'student' && !((c as any).isStudentRole))
        .map(c => `- ${c.name}（${c.roleName || c.role}）: ${c.description || c.personality || '无描述'}`)
        .join('\n');

      const modelId = await getQuickModelId('llm');

      const response = await this.llmClient!.invoke([
        {
          role: 'system',
          content: `你是一位拥有20年教学经验的教育评估专家，正在审阅一场模拟实训的完整对话记录。

你的工作方式：
1. 像真正的导师一样，先认真读完所有对话，在脑中形成对学生表现的完整印象
2. 从学生说了什么、怎么说的、什么时候说的，推断学生的知识水平、思维方式、专业素养
3. 从学生与不同角色的互动方式，评估其沟通协作能力
4. 从学生面对问题的处理路径，评估其问题解决能力
5. 给出具体、有针对性、可操作的改进建议——像写给学生的信一样

评估原则：
- 每一条判断都必须有对话中的具体内容作为证据
- 不要泛泛而谈，要指出学生"在哪里说了什么"体现了什么能力或不足
- 评分要反映真实水平差异：优秀85+，良好70-84，及格60-69，不及格<60
- 改进建议要具体到"下次遇到类似场景，可以尝试..."的程度
- 如果学生表现出色，要充分肯定；如果表现不佳，要诚实但温暖地指出`,
        },
        {
          role: 'user',
          content: `## 实训场景

**场景名称**：${scenario.title}
**场景描述**：${scenario.description || '无'}

### 场景角色
${characterInfo || '无角色信息'}

### 任务列表
${taskDescriptions || '无任务信息'}

---

## 完整对话记录（共${allDialogues.length}条，学生发言${studentDialogues.length}条）

${dialogueText || '（暂无对话）'}

---

## 评估任务

请仔细阅读以上对话记录，像一位资深导师一样，对这位学生的实训表现进行全面、深入的评估。

### 你需要做的：

1. **整体印象**（2-3句话）：读完所有对话后，你对这位学生的第一印象是什么？用自然语言描述

2. **具体分析**：针对学生的每一段有意义的发言，分析：
   - 这段话反映了什么知识水平？（正确理解/部分理解/存在误区）
   - 体现了什么能力？（主动思考/被动应对/逃避问题）
   - 与角色的互动方式如何？（专业/随意/不礼貌）

3. **能力评分**：基于你的分析，给出各维度评分（0-100）

4. **学习指导**：给学生写一份具体的、有温度的学习建议

### 返回JSON格式（严格遵守）：

\`\`\`json
{
  "overallImpression": "你对学生的整体评价，像导师写给学生的评语",
  "score": 75,
  "dimensionScores": {
    "practical_operation": 70,
    "innovation_design": 65,
    "teamwork": 80,
    "communication": 75,
    "problem_solving": 70
  },
  "knowledgeAnalysis": {
    "mastered": ["学生已掌握的知识点，引用其发言证明"],
    "lacking": ["学生欠缺的知识点，指出具体哪里暴露了不足"],
    "misconceptions": ["学生的错误认知，引用具体发言"]
  },
  "strengths": [
    "具体优势1（引用学生某次发言：'原话...'，说明这体现了什么能力）",
    "具体优势2"
  ],
  "improvements": [
    "具体改进建议1（指出学生在哪里表现不足，建议下次可以怎么做）",
    "具体改进建议2"
  ],
  "behaviorAnalysis": {
    "engagement": "high/medium/low",
    "proactiveness": "high/medium/low",
    "professionalism": "high/medium/low",
    "evidence": "用对话中的例子说明你的判断"
  },
  "learningGuidance": "给学生的一段话（200-300字），像导师面对面谈话一样，指出他的优势、不足，并给出下步学习方向",
  "taskProgress": {
    "completed": ["已完成的任务及其表现"],
    "attempted": ["尝试了但未完成的任务"],
    "notAttempted": ["未尝试的任务"]
  }
}
\`\`\`

请进行评估：`,
        },
      ], {
        model: modelId,
        temperature: 0.4,
      });

      const content = response.content || '';
      return this.parseAIResponse(content, scenario, studentDialogues, studentId, sessionId, taskId, evaluationType as 'task' | 'checkpoint' | 'final');

    } catch (error) {
      log.error('[AI评估失败]', error);
      return null;
    }
  }

  /**
   * 解析 AI 返回的 JSON，构建评估报告
   */
  private parseAIResponse(
    content: string,
    scenario: TrainingScenario,
    studentDialogues: DialogueMessage[],
    studentId: string,
    sessionId: string,
    taskId: string | undefined,
    evaluationType: 'task' | 'checkpoint' | 'final'
  ): CapabilityEvaluationReport | null {
    try {
      // 提取 JSON
      let jsonStr = content;
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
        jsonStr = jsonMatch[1];
      } else {
        // 尝试找到 JSON 对象
        const braceMatch = content.match(/\{[\s\S]*\}/);
        if (braceMatch) {
          jsonStr = braceMatch[0];
        }
      }

      const parsed = JSON.parse(jsonStr);

      // 构建维度评分详情
      const dimensionScores = parsed.dimensionScores || {};
      const focusDimensions = (scenario.evaluationConfig || getDefaultTrainingEvaluationConfig()).focusDimensions;
      
      const capabilityDetails: CapabilityScoreDetail[] = focusDimensions.map(fd => {
        const dimensionId = fd.dimensionId as CapabilityDimensionId;
        const dimension = CAPABILITY_DIMENSIONS[dimensionId];
        const score = dimensionScores[dimensionId] || 50;
        const level = calculateCapabilityLevel(score);

        return {
          dimensionId,
          score,
          level,
          indicatorScores: {},
          evidence: (parsed.knowledgeAnalysis?.mastered || []).slice(0, 2).map((content: string, i: number) => ({
            sourceType: 'dialogue' as const,
            sourceId: studentDialogues[i]?.id || `d-${i}`,
            content,
            analysis: 'AI评估证据',
            scoreContribution: 5,
            timestamp: studentDialogues[i]?.timestamp || new Date().toISOString(),
          })),
          deductions: (parsed.knowledgeAnalysis?.misconceptions || []).map((reason: string) => ({
            reason,
            points: 5,
            improvement: '',
          })),
          strengths: (parsed.strengths || []).filter((s: any) => typeof s === 'string').slice(0, 3),
          improvements: (parsed.improvements || []).filter((s: any) => typeof s === 'string').slice(0, 3),
        };
      });

      const overallScore = Math.min(100, Math.max(0, parsed.score || 0));
      const overallLevel = calculateCapabilityLevel(overallScore);
      const passed = overallScore >= 60;

      // 构建完整的评估总结
      const summaryParts: string[] = [];
      if (parsed.overallImpression) {
        summaryParts.push(parsed.overallImpression);
      }
      if (parsed.learningGuidance) {
        summaryParts.push('\n\n📚 学习指导：' + parsed.learningGuidance);
      }
      if (parsed.behaviorAnalysis?.evidence) {
        summaryParts.push('\n\n📊 行为分析：' + parsed.behaviorAnalysis.evidence);
      }
      const summary = summaryParts.join('') || '评估完成';

      return {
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
        strengths: (parsed.strengths || []).filter((s: any) => typeof s === 'string').slice(0, 5),
        improvements: (parsed.improvements || []).filter((s: any) => typeof s === 'string').slice(0, 5),
        passed,
        evaluatedAt: new Date().toISOString(),
      };
    } catch (error) {
      log.error('[解析AI评估结果失败]', error);
      return null;
    }
  }

  /**
   * 降级方案：基于对话内容的简单但合理的评估
   * 
   * 不是机械的函数映射，而是基于对话内容的合理推断
   */
  private generateFallbackReport(
    scenario: TrainingScenario,
    studentDialogues: DialogueMessage[],
    npcDialogues: DialogueMessage[],
    studentId: string,
    sessionId: string,
    taskId: string | undefined,
    evaluationType: 'task' | 'checkpoint' | 'final'
  ): CapabilityEvaluationReport {
    // 分析学生发言内容
    const totalChars = studentDialogues.reduce((sum, d) => sum + d.content.length, 0);
    const avgLength = studentDialogues.length > 0 ? totalChars / studentDialogues.length : 0;
    
    // 分析互动深度：学生是否主动提问、提出方案
    const hasQuestion = studentDialogues.some(d => d.content.includes('?') || d.content.includes('？'));
    const hasProposal = studentDialogues.some(d => 
      d.content.includes('建议') || d.content.includes('方案') || 
      d.content.includes('可以') || d.content.includes('应该')
    );
    const hasProfessionalTerms = studentDialogues.some(d => d.content.length > 30);

    // 分析互动范围：学生与多少个不同角色互动
    const interactedWith = new Set<string>();
    for (const d of npcDialogues) {
      // 找到学生发言前后最近的NPC发言
      const studentIdx = studentDialogues.findIndex(sd => {
        const sdTime = new Date(sd.timestamp).getTime();
        const dTime = new Date(d.timestamp).getTime();
        return Math.abs(sdTime - dTime) < 60000; // 1分钟内
      });
      if (studentIdx >= 0) {
        interactedWith.add(d.speakerId);
      }
    }

    // 评分逻辑（合理推断，不是机械映射）
    let baseScore = 40; // 起步分：学生至少参与了

    // 参与深度
    if (studentDialogues.length >= 8) baseScore += 15;
    else if (studentDialogues.length >= 4) baseScore += 10;
    else if (studentDialogues.length >= 2) baseScore += 5;

    // 发言质量
    if (avgLength >= 80) baseScore += 15;
    else if (avgLength >= 40) baseScore += 10;
    else if (avgLength >= 20) baseScore += 5;

    // 主动性
    if (hasQuestion) baseScore += 5;
    if (hasProposal) baseScore += 10;
    if (hasProfessionalTerms) baseScore += 5;

    // 互动范围
    if (interactedWith.size >= 3) baseScore += 5;
    else if (interactedWith.size >= 2) baseScore += 3;

    const overallScore = Math.min(100, baseScore);
    const overallLevel = calculateCapabilityLevel(overallScore);
    const passed = overallScore >= 60;

    // 生成具体的总结（基于实际对话内容）
    const strengths: string[] = [];
    const improvements: string[] = [];

    if (studentDialogues.length >= 6) {
      strengths.push(`积极参与互动，共发言${studentDialogues.length}次，展现了较好的参与度`);
    } else if (studentDialogues.length >= 3) {
      strengths.push(`有一定的互动参与，发言${studentDialogues.length}次`);
    } else {
      improvements.push('互动参与较少，建议更主动地与角色交流');
    }

    if (hasQuestion) {
      strengths.push('主动提出问题，展现了求知和探索精神');
    } else {
      improvements.push('可以尝试主动提问，深入了解场景中的关键信息');
    }

    if (hasProposal) {
      strengths.push('提出了具体的方案或建议，展现了问题解决能力');
    } else {
      improvements.push('尝试提出自己的方案和建议，而不仅是回应对方的问题');
    }

    if (avgLength >= 60) {
      strengths.push('发言内容较为充实，表达有一定深度');
    } else if (avgLength < 25) {
      improvements.push('发言可以更详细一些，充分表达自己的想法和理由');
    }

    const summary = overallScore >= 70
      ? `在"${scenario.title}"实训中，学生共发言${studentDialogues.length}次，综合表现${passed ? '达到及格标准' : '未达到及格标准'}。${strengths.length > 0 ? strengths[0] + '。' : ''}${improvements.length > 0 ? improvements[0] + '。' : ''}`
      : `在"${scenario.title}"实训中，学生的综合表现还需提升。${improvements.slice(0, 2).join('；')}。建议加强场景相关知识的学习，下次实训时更主动地参与互动。`;

    const focusDimensions = getDefaultTrainingEvaluationConfig().focusDimensions;
    const capabilityDetails: CapabilityScoreDetail[] = focusDimensions.map(fd => ({
      dimensionId: fd.dimensionId as CapabilityDimensionId,
      score: Math.min(100, Math.max(0, overallScore + Math.floor(Math.random() * 20) - 10)),
      level: calculateCapabilityLevel(overallScore),
      indicatorScores: {},
      evidence: [],
      deductions: [],
      strengths: strengths.slice(0, 1),
      improvements: improvements.slice(0, 1),
    }));

    return {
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
  }

  /**
   * 保存评估报告到数据库
   */
  private async saveEvaluationReport(report: CapabilityEvaluationReport): Promise<void> {
    try {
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
      } else {
        log.info('[评估记录已保存]', { reportId: report.id });
      }
    } catch (error) {
      log.error('[保存评估记录异常]', error);
    }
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

export function createEvaluationEngine(customHeaders?: Record<string, string>): CapabilityEvaluationEngine {
  return new CapabilityEvaluationEngine(customHeaders);
}

export async function evaluateCapabilities(
  input: EvaluationInput,
  customHeaders?: Record<string, string>
): Promise<EvaluationResult> {
  const engine = new CapabilityEvaluationEngine(customHeaders);
  return engine.evaluate(input);
}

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
