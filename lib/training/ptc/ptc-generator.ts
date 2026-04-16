/**
 * PTC 全域生成层（Full Content Generator）
 *
 * 核心策略：
 * 1. 需求解构：复用 demand-analyzer 的规则引擎（快速、可靠）
 * 2. 一次 LLM 调用：生成完整 PTC_RawScene，强化 prompt 约束
 * 3. 失败兜底：规则引擎生成基础数据，LLM 增强补充
 *
 * 与旧版 simple-scenario-generator 的核心差异：
 * - 材料分层：basic（开场发放）+ key（NPC持有）
 * - NPC 绑定材料：每个 key 材料必须有 heldByNPC + acquireCondition
 * - 量化过关：passScore + passConditions（系统可自动判定）
 * - 三图提示词：封面 + 场地 + NPC立绘，缺一不可
 */

import { createLogger } from '@/lib/logger';
import type {
  PTC_DemandInput,
  PTC_DemandOutput,
  PTC_RawScene,
  PTC_MaterialDef,
  PTC_CharacterDef,
  PTC_TaskDef,
  PTC_ImagePrompts,
  PTC_ScoringDef,
  PTC_PassCondition,
} from './ptc-types';
import {
  analyzeDemand,
  type DemandAnalysisInput,
  type DemandAnalysisResult,
} from '../demand-analyzer';
import type { FactList, RGCTriple } from '../types';

const log = createLogger('PTC-Generator');

// ============================================
// AI 一次生成的输出格式（PTC 强化版）
// ============================================

interface PTC_AIOutput {
  sceneType: string;
  difficulty: 'easy' | 'medium' | 'hard';
  studentRole: {
    name: string;
    roleTitle: string;
    description: string;
    goal: string;
    gender?: 'male' | 'female';
  };
  scene: {
    title: string;
    background: string;
    time: string;
    location: string;
    atmosphere: string;
  };
  characters: Array<{
    name: string;
    roleTitle: string;
    roleType: 'stakeholder' | 'expert' | 'collaborator' | 'mentor';
    gender: 'male' | 'female';
    description: string;
    personality: string;
    goal: string;
    speakingStyle: string;
    initialEmotion: string;
    portraitPrompt: string;
    exclusiveKnowledge: string[];
    unknownTopics: string[];
    bottomLine?: string;
    heldMaterialIds?: string[];
    materialDeliveryRules?: Array<{
      materialId: string;
      deliveryCondition: string;
      deliveryDialogue: string;
    }>;
  }>;
  materials: Array<{
    id: string;
    title: string;
    type: string;
    content: string;
    keyPoints: string[];
    layer: 'basic' | 'key';
    heldByNPC?: string;
    acquireCondition?: string;
    acquireHint?: string;
  }>;
  tasks: Array<{
    title: string;
    description: string;
    type: 'choice' | 'input' | 'discussion' | 'operation' | 'analysis';
    objective: string;
    keyPoints: string[];
    sequence: number;
    requiredMaterials: string[];
    passScore: number;
    passConditions: Array<{
      type: 'material_acquired' | 'task_scored' | 'npc_interacted' | 'dialogue_count';
      description: string;
      target: number | string | boolean;
    }>;
    successConditions: string[];
    failureConditions: string[];
    scoringDimensions: Array<{
      name: string;
      description: string;
      maxScore: number;
      weight: number;
    }>;
    assessesCapabilities: Array<{
      dimensionId: string;
      weight: number;
    }>;
  }>;
  scoring: {
    knowledgePoints: string[];
    capabilityDimensions: Array<{
      dimensionId: string;
      dimensionName: string;
      weight: number;
      maxScore: number;
      passingScore: number;
    }>;
    totalPassingScore: number;
    gradeThresholds: {
      excellent: number;
      good: number;
      pass: number;
    };
  };
  imagePrompts: {
    cover: string;
    venue: string;
    portraits: Array<{
      characterName: string;
      prompt: string;
    }>;
  };
}

// ============================================
// 主入口
// ============================================

export interface PTCGenerateOptions {
  demandOutput: PTC_DemandOutput;
  demandAnalysis: DemandAnalysisResult;
  taskCount?: number;
  customHeaders?: Record<string, string>;
}

/**
 * 生成 PTC 场景
 */
