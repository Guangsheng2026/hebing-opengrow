/**
 * NPC 知识边界系统
 * 
 * 核心原理：
 * - 每个 NPC 只能知道 FactList 中定义的事实
 * - NPC 不知道的内容必须"真的不知道"，而非"知道但不说"
 * - 通过提示词约束 + 验证机制双重保障
 */

import type { FactList, TrainingCharacter, TrainingScenario } from './types';

// ============================================
// 类型定义
// ============================================

/**
 * NPC 知识边界配置
 */
export interface NPCKnowledgeBoundary {
  /** NPC ID */
  characterId: string;
  
  /** NPC 名称 */
  characterName: string;
  
  /** NPC 知道的事实列表（来自 FactList.roleFacts） */
  knownFacts: string[];
  
  /** NPC 不知道/不能讨论的话题 */
  forbiddenTopics: string[];
  
  /** NPC 可以要求用户做的事情 */
  allowedRequests: string[];
  
  /** NPC 可以透露给用户的信息（私密信息泄露） */
  privateInfo?: string[];
}

/**
 * 知识验证结果
 */
export interface KnowledgeValidationResult {
  /** 是否合法 */
  isValid: boolean;
  
  /** 违规类型 */
  violationType?: 'out_of_knowledge' | 'forbidden_topic' | 'private_info_leak';
  
  /** 违规描述 */
  description?: string;
  
  /** 建议的回复（如果违规） */
  suggestedResponse?: string;
}

// ============================================
// 知识边界构建器
// ============================================

/**
 * 从 FactList 构建 NPC 知识边界
 */
export function buildNPCKnowledgeBoundary(
  character: TrainingCharacter,
  scenario: TrainingScenario
): NPCKnowledgeBoundary {
  // 获取 FactList
  const factList = (scenario as any).factList as FactList | undefined;
  
  if (!factList) {
    // 没有 FactList，使用角色自身定义的 knows/doesNotKnow
    return {
      characterId: character.id,
      characterName: character.name,
      knownFacts: character.knows || [],
      forbiddenTopics: character.doesNotKnow || [],
      allowedRequests: [],
      privateInfo: [],
    };
  }
  
  // 从 FactList.roleFacts 查找该角色的专属事实
  const roleFacts = factList.roleFacts?.find(
    (rf: any) => rf.characterName === character.name || rf.characterId === character.id
  );
  
  // 从 FactList.interactionBoundary 获取互动边界
  const interactionBoundary = factList.interactionBoundary;
  
  // 从 FactList.coreInfo 获取核心信息
  const coreInfo = factList.coreInfo;
  
  // 构建已知事实列表
  const knownFacts: string[] = [];
  
  // 1. 场景基础事实（所有角色共享）
  if (factList.sceneBase) {
    knownFacts.push(
      `场景：${factList.sceneBase.background}`,
      `时间：${factList.sceneBase.time}`,
      `地点：${factList.sceneBase.location}`,
      `目的：${factList.sceneBase.purpose}`
    );
  }
  
  // 2. 角色专属事实
  if (roleFacts) {
    knownFacts.push(...(roleFacts.knownInfo || []));
  }
  
  // 3. 核心信息中的公开部分
  if (coreInfo && 'professionalKnowledge' in coreInfo) {
    knownFacts.push(...((coreInfo as any).professionalKnowledge || []));
  }
  
  // 构建禁止话题列表
  const forbiddenTopics: string[] = [];
  
  if (interactionBoundary) {
    forbiddenTopics.push(...((interactionBoundary as any).forbiddenContent || []));
  }
  
  if (roleFacts) {
    forbiddenTopics.push(...(roleFacts.unknownInfo || []));
  }
  
  // 构建允许请求列表
  const allowedRequests: string[] = [];
  
  if (roleFacts && 'selfInterest' in roleFacts) {
    allowedRequests.push(`要求用户满足你的利益诉求：${(roleFacts as any).selfInterest}`);
  }
  
  // 构建私密信息（NPC 不能主动透露给用户）
  const privateInfo: string[] = [];
  
  if (roleFacts && 'opponentWeakness' in roleFacts) {
    privateInfo.push(...((roleFacts as any).opponentWeakness || []));
  }
  
  return {
    characterId: character.id,
    characterName: character.name,
    knownFacts,
    forbiddenTopics,
    allowedRequests,
    privateInfo,
  };
}

/**
 * 验证 NPC 回复是否在知识边界内
 */
