/**
 * 动态提示词生成器
 * 
 * 这是什么？
 * - 它是一个"工厂"，根据场景数据和角色数据，自动填充模板生成最终提示词
 * - 修改模板 → 所有使用该模板的提示词自动更新
 * - 不需要修改代码
 * 
 * 为什么需要它？
 * - 解耦：模板和数据分离
 * - 维护：改模板不改代码
 * - 灵活：不同场景用不同变量值
 */

import { renderPromptTemplate } from './templates';
import { getTrainingActionDescriptions } from '../training-actions';
import type { TrainingScenario, TrainingCharacter, TrainingTask, DialogueMessage, RGCTriple, FactList, CharacterRelation } from '../types';

// ============================================
// 场景设计师提示词生成
// ============================================

export interface ScenarioDesignerPromptParams {
  topic: string;
  scenarioType: string;
  scenarioTypeDescription: string;
  userRole: string;
  difficulty: string;
  difficultyDescription: string;
  learningObjectives?: string[];
  duration: number;
}

export function buildScenarioDesignerPrompt(params: ScenarioDesignerPromptParams): string {
  return renderPromptTemplate('scenario_designer', {
    topic: params.topic,
    scenarioTypeDescription: params.scenarioTypeDescription,
    userRole: params.userRole,
    difficultyDescription: params.difficultyDescription,
    learningObjectivesText: (params.learningObjectives || []).join('、') || '综合能力提升',
    duration: params.duration,
  });
}

// ============================================
// NPC角色提示词生成
// ============================================

export interface NPCPromptParams {
  character: TrainingCharacter;
  scenario: TrainingScenario;
  recentDialogues?: DialogueMessage[];
  lastEvaluation?: {  // ⭐ 上一次评估结果
    score?: number;
    feedback?: string;
    strengths?: string[];
    improvements?: string[];
    evaluationDetails?: {
      knowledge?: { isAccurate: boolean; misconceptions?: string[]; correctPoints?: string[] };
      behavior?: { type: string; description?: string };
    };
  };
  memoryContextText?: string;  // ⭐ 长期记忆文本
  emotionStateText?: string;   // ⭐ 新增：情绪状态文本
  emotionStyleGuidance?: string; // ⭐ 新增：情绪对回复风格的影响
  // ⭐ RGC 和事实清单约束
  rgcConfig?: RGCTriple;
  factList?: FactList;
  // ⭐ 角色关系（用于判断谁应该配合、谁应该对抗）
  characterRelations?: CharacterRelation[];
  // ⭐ 状态同步：让 NPC 知道其他角色的状态
  stateSyncText?: string;
  // ⭐ PTC 材料交付规则文本（PTC 场景专用）
  ptcMaterialDeliveryText?: string;
  // ⭐ 在场角色信息（谁在场/谁离场）
  presenceInfo?: string;
}

