/**
 * RGC 角色转换服务
 * 
 * 将 CharacterDefinition（世界书定义）转换为完整的 TrainingCharacter（实训角色）
 * 
 * 设计原则：
 * 1. 智能推断缺失字段（性别、年龄、角色类型等）
 * 2. 保留原有数据，补充必要字段
 * 3. 与 RGC 框架无缝集成
 */

import { createLogger } from '@/lib/logger';
import type { TrainingCharacter, CharacterRole, CharacterPortrait, VoiceConfig, CharacterCapabilityBoundary } from './types';
import type { CharacterDefinition, Worldbook } from './worldbook-generator';

const log = createLogger('CharacterTransformer');

/**
 * 角色转换配置
 */
export interface CharacterTransformConfig {
  /** 默认位置 x (0-100) */
  defaultX?: number;
  /** 默认位置 y (0-100) */
  defaultY?: number;
  /** 默认层级 */
  defaultZIndex?: number;
  /** 默认语音提供商 */
  defaultVoiceProvider?: 'coze' | 'browser' | 'openai';
  /** 默认语音 ID */
  defaultVoiceId?: string;
}

/**
 * 根据角色名推断性别
 * 
 * 注意：这是启发式推断，可能不准确，需要在生成时由 AI 提供准确值
 */
function inferGender(characterName: string): 'male' | 'female' {
  // 如果名字以特定词结尾，推断性别
  if (/[妈姐妹姨婆奶姑]/u.test(characterName)) return 'female';
  if (/[爸妈叔伯舅爷哥弟]/u.test(characterName)) return 'male';
  
  // 检查常见的女性角色
  const femaleRoles = ['客户', '患者', '护士', '前台', '接待', '秘书', '助理'];
  for (const role of femaleRoles) {
    if (characterName.includes(role)) {
      return 'female';
    }
  }
  
  // 检查常见的男性角色
  const maleRoles = ['经理', '总监', '老板', '工程师', '技术', '专家', '主任', '部长', '处长', '校长', '院长'];
  for (const role of maleRoles) {
    if (characterName.includes(role)) {
      return 'male';
    }
  }
  
  // 默认返回男性（训练数据中男性角色较多）
  return 'male';
}

/**
 * 根据角色名推断年龄
 */
function inferAge(characterName: string): number {
  // 年轻角色
  if (/实习|新人|初级|助理/.test(characterName)) return 25;
  if (/小/.test(characterName)) return 28;
  
  // 资深角色
  if (/高级|资深|专家|总监|经理/.test(characterName)) return 40;
  if (/主任|院长|校长|部长/.test(characterName)) return 45;
  if (/教授|高级工程师|总工程师/.test(characterName)) return 50;
  
  // 默认中年
  return 35;
}

/**
 * 根据角色名推断 CharacterRole
 */
function inferCharacterRole(characterName: string, roleType: 'student' | 'npc'): CharacterRole {
  if (roleType === 'student') {
    return 'evaluator'; // 学生扮演评价者
  }
  
  // NPC 角色类型推断
  if (/面试|评审|评委|考官/.test(characterName)) return 'evaluator';
  if (/导师|教练|老师|师父/.test(characterName)) return 'mentor';
  if (/专家|顾问|工程师|设计师|分析师/.test(characterName)) return 'expert';
  if (/客户|患者|甲方|合作伙伴/.test(characterName)) return 'stakeholder';
  if (/同事|队友|助手|助理|秘书/.test(characterName)) return 'collaborator';
  
  // 默认协作角色
  return 'collaborator';
}

/**
 * 获取角色类型的中文标签
 */
function getRoleLabel(role: CharacterRole): string {
  const labels: Record<CharacterRole, string> = {
    evaluator: '评审专家',
    collaborator: '协作者',
    stakeholder: '利益相关方',
    expert: '领域专家',
    mentor: '导师',
    opponent: '对手',
  };
  return labels[role] || role;
}

/**
 * 根据角色推断初始情绪
 */
function inferInitialEmotion(characterName: string, stance: string): string {
  if (/面试|评审/.test(characterName)) return 'serious';
  if (/客户|患者|顾客/.test(characterName)) return 'neutral';
  if (/投诉|问题|麻烦/.test(characterName)) return 'demanding';
  if (/合作|伙伴|同事/.test(characterName)) return 'friendly';
  if (/对手|竞争/.test(characterName)) return 'skeptical';
  
  return 'neutral';
}

/**
 * 根据角色推断人性缺陷（可选）
 */
function inferHumanFlaw(characterName: string): string | undefined {
  // 某些角色可能有人性缺陷
  if (/客户|难缠/.test(characterName)) return '挑剔';
  if (/保守|固执/.test(characterName)) return '固执';
  if (/新人|初级/.test(characterName)) return '经验不足';
  
  return undefined;
}

/**
 * 根据 CharacterDefinition 生成能力边界
 */
