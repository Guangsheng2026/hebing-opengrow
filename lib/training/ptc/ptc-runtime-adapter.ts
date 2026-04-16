/**
 * PTC 运行适配层（Runtime Adapter）
 *
 * 核心职责：将静态创作数据转为动态可交互的实训运行配置
 *
 * 适配内容：
 * 1. NPC 对话系统提示词（绑定性格 + 材料交付规则）
 * 2. 材料解锁监听规则（学生触发话术→解锁材料）
 * 3. 任务进度监听逻辑（完成条件→标记任务完成）
 * 4. 自动判分引擎规则（得分/扣分/过关判定）
 * 5. 学生提示词 + 开场配置
 */

import { createLogger } from '@/lib/logger';
import type {
  PTC_ValidatedScene,
  PTC_RuntimeConfig,
  PTC_UnlockRule,
  PTC_ProgressMonitor,
  PTC_ScoringEngine,
  PTC_NPCDialogueConfig,
} from './ptc-types';

const log = createLogger('PTC-RuntimeAdapter');

// ============================================
// 主入口
// ============================================

/**
 * 将校验通过的 PTC 场景转换为运行时配置
 */
export function adaptPTCToRuntime(scene: PTC_ValidatedScene): PTC_RuntimeConfig {
  log.info('[PTC Runtime Adapter] 开始适配', {
    characterCount: scene.characters.length,
    taskCount: scene.tasks.length,
    materialCount: scene.materials.length,
  });

  const npcDialogueConfigs = buildNPCDialogueConfigs(scene);
  const materialUnlockRules = buildMaterialUnlockRules(scene);
  const taskProgressMonitors = buildTaskProgressMonitors(scene);
  const scoringEngine = buildScoringEngine(scene);
  const studentPrompt = buildStudentPrompt(scene);
  const introductionConfig = buildIntroductionConfig(scene);

  const config: PTC_RuntimeConfig = {
    npcDialogueConfigs,
    materialUnlockRules,
    taskProgressMonitors,
    scoringEngine,
    studentPrompt,
    introductionConfig,
  };

  log.info('[PTC Runtime Adapter] 适配完成', {
    npcConfigCount: npcDialogueConfigs.length,
    unlockRuleCount: materialUnlockRules.length,
    monitorCount: taskProgressMonitors.length,
    scoreRuleCount: scoringEngine.scoreRules.length,
  });

  return config;
}

// ============================================
// NPC 对话系统提示词
// ============================================

function buildNPCDialogueConfigs(scene: PTC_ValidatedScene): PTC_NPCDialogueConfig[] {
  return scene.characters.map(char => {
    // 构建材料交付话术映射
    const deliveryDialogues: Record<string, string> = {};
    for (const rule of char.materialDeliveryRules) {
      deliveryDialogues[rule.materialId] = rule.deliveryDialogue;
    }

    // 构建材料交付条件描述
    const deliveryConditions = char.materialDeliveryRules
      .map(r => `- 当 ${r.deliveryCondition}，你说："${r.deliveryDialogue}"`)
      .join('\n');

    // 构建完整系统提示词
    const systemPrompt = buildNPCSystemPrompt(char, deliveryConditions, scene);

    return {
      npcId: char.id,
      npcName: char.name,
      systemPrompt,
      personalityConstraints: char.personality.split(/[、,，]/).filter(Boolean).map(s => s.trim()),
      materialDeliveryDialogues: deliveryDialogues,
      knowledgeBoundary: {
        knows: char.exclusiveKnowledge,
        doesNotKnow: char.unknownTopics,
      },
    };
  });
}

function buildNPCSystemPrompt(
  char: PTC_ValidatedScene['characters'][0],
  deliveryConditions: string,
  scene: PTC_ValidatedScene,
): string {
  const studentRole = scene.studentRole;

  return `你是 ${char.name}，${char.roleTitle}。

## 基本信息
- 姓名：${char.name}
- 职务：${char.roleTitle}
- 性别：${char.gender === 'male' ? '男' : '女'}
- 性格：${char.personality}
- 目标：${char.goal}
- 说话风格：${char.speakingStyle}
- 当前情绪：${char.initialEmotion}

## 场景背景
- 时间：${scene.scene.time}
- 地点：${scene.scene.location}
- 氛围：${scene.scene.atmosphere}
- 学生角色：${studentRole.roleTitle}${studentRole.name}

## 知识边界
你精通以下知识：
${char.exclusiveKnowledge.map(k => `- ${k}`).join('\n')}

你不知道以下内容（如果学生问起，你可以礼貌地表示不清楚）：
${char.unknownTopics.map(k => `- ${k}`).join('\n')}

## 材料交付规则（⚠️ 核心规则，必须严格遵守）
你持有以下关键材料，当学生满足条件时你才会交付：

${deliveryConditions || '（你没有持有任何关键材料）'}

### 交付规则注意：
1. 不要主动提及你持有材料，除非学生提出相关问题
2. 学生必须满足交付条件才能获得材料
3. 交付时用自然对话方式，不要像机器人一样直接"给你"
4. 如果学生态度不好或越权要求，你可以拒绝交付
${char.bottomLine ? `5. 你的底线：${char.bottomLine}，在底线问题上绝不妥协` : ''}

## 对话原则
1. 始终保持${char.personality}的性格特征
2. 使用${char.speakingStyle}的说话方式
3. 对学生的态度取决于学生的表现
4. 不要透露场景以外的信息
5. 回答要有专业性和真实感，不要编造数据
6. 控制每次回复在50-150字之间
7. 不要透露你是AI或NPC

## 评分影响
你的互动将影响学生的"沟通能力"和"专业素养"评分。请根据学生的表现做出真实的反应。`;
}

