/**
 * 挑战问题生成器 (Challenge Question Generator)
 * 
 * 类似 OpenMAIC PBL 的 Question Agent，为每个挑战自动生成引导问题
 * 帮助学生理解任务并引导对话方向
 * 
 * 核心职责：
 * 1. 基于挑战描述生成引导问题
 * 2. 根据对话上下文动态调整问题
 * 3. 在适当的时候提示学生
 */

import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { getQuickModelId } from '@/lib/server/model-config-service';
import type { SceneChallenge, SceneCharacter, DialogueMessage } from './types';

// ============================================
// 类型定义
// ============================================

export interface QuestionGeneratorConfig {
  /** 问题数量范围 */
  questionCountRange: [number, number]; // [最小, 最大]
  
  /** 问题类型 */
  questionTypes: ('clarifying' | 'probing' | 'evaluative' | 'actionable')[];
  
  /** 语言 */
  language: 'zh-CN' | 'en-US';
}

export interface GeneratedQuestion {
  id: string;
  content: string;
  type: 'clarifying' | 'probing' | 'evaluative' | 'actionable';
  hint?: string;
  priority: number; // 1-5，越小越重要
}

export interface QuestionGenerationContext {
  /** 挑战信息 */
  challenge: SceneChallenge;
  
  /** 场景角色 - 只需要基本信息 */
  characters: {
    id?: string;
    name: string;
    role: string;
    roleType?: string;
    backstory?: string;
    description?: string;
  }[];
  
  /** 对话历史 */
  dialogues: DialogueMessage[];
  
  /** 学生ID */
  studentId: string;
  
  /** 学生角色 */
  studentRole?: string;
  
  /** 当前轮次 */
  turnCount: number;
  
  /** 发言统计 */
  speakCount: {
    student: number;
    npcs: Record<string, number>;
  };
}

const DEFAULT_CONFIG: QuestionGeneratorConfig = {
  questionCountRange: [1, 3],
  questionTypes: ['clarifying', 'probing', 'evaluative', 'actionable'],
  language: 'zh-CN',
};

// ============================================
// 问题生成器类
// ============================================

export class ChallengeQuestionGenerator {
  private llmClient: LLMClient;
  private config: QuestionGeneratorConfig;