function inferCapabilityBoundary(character: CharacterDefinition): CharacterCapabilityBoundary | undefined {
  const { knowledgeBoundary, roleType } = character;
  
  // 只有 NPC 需要能力边界
  if (roleType !== 'npc') return undefined;
  
  return {
    // 专长领域
    expertiseAreas: knowledgeBoundary.expertise || knowledgeBoundary.knownFacts,
    // 可提出的请求（由 NPC 主动发起）
    canRequest: [],
    // 能给予的帮助
    canProvide: [
      '专业指导',
      '反馈意见',
      '分享资源',
    ],
  };
}

/**
 * 根据角色名和对话风格生成系统提示词
 */
function buildSystemPrompt(character: CharacterDefinition, worldbook?: Worldbook): string {
  const { characterName, description, dialogueStyle, goal, knowledgeBoundary } = character;
  
  let prompt = `你是 ${characterName}。\n\n`;
  prompt += `【角色描述】\n${description}\n\n`;
  
  // 添加对话风格
  if (dialogueStyle) {
    prompt += `【对话风格】\n${dialogueStyle}\n\n`;
  }
  
  // 添加目标
  if (goal) {
    prompt += `【核心目标】\n${goal}\n\n`;
  }
  
  // 添加知识边界
  if (knowledgeBoundary.knownFacts.length > 0) {
    prompt += `【你的专长】\n${knowledgeBoundary.knownFacts.join('、')}\n\n`;
  }
  if (knowledgeBoundary.unknownFacts.length > 0) {
    prompt += `【你不知道的】\n${knowledgeBoundary.unknownFacts.join('、')}\n\n`;
  }
  
  // 添加世界书背景（如果有）
  if (worldbook?.sceneFacts) {
    prompt += `【场景背景】\n${worldbook.sceneFacts.background}\n`;
    prompt += `时间：${worldbook.sceneFacts.time}\n`;
    prompt += `地点：${worldbook.sceneFacts.location}\n\n`;
  }
  
  // 添加交互规则
  if (worldbook?.interactionRules) {
    prompt += `【交互规则】\n`;
    worldbook.interactionRules.basicRules.forEach(rule => {
      prompt += `- ${rule}\n`;
    });
    prompt += `\n`;
  }
  
  // 添加禁止内容
  if (worldbook?.interactionRules?.forbiddenContent?.length) {
    prompt += `【禁止内容】\n`;
    worldbook.interactionRules.forbiddenContent.forEach(item => {
      prompt += `- 禁止讨论${item}\n`;
    });
  }
  
  return prompt;
}

/**
 * 转换单个角色
 */
export function transformCharacter(
  character: CharacterDefinition,
  worldbook?: Worldbook,
  config?: CharacterTransformConfig
): TrainingCharacter {
  const {
    defaultX = 50,
    defaultY = 60,
    defaultZIndex = 1,
    defaultVoiceProvider = 'coze',
    defaultVoiceId = 'BV701_VIP',
  } = config || {};
  
  // 智能推断缺失字段（作为 AI 生成值的回退）
  const inferredGender = inferGender(character.characterName);
  const inferredAge = inferAge(character.characterName);
  
  // ⭐ 优先使用 AI 生成的 gender/age（确保立绘和 TTS 性别一致性）
  // 只有当 AI 未生成时，才回退到基于名字的推断
  const resolvedGender = character.gender || inferredGender;
  const resolvedAge = character.age || inferredAge;
  
  log.info(`[transformCharacter] 性别解析: ${character.characterName}`, {
    aiGender: character.gender || '(未提供)',
    inferredGender,
    resolvedGender,
    aiAge: character.age || '(未提供)',
    inferredAge,
    resolvedAge,
  });
  const inferredRole = inferCharacterRole(character.characterName, character.roleType);
  const inferredEmotion = inferInitialEmotion(character.characterName, character.stance);
  const inferredFlaw = inferHumanFlaw(character.characterName);
  
  // 构建能力边界
  const capabilityBoundary = inferCapabilityBoundary(character);
  
  // 构建系统提示词
  const systemPrompt = buildSystemPrompt(character, worldbook);
  
  // 构建肖像配置
  const portrait: CharacterPortrait = {
    description: `${character.characterName}的肖像，${character.description}`,
  };
  
  // 构建语音配置
  const voice: VoiceConfig = {
    provider: defaultVoiceProvider,
    voiceId: defaultVoiceId,
    speed: 1.0,
    pitch: 1.0,
  };
  
  // 计算位置（如果角色ID是 npc-X，分布在右侧）
  let positionX = defaultX;
  let positionY = defaultY;
  let zIndex = defaultZIndex;
  
  if (character.roleType === 'npc') {
    // NPC 分布在屏幕右侧
    const npcIndex = parseInt(character.characterId.replace('npc-', '')) || 0;
    positionX = 60 + (npcIndex * 15) % 30; // 60-90
    positionY = 40 + (npcIndex * 10) % 30; // 40-70
    zIndex = 2 + npcIndex;
  } else {
    // 学生角色在左侧
    positionX = 20;
    positionY = 50;
    zIndex = 1;
  }
  
  const transformed: TrainingCharacter = {
    id: character.characterId,
    name: character.characterName,
    role: inferredRole,
    
    // ⭐ 使用解析后的性别和年龄（AI 生成优先，推断兜底）
    gender: resolvedGender,
    age: resolvedAge,
    // ⭐ roleName = AI 生成的职务名称，否则回退到推断的角色类型标签
    roleName: character.roleTitle || getRoleLabel(inferredRole),
    description: character.description,
    
    // 视觉
    portrait,
    portraitPrompt: portrait.description,
    
    // 语音
    voice,
    
    // 性格和背景
    personality: character.personality?.join('、') || '专业、敬业',
    background: character.description,
    
    // 说话风格
    speakingStyle: character.dialogueStyle,
    
    // 目标/诉求
    initialGoal: character.goal,
    coreDemand: character.goal,
    
    // 情绪和缺陷
    initialEmotion: inferredEmotion,
    humanFlaw: inferredFlaw,
    
    // 知识
    knows: character.knowledgeBoundary.knownFacts,
    exclusiveKnowledge: character.knowledgeBoundary.knownFacts,
    cannotAnswer: character.knowledgeBoundary.unknownFacts,
    doesNotKnow: character.knowledgeBoundary.unknownFacts,
    
    // 系统提示词
    systemPrompt,
    
    // 能力边界
    capabilityBoundary,
    
    // 位置和层级
    position: { x: positionX, y: positionY },
    zIndex,
    
    // 态度立场
    stance: character.stance === 'R2' ? 'hostile' : 
            character.stance === 'R1' ? 'friendly' : 
            character.stance === 'R3' ? 'neutral' : 'cooperative',
  };
  
  log.info(`[transformCharacter] 转换角色: ${character.characterName}`, {
    role: transformed.role,
    gender: transformed.gender,
    age: transformed.age,
    hasCapabilityBoundary: !!transformed.capabilityBoundary,
  });
  
  return transformed;
}