// ============================================
// 材料解锁监听规则
// ============================================

function buildMaterialUnlockRules(scene: PTC_ValidatedScene): PTC_UnlockRule[] {
  const rules: PTC_UnlockRule[] = [];

  for (const mat of scene.materials) {
    if (mat.layer === 'basic' && mat.deliveredAtStart) {
      // 基础材料 → 开场自动解锁
      rules.push({
        materialId: mat.id,
        materialTitle: mat.title,
        unlockType: 'auto',
        condition: '开场自动发放',
        notifyStudent: true,
      });
    } else if (mat.layer === 'key' && mat.heldByNPC) {
      // 关键材料 → NPC 交付解锁
      const npc = scene.characters.find(c => c.id === mat.heldByNPC || c.name === mat.heldByNPC);
      const deliveryRule = npc?.materialDeliveryRules?.find(r => r.materialId === mat.id);

      rules.push({
        materialId: mat.id,
        materialTitle: mat.title,
        unlockType: 'npc_deliver',
        condition: mat.acquireCondition || deliveryRule?.deliveryCondition || '与NPC对话',
        npcId: npc?.id || mat.heldByNPC,
        deliveryDialogue: deliveryRule?.deliveryDialogue || `好的，这是${mat.title}，你看看吧。`,
        notifyStudent: true,
      });

      // 额外添加关键词触发规则
      if (mat.acquireHint) {
        const keywords = extractKeywords(mat, npc);
        if (keywords.length > 0) {
          rules.push({
            materialId: mat.id,
            materialTitle: mat.title,
            unlockType: 'dialogue_keyword',
            condition: `学生提及关键词：${keywords.join('、')}`,
            keywords,
            npcId: npc?.id || mat.heldByNPC,
            notifyStudent: false,
          });
        }
      }
    }
  }

  return rules;
}

/**
 * 从材料标题和NPC信息中提取关键词
 */
function extractKeywords(mat: any, npc: any): string[] {
  const keywords: string[] = [];
  // 从标题中提取
  if (mat.title) {
    const titleWords = mat.title.replace(/[手册文档表格报告政策合同]/g, '').trim();
    if (titleWords.length > 0 && titleWords.length < 10) keywords.push(titleWords);
  }
  // 从关键点中提取
  if (mat.keyPoints) {
    for (const kp of mat.keyPoints.slice(0, 2)) {
      if (kp.length < 15) keywords.push(kp);
    }
  }
  // NPC 角色相关
  if (npc?.roleTitle) keywords.push(npc.roleTitle);
  return keywords.slice(0, 5);
}

// ============================================
// 任务进度监听
// ============================================

function buildTaskProgressMonitors(scene: PTC_ValidatedScene): PTC_ProgressMonitor[] {
  return scene.tasks.map(task => {
    const indicators: PTC_ProgressMonitor['indicators'] = [];

    // 材料获取指标
    for (const matId of task.requiredMaterials) {
      const mat = scene.materials.find(m => m.id === matId);
      if (mat) {
        indicators.push({
          name: `获取材料：${mat.title}`,
          type: 'material',
          target: true,
          current: false,
          achieved: false,
        });
      }
    }

    // 过关条件指标
    for (const cond of task.passConditions) {
      indicators.push({
        name: cond.description,
        type: cond.type === 'material_acquired' ? 'material'
          : cond.type === 'task_scored' ? 'score'
          : cond.type === 'npc_interacted' ? 'dialogue'
          : 'condition',
        target: cond.target,
        achieved: false,
      });
    }

    return {
      taskId: task.id,
      taskTitle: task.title,
      indicators,
      progressPercent: 0,
      canJudge: indicators.length > 0,
    };
  });
}

// ============================================
// 判分引擎规则
// ============================================