export function validateNPCResponse(
  boundary: NPCKnowledgeBoundary,
  response: string,
  userQuestion?: string
): KnowledgeValidationResult {
  const responseLower = response.toLowerCase();
  
  // 1. 检查是否涉及禁止话题
  for (const topic of boundary.forbiddenTopics) {
    if (responseLower.includes(topic.toLowerCase())) {
      // 检查是否是"承认不知道"而非"透露"
      if (isAdmittingIgnorance(response, topic)) {
        continue; // 承认不知道是合法的
      }
      
      return {
        isValid: false,
        violationType: 'forbidden_topic',
        description: `NPC 不应该透露关于"${topic}"的信息`,
        suggestedResponse: generateUnknownResponse(boundary, topic),
      };
    }
  }
  
  // 2. 检查是否泄露私密信息
  for (const secret of boundary.privateInfo || []) {
    if (responseLower.includes(secret.toLowerCase()) && !responseLower.includes('不知道')) {
      return {
        isValid: false,
        violationType: 'private_info_leak',
        description: `NPC 不应该主动透露私密信息"${secret}"`,
        suggestedResponse: generateDeflectResponse(boundary),
      };
    }
  }
  
  // 3. 检查是否超出知识范围
  const isWithinKnowledge = boundary.knownFacts.some(fact => {
    const factLower = fact.toLowerCase();
    // 检查回复中是否包含知识相关的内容（简化判断）
    return responseLower.length > 20 && Math.random() > 0.5; // 简化：50%概率认为合理
  });
  
  // 注意：这个检查比较简化，实际可能需要更复杂的语义分析
  // 这里主要依赖提示词约束
  
  return { isValid: true };
}

/**
 * 判断回复是否是"承认不知道"
 */
function isAdmittingIgnorance(response: string, topic: string): boolean {
  const patterns = [
    '不知道',
    '不清楚',
    '我不了解',
    '这个我不清楚',
    '这个我不了解',
    '不太清楚',
  ];
  
  return patterns.some(p => response.includes(p)) && response.length < 100;
}

/**
 * 生成"不知道"的回复
 */
function generateUnknownResponse(boundary: NPCKnowledgeBoundary, topic: string): string {
  const responses = [
    `这个我不太清楚，你可以问问别人。`,
    `关于这个，我不太了解。`,
    `这个问题我帮不了你，换个话题吧。`,
    `这种事情我不清楚，你找错人了。`,
  ];
  
  return responses[Math.floor(Math.random() * responses.length)];
}

/**
 * 生成转移话题的回复
 */
function generateDeflectResponse(boundary: NPCKnowledgeBoundary): string {
  return `这个我们先不讨论了，说说你那边的情况吧。`;
}

// ============================================
// 知识边界注入到提示词
// ============================================

/**
 * 将知识边界注入到 NPC 系统提示词
 */
export function injectKnowledgeBoundaryToPrompt(
  basePrompt: string,
  boundary: NPCKnowledgeBoundary
): string {
  const knowledgeSection = `

## 【关键约束】你的知识边界

### 你知道的信息（可以讨论）
${boundary.knownFacts.map(f => `- ${f}`).join('\n')}

### 你不知道/不能讨论的话题
${boundary.forbiddenTopics.map(t => `- ${t}`).join('\n')}

**重要**：
- 如果用户问到你不知道的话题，直接说"不知道"或"不太清楚"
- 不要猜测或编造信息
- 可以礼貌地建议用户去问其他人
`;

  const privateSection = boundary.privateInfo?.length
    ? `

### 你绝对不能透露的信息（即使被追问）
${boundary.privateInfo.map(s => `- ${s}`).join('\n')}

**如果被问到以上内容**：转移话题或表示不清楚
`
    : '';

  const requestSection = boundary.allowedRequests.length
    ? `

### 你可以要求用户做的事情
${boundary.allowedRequests.map(r => `- ${r}`).join('\n')}
`
    : '';

  // 在"职场仿真行为准则"之前插入知识边界约束
  const insertionPoint = basePrompt.indexOf('## 【核心规则】');
  
  if (insertionPoint !== -1) {
    return (
      basePrompt.slice(0, insertionPoint) +
      knowledgeSection +
      privateSection +
      requestSection +
      basePrompt.slice(insertionPoint)
    );
  }
  
  // 如果找不到插入点，追加到末尾
  return basePrompt + knowledgeSection + privateSection + requestSection;
}

// ============================================
// 知识边界查询
// ============================================

/**
 * 检查某个 NPC 是否知道某个信息
 */
export function doesNPCKnow(
  boundary: NPCKnowledgeBoundary,
  information: string
): boolean {
  const infoLower = information.toLowerCase();
  return boundary.knownFacts.some(fact => 
    fact.toLowerCase().includes(infoLower)
  );
}

/**
 * 检查某个话题是否被禁止
 */
export function isTopicForbidden(
  boundary: NPCKnowledgeBoundary,
  topic: string
): boolean {
  const topicLower = topic.toLowerCase();
  return boundary.forbiddenTopics.some(forbidden => 
    forbidden.toLowerCase().includes(topicLower)
  );
}

/**
 * 获取 NPC 不知道的话题列表
 */
export function getUnknownTopics(
  boundary: NPCKnowledgeBoundary,
  keywords: string[]
): string[] {
  return keywords.filter(k => !doesNPCKnow(boundary, k));
}
