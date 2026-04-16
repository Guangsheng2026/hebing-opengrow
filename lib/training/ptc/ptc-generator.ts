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
    initialExpression?: string;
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
    type: 'choice' | 'input' | 'discussion' | 'analysis';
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
    const resolved = resolveModel({ modelString: 'coze:doubao-seed-2-0-pro-260215' });

    // ===== 两阶段生成：先生成场景骨架，再逐个填充材料内容 =====
    // 这样可以避免单次 LLM 输出过长导致 JSON 截断

    const LLM_TIMEOUT_MS = 120_000;

    // ---------- 阶段1：生成场景骨架（精简格式，避免截断） ----------
    const skeletonSystemPrompt = `你是资深实训场景设计师。根据用户需求设计沉浸式角色扮演实训场景。

核心原则：
1. 场景源于真实职场，不要抽象的"实训环境"
2. NPC是真人——有姓名、性格、立场、诉求
3. 材料是真实的——合同、报表、政策，有具体条款
4. 任务有明确的达成/失败标准
5. 信息差创造张力
6. ⚠️ **学生只能通过文字对话与NPC交流**——学生无法操作任何系统、设备、软件，不能登录平台、不能操作仪器、不能点击按钮。所有交互都是通过对话完成的

禁止：
- 禁止空话："通用""相关专业""实训"
- 禁止角色写成"XX领域的XX"
- 禁止任务写成"学习XX知识"
- 图片禁止外国人、外国文字、外国地标
- ⚠️ 禁止设计要求学生操作系统/设备/软件的任务——任务类型只能是 discussion/choice/input/analysis
- ⚠️ 禁止NPC要求学生"登录XX系统""使用XX工具""操作XX设备""打开XX界面"
- ⚠️ 需要信息时由NPC口述，需要决策时让学生用语言表达

⚠️ 内容安全（违反会被审核拦截导致输出截断！）：
- 禁止脏话、粗口、侮辱性用语、歧视性语言
- 禁止暴力描写、色情暗示、违法内容
- NPC台词必须文明得体，用"怒斥""拍桌"等动作替代脏话
- 冲突场景用利益对立、立场分歧表达，不用人身攻击

⚠️ 字数约束（合理分配，既保质量又防截断）：
| 字段 | 字数 | 说明 |
|------|------|------|
| studentRole.description | ≤80字 | 交代身份背景和面临的挑战 |
| studentRole.goal | ≤50字 | 具体的可衡量目标 |
| scene.background | ≤200字 | 交代来龙去脉，学生需要足够背景才能理解场景 |
| character.description | ≤100字 | 人物背景、立场、与学生的关系——这驱动NPC行为，要写够 |
| character.personality | ≤40字 | 性格关键词+具体表现 |
| character.goal | ≤40字 | 个人诉求和动机 |
| character.speakingStyle | ≤30字 | 说话习惯和语气 |
| character.initialEmotion | ≤10字 | 初始情绪 |
| character.initialExpression | ≤10字 | 初始表情（如：皱眉、微笑、板脸、冷笑） |
| character.bottomLine | ≤30字 | 不让步的底线 |
| character.portraitPrompt | ≤50字 | 必须包含表情描述 |
| materialDeliveryRules.deliveryDialogue | ≤40字 | 交付台词要符合该NPC性格 |
| material.content | ≤30字 | 仅写摘要，完整内容后续自动生成 |
| task.description | ≤80字 | 任务描述要具体，学生需要知道该做什么 |

⚠️ 必须遵守：
- gender 字段必填（male/female），影响立绘和语音
- portraitPrompt 必须包含表情描述（如"表情严肃""面带微笑"）
- initialExpression 必填，学生进入场景时立绘需要显示对应表情
- 每个 NPC 的 description/personality/goal/speakingStyle 足够详细，否则NPC无法角色扮演

不需要输出 scoring 和 imagePrompts，后续自动生成。`;

    const skeletonUserPrompt = `需求：${userInput || demand.objectives.join('、') || demand.domain}
${demand.studentRole && demand.studentRole !== '学员' ? `学员角色：${demand.studentRole}` : ''}
领域：${demand.domain} | 难度：${demand.difficulty} | 任务数：${taskCount}

输出JSON（不要输出其他文字）：
{
  "sceneType": "场景类型",
  "difficulty": "easy/medium/hard",
  "studentRole": {"name":"姓名","roleTitle":"职务","description":"角色描述(≤80字)","goal":"核心目标(≤50字)","gender":"male/female"},
  "scene": {"title":"具体场景标题","background":"背景(≤200字，交代来龙去脉)","time":"时间","location":"地点","atmosphere":"氛围"},
  "characters": [{"name":"中文姓名","roleTitle":"职务","roleType":"stakeholder/expert/collaborator/mentor","gender":"male/female(必填)","description":"人物描述(≤100字，背景/立场/关系，驱动NPC行为)","personality":"性格(≤40字，关键词+具体表现)","goal":"诉求(≤40字)","speakingStyle":"说话风格(≤30字)","initialEmotion":"情绪(≤10字)","initialExpression":"表情(≤10字，如：皱眉、板脸、冷笑，必填)","portraitPrompt":"中国人立绘(≤50字，必含表情，上半身腰以下到头顶，平视正面，头部在上三分之一处，9:16竖版)","exclusiveKnowledge":["关键信息"],"unknownTopics":["不知道的"],"bottomLine":"底线(≤30字)","heldMaterialIds":["material-key-X"],"materialDeliveryRules":[{"materialId":"material-key-X","deliveryCondition":"条件","deliveryDialogue":"台词(≤40字，符合NPC性格)"}]}],
  "materials": [{"id":"material-basic-1","title":"材料标题","type":"文档/合同/政策/表格/报告","content":"一句话摘要(≤30字，完整内容后续生成)","keyPoints":["要点"],"layer":"basic","heldByNPC":null,"acquireCondition":null,"acquireHint":null},{"id":"material-key-1","title":"关键材料标题","type":"文档/合同/政策/表格/报告","content":"一句话摘要(≤30字)","keyPoints":["要点"],"layer":"key","heldByNPC":"NPC姓名","acquireCondition":"获取条件","acquireHint":"获取提示"}],
  "tasks": [{"title":"任务标题","description":"任务描述(≤80字，具体说明学生该做什么)","type":"discussion/choice/input/analysis","objective":"目标","keyPoints":["要点"],"sequence":1,"requiredMaterials":["material-basic-1"],"passScore":60,"passConditions":[{"type":"npc_interacted","description":"描述","target":2},{"type":"task_scored","description":"得分≥60","target":60}],"successConditions":["成功条件"],"failureConditions":["失败条件"],"scoringDimensions":[{"name":"专业知识","maxScore":40,"weight":0.4},{"name":"沟通能力","maxScore":30,"weight":0.3},{"name":"问题解决","maxScore":30,"weight":0.3}],"assessesCapabilities":[{"dimensionId":"practical_operation","weight":0.35},{"dimensionId":"communication","weight":0.35},{"dimensionId":"problem_solving","weight":0.3}]}]
}

注意：不要输出scoring和imagePrompts！gender和initialExpression必填！
passConditions中dialogue_count的target最大为5（不要设60轮！），task_scored的target是分数不是轮数！`;

    // 调用阶段1
    let skeletonResult;
    try {
      skeletonResult = await Promise.race([
        callLLM(
          { model: resolved.model, system: skeletonSystemPrompt, prompt: skeletonUserPrompt, maxOutputTokens: 8192 },
          'ptc-skeleton-generation',
          { retries: 1 },
        ),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('PTC skeleton generation timeout')), LLM_TIMEOUT_MS)
        ),
      ]);
    } catch (llmError: any) {
      log.warn('[PTC AI] 骨架生成失败或超时', { error: llmError?.message });
      return null;
    }

    let skeletonText = skeletonResult.text.trim();

    if (skeletonText.startsWith('```json')) skeletonText = skeletonText.slice(7);
    else if (skeletonText.startsWith('```')) skeletonText = skeletonText.slice(3);
    if (skeletonText.endsWith('```')) skeletonText = skeletonText.slice(0, -3);
    skeletonText = sanitizeLLMJSON(skeletonText.trim());

    let parsed: any;
    try {
      parsed = JSON.parse(skeletonText);
      // ⭐ 调试日志：记录解析成功的关键数据
      log.info('[PTC AI] 骨架解析成功', {
        sceneTitle: parsed.scene?.title,
        characterCount: parsed.characters?.length,
        characters: (parsed.characters || []).map((c: any) => `${c.name}·${c.roleTitle}`),
        materialCount: parsed.materials?.length,
        taskCount: parsed.tasks?.length,
        materialsPreview: (parsed.materials || []).slice(0, 2).map((m: any) => ({
          id: m.id,
          title: m.title,
          contentLen: (m.content || '').length,
          contentPreview: (m.content || '').substring(0, 100),
        })),
      });
    } catch (parseError) {
      log.info('[PTC AI] 骨架JSON解析失败，尝试修复', {
        error: parseError instanceof Error ? parseError.message : String(parseError),
        textLength: skeletonText.length,
      });
      const fixed = tryRepairTruncatedJSON(skeletonText);
      if (fixed) {
        try {
          parsed = JSON.parse(fixed);
          log.info('[PTC AI] 骨架JSON修复成功');
        } catch {
          log.warn('[PTC AI] 骨架JSON修复失败，走兜底');
          return null;
        }
      } else {
        log.warn('[PTC AI] 无法修复骨架JSON，走兜底');
        return null;
      }
    }

    // 验证骨架结构
    if (!parsed.scene || !parsed.characters || !parsed.tasks || !parsed.materials) {
      log.warn('[PTC AI] 骨架缺少必要字段');
      return null;
    }
    if (parsed.characters.length === 0 || parsed.tasks.length === 0) {
      log.warn('[PTC AI] 角色或任务为空');
      return null;
    }

    log.info('[PTC AI] 骨架生成成功', {
      characterCount: parsed.characters.length,
      taskCount: parsed.tasks.length,
      materialCount: parsed.materials.length,
    });

    // ---------- 阶段2：逐个填充材料内容 ----------
    const materials = parsed.materials || [];
    for (let i = 0; i < materials.length; i++) {
      const mat = materials[i];
      const existingContent = (mat.content || '').trim();

      // 如果内容已经足够长（>100字），跳过
      if (existingContent.length > 100) continue;

      try {
        const contentPrompt = `你是实训场景设计师。请为以下材料生成完整的文档内容。

场景背景：${parsed.scene?.background || userInput || ''}
材料标题：${mat.title}
材料类型：${mat.type || '文档'}
关键要点：${(mat.keyPoints || []).join('、')}
${mat.heldByNPC ? `持有者：${mat.heldByNPC}` : '（基础材料，学员一开始就有）'}

要求：
1. 像真实的${mat.type || '文档'}一样写，有具体条款编号、数据、日期
2. 150-250字
3. Markdown格式
4. 只输出内容本身，不要输出标题或其他说明`;

        const contentResult = await Promise.race([
          callLLM(
            { model: resolved.model, system: '你是专业的文档撰写助手。只输出文档内容本身，不要加标题。禁止脏话、侮辱性用语、暴力描写等敏感内容。', prompt: contentPrompt, maxOutputTokens: 2048 },
            `ptc-material-${i}`,
            { retries: 0 },
          ),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Material content generation timeout')), 30_000)
          ),
        ]);

        let contentText = contentResult.text.trim();
        if (contentText.startsWith('```')) {
          contentText = contentText.replace(/^```(?:markdown|md)?\n?/, '').replace(/\n?```$/, '');
        }
        mat.content = contentText;

        log.info(`[PTC AI] 材料 ${mat.id} 内容生成完成`, { length: contentText.length });
      } catch (err) {
        log.warn(`[PTC AI] 材料 ${mat.id} 内容生成失败，使用摘要`, {
          error: err instanceof Error ? err.message : String(err),
        });
        // 保留原有摘要
      }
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
    initialExpression: char.initialExpression || '平静',
    portraitPrompt: char.portraitPrompt || `${char.gender === 'male' ? '男性' : '女性'}，${char.roleTitle}，表情平静，上半身腰以下到头顶，平视正面直面镜头，9:16竖版`,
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
// 兜底生成（AI 完全不可用时的保底方案）
// ============================================
// 设计理念：AI 才是场景设计师，规则函数不做创作，只做最简框架。
// 兜底结果标注"AI生成失败"，建议用户重新生成。