export async function generatePTCScene(
  options: PTCGenerateOptions & { userInput?: string },
): Promise<{ scene: PTC_RawScene; generationMode: 'ai' | 'rule' }> {
  const { demandOutput, demandAnalysis, taskCount = 4, customHeaders, userInput } = options;
  const startTime = Date.now();

  log.info('[PTC Generator] 开始生成', { domain: demandOutput.domain });

  // Step 1: 尝试 AI 生成完整 PTC 场景
  const aiResult = await tryPTCAIGeneration(demandOutput, demandAnalysis, taskCount, customHeaders);

  if (aiResult) {
    const scene = buildPTCSceneFromAI(aiResult, demandOutput);
    log.info('[PTC Generator] AI 生成成功', {
      characterCount: scene.characters.length,
      taskCount: scene.tasks.length,
      materialCount: scene.materials.length,
      time: Date.now() - startTime,
    });
    return { scene, generationMode: 'ai' };
  }

  // Step 2: AI 失败 → 规则引擎兜底（纯逻辑构建，不依赖 RGC）
  log.info('[PTC Generator] AI 生成失败，使用规则引擎兜底');
  const scene = buildPTCSceneFromRules(demandOutput, taskCount, userInput);
  log.info('[PTC Generator] 规则引擎生成完成', {
    characterCount: scene.characters.length,
    taskCount: scene.tasks.length,
    materialCount: scene.materials.length,
    time: Date.now() - startTime,
  });
  return { scene, generationMode: 'rule' };
}

// ============================================
// AI 生成（强化 Prompt）
// ============================================