/**
 * 批量转换角色
 * 
 * ⚠️ 重要：学生角色（roleType === 'student'）不参与 NPC 智能体派生、立绘生成、语音分配
 * 学生角色仅保存基本信息（名称、描述），供前端展示"你的角色"卡片使用
 */
export function transformCharacters(
  characters: CharacterDefinition[],
  worldbook?: Worldbook,
  config?: CharacterTransformConfig
): TrainingCharacter[] {
  log.info(`[transformCharacters] 开始转换 ${characters.length} 个角色（含学生角色）`);
  
  return characters.map((char, index) => {
    // 为每个角色更新位置
    const charConfig = {
      ...config,
      defaultX: 50 + (index * 15) % 30,
      defaultY: 40 + (index * 10) % 30,
      defaultZIndex: index + 1,
    };
    return transformCharacter(char, worldbook, charConfig);
  });
}

/**
 * 仅转换 NPC 角色（排除学生角色）
 * 
 * 用于智能体派生、立绘生成、语音分配等仅针对 NPC 的流程
 */
export function transformNPCCharacters(
  characters: CharacterDefinition[],
  worldbook?: Worldbook,
  config?: CharacterTransformConfig
): TrainingCharacter[] {
  const npcCharacters = characters.filter(c => c.roleType === 'npc');
  log.info(`[transformNPCCharacters] 筛选 NPC 角色: ${characters.length} 个角色中 ${npcCharacters.length} 个 NPC`);
  
  return npcCharacters.map((char, index) => {
    const charConfig = {
      ...config,
      defaultX: 50 + (index * 15) % 30,
      defaultY: 40 + (index * 10) % 30,
      defaultZIndex: index + 1,
    };
    return transformCharacter(char, worldbook, charConfig);
  });
}

/**
 * 从角色列表中提取学生角色基本信息
 * 
 * 用于前端展示"你的角色"卡片，不参与 NPC 任何流程
 */
export function extractStudentInfo(
  characters: CharacterDefinition[]
): { name: string; roleTitle: string; description: string; goal: string } | null {
  const studentChar = characters.find(c => c.roleType === 'student');
  if (!studentChar) return null;
  
  return {
    name: studentChar.characterName,
    roleTitle: studentChar.roleTitle || '学员',  // ⭐ 职务名称
    description: studentChar.description,
    goal: studentChar.goal,
  };
}

/**
 * 从 RGC 场景生成结果转换完整 TrainingScenario
 * 
 * 这是 RGC 流程的最终转换函数
 */
export function transformRGCScenario(
  worldbook: Worldbook,
  npcPrompts: Record<string, string>,
  config?: CharacterTransformConfig
): TrainingCharacter[] {
  log.info('[transformRGCScenario] 开始转换 RGC 场景角色', {
    charactersCount: worldbook.characters.length,
  });
  
  // 转换所有角色
  const characters = transformCharacters(worldbook.characters, worldbook, config);
  
  // 用 npcPrompts 更新 NPC 的系统提示词
  characters.forEach(char => {
    if (char.id in npcPrompts) {
      char.systemPrompt = npcPrompts[char.id];
    }
  });
  
  return characters;
}
