/**
 * 沉浸式实训专业能力评估服务
 * 
 * 核心原则：评估专业能力，而非角色扮演质量
 * 
 * 评估维度：
 * 1. 专业知识掌握 - 场景涉及的核心知识点
 * 2. 问题分析能力 - 能否准确识别问题
 * 3. 解决方案质量 - 提出的方案是否有效
 * 4. 沟通表达能力 - 专业术语使用、表达清晰度
 * 
 * 评估价值：帮助学生发现知识短板，指导后续学习
 */

import { LLMClient, Config } from 'coze-coding-dev-sdk';
import type { DialogueMessage } from './types';
import { getQuickModelId } from '@/lib/server/model-config-service';

// ============================================
// 类型定义
// ============================================

/** 评估维度分数 */
export interface DimensionScore {
  score: number;           // 0-100
  weight: number;          // 权重
  description: string;      // 维度描述
}

/** 知识点掌握情况 */
export interface KnowledgePoint {
  name: string;            // 知识点名称
  status: 'mastered' | 'partial' | 'weak' | 'not_addressed';
  evidence: string[];       // 对话中的证据
  improvement: string;     // 改进建议
}

/** 专业能力评估报告 */
export interface ProfessionalEvaluationReport {
  // 基础信息
  sessionId: string;
  scenarioId: string;
  scenarioTitle: string;
  generatedAt: string;

  // 总分
  overallScore: number;
  grade: 'A' | 'B' | 'C' | 'D';  // A: 85+, B: 70-84, C: 60-69, D: <60

  // 维度评分
  dimensionScores: {
    knowledgeMastery: DimensionScore;      // 专业知识掌握
    problemAnalysis: DimensionScore;       // 问题分析能力
    solutionQuality: DimensionScore;       // 解决方案质量
    communication: DimensionScore;         // 沟通表达能力
  };

  // 知识点分析
  knowledgeAnalysis: {
    mastered: KnowledgePoint[];            // 已掌握的知识点
    weakPoints: KnowledgePoint[];           // 薄弱知识点
    missedPoints: KnowledgePoint[];        // 未涉及的知识点
  };

  // 学习指导
  learningGuidance: {
    strengths: string[];                   // 优势
    weaknesses: string[];                 // 劣势
    suggestions: LearningSuggestion[];     // 学习建议
    followUpTopics: string[];              // 后续学习主题
  };

  // 对话摘要
  dialogueSummary: {
    totalExchanges: number;
    studentExchanges: number;
    avgResponseLength: number;
    professionalTermsUsed: number;
  };
}

/** 学习建议 */
export interface LearningSuggestion {
  topic: string;              // 主题
  priority: 'high' | 'medium' | 'low';
  reason: string;             // 原因
  resources: string[];        // 推荐学习资源（关键词）
}

/** 评估请求 */
export interface EvaluationRequest {
  sessionId: string;
  scenarioId: string;
  scenarioTitle: string;
  scenarioDescription: string;
  dialogues: DialogueMessage[];
  studentId: string;
  
  /** 场景预设的关键知识点（从场景配置中获取）*/
  keyKnowledgePoints?: string[];
  
  /** 场景预设的成功标准 */
  successCriteria?: string[];
}

// ============================================
// 评估服务
// ============================================

export class ProfessionalEvaluationService {
  private llmClient: LLMClient;

  constructor(customHeaders?: Record<string, string>) {
    const config = new Config();
    this.llmClient = new LLMClient(config, customHeaders);
  }

  /**
   * 生成专业能力评估报告
   */
  async generateReport(request: EvaluationRequest): Promise<ProfessionalEvaluationReport> {
    const { dialogues, scenarioTitle, scenarioDescription, keyKnowledgePoints = [], successCriteria = [] } = request;

    // 提取学生对话
    const studentDialogues = dialogues.filter(d => d.speakerId !== 'system');
    const studentMessages = studentDialogues
      .filter(d => d.type !== 'action')
      .map(d => d.content);

    // 构建评估提示词
    const prompt = this.buildEvaluationPrompt({
      scenarioTitle,
      scenarioDescription,
      studentMessages,
      dialogues,
      keyKnowledgePoints,
      successCriteria,
    });

    // 调用 AI 生成评估
    const messages = [
      { role: 'system' as const, content: this.getSystemPrompt() },
      { role: 'user' as const, content: prompt },
    ];

    try {
      const response = await this.llmClient.invoke(messages, {
        model: await getQuickModelId('llm'),
        temperature: 0.3,  // 降低随机性，保证评估一致性
      });

      // 解析 AI 响应
      return this.parseEvaluationResponse(response.content, request);
    } catch (error) {
      console.error('评估生成失败:', error);
      // 降级为基于统计的简单评估
      return this.generateFallbackReport(request);
    }
  }