function buildPTCSceneFromRules(
  demand: PTC_DemandOutput,
  taskCount: number,
  userInput?: string,
): PTC_RawScene {
  const userText = userInput || demand.objectives.join('、') || '';

  return {
    scene: {
      title: userText ? userText.slice(0, 30) + (userText.length > 30 ? '...' : '') : '实训场景',
      background: userText || '实训场景',
      time: '工作日 上午 9:00',
      location: '实训中心',
      atmosphere: '正式',
    },
    studentRole: {
      name: demand.studentRole || '学员',
      roleTitle: demand.studentRoleTitle || '学员',
      description: userText ? `你是${demand.studentRole || '学员'}，${userText}` : '学员',
      goal: '完成实训任务',
    },
    characters: [
      {
        id: 'npc-1',
        name: '张明',
        roleTitle: '场景相关方',
        roleType: 'stakeholder' as const,
        gender: 'male' as const,
        description: '场景中的关键人物',
        personality: '务实',
        goal: '配合完成实训',
        speakingStyle: '正常沟通',
        initialEmotion: 'calm',
        initialExpression: '平静',
        portraitPrompt: '中国人，30岁中国男性，短发，穿深蓝色西装，表情平静，上半身腰以下到头顶，平视正面直面镜头，头部在上三分之一处，9:16竖版，中国人面孔黑发',
        heldMaterials: ['material-key-1'],
        materialDeliveryRules: [
          {
            materialId: 'material-key-1',
            deliveryCondition: '学生询问相关信息',
            deliveryDialogue: '我这里有份资料你看看。',
          },
        ],
        exclusiveKnowledge: [userText ? `${userText.slice(0, 15)}相关信息` : '场景信息'],
        unknownTopics: [],
        bottomLine: '保护自身利益',
      },
    ],
    tasks: [
      {
        id: 'task-1',
        title: '了解情况',
        description: '了解场景背景和各方情况',
        type: 'discussion' as const,
        objective: '了解当前情况',
        keyPoints: [userText ? userText.slice(0, 15) : '核心内容'],
        sequence: 1,
        requiredMaterials: ['material-basic-1'],
        passConditions: [
          { type: 'dialogue_count' as const, description: '与NPC交互', target: 1 },
          { type: 'task_scored' as const, description: '任务得分≥60分', target: 60 },
        ],
        passScore: 60,
        successConditions: ['了解基本情况'],
        failureConditions: ['未参与互动'],
        scoringDimensions: [
          { name: '专业知识', description: '知识掌握', maxScore: 40, weight: 0.4 },
          { name: '沟通能力', description: '沟通效果', maxScore: 30, weight: 0.3 },
          { name: '问题解决', description: '解决效果', maxScore: 30, weight: 0.3 },
        ],
        assessesCapabilities: [
          { dimensionId: 'practical_operation', weight: 0.35 },
          { dimensionId: 'communication', weight: 0.35 },
          { dimensionId: 'problem_solving', weight: 0.3 },
        ],
      },
    ],
    materials: [
      {
        id: 'material-basic-1',
        title: '场景背景资料',
        type: '文档',
        content: `# 场景背景资料\n\n${userText || '实训场景'}\n\n> ⚠️ 此场景由系统兜底生成，内容较为简略。建议重新生成以获取更丰富的实训体验。`,
        keyPoints: [userText ? userText.slice(0, 15) : '核心内容'],
        layer: 'basic' as const,
        deliveredAtStart: true,
      },
      {
        id: 'material-key-1',
        title: '关键信息',
        type: '文档',
        content: `# 关键信息\n\n此材料由NPC持有，需要与NPC沟通获取。\n\n> ⚠️ 此场景由系统兜底生成，建议重新生成以获取更丰富的实训体验。`,
        keyPoints: ['关键信息'],
        layer: 'key' as const,
        deliveredAtStart: false,
        heldByNPC: 'npc-1',
        acquireCondition: '向NPC询问相关信息',
        acquireHint: '可以尝试向张明询问',
      },
    ],
    scoring: {
      knowledgePoints: [userText ? userText.slice(0, 10) : '专业知识'],
      capabilityDimensions: [
        { dimensionId: 'practical_operation', dimensionName: '实践操作能力', weight: 0.35, maxScore: 100, passingScore: 60 },
        { dimensionId: 'communication', dimensionName: '沟通表达能力', weight: 0.35, maxScore: 100, passingScore: 60 },
        { dimensionId: 'problem_solving', dimensionName: '问题解决能力', weight: 0.3, maxScore: 100, passingScore: 60 },
      ],
      totalPassingScore: 60,
      gradeThresholds: { excellent: 85, good: 75, pass: 60 },
    },
    imagePrompts: {
      cover: `中国现代实训场景，${userText ? userText.slice(0, 20) : '专业'}，中国城市背景`,
      venue: '中国现代办公区域，落地窗外可见中国城市天际线',
      portraits: [
        { characterId: 'npc-1', characterName: '张明', prompt: '中国人，30岁中国男性，短发，穿深蓝色西装，站姿，中国人面孔黑发' },
      ],
    },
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

/**
 * 尝试修复被截断的 JSON 字符串
 * 策略：找到最后一个完整的 key-value 或 array item，然后补全缺失的括号
 */
function tryRepairTruncatedJSON(text: string): string | null {
  try {
    let repaired = text.trimEnd();

    // 如果当前在字符串值中间被截断，需要先处理
    // 逐字符扫描找到字符串边界
    let inString = false;
    let escape = false;
    let lastCompletePos = 0; // 最后一个完整JSON值结束位置

    for (let i = 0; i < repaired.length; i++) {
      const ch = repaired[i];
      if (escape) { escape = false; continue; }
      if (ch === '\\' && inString) { escape = true; continue; }
      if (ch === '"') {
        if (!inString) {
          inString = true;
        } else {
          inString = false;
          // 刚关闭一个字符串，检查后面是否跟着 : 或 , 或 ] 或 }
          // 这意味着一个完整的 value 结束了
          let j = i + 1;
          while (j < repaired.length && /\s/.test(repaired[j])) j++;
          if (j < repaired.length && ':,]}'.includes(repaired[j])) {
            lastCompletePos = j + 1;
          } else if (j >= repaired.length) {
            // 字符串后到文件末尾，也算完整
            lastCompletePos = i + 1;
          }
        }
        continue;
      }
      if (inString) continue;
      // 在非字符串区域，遇到 , ] } 标记完整位置
      if (ch === ',' || ch === ']' || ch === '}') {
        lastCompletePos = i + 1;
      }
    }

    // 如果在字符串中间被截断
    if (inString) {
      // 截断到最后一个完整位置，丢弃不完整的字符串值
      if (lastCompletePos > 0) {
        repaired = repaired.substring(0, lastCompletePos);
      } else {
        // 连一个完整值都没有，放弃
        return null;
      }
    }

    // 去掉末尾多余的逗号
    repaired = repaired.replace(/,\s*$/, '');

    // 重新扫描，计算需要补全的括号
    let openBraces = 0;
    let openBrackets = 0;
    inString = false;
    escape = false;

    for (let i = 0; i < repaired.length; i++) {
      const ch = repaired[i];
      if (escape) { escape = false; continue; }
      if (ch === '\\' && inString) { escape = true; continue; }
      if (ch === '"') { inString = !inString; continue; }
      if (inString) continue;
      if (ch === '{') openBraces++;
      else if (ch === '}') openBraces--;
      else if (ch === '[') openBrackets++;
      else if (ch === ']') openBrackets--;
    }

    // 补全缺失的闭合括号（先 ] 后 }）
    for (let i = 0; i < openBrackets; i++) repaired += ']';
    for (let i = 0; i < openBraces; i++) repaired += '}';

    return repaired;
  } catch {
    return null;
  }
}

/**
 * 清理 LLM 生成的 JSON 中的控制字符
 * LLM 经常在 JSON 字符串值中输出原始换行符、制表符等，导致 JSON.parse 失败
 */
function sanitizeLLMJSON(text: string): string {
  // 策略：逐字符扫描，在 JSON 字符串值内将控制字符转义
  let result = '';
  let inString = false;
  let escape = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const code = ch.charCodeAt(0);

    if (escape) {
      result += ch;
      escape = false;
      continue;
    }

    if (ch === '\\' && inString) {
      result += ch;
      escape = true;
      continue;
    }

    if (ch === '"') {
      inString = !inString;
      result += ch;
      continue;
    }

    if (inString) {
      // 在字符串值内，替换控制字符为转义序列
      if (code === 0x0a) { // 换行 \n
        result += '\\n';
        continue;
      }
      if (code === 0x0d) { // 回车 \r
        result += '\\r';
        continue;
      }
      if (code === 0x09) { // 制表符 \t
        result += '\\t';
        continue;
      }
      if (code < 0x20) { // 其他控制字符
        result += '\\u' + code.toString(16).padStart(4, '0');
        continue;
      }
    }

    result += ch;
  }

  return result;
}
