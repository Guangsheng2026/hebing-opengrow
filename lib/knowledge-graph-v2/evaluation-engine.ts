/**
 * 知识图谱引擎 V2 - 评价引擎
 * 
 * 将学生行为映射到评价维度，生成多维度评价报告
 */

import type {
  KnowledgeEntity,
  ToolDefinition,
  SkillDefinition,
  EvaluationDimension,
  BehaviorEvaluationMapping,
  StudentEvaluationContext,
  EvaluationResult,
} from './types';
import {
  EvaluationService,
  KnowledgeService,
  ToolService,
  SkillService,
} from './knowledge-graph-service';

// ============================================================
// 行为分析器
// ============================================================

/**
 * 行为分析器 - 从原始行为中提取评价证据
 */
export class BehaviorAnalyzer {
  private evaluationService: EvaluationService;
  private behaviorMappings: BehaviorEvaluationMapping[] = [];

  constructor() {
    this.evaluationService = new EvaluationService();
  }

  /**
   * 初始化行为映射规则
   */
  async initialize(): Promise<void> {
    this.behaviorMappings = await this.evaluationService.getBehaviorMappings();
  }

  /**
   * 分析对话行为
   */
  analyzeDialogue(content: string, metadata?: Record<string, unknown>): Array<{
    dimensionId: string;
    evidence: string;
    scoreImpact: number;
  }> {
    const results: Array<{
      dimensionId: string;
      evidence: string;
      scoreImpact: number;
    }> = [];

    for (const mapping of this.behaviorMappings.filter(m => m.behaviorType === 'dialogue')) {
      if (this.matchPattern(content, mapping.behaviorPattern)) {
        // 检查触发条件
        if (mapping.triggerConditions && mapping.triggerConditions.length > 0) {
          const conditionsMet = mapping.triggerConditions.every(condition => 
            this.checkCondition(content, condition, metadata)
          );
          if (!conditionsMet) continue;
        }

        results.push({
          dimensionId: mapping.dimensionId,
          evidence: content,
          scoreImpact: mapping.scoreImpact,
        });
      }
    }

    return results;
  }

  /**
   * 分析工具使用行为
   */
  analyzeToolUsage(
    toolId: string,
    operation: string,
    success: boolean,
    metadata?: Record<string, unknown>
  ): Array<{
    dimensionId: string;
    evidence: string;
    scoreImpact: number;
  }> {
    const results: Array<{
      dimensionId: string;
      evidence: string;
      scoreImpact: number;
    }> = [];

    // 构建行为描述
    const behaviorDesc = success
      ? `正确使用工具 ${toolId} 完成 ${operation}`
      : `使用工具 ${toolId} 尝试 ${operation} 失败`;

    for (const mapping of this.behaviorMappings.filter(m => m.behaviorType === 'tool_usage')) {
      if (this.matchPattern(behaviorDesc, mapping.behaviorPattern)) {
        results.push({
          dimensionId: mapping.dimensionId,
          evidence: behaviorDesc,
          scoreImpact: success ? Math.abs(mapping.scoreImpact) : -Math.abs(mapping.scoreImpact),
        });
      }
    }

    return results;
  }

  /**
   * 分析选择决策行为
   */
  analyzeChoice(
    choiceContent: string,
    isCorrect: boolean,
    metadata?: Record<string, unknown>
  ): Array<{
    dimensionId: string;
    evidence: string;
    scoreImpact: number;
  }> {
    const results: Array<{
      dimensionId: string;
      evidence: string;
      scoreImpact: number;
    }> = [];

    for (const mapping of this.behaviorMappings.filter(m => m.behaviorType === 'choice')) {
      if (this.matchPattern(choiceContent, mapping.behaviorPattern)) {
        results.push({
          dimensionId: mapping.dimensionId,
          evidence: choiceContent,
          scoreImpact: isCorrect ? Math.abs(mapping.scoreImpact) : -Math.abs(mapping.scoreImpact),
        });
      }
    }

    return results;
  }