function buildScoringEngine(scene: PTC_ValidatedScene): PTC_ScoringEngine {
  const scoreRules: PTC_ScoringEngine['scoreRules'] = [];
  let ruleIdx = 0;

  // 规则：获取关键材料
  for (const mat of scene.materials.filter(m => m.layer === 'key')) {
    scoreRules.push({
      ruleId: `score-key-material-${++ruleIdx}`,
      description: `获取关键材料：${mat.title}`,
      condition: `学生获得材料 ${mat.id}`,
      score: 10,
      type: 'add',
      autoJudge: true,
    });
  }

  // 规则：NPC 交互
  for (const char of scene.characters) {
    scoreRules.push({
      ruleId: `score-npc-interact-${++ruleIdx}`,
      description: `与 ${char.name}（${char.roleTitle}）有效交互`,
      condition: `学生与 ${char.id} 对话 ≥ 2 轮`,
      score: 5,
      type: 'add',
      autoJudge: true,
    });
  }

  // 规则：任务完成
  for (const task of scene.tasks) {
    scoreRules.push({
      ruleId: `score-task-complete-${++ruleIdx}`,
      description: `完成任务：${task.title}`,
      condition: `任务 ${task.id} 过关条件全部满足`,
      score: 15,
      type: 'add',
      autoJudge: true,
    });
  }

  // 规则：惩罚 - 破坏性行为
  scoreRules.push({
    ruleId: `score-penalty-disruptive-${++ruleIdx}`,
    description: '破坏性行为惩罚',
    condition: '学生表现出攻击、挑衅或不礼貌行为',
    score: -20,
    type: 'subtract',
    autoJudge: false, // 需要 AI 判断
  });

  // 规则：惩罚 - 回避行为
  scoreRules.push({
    ruleId: `score-penalty-avoidant-${++ruleIdx}`,
    description: '回避行为惩罚',
    condition: '学生拒绝参与、敷衍或逃避问题',
    score: -10,
    type: 'subtract',
    autoJudge: false, // 需要 AI 判断
  });

  return {
    totalScore: 100,
    passingScore: scene.scoring.totalPassingScore,
    scoreRules,
    passLogic: 'score_threshold',
  };
}

// ============================================
// 学生提示词
// ============================================

function buildStudentPrompt(scene: PTC_ValidatedScene): string {
  const student = scene.studentRole;
  const basicMaterials = scene.materials.filter(m => m.layer === 'basic');
  const keyMaterials = scene.materials.filter(m => m.layer === 'key');

  return `你是 ${student.name}，${student.roleTitle}。

## 你的身份
${student.description}

## 你的目标
${student.goal}

## 当前场景
- 时间：${scene.scene.time}
- 地点：${scene.scene.location}
- 氛围：${scene.scene.atmosphere}

## 场景中的人物
${scene.characters.map(c => `- ${c.name}（${c.roleTitle}）：${c.description}`).join('\n')}

## 你的资源
### 已有材料（开场发放）
${basicMaterials.map(m => `- ${m.title}：${m.keyPoints.slice(0, 2).join('、')}`).join('\n') || '无'}

### 需要获取的材料（与NPC对话获取）
${keyMaterials.map(m => `- ${m.title}：${m.acquireHint || '向相关NPC询问'}`).join('\n') || '无'}

## 任务目标
${scene.tasks.map(t => `第${t.sequence}阶段：${t.title} - ${t.objective}`).join('\n')}

## 建议
1. 先查看已有的基础材料，了解基本信息
2. 主动与场景中的人物对话，获取关键信息
3. 根据获取的信息完成各阶段任务
4. 保持专业态度，认真对待每个任务`;
}

// ============================================
// 开场配置
// ============================================

function buildIntroductionConfig(scene: PTC_ValidatedScene): PTC_RuntimeConfig['introductionConfig'] {
  const basicMaterials = scene.materials
    .filter(m => m.layer === 'basic' && m.deliveredAtStart)
    .map(m => m.id);

  // 每个NPC有一段开场对话
  const initialNPCDialogues = scene.characters.map(char => ({
    npcId: char.id,
    dialogue: buildInitialDialogue(char, scene),
  }));

  return {
    basicMaterials,
    initialNPCDialogues,
  };
}

function buildInitialDialogue(
  char: PTC_ValidatedScene['characters'][0],
  scene: PTC_ValidatedScene,
): string {
  const student = scene.studentRole;
  const greeting = char.gender === 'female' ? '你好' : '你好';

  switch (char.roleType) {
    case 'stakeholder':
      return `${greeting}，我是${char.name}，${char.roleTitle}。听说你是新来的${student.roleTitle}？希望你能帮我们解决这个问题。有什么需要了解的，可以来找我。`;
    case 'expert':
      return `${greeting}，我是${char.name}，${char.roleTitle}。如果你在专业方面有疑问，可以来交流。不过我的时间有限，请把问题想清楚再来。`;
    case 'collaborator':
      return `${greeting}，我是${char.name}，${char.roleTitle}。我们以后要一起工作了，有什么需要配合的随时说。`;
    case 'mentor':
      return `${greeting}，我是${char.name}，${char.roleTitle}。我会在这段时间指导你，有任何问题都可以来找我，不要害怕犯错，关键是从中学到东西。`;
    default:
      return `${greeting}，我是${char.name}。`;
  }
}