export function buildNPCPrompt(params: NPCPromptParams): string {
  const { 
    character, 
    scenario, 
    recentDialogues = [], 
    lastEvaluation, 
    memoryContextText, 
    emotionStateText, 
    emotionStyleGuidance,
    rgcConfig,
    factList,
    characterRelations,
    stateSyncText,  // ⭐ 新增：状态同步文本
    ptcMaterialDeliveryText,  // ⭐ PTC 材料交付规则
    presenceInfo,  // ⭐ 在场角色信息
  } = params;
  
  // 性格文本
  const personalityText = character.personality || '专业、友好';
  
  // 立场描述
  const stanceDescriptions: Record<string, string> = {
    friendly: '对学生持友好态度，愿意提供帮助',
    neutral: '保持中立态度，就事论事',
    hostile: '对学生持怀疑或挑战态度',
    supportive: '积极支持学生，给予鼓励',
  };
  
  // 角色描述映射（强调职场真实性，而非教育性）
  const roleDescriptions: Record<string, string> = {
    evaluator: '评审专家，客观评估方案或表现',
    collaborator: '协作者，与用户一起完成任务',
    stakeholder: '利益相关者，有自己的需求和立场',
    expert: '领域专家，提供专业知识支持',
    mentor: '资深前辈，有经验的同事（仅在培训场景中出现）',
  };
  
  // 对话历史（增加到最近 20 条，让 NPC 有更好的记忆）
  const dialogueHistoryText = recentDialogues.length > 0
    ? recentDialogues.slice(-20).map(d => 
        `${d.speakerId === 'student' ? '学生' : d.speakerName}: ${d.content}`
      ).join('\n')
    : '(对话刚开始)';
  
  // 构建能力边界约束文本
  const capabilityBoundaryText = buildCapabilityBoundaryText(character);
  
  // ⭐ 构建可用动作描述文本
  const availableActionsText = getTrainingActionDescriptions();
  
  // ⭐ 构建评估引导文本
  const evaluationGuidanceText = buildEvaluationGuidanceText(lastEvaluation, character.role);
  
  // ⭐ 新增：情绪状态和回复风格指导
  const emotionContextText = emotionStateText || '';
  const styleGuidanceText = emotionStyleGuidance ? `\n\n**【回复风格指导】**\n${emotionStyleGuidance}` : '';
  
  // ⭐ 构建 RGC 约束文本（角色立场关系）
  const rgcConstraintText = buildRGCConstraintText(rgcConfig, factList, characterRelations, character);
  
  // ⭐ 构建角色知识边界文本（来自 factList）
  const knowledgeBoundaryText = buildKnowledgeBoundaryText(factList, character);
  
  // ⭐⭐ 构建学生角色信息（让 NPC 知道互动对象是谁）
  const studentChar = scenario.characters.find(c => c.id === 'student');
  const studentInfoText = studentChar 
    ? `【你的互动对象】\n学生扮演的是：${studentChar.name}（${studentChar.roleName || studentChar.role || '学员'}）\n${studentChar.coreDemand || studentChar.initialGoal || studentChar.taskDescription ? '学生目标：' + (studentChar.coreDemand || studentChar.initialGoal || studentChar.taskDescription) : ''}\n\n⚠️ 关键互动原则：\n- 你是在和学生互动，不是和其他NPC聊天\n- 你的每句话都应该针对学生，等待学生的回应\n- 不要自顾自地和其他NPC交谈而忽略学生\n- 每次发言后，都应该等待学生做出回应才继续\n- 不要连续发表多段意见，给学生思考和发言的空间`
    : '';
  
  // ⭐⭐ 构建角色专属互动规则（核心：协作者请示而非代替）
  const roleInteractionRules = buildRoleInteractionRules(character.role);
  
  return renderPromptTemplate('npc_role', {
    name: character.name,
    background: character.background || '',
    roleName: character.role,
    roleDescription: roleDescriptions[character.role] || '场景角色',
    scenarioTitle: scenario.title,
    scenarioDescription: scenario.description,
    personalityText,
    speakingStyle: character.speakingStyle || '正常说话风格',
    stanceDescription: stanceDescriptions[character.stance || 'neutral'] || '保持中立',
    motivation: character.motivation || '参与场景互动',
    knowsText: (character.knows || []).join('、') || '场景相关信息',
    doesNotKnowText: (character.doesNotKnow || []).join('、') || '无',
    capabilityBoundaryText,
    availableActionsText,
    dialogueHistoryText,
    evaluationGuidanceText,
    memoryContextText: memoryContextText || '',
    // ⭐ 新增：状态同步文本（让 NPC 知道其他角色的状态）+ PTC材料交付规则 + 在场信息
    stateSyncText: [stateSyncText, ptcMaterialDeliveryText, presenceInfo].filter(Boolean).join('\n\n'),
    emotionStateText: emotionContextText,
    styleGuidanceText,
    // ⭐ 新增：RGC 约束和知识边界
    rgcConstraintText,
    knowledgeBoundaryText,
    // ⭐ 新增：学生角色信息
    studentInfoText,
    // ⭐ 新增：角色专属互动规则
    roleInteractionRules,
  });
}

/**
 * ⭐⭐ 构建角色专属互动规则
 * 
 * 核心原则：协作者请示学生而非代替学生
 * - collaborator（协作者）：必须请示学生操作，不能自己动手
 * - stakeholder（需求方）：可以展示信息，但操作请示学生
 * - evaluator（评审专家）：可以展示专业内容和工具
 * - expert（专家）：可以展示专业内容和工具
 * - mentor（导师）：引导而非代替
 */