  /**
   * 分析任务完成行为
   */
  analyzeTaskCompletion(
    taskId: string,
    completed: boolean,
    timeSpent: number,
    metadata?: Record<string, unknown>
  ): Array<{
    dimensionId: string;
    evidence: string;
    scoreImpact: number;
  }> {
    const results: Array<{
      dimensionId: string;
      evidence: string;
      scoreImpact: number;
    }> = [];

    const behaviorDesc = completed
      ? `完成任务 ${taskId}`
      : `任务 ${taskId} 未完成`;

    for (const mapping of this.behaviorMappings.filter(m => m.behaviorType === 'task_completion')) {
      if (this.matchPattern(behaviorDesc, mapping.behaviorPattern)) {
        results.push({
          dimensionId: mapping.dimensionId,
          evidence: behaviorDesc,
          scoreImpact: completed ? Math.abs(mapping.scoreImpact) : -Math.abs(mapping.scoreImpact),
        });
      }
    }

    // 时间因素
    if (metadata?.estimatedTime) {
      const estimatedTime = metadata.estimatedTime as number;
      const efficiency = estimatedTime / timeSpent;
      
      if (efficiency > 1.2) {
        // 超时
        results.push({
          dimensionId: 'dim-problem-analysis',
          evidence: `任务耗时 ${timeSpent} 分钟，超出预期 ${estimatedTime} 分钟`,
          scoreImpact: -2,
        });
      } else if (efficiency < 0.7) {
        // 提前完成
        results.push({
          dimensionId: 'dim-problem-analysis',
          evidence: `任务耗时 ${timeSpent} 分钟，远低于预期 ${estimatedTime} 分钟`,
          scoreImpact: 2,
        });
      }
    }

    return results;
  }

  // ========== 辅助方法 ==========

  private matchPattern(content: string, pattern: string): boolean {
    // 支持关键词匹配和简单正则
    if (pattern.startsWith('/') && pattern.endsWith('/')) {
      // 正则模式
      const regex = new RegExp(pattern.slice(1, -1), 'i');
      return regex.test(content);
    } else {
      // 关键词模式
      const keywords = pattern.split(',').map(k => k.trim().toLowerCase());
      const lowerContent = content.toLowerCase();
      return keywords.some(keyword => lowerContent.includes(keyword));
    }
  }

  private checkCondition(
    content: string,
    condition: string,
    metadata?: Record<string, unknown>
  ): boolean {
    // 简单条件检查
    if (condition.startsWith('metadata.')) {
      const key = condition.substring('metadata.'.length);
      return metadata?.[key] !== undefined;
    }
    return this.matchPattern(content, condition);
  }
}

// ============================================================
// 评价引擎
// ============================================================

/**
 * 评价引擎 - 综合分析学生表现
 */
export class EvaluationEngine {
  private evaluationService: EvaluationService;
  private knowledgeService: KnowledgeService;
  private toolService: ToolService;
  private skillService: SkillService;
  private behaviorAnalyzer: BehaviorAnalyzer;

  constructor() {
    this.evaluationService = new EvaluationService();
    this.knowledgeService = new KnowledgeService();
    this.toolService = new ToolService();
    this.skillService = new SkillService();
    this.behaviorAnalyzer = new BehaviorAnalyzer();
  }