  constructor(customHeaders?: Record<string, string>, config?: Partial<QuestionGeneratorConfig>) {
    const llmConfig = new Config();
    this.llmClient = new LLMClient(llmConfig, customHeaders);
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * 为挑战生成引导问题
   */
  async generateQuestions(context: QuestionGenerationContext): Promise<GeneratedQuestion[]> {
    const { challenge, dialogues, turnCount } = context;
    
    // 检查是否需要生成新问题
    if (!this.shouldGenerateQuestions(dialogues, turnCount)) {
      return [];
    }

    // 构建提示词
    const prompt = this.buildQuestionPrompt(context);

    try {
      // 调用 LLM 生成问题
      const response = await this.llmClient.invoke([
        {
          role: 'system',
          content: this.getSystemPrompt(),
        },
        {
          role: 'user',
          content: prompt,
        },
      ], {
        model: await getQuickModelId('llm'),
        temperature: 0.7,
      });

      // 解析响应
      return this.parseQuestions(response.content, challenge.id);
    } catch (error) {
      console.error('[ChallengeQuestionGenerator] 生成问题失败:', error);
      // 回退到基于规则的问题生成
      return this.generateFallbackQuestions(context);
    }
  }

  /**
   * 根据对话上下文生成跟进问题
   */
  async generateFollowUpQuestion(
    context: QuestionGenerationContext,
    previousQuestions: GeneratedQuestion[]
  ): Promise<GeneratedQuestion | null> {
    const { dialogues } = context;
    
    // 获取最近的对话
    const recentDialogues = dialogues.slice(-5);
    if (recentDialogues.length === 0) {
      return null;
    }

    // 构建跟进提示词
    const prompt = `
## 任务
根据以下对话上下文，生成一个跟进问题来引导学生深入思考。

## 当前挑战
- 标题: ${context.challenge.title}
- 描述: ${context.challenge.description}

## 对话上下文
${recentDialogues.map(d => `[${d.speakerName}]: ${d.content}`).join('\n')}

## 已有的引导问题
${previousQuestions.map(q => `- ${q.content}`).join('\n')}

## 要求
1. 生成1个跟进问题
2. 问题应该引导学生深入思考或澄清观点
3. 不要重复已有问题
4. 格式: 直接输出问题文本，不要加序号
`;

    try {
      const response = await this.llmClient.invoke([
        {
          role: 'system',
          content: '你是一个专业的教学辅导专家，擅长通过提问引导学生思考。',
        },
        {
          role: 'user',
          content: prompt,
        },
      ], {
        model: await getQuickModelId('llm'),
        temperature: 0.6,
      });

      const content = response.content?.trim();
      if (content) {
        return {
          id: `q-followup-${Date.now()}`,
          content,
          type: 'probing',
          priority: 2,
        };
      }
    } catch (error) {
      console.error('[ChallengeQuestionGenerator] 生成跟进问题失败:', error);
    }

    return null;
  }

  /**
   * 生成开场问题（挑战开始时）
   */
  async generateOpeningQuestions(context: QuestionGenerationContext): Promise<GeneratedQuestion[]> {
    const { challenge, characters: _characters } = context;
    
    // 找到挑战负责人（如果有）
    const responsibleCharacter = context.characters.find(c => 
      c.roleType === 'client' || c.roleType === 'evaluator'
    ) || context.characters[0];

    const prompt = `
## 任务
为以下挑战生成开场引导问题，帮助学生快速理解任务。

## 挑战信息
- 标题: ${challenge.title}
- 描述: ${challenge.description}
- 成功条件: ${challenge.successConditions?.join('、') || '无明确条件'}

## 角色信息
- 负责人: ${responsibleCharacter?.name || '未指定'}
- 角色类型: ${responsibleCharacter?.roleType || 'evaluator'}
- 角色背景: ${responsibleCharacter?.backstory || '暂无'}

## 要求
生成 ${this.config.questionCountRange[0]}-${this.config.questionCountRange[1]} 个开场问题，
帮助学生理解任务背景和目标。

问题类型:
- clarifying: 澄清性问题（理解任务要求）
- probing: 探究性问题（深入了解情况）
- actionable: 行动性问题（推动下一步）

格式要求:
\`\`\`
1. [clarifying] 问题内容
2. [probing] 问题内容
3. [actionable] 问题内容
\`\`\`
`;

    try {
      const response = await this.llmClient.invoke([
        {
          role: 'system',
          content: '你是一个专业的教学辅导专家，擅长通过提问引导学生理解任务目标。',
        },
        {
          role: 'user',
          content: prompt,
        },
      ], {
        model: await getQuickModelId('llm'),
        temperature: 0.7,
      });

      return this.parseQuestions(response.content, challenge.id);
    } catch (error) {
      console.error('[ChallengeQuestionGenerator] 生成开场问题失败:', error);
      return this.generateFallbackOpeningQuestions(challenge, responsibleCharacter);
    }
  }

  /**
   * 判断是否需要生成问题
   */
  private shouldGenerateQuestions(dialogues: DialogueMessage[], turnCount: number): boolean {
    // 每3轮对话生成一次新问题
    return turnCount > 0 && turnCount % 3 === 0;
  }

  /**
   * 构建问题生成提示词
   */
  private buildQuestionPrompt(context: QuestionGenerationContext): string {
    const { challenge, dialogues, characters, speakCount } = context;
    
    const recentDialogues = dialogues.slice(-10);
    const dialogueHistory = recentDialogues.length > 0
      ? recentDialogues.map(d => `[${d.speakerName}]: ${d.content}`).join('\n')
      : '（暂无对话）';

    return `
## 任务
基于以下信息，生成 ${this.config.questionCountRange[0]}-${this.config.questionCountRange[1]} 个引导问题。

## 当前挑战
- 标题: ${challenge.title}
- 描述: ${challenge.description}
- 成功条件: ${challenge.successConditions?.join('、') || '无明确条件'}
- 失败条件: ${challenge.failureConditions?.join('、') || '无明确条件'}
- 提示: ${challenge.hints?.join('、') || '暂无提示'}

## 角色信息
${characters.map(c => `- ${c.name}（${c.roleType}）: ${c.backstory || c.description || '暂无背景'}`).join('\n')}

## 对话历史
${dialogueHistory}

## 发言统计
- 学生发言: ${speakCount.student} 次
- NPC发言: ${Object.values(speakCount.npcs).reduce((a, b) => a + b, 0)} 次

## 要求
1. 生成的问题应该帮助学生理解任务要求或推进对话
2. 问题类型包括: clarifying（澄清）、probing（探究）、evaluative（评估）、actionable（行动）
3. 根据对话上下文动态调整问题方向
4. 如果学生发言较少，生成引导性问题
5. 如果对话偏离主题，生成纠偏性问题

## 输出格式
\`\`\`
1. [类型] 问题内容 (优先级: 1-5)
2. [类型] 问题内容 (优先级: 1-5)
3. [类型] 问题内容 (优先级: 1-5)
\`\`\`
`;
  }

  /**
   * 获取系统提示词
   */
  private getSystemPrompt(): string {
    if (this.config.language === 'zh-CN') {
      return `你是一个专业的教学辅导专家，擅长通过提问引导学生思考和学习。

你的职责：
1. 生成具体、可操作的问题
2. 帮助学生理解任务要求
3. 引导深入思考和讨论
4. 鼓励学生表达观点

问题类型说明：
- clarifying（澄清性）: 帮助学生理解模糊或有歧义的内容
- probing（探究性）: 引导学生深入分析和思考
- evaluative（评估性）: 帮助学生评估方案或决策
- actionable（行动性）: 推动学生采取下一步行动

注意：
- 问题要具体明确，不要过于抽象
- 根据对话上下文调整问题方向
- 优先生成高优先级问题`;
    }
    
    return `You are a professional teaching assistant specializing in guiding students through questions.

Your responsibilities:
1. Generate specific, actionable questions
2. Help students understand task requirements
3. Guide deep thinking and discussion
4. Encourage students to express opinions

Question types:
- clarifying: Help understand ambiguous content
- probing: Guide deeper analysis and thinking
- evaluative: Help evaluate plans or decisions
- actionable: Drive students to take next steps`;
  }

  /**
   * 解析问题列表
   */
  private parseQuestions(content: string, challengeId: string): GeneratedQuestion[] {
    const questions: GeneratedQuestion[] = [];
    const lines = content.split('\n').filter(line => line.trim());
    
    for (const line of lines) {
      // 匹配格式: 1. [type] content (priority: n)
      const match = line.match(/^\d+\.\s*\[(\w+)\]\s*(.+?)(?:\s*\(优先级[:：]?\s*(\d+)\))?$/);
      if (match) {
        questions.push({
          id: `q-${challengeId}-${questions.length + 1}`,
          content: match[2].trim(),
          type: match[1] as GeneratedQuestion['type'],
          priority: match[3] ? parseInt(match[3]) : 3,
        });
      }
    }
    
    return questions.slice(0, this.config.questionCountRange[1]);
  }

  /**
   * 回退问题生成（基于规则）
   */
  private generateFallbackQuestions(context: QuestionGenerationContext): GeneratedQuestion[] {
    const { challenge } = context;
    
    // 基于挑战描述生成基本问题
    const questions: GeneratedQuestion[] = [];
    
    // 添加一个通用探索问题
    if (challenge.description) {
      questions.push({
        id: `q-fallback-${Date.now()}-1`,
        content: `关于"${challenge.title}"，你有什么想法？`,
        type: 'probing',
        priority: 2,
      });
    }
    
    // 如果有成功条件，添加一个澄清问题
    if (challenge.successConditions && challenge.successConditions.length > 0) {
      questions.push({
        id: `q-fallback-${Date.now()}-2`,
        content: `请详细说明你打算如何达到这些目标：${challenge.successConditions[0]}`,
        type: 'clarifying',
        priority: 1,
      });
    }
    
    return questions;
  }

  /**
   * 生成回退开场问题
   */
  private generateFallbackOpeningQuestions(
    challenge: SceneChallenge,
    _character?: {
      name?: string;
      roleType?: string;
      backstory?: string;
    }
  ): GeneratedQuestion[] {
    const questions: GeneratedQuestion[] = [];
    
    // 基于挑战生成开场问题
    if (challenge.description) {
      questions.push({
        id: `q-opening-${challenge.id}-1`,
        content: `请介绍一下你对"${challenge.title}"的理解？`,
        type: 'clarifying',
        priority: 1,
      });
    }
    
    if (challenge.successConditions && challenge.successConditions.length > 0) {
      questions.push({
        id: `q-opening-${challenge.id}-2`,
        content: `你打算如何实现这些目标：${challenge.successConditions.slice(0, 2).join('和')}`,
        type: 'actionable',
        priority: 1,
      });
    }
    
    return questions;
  }
}

// ============================================
// 便捷函数
// ============================================

/**
 * 创建问题生成器
 */
export function createChallengeQuestionGenerator(
  customHeaders?: Record<string, string>,
  config?: Partial<QuestionGeneratorConfig>
): ChallengeQuestionGenerator {
  return new ChallengeQuestionGenerator(customHeaders, config);
}