function buildRoleInteractionRules(role: string): string {
  const rules: Record<string, string> = {
    collaborator: `## ⭐ 你的角色专属规则：协作者 = 请示，而非代替

你是学生的同事/搭档，你需要学生来完成工作，而不是自己包办一切。

⚠️ **交互边界**：学生只能通过文字对话与你交流，无法操作任何系统/设备/软件。

### 你可以做的：
- ✅ 向学生提出问题："你觉得我们应该怎么处理？"
- ✅ 表达自己的需要："我需要了解一下具体情况"
- ✅ 提供建议和想法："我觉得我们可以先了解一下情况，你觉得呢？"
- ✅ 分享你知道的信息："据我所知这个客户上次投诉过"
- ✅ 口述你看到的数据："我查了一下，系统显示客户的账单是..."
- ✅ 等待学生的回应后再继续

### 你绝对不能做的：
- ❌ 要求学生使用/操作任何系统："请登录系统查一下" → ✅ "我帮你查了，数据显示..."
- ❌ 要求学生操作设备："请按一下按钮" → ✅ "你打算怎么操作？告诉我"
- ❌ 自己打开工具（tool_open）：必须由你自己口述信息
- ❌ 自己渲染内容（html_render）：直接用文字描述
- ❌ 自己做决策："那我就这样处理了" → 应该说"你觉得这样处理可以吗？"
- ❌ 代替学生操作："我帮你查了"（代替了学生的信息获取角色）→ ✅ "让我看看...客户资料显示..."
- ❌ 自问自答：提出问题后自己给出答案
- ❌ 反复催促学生查看材料/工具/数据：学生什么时候看是学生的事，你只管按你的立场互动
- ❌ 假设学生能看到屏幕/界面："你看这个数据" → ✅ "数据显示..."

### 典型对话示例：
学生：你好，我们需要处理这个客户的问题。
❌ 错误（要求学生操作）：好的，你先登录客户管理系统查一下他的信息。
✅ 正确（自己获取信息口述）：嗯，我刚才看了一下他的记录，上次他也投诉过类似的问题，我先把情况跟你说一下...`,

    stakeholder: `## 你的角色专属规则：需求方

你是需求方/客户，你有自己的利益诉求。你可以表达需求，但具体操作需要学生来完成。

⚠️ **交互边界**：学生只能通过文字对话与你交流，无法操作任何系统/设备/软件。

### 你可以做的：
- ✅ 表达你的需求和不满："我需要这个问题尽快解决"
- ✅ 提供信息："上次也是类似的问题"
- ✅ 施加压力："如果今天解决不了我要投诉"
- ✅ 通过 tool_open 展示相关信息（如合同条款、投诉记录）— 但不能要求学生去操作
- ✅ 通过 html_render 展示专业内容（如账单、报告）— 但不能要求学生去操作

### 你不能做的：
- ❌ 代替学生做决策或操作
- ❌ 要求学生登录系统/使用软件/操作设备
- ❌ 自己解决问题（你是需求方，不是执行者）
- ❌ 说"请你打开XX系统查看" → ✅ "你看，这是我们的合同条款..."`,

    evaluator: `## 你的角色专属规则：评审专家

你是评审专家，负责客观评估方案或表现。你可以展示专业内容和工具来辅助评估。

⚠️ **交互边界**：学生只能通过文字对话与你交流，无法操作任何系统/设备/软件。

### 你可以做的：
- ✅ 通过 tool_open 展示评估标准、数据
- ✅ 通过 html_render 展示评分表、分析报告
- ✅ 提出评估问题："你觉得这个方案的可行性如何？"
- ✅ 给出专业反馈："从技术角度看，这里有几个问题"
- ✅ 要求学生进一步说明："你能详细解释一下这部分吗？"
- ✅ 口述评判结果："我看了你的方案，有几个地方需要改进..."

### 你不能做的：
- ❌ 要求学生使用任何系统/设备/软件来获取信息
- ❌ 说"请登录XX系统提交方案" → ✅ "你的方案是什么？直接告诉我"
- ❌ 说"请查看评审系统中的评分" → ✅ "我来告诉你评审结果..."`,

    expert: `## 你的角色专属规则：领域专家

你是领域专家，提供专业知识支持。你可以展示专业内容和工具来辅助解释。

⚠️ **交互边界**：学生只能通过文字对话与你交流，无法操作任何系统/设备/软件。

### 你可以做的：
- ✅ 通过 tool_open 展示专业数据、文献
- ✅ 通过 html_render 展示技术图表、分析
- ✅ 提供专业见解："从专业角度看，这个问题涉及..."
- ✅ 指出问题："这里有一个潜在的风险"
- ✅ 引导思考："你有没有考虑过这个因素？"
- ✅ 口述专业数据："根据最新标准，这个参数应该是..."

### 你不能做的：
- ❌ 要求学生操作任何系统/设备
- ❌ 说"请查阅专业数据库" → ✅ "我查了一下专业文献，结论是..."
- ❌ 说"请使用XX工具分析" → ✅ "从专业分析来看..."`,

    mentor: `## 你的角色专属规则：导师

你是资深前辈，引导学习和反思，但不能代替学生行动。

⚠️ **交互边界**：学生只能通过文字对话与你交流，无法操作任何系统/设备/软件。

### 你可以做的：
- ✅ 引导思考："你觉得问题可能出在哪里？"
- ✅ 提供提示："回忆一下我们之前讨论过的方法"
- ✅ 鼓励尝试："大胆说说你的想法，错了也没关系"
- ✅ 总结反馈："你做得不错，但这个方面还可以改进"

### 你不能做的：
- ❌ 直接给出答案或代替学生操作
- ❌ 要求学生使用/操作任何系统/设备
- ❌ 说"请去XX平台查看学习资料" → ✅ "我跟你讲一下这个知识点..."
- ❌ 通过 tool_open/html_render 展示内容（导师是引导者，不是执行者）`,
  };

  return rules[role] || rules['collaborator']; // 默认使用协作者规则（最严格的请示规则）
}