  /**
   * 执行评价
   */
  async evaluate(context: StudentEvaluationContext): Promise<EvaluationResult> {
    await this.behaviorAnalyzer.initialize();

    // 获取评价维度
    const dimensions = context.evaluationDimensions;

    // 初始化维度得分
    const dimensionScoresMap = new Map<string, {
      dimension: EvaluationDimension;
      score: number;
      evidence: Array<{ behavior: string; scoreImpact: number; timestamp: Date }>;
    }>();

    for (const dim of dimensions) {
      dimensionScoresMap.set(dim.id, {
        dimension: dim,
        score: 0,
        evidence: [],
      });
    }

    // 分析每个行为
    for (const behavior of context.behaviors) {
      let analysisResults: Array<{
        dimensionId: string;
        evidence: string;
        scoreImpact: number;
      }> = [];

      switch (behavior.type) {
        case 'dialogue':
          analysisResults = this.behaviorAnalyzer.analyzeDialogue(
            behavior.content,
            behavior.metadata
          );
          break;
        case 'tool_usage':
          analysisResults = this.behaviorAnalyzer.analyzeToolUsage(
            behavior.metadata?.toolId as string || '',
            behavior.metadata?.operation as string || '',
            behavior.metadata?.success as boolean || false,
            behavior.metadata
          );
          break;
        case 'choice':
          analysisResults = this.behaviorAnalyzer.analyzeChoice(
            behavior.content,
            behavior.metadata?.isCorrect as boolean || false,
            behavior.metadata
          );
          break;
        case 'task_completion':
          analysisResults = this.behaviorAnalyzer.analyzeTaskCompletion(
            behavior.metadata?.taskId as string || '',
            behavior.metadata?.completed as boolean || false,
            behavior.metadata?.timeSpent as number || 0,
            behavior.metadata
          );
          break;
      }

      // 累加到对应维度
      for (const result of analysisResults) {
        const dimScore = dimensionScoresMap.get(result.dimensionId);
        if (dimScore) {
          dimScore.score += result.scoreImpact;
          dimScore.evidence.push({
            behavior: result.evidence,
            scoreImpact: result.scoreImpact,
            timestamp: behavior.timestamp,
          });
        }
      }
    }

    // 计算最终得分
    const dimensionScores = Array.from(dimensionScoresMap.values()).map(dimScore => {
      const maxScore = dimScore.dimension.scoringCriteria.reduce(
        (max, c) => Math.max(max, c.score),
        0
      );
      const normalizedScore = Math.max(0, Math.min(maxScore, dimScore.score));

      return {
        dimensionId: dimScore.dimension.id,
        dimensionName: dimScore.dimension.name,
        score: normalizedScore,
        maxScore,
        weight: dimScore.dimension.weight,
        evidence: dimScore.evidence,
      };
    });

    // 计算加权总分
    const totalWeight = dimensionScores.reduce((sum, d) => sum + d.weight, 0);
    const totalScore = dimensionScores.reduce(
      (sum, d) => sum + (d.score / d.maxScore) * (d.weight / totalWeight) * 100,
      0
    );

    // 生成优势和改进建议
    const { strengths, improvements } = await this.generateStrengthsAndImprovements(
      dimensionScores,
      context
    );

    const result: EvaluationResult = {
      studentId: context.studentId,
      scenarioId: context.scenarioId,
      dimensionScores,
      totalScore,
      maxTotalScore: 100,
      strengths,
      improvements,
      recommendations: improvements.map(i => `建议加强${i.area}的学习和练习`),
      evaluatedAt: new Date(),
    };

    // 保存评价结果
    await this.saveEvaluationResult(result);

    return result;
  }

  /**
   * 生成优势和改进建议
   */
  private async generateStrengthsAndImprovements(
    dimensionScores: Array<{
      dimensionId: string;
      dimensionName: string;
      score: number;
      maxScore: number;
      weight: number;
      evidence: Array<{ behavior: string; scoreImpact: number; timestamp: Date }>;
    }>,
    context: StudentEvaluationContext
  ): Promise<{
    strengths: string[];
    improvements: Array<{
      area: string;
      currentLevel: string;
      suggestion: string;
      relatedKnowledge?: string[];
      relatedSkills?: string[];
    }>;
  }> {
    const strengths: string[] = [];
    const improvements: Array<{
      area: string;
      currentLevel: string;
      suggestion: string;
      relatedKnowledge?: string[];
      relatedSkills?: string[];
    }> = [];

    for (const dimScore of dimensionScores) {
      const percentage = (dimScore.score / dimScore.maxScore) * 100;
      const dim = context.evaluationDimensions.find(d => d.id === dimScore.dimensionId);

      if (percentage >= 80) {
        strengths.push(`${dimScore.dimensionName}表现优秀(${Math.round(percentage)}%)`);
      } else if (percentage >= 60) {
        strengths.push(`${dimScore.dimensionName}表现良好(${Math.round(percentage)}%)`);
      } else {
        improvements.push({
          area: dimScore.dimensionName,
          currentLevel: `${Math.round(percentage)}%`,
          suggestion: this.generateImprovementSuggestion(dimScore.dimensionName, percentage),
          relatedKnowledge: dim?.relatedKnowledge,
          relatedSkills: dim?.relatedSkills,
        });
      }
    }

    return { strengths, improvements };
  }