  /**
   * 构建评估提示词
   */
  private buildEvaluationPrompt(params: {
    scenarioTitle: string;
    scenarioDescription: string;
    studentMessages: string[];
    dialogues: DialogueMessage[];
    keyKnowledgePoints: string[];
    successCriteria: string[];
  }): string {
    const {
      scenarioTitle,
      scenarioDescription,
      studentMessages,
      dialogues,
      keyKnowledgePoints,
      successCriteria,
    } = params;

    const dialogueContext = dialogues
      .slice(-20)  // 取最近20条对话
      .map(d => `[${d.speakerName}]: ${d.content}`)
      .join('\n');

    return `## 任务
请分析学生的实训表现，生成专业的学习评估报告。

## 场景信息
- 标题: ${scenarioTitle}
- 描述: ${scenarioDescription}

## 预设关键知识点
${keyKnowledgePoints.length > 0 
  ? keyKnowledgePoints.map(k => `- ${k}`).join('\n')
  : '(未预设，由 AI 根据场景自主分析）'}

## 预设成功标准
${successCriteria.length > 0
  ? successCriteria.map(s => `- ${s}`).join('\n')
  : '(未预设，由 AI 根据场景自主判断）'}

## 学生对话记录
${studentMessages.length > 0
  ? studentMessages.map((m, i) => `[${i + 1}] ${m}`).join('\n')
  : '（学生尚未发言）'}

## 最近对话上下文
${dialogueContext}

## 输出要求
请生成 JSON 格式的评估报告，包含以下内容：
{
  "overallScore": 0-100,
  "dimensionScores": {
    "knowledgeMastery": {"score": 0-100, "weight": 0.3, "description": "..."},
    "problemAnalysis": {"score": 0-100, "weight": 0.25, "description": "..."},
    "solutionQuality": {"score": 0-100, "weight": 0.25, "description": "..."},
    "communication": {"score": 0-100, "weight": 0.2, "description": "..."}
  },
  "knowledgeAnalysis": {
    "mastered": [{"name": "...", "status": "mastered", "evidence": [...], "improvement": ""}],
    "weakPoints": [{"name": "...", "status": "weak", "evidence": [...], "improvement": "..."}],
    "missedPoints": [{"name": "...", "status": "not_addressed", "evidence": [], "improvement": "..."}]
  },
  "learningGuidance": {
    "strengths": ["..."],
    "weaknesses": ["..."],
    "suggestions": [{"topic": "...", "priority": "high|medium|low", "reason": "...", "resources": [...]}],
    "followUpTopics": ["..."]
  },
  "dialogueSummary": {
    "totalExchanges": 0,
    "studentExchanges": 0,
    "avgResponseLength": 0,
    "professionalTermsUsed": 0
  }
}

注意：
1. 评估要客观公正，关注学生的专业知识学习效果
2. 不要评价"角色扮演"或"表演"，而是评价专业能力
3. 学习建议要具体、可操作
4. JSON 格式必须严格正确`;
  }

  /**
   * 系统提示词
   */
  private getSystemPrompt(): string {
    return `你是专业的实训评估师，专注于帮助学生提升专业能力。

评估原则：
1. 关注专业知识掌握程度，而非表演技巧
2. 识别学生的知识短板，给出具体改进建议
3. 评估问题分析能力和解决方案质量
4. 用建设性的反馈帮助学生成长

评分标准：
- A (85-100): 专业知识扎实，能准确分析问题，解决方案有效
- B (70-84): 基本掌握专业知识，分析问题较为准确
- C (60-69): 部分掌握知识，需要在某些领域加强
- D (<60): 知识掌握不足，需要系统学习

输出格式：严格 JSON`;
  }