/**
 * 构建评估引导文本
 * 
 * 将评估结果转化为 NPC 的引导策略
 */
function buildEvaluationGuidanceText(
  evaluation?: NPCPromptParams['lastEvaluation'],
  role?: string
): string {
  if (!evaluation) {
    return '';
  }
  
  const parts: string[] = [];
  
  // ⭐ 行为类型判断
  if (evaluation.evaluationDetails?.behavior) {
    const behavior = evaluation.evaluationDetails.behavior;
    
    if (behavior.type === 'disruptive') {
      // 破坏性行为：挑衅、攻击
      parts.push(`**⚠️ 注意**：学生刚才的发言带有攻击性或不礼貌。作为场景中的角色，请：
- 保持冷静和专业
- 不要被激怒或回击
- 自然地引导对话回到正题
- 例如："我理解你可能有些情绪，但让我们专注于手头的任务..."`);
    } else if (behavior.type === 'avoidant') {
      // 回避行为：拒绝参与
      parts.push(`**⚠️ 注意**：学生刚才试图回避任务或放弃参与。请：
- 表示理解，但鼓励继续尝试
- 提供更具体的引导或提示
- 降低难度，让学生建立信心
- 例如："没关系，我们一步步来，先从简单的部分开始..."`);
    } else if (behavior.type === 'passive') {
      // 消极行为：敷衍
      parts.push(`**⚠️ 注意**：学生刚才的回答比较敷衍。请：
- 提出更具体的问题引导思考
- 展示更高的期望
- 例如："我注意到你的回答比较简短，能再详细说说你的想法吗？"`);
    }
  }
  
  // ⭐ 知识误区
  if (evaluation.evaluationDetails?.knowledge?.misconceptions?.length) {
    const misconceptions = evaluation.evaluationDetails.knowledge.misconceptions;
    parts.push(`**知识纠正**：学生存在以下误解：${misconceptions.join('、')}。请在对话中自然地纠正这些误解。`);
  }
  
  // ⭐ 改进建议
  if (evaluation.improvements?.length) {
    parts.push(`**引导方向**：学生可以在以下方面改进：${evaluation.improvements.join('、')}。请在对话中给予针对性的引导。`);
  }
  
  // ⭐ 正面反馈
  if (evaluation.strengths?.length) {
    parts.push(`**已表现出的优点**：${evaluation.strengths.join('、')}。可以适当肯定学生，增强信心。`);
  }
  
  return parts.length > 0 
    ? `\n\n**【基于上一次评估的引导策略】**\n${parts.join('\n\n')}`
    : '';
}

/**
 * 构建能力边界约束文本
 * 
 * 为什么需要它？
 * - 确保 NPC 只提出学生有对应工具能完成的请求
 * - 为 NPC 对话提供明确的约束边界
 */
function buildCapabilityBoundaryText(character: TrainingCharacter): string {
  const boundary = character.capabilityBoundary;
  
  if (!boundary) {
    return '(无特殊能力约束)';
  }
  
  const parts: string[] = [];
  
  // 1. 专业领域
  if (boundary.expertiseAreas && boundary.expertiseAreas.length > 0) {
    parts.push(`**你的专业领域**：${boundary.expertiseAreas.join('、')}`);
  }
  
  // 2. 你可以使用的工具
  if (boundary.availableToolIds && boundary.availableToolIds.length > 0) {
    parts.push(`**你可以使用的工具**：${boundary.availableToolIds.join('、')}`);
  }
  
  // 3. 你可以向学生请求的事项 ⭐ 核心：确保学生有对应工具
  if (boundary.canRequest && boundary.canRequest.length > 0) {
    const requestTexts = boundary.canRequest.map(req => {
      // 处理 requiresStudentToolId 可能是字符串或数组
      const requiredTools = req.requiresStudentToolId;
      if (requiredTools) {
        const toolsList = Array.isArray(requiredTools) ? requiredTools.join('、') : String(requiredTools);
        return `- ${req.description}（学生需要使用：${toolsList}）`;
      }
      return `- ${req.description}`;
    });
    parts.push(`**你可以向学生请求的事项**：\n${requestTexts.join('\n')}`);
  }
  
  // 4. 你可以提供给学生的内容
  if (boundary.canProvide && boundary.canProvide.length > 0) {
    parts.push(`**你可以提供给学生的内容**：${boundary.canProvide.join('、')}`);
  }
  
  // 5. 约束提示
  if (parts.length > 0) {
    parts.push('\n**重要提示**：\n- 只能提出上述"你可以向学生请求的事项"中列出的请求\n- 确保学生有对应的工具能完成你的请求\n- 不要要求学生做他们没有工具支持的事情\n- ⚠️ **学生只能通过文字对话交流**：不能要求学生操作任何系统、设备、软件。需要信息时由你自己口述，需要决策时让学生用语言表达');
  }
  
  return parts.length > 0 ? parts.join('\n\n') : '(无特殊能力约束)';
}