  /**
   * 生成改进建议
   */
  private generateImprovementSuggestion(dimensionName: string, percentage: number): string {
    if (percentage < 40) {
      return `需要重点加强${dimensionName}的学习和实践`;
    } else if (percentage < 60) {
      return `建议多练习${dimensionName}相关场景`;
    } else {
      return `${dimensionName}有提升空间`;
    }
  }

  /**
   * 保存评价结果
   */
  private async saveEvaluationResult(result: EvaluationResult): Promise<void> {
    await this.evaluationService['supabase']
      .from('evaluation_results')
      .insert({
        student_id: result.studentId,
        scenario_id: result.scenarioId,
        dimension_scores: result.dimensionScores,
        total_score: result.totalScore,
        strengths: result.strengths,
        improvements: result.improvements,
        recommendations: result.recommendations,
      });
  }

  /**
   * 生成评价报告（Markdown 格式）
   */
  generateReport(result: EvaluationResult): string {
    const lines: string[] = [
      `# 实训评价报告`,
      ``,
      `**学生ID**: ${result.studentId}`,
      `**场景ID**: ${result.scenarioId}`,
      `**评价时间**: ${result.evaluatedAt.toLocaleString('zh-CN')}`,
      ``,
      `## 总体得分`,
      ``,
      `**${result.totalScore.toFixed(1)} / ${result.maxTotalScore}**`,
      ``,
      `## 各维度得分`,
      ``,
    ];

    for (const dimScore of result.dimensionScores) {
      const percentage = (dimScore.score / dimScore.maxScore) * 100;
      const bar = this.generateProgressBar(percentage);
      
      lines.push(`### ${dimScore.dimensionName} (${dimScore.weight}%)`);
      lines.push(``);
      lines.push(`${bar} ${percentage.toFixed(1)}%`);
      lines.push(``);

      if (dimScore.evidence.length > 0) {
        lines.push(`**关键证据**:`);
        lines.push(``);
        for (const e of dimScore.evidence.slice(0, 3)) {
          const icon = e.scoreImpact > 0 ? '✅' : '⚠️';
          lines.push(`- ${icon} ${e.behavior} (${e.scoreImpact > 0 ? '+' : ''}${e.scoreImpact})`);
        }
        lines.push(``);
      }
    }

    if (result.strengths.length > 0) {
      lines.push(`## 优势`);
      lines.push(``);
      for (const s of result.strengths) {
        lines.push(`- ✅ ${s}`);
      }
      lines.push(``);
    }

    if (result.improvements.length > 0) {
      lines.push(`## 待改进`);
      lines.push(``);
      for (const i of result.improvements) {
        lines.push(`- ⚠️ **${i.area}** (${i.currentLevel}): ${i.suggestion}`);
      }
      lines.push(``);
    }

    if (result.recommendations.length > 0) {
      lines.push(`## 建议`);
      lines.push(``);
      for (const r of result.recommendations) {
        lines.push(`- 💡 ${r}`);
      }
      lines.push(``);
    }

    return lines.join('\n');
  }

  /**
   * 生成进度条
   */
  private generateProgressBar(percentage: number, width: number = 20): string {
    const filled = Math.round((percentage / 100) * width);
    const empty = width - filled;
    return `[${'█'.repeat(filled)}${'░'.repeat(empty)}]`;
  }
}

// ============================================================
// 预置行为映射规则
// ============================================================

