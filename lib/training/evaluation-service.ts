/**
 * 实训评估报告服务
 * 
 * 根据学生的对话、回答和任务完成情况生成评估报告
 */

import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getQuickModelId } from '@/lib/server/model-config-service';
import {
  TrainingScenario,
  TrainingSession,
  EvaluationReport,
  StudentAnswer,
  DialogueMessage,
} from './types';

/**
 * 评估报告服务
 */
export class EvaluationService {
  private llmClient: LLMClient;

  constructor(customHeaders?: Record<string, string>) {
    const config = new Config();
    this.llmClient = new LLMClient(config, customHeaders);
  }

  /**
   * 生成评估报告
   */
  async generateEvaluationReport(
    scenario: TrainingScenario,
    session: Partial<TrainingSession>
  ): Promise<EvaluationReport> {
    const prompt = this.buildEvaluationPrompt(scenario, session);

    const messages = [
      { role: 'system' as const, content: prompt },
      { role: 'user' as const, content: '请生成评估报告' },
    ];

    const response = await this.llmClient.invoke(messages, {
      model: await getQuickModelId('llm'),
      temperature: 0.7,
    });

    return this.parseEvaluationResponse(response.content, scenario);
  }

  /**
   * 构建评估提示词
   */
  private buildEvaluationPrompt(
    scenario: TrainingScenario,
    session: Partial<TrainingSession>
  ): string {
    const dialogues = session.dialogues || [];
    const answers = session.answers || [];
    const tasks = scenario.tasks;

    // 提取学生发言
    const studentDialogues = dialogues
      .filter(d => d.speakerId === 'student')
      .map(d => d.content);

    // 提取学生回答
    const answerSummary = answers.map(a => ({
      task: tasks.find(t => t.id === a.taskId)?.title,
      answer: a.answer,
      score: a.score,
      feedback: a.feedback,
    }));

    // 评分维度
    const scoringDimensions = tasks.flatMap(t => t.scoringDimensions);

    return `你是一位专业的实训评估师。请根据学生的表现生成一份评估报告。

## 实训场景
${scenario.title}
${scenario.description}

## 评分维度
${scoringDimensions.map(d => `- ${d.name}: ${d.description} (满分${d.maxScore}分，权重${d.weight})`).join('\n')}

## 学生对话记录
${studentDialogues.length > 0 ? studentDialogues.join('\n') : '(无发言记录)'}

## 学生回答
${JSON.stringify(answerSummary, null, 2)}

## 输出格式（严格遵循 JSON 格式）
{
  "totalScore": 85,
  "dimensionScores": {
    "问题识别": 28,
    "分析深度": 25,
    "改进建议": 32
  },
  "strengths": [
    "优势1：...",
    "优势2：..."
  ],
  "improvements": [
    "待改进1：...",
    "待改进2：..."
  ],
  "suggestions": [
    "建议1：...",
    "建议2：..."
  ]
}

## 评估原则
1. 评分要客观公正，依据评分维度
2. 优势要具体，引用学生的实际表现
3. 待改进要具有建设性
4. 建议要可操作、可执行

请直接输出 JSON，不要添加任何解释。`;
  }

  /**
   * 解析评估响应
   */
  private parseEvaluationResponse(
    content: string,
    scenario: TrainingScenario
  ): EvaluationReport {
    try {
      // 提取 JSON
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('无法解析评估响应');
      }

      const data = JSON.parse(jsonMatch[0]);

      return {
        totalScore: data.totalScore || 0,
        dimensionScores: data.dimensionScores || {},
        strengths: data.strengths || [],
        improvements: data.improvements || [],
        suggestions: data.suggestions || [],
        generatedAt: new Date().toISOString(),
      };
    } catch (error) {
      console.error('解析评估响应失败:', error);
      
      // 返回默认报告
      return {
        totalScore: 0,
        dimensionScores: {},
        strengths: ['完成了实训任务'],
        improvements: ['继续提升专业技能'],
        suggestions: ['多参与实践练习'],
        generatedAt: new Date().toISOString(),
      };
    }
  }

  /**
   * 计算单个任务的得分
   */
  calculateTaskScore(
    task: TrainingScenario['tasks'][0],
    answer: StudentAnswer
  ): number {
    if (!task.scoringDimensions || task.scoringDimensions.length === 0) {
      return 0;
    }

    // 简单的评分逻辑（可以扩展为更复杂的评估）
    let totalScore = 0;
    for (const dimension of task.scoringDimensions) {
      // 基于回答长度和质量的基础评分
      const answerLength = typeof answer.answer === 'string' 
        ? answer.answer.length 
        : 0;
      
      // 基础分：回答长度
      let dimensionScore = Math.min(answerLength / 10, dimension.maxScore * 0.5);
      
      // 如果有反馈，根据反馈调整
      if (answer.feedback) {
        if (answer.feedback.includes('很好') || answer.feedback.includes('正确')) {
          dimensionScore = dimension.maxScore;
        } else if (answer.feedback.includes('需要改进')) {
          dimensionScore = dimension.maxScore * 0.6;
        }
      }
      
      totalScore += dimensionScore * dimension.weight;
    }

    return Math.round(totalScore);
  }
}

/**
 * 创建评估服务实例
 */
export function createEvaluationService(customHeaders?: Record<string, string>): EvaluationService {
  return new EvaluationService(customHeaders);
}