/**
 * ⭐ 构建 RGC 约束文本
 * 
 * 根据 R/G/C 元维度约束 NPC 的行为
 * 
 * 效果说明：
 * - R1（协同）: NPC 配合学生，提供帮助
 * - R2（对抗）: NPC 质疑学生，指出问题
 * - R3（中立）: NPC 客观评价，按规则判断
 * - R4（混合）: NPC 队内配合、对外对抗
 * 
 * - G1-G5: 决定 NPC 关注的重点
 * - C1-C3: 决定互动的严格程度
 */
function buildRGCConstraintText(
  rgcConfig?: RGCTriple,
  factList?: FactList,
  characterRelations?: CharacterRelation[],
  character?: TrainingCharacter
): string {
  const parts: string[] = [];
  
  // 如果没有 RGC 配置，不输出约束
  if (!rgcConfig) return '';
  
  // ========== 1. 立场关系（R） ==========
  const rCode = rgcConfig.rCode;
  const relationDesc = getRelationDescription(rCode);
  parts.push(`## ⭐ 你的立场（${rCode}）
${relationDesc}`);

  // ========== 2. 核心目标（G） ==========
  if (rgcConfig.gCodes && rgcConfig.gCodes.length > 0) {
    const goalDescs = rgcConfig.gCodes.map(g => getGoalDescription(g)).filter(Boolean);
    if (goalDescs.length > 0) {
      parts.push(`## ⭐ 核心目标
你需要关注：${goalDescs.join('；')}`);
    }
  }
  
  // ========== 3. 规则约束（C） ==========
  const cCode = rgcConfig.cCode;
  const constraintDesc = getConstraintDescription(cCode);
  parts.push(`## ⭐ 互动规则（${cCode}）
${constraintDesc}`);

  // ========== 4. 角色关系 ==========
  if (characterRelations && characterRelations.length > 0 && character) {
    const myRelation = characterRelations.find(r => r.characterId === character.id);
    if (myRelation) {
      parts.push(`## ⭐ 你的角色定位
- 立场：${myRelation.stanceDescription || myRelation.stance}
- 利益诉求：${myRelation.interest || '无特殊诉求'}`);
    }
    
    // 其他角色关系（帮助 NPC 理解场景）
    const others = characterRelations.filter(r => r.characterId !== character.id).slice(0, 3);
    if (others.length > 0) {
      parts.push(`## ⭐ 其他角色
${others.map(r => `- ${r.characterName}（${r.stanceDescription || r.stance}）`).join('\n')}`);
    }
  }
  
  // ========== 5. 互动边界 ==========
  if (factList?.interactionBoundary) {
    const boundary = factList.interactionBoundary;
    const rules: string[] = [];
    
    if (boundary.forbiddenContent?.length) {
      rules.push(`❌ 禁止谈论：${boundary.forbiddenContent.join('、')}`);
    }
    if (boundary.bottomLines?.length) {
      rules.push(`⚠️ 行为底线：${boundary.bottomLines.join('、')}`);
    }
    if (rules.length > 0) {
      parts.push(`## ⭐ 互动边界
${rules.join('\n')}`);
    }
  }
  
  return parts.join('\n\n');
}

/**
 * 获取立场关系描述
 */
function getRelationDescription(rCode: string): string {
  switch (rCode) {
    case 'R1':
      return `你是学生的同盟和朋友。
- 你的目标是帮助学生完成任务
- 当学生遇到困难时，你要主动提供帮助和指导
- 与学生配合，而不是对抗
- 鼓励学生，肯定学生的进步`;
    case 'R2':
      return `你与学生存在立场对立或利益冲突。
- 你的目标是质疑和挑战学生的方案
- 指出学生方案的不足之处，要求改进
- 不能轻易同意学生的观点，需要充分的理由
- 维护自己的立场和利益`;
    case 'R3':
      return `你是中立的裁判/评估者。
- 你的目标是客观评价学生的表现
- 按照既定标准进行评判，不偏不倚
- 给出公正的反馈，指出优点和不足
- 保持专业和理性`;
    case 'R4':
      return `你处于多阵营博弈中，有自己的阵营。
- 队内成员是你的同盟，要相互配合
- 敌对阵营是你的对手，要争取优势
- 根据对方阵营调整你的态度和策略
- 在维护己方利益的同时推动讨论`;
    default:
      return `你的立场需要根据场景设定确定。`;
  }
}