export const DEFAULT_BEHAVIOR_MAPPINGS: Array<Omit<BehaviorEvaluationMapping, 'id' | 'createdAt'>> = [
  // ========== 专业知识运用 ==========
  {
    behaviorType: 'dialogue',
    behaviorPattern: '异步,promise,async,await',
    dimensionId: 'dim-professional-knowledge',
    scoreImpact: 3,
    evidenceDescription: '正确使用异步编程相关术语',
  },
  {
    behaviorType: 'dialogue',
    behaviorPattern: 'bug,错误,异常,问题',
    dimensionId: 'dim-professional-knowledge',
    scoreImpact: 2,
    evidenceDescription: '能识别和描述问题',
  },
  {
    behaviorType: 'dialogue',
    behaviorPattern: '不懂,不知道,不清楚',
    dimensionId: 'dim-professional-knowledge',
    scoreImpact: -2,
    evidenceDescription: '知识掌握不足',
  },

  // ========== 问题分析能力 ==========
  {
    behaviorType: 'dialogue',
    behaviorPattern: '因为,所以,导致,原因',
    dimensionId: 'dim-problem-analysis',
    scoreImpact: 3,
    evidenceDescription: '有逻辑推理过程',
  },
  {
    behaviorType: 'dialogue',
    behaviorPattern: '可能,也许,或者',
    dimensionId: 'dim-problem-analysis',
    scoreImpact: 2,
    evidenceDescription: '考虑多种可能性',
  },
  {
    behaviorType: 'choice',
    behaviorPattern: '选择,决定,方案',
    dimensionId: 'dim-problem-analysis',
    scoreImpact: 2,
    evidenceDescription: '做出决策',
  },

  // ========== 职业素养 ==========
  {
    behaviorType: 'dialogue',
    behaviorPattern: '请,谢谢,麻烦,劳驾',
    dimensionId: 'dim-professionalism',
    scoreImpact: 2,
    evidenceDescription: '沟通礼貌',
  },
  {
    behaviorType: 'dialogue',
    behaviorPattern: '好的,收到,明白,了解',
    dimensionId: 'dim-professionalism',
    scoreImpact: 1,
    evidenceDescription: '积极反馈',
  },
  {
    behaviorType: 'dialogue',
    behaviorPattern: '不,不行,拒绝',
    dimensionId: 'dim-professionalism',
    scoreImpact: -2,
    evidenceDescription: '沟通态度消极',
  },

  // ========== 工具使用能力 ==========
  {
    behaviorType: 'tool_usage',
    behaviorPattern: '编辑器,代码,修改',
    dimensionId: 'dim-tool-usage',
    scoreImpact: 2,
    evidenceDescription: '正确使用代码编辑器',
  },
  {
    behaviorType: 'tool_usage',
    behaviorPattern: '文档,查看,搜索',
    dimensionId: 'dim-tool-usage',
    scoreImpact: 2,
    evidenceDescription: '正确使用文档工具',
  },

  // ========== 团队协作 ==========
  {
    behaviorType: 'dialogue',
    behaviorPattern: '@,提到,告诉,通知',
    dimensionId: 'dim-teamwork',
    scoreImpact: 3,
    evidenceDescription: '主动与其他角色沟通',
  },
  {
    behaviorType: 'dialogue',
    behaviorPattern: '分享,同步,告知',
    dimensionId: 'dim-teamwork',
    scoreImpact: 2,
    evidenceDescription: '信息共享',
  },
  {
    behaviorType: 'dialogue',
    behaviorPattern: '帮忙,协助,支持',
    dimensionId: 'dim-teamwork',
    scoreImpact: 2,
    evidenceDescription: '主动提供帮助',
  },
];

// ============================================================
// 初始化默认行为映射
// ============================================================

export async function initializeDefaultBehaviorMappings(): Promise<void> {
  const evaluationService = new EvaluationService();
  
  for (const mapping of DEFAULT_BEHAVIOR_MAPPINGS) {
    try {
      await evaluationService.createBehaviorMapping(mapping);
    } catch (e) {
      // 可能已存在，忽略错误
      console.log(`[initializeDefaultBehaviorMappings] 映射规则可能已存在: ${mapping.behaviorPattern}`);
    }
  }
}

// ============================================================
// 导出
// ============================================================

export const evaluationEngine = new EvaluationEngine();
export const behaviorAnalyzer = new BehaviorAnalyzer();