async function tryPTCAIGeneration(
  demand: PTC_DemandOutput,
  demandAnalysis: DemandAnalysisResult,
  taskCount: number,
  customHeaders?: Record<string, string>,
): Promise<PTC_AIOutput | null> {
  try {
    const { callLLM } = await import('@/lib/ai/llm');
    const { resolveModel } = await import('@/lib/server/resolve-model');
    const resolved = resolveModel({});

    const systemPrompt = `你是一个实训场景设计专家。请根据用户需求，一次性设计出完整的实训场景。
输出严格的 JSON 格式，不要输出任何其他内容。你必须输出所有字段，缺一不可。

设计原则：
- 完全基于用户描述的真实场景来设计，不要套用任何预设范式
- 角色关系、互动模式、规则约束都应该从场景本身的逻辑自然推导
- 每个角色的行为和对话都应该像真实职场/场景中的人，而不是按模板表演`;

    const userPrompt = `请设计以下实训场景：

**用户需求**：${demand.domain}实训场景${demand.objectives.length > 0 ? '，目标：' + demand.objectives.join('、') : ''}
**学生角色**：${demand.studentRole || '学员'}
**专业领域**：${demand.domain}
**学习目标**：${demand.objectives.length > 0 ? demand.objectives.join('、') : '掌握专业实践能力'}
**难度**：${demand.difficulty}
**任务数量**：${taskCount}

---

## ⚠️ 核心约束（必须严格遵守！违反任何一条将导致生成失败）

### 约束 1：材料必须分层
materials 数组中的每个材料必须有 layer 字段：
- "basic"：基础材料，学生一开始就能看到（如操作手册、产品说明、政策文件）
- "key"：关键材料，由 NPC 持有，学生必须与 NPC 对话才能获取（如内部定价、客户隐私、核心数据）

### 约束 2：key 材料必须绑定 NPC
每个 layer 为 "key" 的材料必须指定：
- heldByNPC：哪个 NPC 角色名持有此材料
- acquireCondition：学生需要说什么或做什么才能获取此材料
- acquireHint：获取提示（暗示学生可以从哪方面入手）

### 约束 3：NPC 必须有材料交付规则
characters 数组中每个 NPC 必须有：
- heldMaterialIds：该 NPC 持有的 key 材料ID列表
- materialDeliveryRules：每个材料的交付条件和交付台词

### 约束 4：任务必须关联材料且过关量化
每个 task 必须有：
- requiredMaterials：完成此任务需要获取哪些材料ID
- passScore：过关分数阈值（0-100）
- passConditions：量化过关条件（类型必须是 material_acquired/task_scored/npc_interacted/dialogue_count）

### 约束 5：三图提示词缺一不可
imagePrompts 必须包含：
- cover：封面图提示词（场景整体视觉，16:9）
- venue：场地/背景图提示词（场景环境，16:9）
- portraits：每个 NPC 的立绘提示词（角色外貌+穿着+姿态，3:4 透明底）

### 约束 6：NPC 立绘提示词必须具体
每个 portrait prompt 必须包含：性别、年龄段、发型、面部特征、穿着打扮、姿态、表情

---

## 输出 JSON 格式

{
  "sceneType": "场景类型",
  "difficulty": "easy/medium/hard",
  "studentRole": {
    "name": "学生角色名",
    "roleTitle": "职务名称",
    "description": "角色描述",
    "goal": "核心目标",
    "gender": "male/female"
  },
  "scene": {
    "title": "场景标题",
    "background": "场景背景故事（200-300字，交代来龙去脉）",
    "time": "具体时间（如：周一上午9点）",
    "location": "具体地点（如：XX公司会议室）",
    "atmosphere": "氛围描述"
  },
  "characters": [
    {
      "name": "NPC姓名",
      "roleTitle": "职务",
      "roleType": "stakeholder/expert/collaborator/mentor",
      "gender": "male/female",
      "description": "角色描述",
      "personality": "性格特点",
      "goal": "这个NPC的目标",
      "speakingStyle": "说话风格",
      "initialEmotion": "初始情绪",
      "portraitPrompt": "立绘提示词（中文，包含外貌+穿着+姿态，如：30岁男性，短发，戴眼镜，穿深蓝色西装，站姿，表情严肃）",
      "exclusiveKnowledge": ["该NPC知道的信息1", "该NPC知道的信息2"],
      "unknownTopics": ["该NPC不知道的话题1"],
      "bottomLine": "该NPC绝不让步的条件",
      "heldMaterialIds": ["material-key-1"],
      "materialDeliveryRules": [
        {
          "materialId": "material-key-1",
          "deliveryCondition": "学生提到需要了解内部定价信息时",
          "deliveryDialogue": "既然你需要了解定价，我这里有一份内部价格表，你看看吧。"
        }
      ]
    }
  ],
  "materials": [
    {
      "id": "material-basic-1",
      "title": "基础材料标题（如产品手册）",
      "type": "文档/合同/政策/表格/报告/手册",
      "content": "材料完整内容（Markdown格式，信息要具体可用，至少200字）",
      "keyPoints": ["关键要点1", "关键要点2"],
      "layer": "basic",
      "heldByNPC": null,
      "acquireCondition": null,
      "acquireHint": null
    },
    {
      "id": "material-key-1",
      "title": "关键材料标题（如内部定价表）",
      "type": "文档/合同/政策/表格/报告",
      "content": "材料完整内容（Markdown格式，至少200字，包含关键数据）",
      "keyPoints": ["关键要点1", "关键要点2"],
      "layer": "key",
      "heldByNPC": "NPC姓名",
      "acquireCondition": "学生需要向该NPC说明需要此材料的原因",
      "acquireHint": "可以尝试向该NPC询问关于价格/数据的详细信息"
    }
  ],
  "tasks": [
    {
      "title": "任务标题",
      "description": "任务描述（100-200字）",
      "type": "choice/input/discussion/operation/analysis",
      "objective": "任务目标",
      "keyPoints": ["要点1", "要点2"],
      "sequence": 1,
      "requiredMaterials": ["material-basic-1", "material-key-1"],
      "passScore": 60,
      "passConditions": [
        {"type": "material_acquired", "description": "获取内部定价表", "target": true},
        {"type": "dialogue_count", "description": "与至少2个NPC交互", "target": 2},
        {"type": "task_scored", "description": "任务得分≥60分", "target": 60}
      ],
      "successConditions": ["成功条件1", "成功条件2"],
      "failureConditions": ["失败条件1", "失败条件2"],
      "scoringDimensions": [
        {"name": "专业知识", "description": "对专业知识的掌握程度", "maxScore": 40, "weight": 0.4},
        {"name": "沟通能力", "description": "与NPC沟通的效率和效果", "maxScore": 30, "weight": 0.3},
        {"name": "问题解决", "description": "解决问题的方法和效果", "maxScore": 30, "weight": 0.3}
      ],
      "assessesCapabilities": [
        {"dimensionId": "practical_operation", "weight": 0.35},
        {"dimensionId": "communication", "weight": 0.35},
        {"dimensionId": "problem_solving", "weight": 0.3}
      ]
    }
  ],
  "scoring": {
    "knowledgePoints": ["知识点1", "知识点2", "知识点3"],
    "capabilityDimensions": [
      {"dimensionId": "practical_operation", "dimensionName": "实践操作能力", "weight": 0.35, "maxScore": 100, "passingScore": 60},
      {"dimensionId": "communication", "dimensionName": "沟通表达能力", "weight": 0.35, "maxScore": 100, "passingScore": 60},
      {"dimensionId": "problem_solving", "dimensionName": "问题解决能力", "weight": 0.3, "maxScore": 100, "passingScore": 60}
    ],
    "totalPassingScore": 60,
    "gradeThresholds": {"excellent": 85, "good": 75, "pass": 60}
  },
  "imagePrompts": {
    "cover": "封面图提示词（场景整体视觉，16:9比例，如：现代办公室内部，会议桌上放着文件，窗明几净，专业商务风格）",
    "venue": "场地背景图提示词（场景环境，16:9比例，如：开放式办公区域，多个工位，电脑屏幕显示数据，白板上贴着便利贴）",
    "portraits": [
      {"characterName": "NPC姓名", "prompt": "立绘提示词（3:4比例，透明背景，如：30岁中国男性，短发利落，戴银框眼镜，穿深蓝色西装白色衬衫，双臂抱胸站姿，表情严肃专业）"}
    ]
  }
}

---

## 设计原则

1. 信息差是核心：学生必须通过与NPC对话才能获取关键信息，不能所有材料都直接看到
2. basic 材料占 40%，key 材料占 60%（至少2个key材料）
3. 任务间有递进关系：后面的任务需要前面获取的材料
4. NPC各有立场：不是所有NPC都愿意主动提供信息，有的需要学生说服
5. 过关条件可量化：系统可以自动判断（不需要人工审核）
6. 生成 2-3 个 NPC，每个 NPC 至少持有 1 个 key 材料
7. 材料内容必须具体可用，不能是空话`;

    const LLM_TIMEOUT_MS = 60_000; // 60 秒超时

    let result;
    try {
      result = await Promise.race([
        callLLM(
          {
            model: resolved.model,
            system: systemPrompt,
            prompt: userPrompt,
            maxOutputTokens: 16384,
          },
          'ptc-scenario-generation',
          { retries: 1 },
        ),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('PTC LLM generation timeout after 2min')), LLM_TIMEOUT_MS)
        ),
      ]);
    } catch (llmError: any) {
      log.warn('[PTC AI] LLM 调用失败或超时，走兜底', { error: llmError?.message });
      return null;
    }

    let text = result.text.trim();
    if (text.startsWith('```json')) text = text.slice(7);
    else if (text.startsWith('```')) text = text.slice(3);
    if (text.endsWith('```')) text = text.slice(0, -3);
    text = text.trim();

    const parsed = JSON.parse(text);

    // 基础校验
    if (!parsed.scene || !parsed.characters || !parsed.tasks || !parsed.materials) {
      log.warn('[PTC AI] 输出缺少必要字段');
      return null;
    }
    if (parsed.characters.length === 0 || parsed.tasks.length === 0) {
      log.warn('[PTC AI] 角色或任务为空');
      return null;
    }

    return parsed as PTC_AIOutput;
  } catch (err) {
    log.warn('[PTC AI] AI 生成失败，使用规则引擎兜底', {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

// ============================================
// 从 AI 输出构建 PTC_RawScene
// ============================================

function buildPTCSceneFromAI(ai: PTC_AIOutput, demand: PTC_DemandOutput): PTC_RawScene {
  const characters: PTC_CharacterDef[] = ai.characters.map((char, idx) => ({
    id: `npc-${idx + 1}`,
    name: char.name,
    roleTitle: char.roleTitle,
    roleType: char.roleType,
    gender: char.gender,
    description: char.description,
    personality: char.personality,
    goal: char.goal,
    speakingStyle: char.speakingStyle,
    initialEmotion: char.initialEmotion,
    portraitPrompt: char.portraitPrompt || `${char.gender === 'male' ? '男性' : '女性'}，${char.roleTitle}，专业形象`,
    heldMaterials: char.heldMaterialIds || [],
    materialDeliveryRules: char.materialDeliveryRules || [],
    exclusiveKnowledge: char.exclusiveKnowledge || [],
    unknownTopics: char.unknownTopics || [],
    bottomLine: char.bottomLine,
  }));

  // 补全材料的 heldByNPC（AI 可能只填了 material 端，没填 character 端）
  const materials: PTC_MaterialDef[] = (ai.materials || []).map((mat, idx) => ({
    id: mat.id || `material-${idx + 1}`,
    title: mat.title,
    type: mat.type,
    content: mat.content,
    keyPoints: mat.keyPoints || [],
    layer: mat.layer || (mat.heldByNPC ? 'key' : 'basic'),
    deliveredAtStart: mat.layer === 'basic' || !mat.heldByNPC,
    heldByNPC: mat.heldByNPC ? findNPCIdByName(characters, mat.heldByNPC) : undefined,
    acquireCondition: mat.acquireCondition,
    acquireHint: mat.acquireHint,
  }));

  // 补全 NPC 的 heldMaterials 和 deliveryRules（反向绑定）
  for (const char of characters) {
    if (!char.heldMaterials || char.heldMaterials.length === 0) {
      const heldByThisNPC = materials.filter(m => m.heldByNPC === char.id || m.heldByNPC === char.name);
      char.heldMaterials = heldByThisNPC.map(m => m.id);
      if (!char.materialDeliveryRules || char.materialDeliveryRules.length === 0) {
        char.materialDeliveryRules = heldByThisNPC.map(m => ({
          materialId: m.id,
          deliveryCondition: m.acquireCondition || `学生向${char.name}询问关于${m.title}的信息`,
          deliveryDialogue: `好的，我这里有${m.title}，你可以看看。`,
        }));
      }
    }
  }

  const tasks: PTC_TaskDef[] = ai.tasks.map((task, idx) => ({
    id: `task-${idx + 1}`,
    title: task.title,
    description: task.description,
    type: task.type,
    objective: task.objective,
    keyPoints: task.keyPoints || [],
    sequence: task.sequence || idx + 1,
    requiredMaterials: task.requiredMaterials || [],
    passConditions: task.passConditions || [],
    passScore: task.passScore || 60,
    successConditions: task.successConditions || [],
    failureConditions: task.failureConditions || [],
    scoringDimensions: task.scoringDimensions || [
      { name: '专业知识', description: '知识掌握程度', maxScore: 40, weight: 0.4 },
      { name: '沟通能力', description: '沟通效率和效果', maxScore: 30, weight: 0.3 },
      { name: '问题解决', description: '解决方法和效果', maxScore: 30, weight: 0.3 },
    ],
    assessesCapabilities: task.assessesCapabilities || [
      { dimensionId: 'practical_operation', weight: 0.5 },
      { dimensionId: 'communication', weight: 0.5 },
    ],
  }));

  const scoring: PTC_ScoringDef = ai.scoring || {
    knowledgePoints: tasks.flatMap(t => t.keyPoints).slice(0, 5),
    capabilityDimensions: [
      { dimensionId: 'practical_operation', dimensionName: '实践操作能力', weight: 0.35, maxScore: 100, passingScore: 60 },
      { dimensionId: 'communication', dimensionName: '沟通表达能力', weight: 0.35, maxScore: 100, passingScore: 60 },
      { dimensionId: 'problem_solving', dimensionName: '问题解决能力', weight: 0.3, maxScore: 100, passingScore: 60 },
    ],
    totalPassingScore: 60,
    gradeThresholds: { excellent: 85, good: 75, pass: 60 },
  };

  const imagePrompts: PTC_ImagePrompts = {
    cover: ai.imagePrompts?.cover || `${ai.scene.title}，专业教材封面风格`,
    venue: ai.imagePrompts?.venue || `${ai.scene.location}，${ai.scene.atmosphere}`,
    portraits: characters.map(char => {
      const aiPortrait = ai.imagePrompts?.portraits?.find(p => p.characterName === char.name);
      return {
        characterId: char.id,
        characterName: char.name,
        prompt: aiPortrait?.prompt || char.portraitPrompt,
      };
    }),
  };

  return {
    scene: ai.scene,
    studentRole: ai.studentRole,
    characters,
    tasks,
    materials,
    scoring,
    imagePrompts,
    difficulty: ai.difficulty || demand.difficulty,
    domain: ai.sceneType || demand.domain,
  };
}

// ============================================
// 规则引擎兜底（纯逻辑构建，不依赖 RGC/Worldbook/TaskGenerator）
// ============================================

function buildPTCSceneFromRules(
  demand: PTC_DemandOutput,
  taskCount: number,
  userInput?: string,
): PTC_RawScene {
  // ---- 角色 ----
  const npcRoles = demand.npcRoles.length > 0
    ? demand.npcRoles
    : [
        { name: '导师', roleTitle: '指导老师', roleType: 'mentor' as const },
        { name: '客户', roleTitle: '服务对象', roleType: 'stakeholder' as const },
      ];

  const validRoleTypes = ['stakeholder', 'expert', 'collaborator', 'mentor'] as const;
  type ValidRoleType = typeof validRoleTypes[number];

  const npcCharacters: PTC_CharacterDef[] = npcRoles.map((role, idx) => {
    const rawRoleType = role.roleType || (idx === 0 ? 'stakeholder' : 'collaborator');
    const roleType: ValidRoleType = validRoleTypes.includes(rawRoleType as ValidRoleType)
      ? (rawRoleType as ValidRoleType)
      : 'collaborator';

    return {
      id: `npc-${idx + 1}`,
      name: role.name,
      roleTitle: role.roleTitle || role.name,
      roleType,
      gender: (idx % 2 === 0 ? 'male' : 'female') as 'male' | 'female',
      description: `${demand.domain}领域的${role.roleTitle || role.name}，与学生互动并提供专业指导`,
      personality: '专业、耐心',
      goal: `在${demand.domain}实训中扮演${role.roleTitle || role.name}角色`,
      speakingStyle: '正式但友好',
      initialEmotion: 'calm' as const,
      portraitPrompt: `${idx % 2 === 0 ? '男性' : '女性'}，${role.roleTitle || role.name}，${demand.domain}领域专业人士，职业装，专业自信的表情`,
      heldMaterials: [],
      materialDeliveryRules: [],
      exclusiveKnowledge: demand.focusPoints.slice(idx * 2, idx * 2 + 3),
      unknownTopics: [],
    };
  });

  // ---- 材料 ----
  const basicMaterials: PTC_MaterialDef[] = [
    {
      id: 'material-basic-1',
      title: `${demand.domain}基础知识手册`,
      type: '手册',
      content: `# ${demand.domain}基础知识手册\n\n本手册包含${demand.domain}领域的基础知识和操作规范。\n\n## 核心概念\n${demand.focusPoints.map((fp, i) => `${i + 1}. ${fp}`).join('\n')}\n\n## 操作规范\n请根据规范要求执行相关操作。`,
      keyPoints: demand.focusPoints.slice(0, 3),
      layer: 'basic' as const,
      deliveredAtStart: true,
    },
    {
      id: 'material-basic-2',
      title: '工作流程指南',
      type: '文档',
      content: `# 工作流程指南\n\n标准工作流程和注意事项。\n\n## 流程步骤\n1. 了解需求\n2. 分析问题\n3. 制定方案\n4. 执行验证\n5. 总结反馈`,
      keyPoints: ['按流程执行', '注意规范', '及时反馈'],
      layer: 'basic' as const,
      deliveredAtStart: true,
    },
  ];

  const keyMaterials: PTC_MaterialDef[] = npcCharacters.map((npc, idx) => ({
    id: `material-key-${idx + 1}`,
    title: `${npc.roleTitle}专属资料`,
    type: '文档',
    content: `# ${npc.roleTitle}专属资料\n\n这是${npc.name}持有的关键信息，包含专业数据和内部资料。\n\n## 关键数据\n${npc.exclusiveKnowledge.slice(0, 3).map(k => `- ${k}`).join('\n')}`,
    keyPoints: npc.exclusiveKnowledge.slice(0, 2),
    layer: 'key' as const,
    deliveredAtStart: false,
    heldByNPC: npc.id,
    acquireCondition: `向${npc.name}说明需要了解相关${demand.domain}信息`,
    acquireHint: `可以尝试向${npc.name}询问专业问题，表达你的学习需求`,
  }));

  const materials = [...basicMaterials, ...keyMaterials];

  // 更新 NPC 的持有材料
  for (const npc of npcCharacters) {
    const npcKeyMats = keyMaterials.filter(m => m.heldByNPC === npc.id);
    npc.heldMaterials = npcKeyMats.map(m => m.id);
    npc.materialDeliveryRules = npcKeyMats.map(m => ({
      materialId: m.id,
      deliveryCondition: m.acquireCondition || `向${npc.name}询问`,
      deliveryDialogue: `好的，我这里有相关资料，你可以参考。`,
    }));
  }

  // ---- 任务 ----
  const tasks: PTC_TaskDef[] = Array.from({ length: taskCount }, (_, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === taskCount - 1;
    const taskTypes: PTC_TaskDef['type'][] = ['discussion', 'choice', 'analysis', 'operation'];
    const requiredMatIds = isFirst
      ? basicMaterials.map(m => m.id)
      : [...basicMaterials.map(m => m.id), keyMaterials[Math.min(idx - 1, keyMaterials.length - 1)]?.id].filter(Boolean) as string[];

    return {
      id: `task-${idx + 1}`,
      title: isLast ? '综合应用与总结' : (isFirst ? `${demand.domain}基础认知` : `${demand.domain}进阶实践 ${idx}`),
      description: isLast
        ? `综合运用所学知识，完成${demand.domain}实训的综合任务`
        : `通过互动学习${demand.domain}的${demand.focusPoints[idx % demand.focusPoints.length] || '核心内容'}`,
      type: taskTypes[idx % taskTypes.length],
      objective: isLast ? '综合运用并总结' : `掌握${demand.focusPoints[idx % demand.focusPoints.length] || '核心技能'}`,
      keyPoints: demand.focusPoints.slice(idx, idx + 2),
      sequence: idx + 1,
      requiredMaterials: requiredMatIds,
      passConditions: [
        { type: 'dialogue_count' as const, description: `与至少${Math.min(idx + 1, npcCharacters.length)}个角色交互`, target: Math.min(idx + 1, npcCharacters.length) },
        { type: 'material_acquired' as const, description: `获取必要材料`, target: requiredMatIds.length },
        { type: 'task_scored' as const, description: '任务得分≥60分', target: 60 },
      ],
      passScore: 60,
      successConditions: [`完成${demand.domain}${isFirst ? '基础' : isLast ? '综合' : '进阶'}任务目标`],
      failureConditions: ['未达成任务目标', '时间超时'],
      scoringDimensions: [
        { name: '专业知识', description: `${demand.domain}知识掌握程度`, maxScore: 40, weight: 0.4 },
        { name: '沟通能力', description: '沟通效率与表达清晰度', maxScore: 30, weight: 0.3 },
        { name: '问题解决', description: '解决方案的合理性与有效性', maxScore: 30, weight: 0.3 },
      ],
      assessesCapabilities: [
        { dimensionId: 'practical_operation', weight: 0.5 },
        { dimensionId: 'communication', weight: 0.3 },
        { dimensionId: 'problem_solving', weight: 0.2 },
      ],
    };
  });

  // ---- 图片提示词 ----
  const imagePrompts: PTC_ImagePrompts = {
    cover: `${demand.domain}实训场景封面，专业教育风格，${demand.difficulty}难度，现代设计`,
    venue: `${demand.domain}工作场景，${demand.objectives[0] || '专业实践'}环境，真实工作场所氛围`,
    portraits: npcCharacters.map(char => ({
      characterId: char.id,
      characterName: char.name,
      prompt: char.portraitPrompt,
    })),
  };

  return {
    scene: {
      title: userInput || `${demand.domain}实训场景`,
      background: `${demand.domain}专业实训环境，配备了完整的实践工具和资料`,
      time: '工作日 上午 9:00',
      location: `${demand.domain}实训中心`,
      atmosphere: '正式',
    },
    studentRole: {
      name: demand.studentRole,
      roleTitle: demand.studentRoleTitle || '学员',
      description: `${demand.domain}领域学员，${demand.objectives[0] || '通过实训提升专业能力'}`,
      goal: demand.objectives[0] || '完成实训任务',
    },
    characters: npcCharacters,
    tasks,
    materials,
    scoring: {
      knowledgePoints: demand.focusPoints,
      capabilityDimensions: [
        { dimensionId: 'practical_operation', dimensionName: '实践操作能力', weight: 0.35, maxScore: 100, passingScore: 60 },
        { dimensionId: 'communication', dimensionName: '沟通表达能力', weight: 0.35, maxScore: 100, passingScore: 60 },
        { dimensionId: 'problem_solving', dimensionName: '问题解决能力', weight: 0.3, maxScore: 100, passingScore: 60 },
      ],
      totalPassingScore: 60,
      gradeThresholds: { excellent: 85, good: 75, pass: 60 },
    },
    imagePrompts,
    difficulty: demand.difficulty,
    domain: demand.domain,
  };
}

// ============================================
// 辅助函数
// ============================================

function findNPCIdByName(characters: PTC_CharacterDef[], name: string): string | undefined {
  const found = characters.find(c => c.name === name);
  return found?.id;
}