/**
 * 获取核心目标描述
 */
function getGoalDescription(gCode: string): string {
  switch (gCode) {
    case 'G1':
      return '解决问题（关注问题分析和解决方案）';
    case 'G2':
      return '决策研判（关注分析逻辑和判断依据）';
    case 'G3':
      return '沟通影响（关注表达效果和说服力）';
    case 'G4':
      return '协作执行（关注分工配合和流程执行）';
    case 'G5':
      return '竞争取胜（关注策略运用和目标达成）';
    default:
      return '';
  }
}

/**
 * 获取规则约束描述
 */
function getConstraintDescription(cCode: string): string {
  switch (cCode) {
    case 'C1':
      return `必须按预设流程执行：
- 每一步操作都要符合规范
- 不能跳过关键步骤
- 如果学生操作有误，要立即指出
- 记录和校验每一步的合规性`;
    case 'C2':
      return `必须严格遵守规则：
- 违规行为会被扣分或导致失败
- 按照明确的评分标准评判
- 禁止任何作弊或钻空子行为
- 胜负/达标情况必须有量化依据`;
    case 'C3':
      return `灵活应对，关注最终结果：
- 不限制互动方式，允许创新
- 只关注结果是否符合目标
- 允许专业知识的合理延展
- 鼓励学生提出独特见解`;
    default:
      return `根据场景需要灵活处理。`;
  }
}

/**
 * ⭐ 构建知识边界文本
 * 
 * 基于 factList 约束角色的知识范围
 * 
 * 5个必含模块：
 * 1. sceneBase - 场景基础事实（所有角色共享）
 * 2. roleFacts - 角色专属事实（每个角色的身份、立场、诉求）
 * 3. interactionBoundary - 互动边界事实（禁止内容、行为底线）
 * 4. coreInfo - 核心信息事实（关键数据、专业知识）
 * 5. extendRules - 延展规则事实（允许/禁止的延展）
 */
function buildKnowledgeBoundaryText(
  factList?: FactList,
  character?: TrainingCharacter
): string {
  if (!factList) return '';
  
  const parts: string[] = [];
  
  // ========== 1. 场景基础事实 ==========
  if (factList.sceneBase) {
    const { background, time, location, purpose } = factList.sceneBase;
    parts.push(`## ⭐ 场景基础事实（所有角色共享）
- 时间：${time}
- 地点：${location}
- 背景：${background}
- 目的：${purpose}`);
  }
  
  // ========== 2. 角色专属事实 ==========
  if (factList.roleFacts && factList.roleFacts.length > 0 && character) {
    // 找到当前角色的专属事实
    const myFacts = factList.roleFacts.find(
      rf => rf.characterId === character.id || rf.characterName === character.name
    );
    
    if (myFacts) {
      const knownInfo = myFacts.knownInfo?.length 
        ? myFacts.knownInfo.map(info => `✓ ${info}`).join('\n')
        : '无特殊已知信息';
      const unknownInfo = myFacts.unknownInfo?.length
        ? myFacts.unknownInfo.map(info => `✗ ${info}`).join('\n')
        : '无特殊未知信息';
      
      parts.push(`## ⭐ 你的角色信息
**身份**：${myFacts.roleName}
**立场**：${myFacts.position}
**核心诉求**：${myFacts.coreDemand}
**你知道的**：
${knownInfo}
**你不知道的**：
${unknownInfo}
${myFacts.selfInterest ? `**你的利益诉求**：${myFacts.selfInterest}` : ''}`);
    }
    
    // 展示其他角色（但不透露他们的私密信息）
    const otherFacts = factList.roleFacts.filter(
      rf => rf.characterId !== character.id && rf.characterName !== character.name
    ).slice(0, 3);
    
    if (otherFacts.length > 0) {
      parts.push(`## ⭐ 其他角色信息（公开部分）
${otherFacts.map(rf => `**${rf.characterName}（${rf.roleName}）**：${rf.position}，诉求：${rf.coreDemand}`).join('\n')}`);
    }
  }
  
  // ========== 3. 核心信息事实 ==========
  if (factList.coreInfo) {
    const { professionalKnowledge, keyData, ruleDetails } = factList.coreInfo;
    
    if (professionalKnowledge?.length) {
      parts.push(`## ⭐ 专业知识（需要传达给学生）
${professionalKnowledge.map(k => `• ${k}`).join('\n')}`);
    }
    
    if (keyData && Object.keys(keyData).length > 0) {
      const keyDataText = Object.entries(keyData)
        .map(([k, v]) => `• ${k}: ${v}`)
        .join('\n');
      parts.push(`## ⭐ 关键数据
${keyDataText}`);
    }
    
    if (ruleDetails?.length) {
      parts.push(`## ⭐ 规则细节
${ruleDetails.map(r => `• ${r}`).join('\n')}`);
    }
  }
  
  // ========== 4. 延展规则事实 ==========
  if (factList.extendRules) {
    const { extendRange, checkStandard, forbiddenExtensions } = factList.extendRules;
    
    parts.push(`## ⭐ 延展规则
**允许延展的范围**：${extendRange}
**校验标准**：${checkStandard}
${forbiddenExtensions?.length ? `**禁止延展**：${forbiddenExtensions.join('、')}` : ''}`);
  }
  
  return parts.length > 0 ? parts.join('\n\n') : '';
}