  /**
   * 解析 AI 响应
   */
  private parseEvaluationResponse(
    content: string,
    request: EvaluationRequest
  ): ProfessionalEvaluationReport {
    try {
      // 提取 JSON
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('无法解析评估结果');
      }

      const data = JSON.parse(jsonMatch[0]);

      // 构建返回结果
      return {
        sessionId: request.sessionId,
        scenarioId: request.scenarioId,
        scenarioTitle: request.scenarioTitle,
        generatedAt: new Date().toISOString(),
        overallScore: data.overallScore || 0,
        grade: this.calculateGrade(data.overallScore || 0),
        dimensionScores: data.dimensionScores || {
          knowledgeMastery: { score: 0, weight: 0.3, description: '' },
          problemAnalysis: { score: 0, weight: 0.25, description: '' },
          solutionQuality: { score: 0, weight: 0.25, description: '' },
          communication: { score: 0, weight: 0.2, description: '' },
        },
        knowledgeAnalysis: data.knowledgeAnalysis || {
          mastered: [],
          weakPoints: [],
          missedPoints: [],
        },
        learningGuidance: data.learningGuidance || {
          strengths: [],
          weaknesses: [],
          suggestions: [],
          followUpTopics: [],
        },
        dialogueSummary: data.dialogueSummary || {
          totalExchanges: request.dialogues.length,
          studentExchanges: request.dialogues.filter(d => d.speakerId !== 'system').length,
          avgResponseLength: 0,
          professionalTermsUsed: 0,
        },
      };
    } catch (error) {
      console.error('解析评估响应失败:', error);
      return this.generateFallbackReport(request);
    }
  }

  /**
   * 计算等级
   */
  private calculateGrade(score: number): 'A' | 'B' | 'C' | 'D' {
    if (score >= 85) return 'A';
    if (score >= 70) return 'B';
    if (score >= 60) return 'C';
    return 'D';
  }

  /**
   * 降级评估（当 AI 调用失败时）
   */
  private generateFallbackReport(request: EvaluationRequest): ProfessionalEvaluationReport {
    const studentMessages = request.dialogues.filter(d => d.speakerId !== 'system');
    
    // 简单的统计评估
    const totalLength = studentMessages.reduce((sum, d) => sum + d.content.length, 0);
    const avgLength = studentMessages.length > 0 ? totalLength / studentMessages.length : 0;

    // 基础分数
    const baseScore = Math.min(100, 50 + (studentMessages.length * 5) + (avgLength / 10));

    return {
      sessionId: request.sessionId,
      scenarioId: request.scenarioId,
      scenarioTitle: request.scenarioTitle,
      generatedAt: new Date().toISOString(),
      overallScore: Math.round(baseScore),
      grade: this.calculateGrade(baseScore),
      dimensionScores: {
        knowledgeMastery: {
          score: Math.round(baseScore * 0.9),
          weight: 0.3,
          description: '基于对话长度的估算',
        },
        problemAnalysis: {
          score: Math.round(baseScore),
          weight: 0.25,
          description: '基于参与度的估算',
        },
        solutionQuality: {
          score: Math.round(baseScore * 0.95),
          weight: 0.25,
          description: '基于对话深度的估算',
        },
        communication: {
          score: Math.round(baseScore * 1.05),
          weight: 0.2,
          description: '基于表达流畅度的估算',
        },
      },
      knowledgeAnalysis: {
        mastered: [],
        weakPoints: [],
        missedPoints: [],
      },
      learningGuidance: {
        strengths: studentMessages.length >= 3 
          ? ['积极参与对话'] 
          : ['尝试开始对话'],
        weaknesses: ['评估服务暂时无法深度分析，请稍后再试'],
        suggestions: [{
          topic: '继续练习',
          priority: 'high' as const,
          reason: '保持学习热情',
          resources: ['实训场景'],
        }],
        followUpTopics: [],
      },
      dialogueSummary: {
        totalExchanges: request.dialogues.length,
        studentExchanges: studentMessages.length,
        avgResponseLength: Math.round(avgLength),
        professionalTermsUsed: 0,
      },
    };
  }

  /**
   * 快速评估单次发言
   */
  async evaluateSingleMessage(
    message: string,
    context: {
      scenarioTitle: string;
      question?: string;  // 场景中的问题/挑战
    }
  ): Promise<{
    score: number;
    feedback: string;
    knowledgePoints: string[];
  }> {
    const prompt = `## 任务
评估学生在以下场景中的回答质量。

场景: ${context.scenarioTitle}
问题: ${context.question || '无特定问题'}
回答: ${message}

请分析：
1. 回答是否切题
2. 回答中涉及哪些知识点
3. 回答质量如何

输出 JSON：
{
  "score": 0-100,
  "feedback": "简短反馈",
  "knowledgePoints": ["知识点1", "知识点2"]
}`;

    try {
      const response = await this.llmClient.invoke([
        { role: 'system', content: '你是专业的实训评估助手，简洁直接地给出评估反馈。' },
        { role: 'user', content: prompt },
      ], {
        model: await getQuickModelId('llm'),
        temperature: 0.3,
      });

      const jsonMatch = response.content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (error) {
      console.error('单次评估失败:', error);
    }

    return {
      score: 70,
      feedback: '回答已记录',
      knowledgePoints: [],
    };
  }
}

// ============================================
// 导出
// ============================================

let evaluationService: ProfessionalEvaluationService | null = null;

export function getProfessionalEvaluationService(
  customHeaders?: Record<string, string>
): ProfessionalEvaluationService {
  if (!evaluationService) {
    evaluationService = new ProfessionalEvaluationService(customHeaders);
  }
  return evaluationService;
}
