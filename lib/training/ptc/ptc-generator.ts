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
  const aiResult = await tryPTCAIGeneration(demandOutput, demandAnalysis, taskCount, customHeaders, userInput);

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
  userInput?: string,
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
- 每个角色的行为和对话都应该像真实职场/场景中的人，而不是按模板表演
- 场景背景、角色描述、材料内容必须具体、真实、有细节，禁止使用"通用"、"实训"等空话
- 材料内容必须像真实工作中会出现的文档，包含具体数据、名称、条款`;

    const userPrompt = `请设计以下实训场景：

**用户需求（原始描述）**：${userInput || demand.objectives.join('、') || demand.domain}
${demand.studentRole && demand.studentRole !== '学员' ? `**学生角色**：${demand.studentRole}` : ''}
**专业领域**：${demand.domain}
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

### 约束 5.1：图片提示词必须使用现代中国元素（最重要！）
所有 imagePrompts（cover、venue、portraits）必须遵循以下规则：
- 人物必须是中国人外貌特征（黑发、深色眼睛、东亚面孔）
- 场景必须是中国现代场景（中国城市办公室、中国医院、中国教室等）
- 除非用户明确要求外国场景，否则禁止出现：外国人、外国文字、外国地标、外国风格
- 提示词用中文撰写角色外貌描述，场景描述可用中英混合
- 立绘提示词示例："30岁中国男性，短发利落，戴银框眼镜，穿深蓝色西装白色衬衫，双臂抱胸站姿，表情严肃专业，中国人面孔"
- 背景提示词示例："中国现代公司办公室，落地窗外可见中国城市天际线，办公桌上有中文文件和茶杯，中式商务装修风格"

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
      "portraitPrompt": "立绘提示词（中文，必须是中国人外貌，如：30岁中国男性，短发，戴眼镜，穿深蓝色西装，站姿，表情严肃，中国人面孔，黑发）",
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
    "cover": "封面图提示词（必须是中国现代场景，16:9比例，如：中国现代公司办公室内部，会议桌上放着中文文件和茶杯，窗明几净，中式商务风格）",
    "venue": "场地背景图提示词（必须是中国现代场景，16:9比例，如：中国现代开放式办公区域，落地窗外可见中国城市天际线，工位上有电脑和中文便签，白板上贴着便利贴）",
    "portraits": [
      {"characterName": "NPC姓名", "prompt": "立绘提示词（必须是中国人，3:4比例，透明背景，如：30岁中国男性，短发利落，戴银框眼镜，穿深蓝色西装白色衬衫，双臂抱胸站姿，表情严肃专业，中国人面孔黑发）"}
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

    const LLM_TIMEOUT_MS = 120_000; // 120 秒超时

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
  // 使用用户输入作为核心内容来源
  const userText = userInput || demand.objectives.join('、') || '';
  const domain = demand.domain !== '通用实训' && demand.domain !== '通用'
    ? demand.domain
    : (userText.includes('销售') ? '销售管理' :
       userText.includes('护理') || userText.includes('护士') ? '护理学' :
       userText.includes('律师') || userText.includes('法庭') ? '法学' :
       userText.includes('餐厅') || userText.includes('服务员') ? '餐饮服务' :
       '专业实训');

  // 从用户输入推断更具体的信息
  const isConflict = userText.includes('冲突') || userText.includes('纠纷') || userText.includes('矛盾') || userText.includes('抢');
  const isNegotiation = userText.includes('谈判') || userText.includes('协商') || userText.includes('沟通');
  const isManagement = userText.includes('管理') || userText.includes('领导') || userText.includes('处理');
  const isService = userText.includes('服务') || userText.includes('接待') || userText.includes('客户');

  // ---- 角色 ----
  const npcRoles = demand.npcRoles.length > 0
    ? demand.npcRoles
    : isConflict || isNegotiation
      ? [
          { name: '张经理', roleTitle: '部门经理', roleType: 'stakeholder' as const },
          { name: '李主管', roleTitle: '业务主管', roleType: 'collaborator' as const },
        ]
      : isService
        ? [
            { name: '王经理', roleTitle: '部门经理', roleType: 'stakeholder' as const },
            { name: '刘助理', roleTitle: '业务助理', roleType: 'collaborator' as const },
          ]
        : [
            { name: '王导师', roleTitle: '指导老师', roleType: 'mentor' as const },
            { name: '赵客户', roleTitle: '服务对象', roleType: 'stakeholder' as const },
          ];

  const validRoleTypes = ['stakeholder', 'expert', 'collaborator', 'mentor'] as const;
  type ValidRoleType = typeof validRoleTypes[number];

  // 从用户输入推断真实的知识领域和考察点
  const realFocusPoints = demand.focusPoints.length > 0 && demand.focusPoints[0] !== userText
    ? demand.focusPoints
    : extractFocusPointsFromInput(userText, domain);

  const npcCharacters: PTC_CharacterDef[] = npcRoles.map((role, idx) => {
    const rawRoleType = role.roleType || (idx === 0 ? 'stakeholder' : 'collaborator');
    const roleType: ValidRoleType = validRoleTypes.includes(rawRoleType as ValidRoleType)
      ? (rawRoleType as ValidRoleType)
      : 'collaborator';

    // 根据角色名和用户输入生成具体描述
    // roleTitle 是从 inferPTCRoles 推断出的，已经匹配用户输入
    const roleDescriptions: Record<string, string> = {
      // 通用角色
      '部门经理': '负责部门整体运营，关注合规和团队管理',
      '业务主管': '负责具体业务执行，有自己的利益诉求和立场',
      '指导老师': '有丰富的行业经验，会提供专业建议但也可能设置挑战',
      '服务对象': '有明确的需求和期望，对服务质量有较高要求',
      '业务助理': '熟悉业务流程和数据，是信息获取的关键人物',
      '上级领导': '对工作结果有最终决定权，关注执行质量和效率',
      '下属员工': '需要被管理和指导，有自己的想法和诉求',
      '利益相关方': '对事件结果有直接利害关系，立场明确',
      // 销售场景
      '销售员': '有自己的客户和业绩目标，会维护自身利益',
      '客户': '对产品和服务有明确需求，关注自身利益',
      '客户代表': '代表客户方利益，关注服务质量和价格',
      '销售同事': '同为销售人员，可能存在竞争关系',
      // 医疗场景
      '患者': '有健康问题需要解决，期望得到专业治疗',
      '主治医生': '医疗团队核心，负责诊断和治疗方案',
      '护士': '负责护理操作和患者沟通，了解患者状况',
      '家属': '关心患者健康，可能有焦虑情绪需要安抚',
      // 法律场景
      '法官': '公正审判，关注法律程序和证据',
      '律师': '维护当事人权益，善于辩论和举证',
      '对方律师': '代表对方当事人，会提出反对意见',
      // 教育场景
      '面试官': '评估候选人能力，会提出挑战性问题',
      'HR经理': '关注综合素质和团队匹配度',
      '应聘者': '展示自己能力，争取职位',
      '学生': '学习知识，需要引导和激励',
    };
    const desc = roleDescriptions[role.roleTitle] || 
      `${domain}领域的${role.roleTitle}，${userText ? '在当前场景中' + (role.roleType === 'stakeholder' ? '有直接利益关系和明确立场' : '配合推动事情进展') : '在场景中有明确的利益和立场'}`;

    return {
      id: `npc-${idx + 1}`,
      name: role.name,
      roleTitle: role.roleTitle || role.name,
      roleType,
      gender: (idx % 2 === 0 ? 'male' : 'female') as 'male' | 'female',
      description: desc,
      personality: idx === 0 ? '严谨、有主见' : '灵活、注重细节',
      goal: idx === 0 ? '维护自身利益，同时推动问题解决' : '完成自己的工作，配合但保持立场',
      speakingStyle: idx === 0 ? '正式、直接' : '随和、务实',
      initialEmotion: 'calm' as const,
      portraitPrompt: `中国人，${idx % 2 === 0 ? '30-40岁中国男性，短发利落' : '25-35岁中国女性，中长发'}，${role.roleTitle}，${domain}领域，职业正装，中国人面孔黑发，${idx % 2 === 0 ? '严肃自信的表情' : '认真专注的表情'}`,
      heldMaterials: [],
      materialDeliveryRules: [],
      exclusiveKnowledge: realFocusPoints.slice(idx * 2, idx * 2 + 3),
      unknownTopics: [],
    };
  });

  // ---- 材料 ----
  // 根据用户输入生成具体的材料内容
  const material1Title = `${domain}相关政策规定`;
  const material1Content = `# ${domain}相关政策规定\n\n## 适用范围\n${userText}\n\n## 核心条款\n${realFocusPoints.map((fp, i) => `${i + 1}. ${fp}`).join('\n')}\n\n## 处理原则\n- 必须依据公司规章制度处理\n- 兼顾各方利益，不得偏袒\n- 保护客户利益和公司声誉`;

  const material2Title = `${domain}工作流程与规范`;
  const material2Content = `# ${domain}工作流程与规范\n\n## 标准流程\n1. 了解事件经过和各方诉求\n2. 收集相关证据和材料\n3. 对照政策规定进行分析\n4. 制定处理方案\n5. 沟通协调各方\n6. 执行方案并跟进\n\n## 注意事项\n- 所有决策必须有据可依\n- 沟通时保持专业态度\n- 及时记录处理过程`;

  const basicMaterials: PTC_MaterialDef[] = [
    {
      id: 'material-basic-1',
      title: material1Title,
      type: '政策文件',
      content: material1Content,
      keyPoints: realFocusPoints.slice(0, 3),
      layer: 'basic' as const,
      deliveredAtStart: true,
    },
    {
      id: 'material-basic-2',
      title: material2Title,
      type: '文档',
      content: material2Content,
      keyPoints: ['按流程执行', '注意规范', '及时反馈'],
      layer: 'basic' as const,
      deliveredAtStart: true,
    },
  ];

  const keyMaterials: PTC_MaterialDef[] = npcCharacters.map((npc, idx) => ({
    id: `material-key-${idx + 1}`,
    title: `${npc.name}的关键信息`,
    type: '内部资料',
    content: `# ${npc.name}的关键信息\n\n这是${npc.name}掌握的内部信息，包含${domain}相关的核心数据。\n\n## ${npc.roleTitle}掌握的关键事实\n${npc.exclusiveKnowledge.slice(0, 3).map(k => `- ${k}`).join('\n')}\n\n## ${npc.name}的立场和诉求\n- 作为${npc.roleTitle}，${npc.description}\n- 需要学生通过有效沟通才能获取此信息`,
    keyPoints: npc.exclusiveKnowledge.slice(0, 2),
    layer: 'key' as const,
    deliveredAtStart: false,
    heldByNPC: npc.id,
    acquireCondition: `向${npc.name}说明来意，表明你需要了解相关信息来解决问题`,
    acquireHint: `可以尝试向${npc.name}展示你已了解的基本情况，再请求更多信息`,
  }));

  const materials = [...basicMaterials, ...keyMaterials];

  // 更新 NPC 的持有材料
  for (const npc of npcCharacters) {
    const npcKeyMats = keyMaterials.filter(m => m.heldByNPC === npc.id);
    npc.heldMaterials = npcKeyMats.map(m => m.id);
    npc.materialDeliveryRules = npcKeyMats.map(m => ({
      materialId: m.id,
      deliveryCondition: m.acquireCondition || `向${npc.name}询问`,
      deliveryDialogue: `好的，既然你需要了解这些情况，我这里有些资料你可以参考。`,
    }));
  }

  // ---- 任务 ----
  // 根据用户输入生成具体的任务
  const taskConfigs = buildTaskConfigsFromInput(userText, domain, realFocusPoints, taskCount);

  const tasks: PTC_TaskDef[] = taskConfigs.map((tc, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === taskCount - 1;
    const requiredMatIds = isFirst
      ? basicMaterials.map(m => m.id)
      : [...basicMaterials.map(m => m.id), keyMaterials[Math.min(idx - 1, keyMaterials.length - 1)]?.id].filter(Boolean) as string[];

    return {
      id: `task-${idx + 1}`,
      title: tc.title,
      description: tc.description,
      type: tc.type,
      objective: tc.objective,
      keyPoints: tc.keyPoints,
      sequence: idx + 1,
      requiredMaterials: requiredMatIds,
      passConditions: [
        { type: 'dialogue_count' as const, description: `与至少${Math.min(idx + 1, npcCharacters.length)}个角色交互`, target: Math.min(idx + 1, npcCharacters.length) },
        { type: 'material_acquired' as const, description: `获取必要材料`, target: requiredMatIds.length },
        { type: 'task_scored' as const, description: '任务得分≥60分', target: 60 },
      ],
      passScore: 60,
      successConditions: [tc.objective],
      failureConditions: ['未达成任务目标', '时间超时'],
      scoringDimensions: [
        { name: '专业知识', description: `${domain}知识掌握程度`, maxScore: 40, weight: 0.4 },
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

  // ---- 图片提示词（必须使用现代中国元素）----
  const sceneLocationCN = isManagement ? `中国现代公司${domain}办公室` :
    isNegotiation ? `中国现代商务会议室` :
    isService ? `中国现代${domain}服务大厅` :
    `中国现代${domain}工作场所`;

  const imagePrompts: PTC_ImagePrompts = {
    cover: `中国现代${domain}场景封面，${sceneLocationCN}，桌面有中文文件和茶杯，窗外可见中国城市天际线，专业商务风格，${userText.slice(0, 20)}`,
    venue: `${sceneLocationCN}，中国现代职场环境，落地窗外可见中国城市景观，办公桌上有中文标识和电脑，真实工作氛围`,
    portraits: npcCharacters.map(char => ({
      characterId: char.id,
      characterName: char.name,
      prompt: char.portraitPrompt,
    })),
  };

  // 场景背景从用户输入推断
  const sceneBackground = userText
    ? `${userText}。你是${demand.studentRole || '负责人'}，需要面对相关各方，了解情况、收集信息、协调沟通，最终妥善解决问题。`
    : `${domain}专业实训环境，配备了完整的实践工具和资料`;

  const sceneLocation = isManagement ? `${domain}办公室` :
    isNegotiation ? `${domain}会议室` :
    isService ? `${domain}服务大厅` :
    `${domain}工作场所`;

  return {
    scene: {
      title: userText ? userText.slice(0, 30) + (userText.length > 30 ? '...' : '') : `${domain}实训场景`,
      background: sceneBackground,
      time: '工作日 上午 9:00',
      location: sceneLocation,
      atmosphere: isConflict ? '紧张' : isNegotiation ? '正式' : '专业',
    },
    studentRole: {
      name: demand.studentRole || '学员',
      roleTitle: demand.studentRoleTitle || '学员',
      description: userText
        ? `你是${demand.studentRole || '相关人员'}，${userText.replace(/学生作为|作为/g, '').replace(demand.studentRole, '').replace(/^[，。、！？\s,]+/, '') || '需要处理当前场景中的问题'}`
        : `${domain}领域学员，通过实训提升专业能力`,
      goal: userText ? `妥善处理当前情况，达成各方满意的结果` : '完成实训任务',
    },
    characters: npcCharacters,
    tasks,
    materials,
    scoring: {
      knowledgePoints: realFocusPoints,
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
    domain,
  };
}

// ============================================
// 从用户输入提取考察重点
// ============================================

function extractFocusPointsFromInput(input: string, domain: string): string[] {
  const points: string[] = [];

  // 关键词匹配推断
  const keywordMap: Record<string, string[]> = {
    '销售|客户|推销|业绩': ['客户关系管理', '销售流程规范', '利益冲突处理', '沟通说服技巧'],
    '冲突|纠纷|矛盾|抢': ['冲突调解策略', '利益平衡分析', '规章制度应用', '沟通协调能力'],
    '管理|领导|处理|决策': ['管理决策流程', '团队协调方法', '问题分析能力', '方案制定与执行'],
    '谈判|协商|合同': ['谈判策略与技巧', '利益分析与权衡', '方案设计能力', '风险评估'],
    '护理|护士|患者|血压': ['生命体征测量', '患者沟通技巧', '护理操作规范', '异常情况处理'],
    '律师|辩护|法庭|案件': ['法律条文应用', '辩论技巧', '证据分析能力', '庭审流程规范'],
    '服务|接待|餐厅|顾客': ['服务流程规范', '顾客需求分析', '问题处理能力', '服务标准执行'],
  };

  for (const [keywords, pointsList] of Object.entries(keywordMap)) {
    const regex = new RegExp(keywords);
    if (regex.test(input)) {
      points.push(...pointsList);
    }
  }

  if (points.length === 0) {
    points.push(
      `${domain}核心知识应用`,
      '沟通协调能力',
      '问题分析与解决',
      '专业规范执行',
    );
  }

  return points.slice(0, 6);
}

// ============================================
// 从用户输入构建任务配置
// ============================================

interface TaskConfig {
  title: string;
  description: string;
  type: PTC_TaskDef['type'];
  objective: string;
  keyPoints: string[];
}

function buildTaskConfigsFromInput(
  input: string,
  domain: string,
  focusPoints: string[],
  taskCount: number,
): TaskConfig[] {
  const isConflict = input.includes('冲突') || input.includes('纠纷') || input.includes('矛盾') || input.includes('抢');
  const isNegotiation = input.includes('谈判') || input.includes('协商');
  const isManagement = input.includes('管理') || input.includes('领导') || input.includes('处理');

  // 根据场景类型生成任务模板
  const templates: TaskConfig[] = [];

  if (isConflict || isManagement) {
    templates.push(
      { title: '了解事件经过', description: `与相关人员沟通，了解事情的来龙去脉，收集各方说法和立场`, type: 'discussion', objective: '全面掌握事件事实', keyPoints: [focusPoints[0] || '信息收集', '沟通技巧'] },
      { title: '分析问题与收集依据', description: `根据收集到的信息，对照相关政策规定，分析问题的关键所在`, type: 'analysis', objective: '找准问题根源和关键利益方', keyPoints: [focusPoints[1] || '问题分析', '政策依据'] },
      { title: '制定处理方案', description: `综合考虑各方利益和政策要求，制定解决方案`, type: 'choice', objective: '制定各方均可接受的方案', keyPoints: [focusPoints[2] || '方案制定', '利益平衡'] },
      { title: '沟通执行与总结', description: `将方案与各方沟通，获得认可并执行，总结经验教训`, type: 'operation', objective: '妥善解决问题并总结经验', keyPoints: [focusPoints[3] || '沟通执行', '经验总结'] },
    );
  } else if (isNegotiation) {
    templates.push(
      { title: '了解对方立场', description: `通过初步沟通，了解对方的需求和底线`, type: 'discussion', objective: '掌握对方核心诉求', keyPoints: [focusPoints[0] || '需求分析', '倾听技巧'] },
      { title: '准备谈判方案', description: `根据了解到的信息，准备多个谈判方案和筹码`, type: 'analysis', objective: '制定灵活的谈判策略', keyPoints: [focusPoints[1] || '策略制定', '方案准备'] },
      { title: '进行关键谈判', description: `与对方进行正式谈判，争取最有利的结果`, type: 'choice', objective: '达成双方可接受的协议', keyPoints: [focusPoints[2] || '谈判技巧', '利益权衡'] },
      { title: '确认与总结', description: `确认谈判结果，整理协议要点，总结谈判经验`, type: 'operation', objective: '落实谈判成果', keyPoints: [focusPoints[3] || '协议确认', '经验总结'] },
    );
  } else {
    templates.push(
      { title: `${domain}基础认知`, description: `了解${domain}的基本情况和工作要求`, type: 'discussion', objective: `掌握${domain}基础知识`, keyPoints: focusPoints.slice(0, 2) },
      { title: `${domain}核心实践`, description: `在场景中实际操作，运用专业知识解决问题`, type: 'analysis', objective: '能够独立分析问题', keyPoints: focusPoints.slice(1, 3) },
      { title: `${domain}进阶挑战`, description: `面对更复杂的情况，综合运用所学解决问题`, type: 'choice', objective: '综合运用知识解决复杂问题', keyPoints: focusPoints.slice(2, 4) },
      { title: '综合应用与总结', description: '整合所有学习成果，完成综合任务', type: 'operation', objective: '全面掌握并总结', keyPoints: focusPoints.slice(0, 3) },
    );
  }

  return templates.slice(0, taskCount);
}

// ============================================
// 辅助函数
// ============================================

function findNPCIdByName(characters: PTC_CharacterDef[], name: string): string | undefined {
  const found = characters.find(c => c.name === name);
  return found?.id;
}