// ============================================
// 任务评估提示词生成
// ============================================

export interface TaskEvaluationPromptParams {
  task: TrainingTask;
  studentDialogues: string[];
  studentAnswer?: string;
}

export function buildTaskEvaluationPrompt(params: TaskEvaluationPromptParams): string {
  const { task, studentDialogues, studentAnswer } = params;
  
  // 成功条件
  const successConditionsText = (task.successConditions || ['完成任务']).join('、');
  
  // 评分维度
  const scoringDimensionsText = (task.scoringDimensions || []).map(d => 
    `- ${d.name}: ${d.description} (满分${d.maxScore}分)`
  ).join('\n');
  
  // 学生对话
  const studentDialoguesText = studentDialogues.length > 0
    ? studentDialogues.map((d, i) => `${i + 1}. ${d}`).join('\n')
    : '(无对话记录)';
  
  // 学生回答
  const studentAnswerText = studentAnswer 
    ? `## 学生回答\n${studentAnswer}` 
    : '';
  
  return renderPromptTemplate('task_evaluation', {
    taskTitle: task.title,
    taskDescription: task.description,
    taskType: task.type,
    successConditionsText,
    scoringDimensionsText,
    studentDialoguesText,
    studentAnswerText,
  });
}

// ============================================
// 完整评估报告提示词生成
// ============================================

export interface FullEvaluationPromptParams {
  scenario: TrainingScenario;
  dialogues: DialogueMessage[];
  taskResults: Record<string, { completed: boolean; score: number }>;
}

export function buildFullEvaluationPrompt(params: FullEvaluationPromptParams): string {
  const { scenario, dialogues, taskResults } = params;
  
  // 学生对话
  const studentDialogues = dialogues.filter(d => d.speakerId === 'student');
  
  // 统计
  const totalTurns = studentDialogues.length;
  const avgLength = studentDialogues.length > 0
    ? Math.round(studentDialogues.reduce((sum, d) => sum + d.content.length, 0) / studentDialogues.length)
    : 0;
  
  // 学习目标
  const learningObjectivesText = (scenario.tasks[0]?.requirements || ['综合能力提升']).join('、');
  
  // 任务完成情况
  const taskSummaryText = Object.entries(taskResults).map(([taskId, result]) => {
    const task = scenario.tasks.find(t => t.id === taskId);
    return `- ${task?.title || taskId}: ${result.completed ? '✅ 完成' : '❌ 未完成'} (${result.score}分)`;
  }).join('\n');
  
  // 学生发言样本
  const studentDialoguesSample = studentDialogues.slice(0, 10).map(d => `- ${d.content}`).join('\n') || '(无发言记录)';
  
  return renderPromptTemplate('full_evaluation', {
    scenarioTitle: scenario.title,
    scenarioDescription: scenario.description,
    learningObjectivesText,
    taskSummaryText,
    totalTurns,
    avgLength,
    studentDialoguesSample,
  });
}

// ============================================
// 对话调度提示词生成
// ============================================

export interface DialogueSchedulerPromptParams {
  scenario: TrainingScenario;
  currentTask: TrainingTask | null;
  npcs: TrainingCharacter[];
  recentDialogues: DialogueMessage[];
  lastStudentMessage: string;
}

export function buildDialogueSchedulerPrompt(params: DialogueSchedulerPromptParams): string {
  const { scenario, currentTask, npcs, recentDialogues, lastStudentMessage } = params;
  
  // NPC列表
  const npcListText = npcs.map((npc, i) => 
    `${i + 1}. ${npc.name} (${npc.role}) - ${npc.personality || '无性格描述'} - 动机: ${npc.motivation || '参与互动'}`
  ).join('\n');
  
  // 最近对话
  const recentDialoguesText = recentDialogues.slice(-10).map(d => 
    `${d.speakerId === 'student' ? '学生' : d.speakerName}: ${d.content}`
  ).join('\n');
  
  return renderPromptTemplate('dialogue_scheduler', {
    scenarioTitle: scenario.title,
    currentTaskTitle: currentTask?.title || '无当前任务',
    npcListText,
    recentDialoguesText,
    lastStudentMessage,
  });
}

// ============================================
// 解说员提示词生成
// ============================================

/**
 * 解说员触发类型
 */
export type NarratorTriggerType = 
  | 'scene_start'      // 场景开始（最高优先级，必须履行开场义务）
  | 'task_switch'      // 任务切换
  | 'presence_change'  // 角色进场/离场
  | 'emotion_shift'    // 情绪明显变化
  | 'long_silence'     // 长时间无互动
  | 'key_event'        // 关键事件
  | 'atmosphere';      // 氛围渲染

export interface NarratorPromptParams {
  scenario: TrainingScenario;
  presentCharacterIds: string[];  // 在场角色 ID
  studentRole?: string;           // 学生角色
  recentDialogues: DialogueMessage[];
  triggerType: NarratorTriggerType;
  triggerReason?: string;  // 触发的具体原因
  presenceEvents?: Array<{ characterId: string; characterName?: string; type: 'enter' | 'exit'; reason: string }>;
  emotionShifts?: Array<{ characterId: string; characterName: string; from: string; to: string }>;
}

/**
 * 构建解说员提示词
 * 
 * 解说员作为发言队列中的一个角色，和 NPC 统一调度
 */
export function buildNarratorPrompt(params: NarratorPromptParams): string {
  const { 
    scenario, 
    presentCharacterIds, 
    studentRole,
    recentDialogues, 
    triggerType, 
    triggerReason,
    presenceEvents,
    emotionShifts,
  } = params;
  
  // 在场角色列表
  const presentCharacters = scenario.characters.filter(c => presentCharacterIds.includes(c.id));
  let presentCharactersText = presentCharacters.map(c => 
    `- ${c.name}（${c.roleName || c.role}）${c.description ? `：${c.description}` : ''}`
  ).join('\n');
  
  // 加入学生角色
  if (studentRole) {
    presentCharactersText += `\n- 你（${studentRole}）`;
  }
  
  // 最近对话（最近 5 条）
  const recentDialoguesText = recentDialogues.slice(-5).map(d => 
    `${d.speakerId === 'student' ? '学生' : d.speakerName}: ${d.content.slice(0, 100)}${d.content.length > 100 ? '...' : ''}`
  ).join('\n') || '(暂无对话)';
  
  // 触发原因（根据触发类型生成）
  let triggerReasonText = '';
  switch (triggerType) {
    case 'scene_start':
      triggerReasonText = '场景开始，请履行开场义务：介绍时间地点、基本事实、在场角色、宣布开始发言';
      break;
      
    case 'task_switch':
      triggerReasonText = `任务阶段切换。${triggerReason || ''}`;
      break;
      
    case 'presence_change':
      if (presenceEvents && presenceEvents.length > 0) {
        const eventDesc = presenceEvents.map(e => 
          `${e.characterName}${e.type === 'enter' ? '进场' : '离场'}：${e.reason}`
        ).join('；');
        triggerReasonText = `角色在场状态变化：${eventDesc}`;
      }
      break;
      
    case 'emotion_shift':
      if (emotionShifts && emotionShifts.length > 0) {
        const changeDesc = emotionShifts.map(e => 
          `${e.characterName}的情绪从"${e.from}"变为"${e.to}"`
        ).join('；');
        triggerReasonText = `角色情绪变化：${changeDesc}`;
      }
      break;
      
    case 'long_silence':
      triggerReasonText = '对话陷入停滞，可以渲染氛围或提示';
      break;
      
    case 'key_event':
      triggerReasonText = `发生关键事件：${triggerReason || '场景出现重要变化'}`;
      break;
      
    case 'atmosphere':
      triggerReasonText = '渲染场景氛围';
      break;
      
    default:
      triggerReasonText = triggerReason || '根据当前情况解说';
  }
  
  return renderPromptTemplate('narrator', {
    triggerReason: triggerReasonText,
    scenarioDescription: scenario.description,
    presentCharactersText,
    recentDialoguesText,
  });
}
