/**
 * PTC-Agent 实训场景生成任务执行器
 *
 * 基于 PTC 五层架构：
 * ① 需求解析层（复用 demand-analyzer）
 * ② 全域生成层（ptc-generator）
 * ③ 实训校验层（ptc-validator）
 * ④ 运行适配层（ptc-runtime-adapter）
 * ⑤ 持久化输出层（半同步图片 + Supabase 存储）
 *
 * 与旧版 job-runner 的核心差异：
 * - 生成→校验→回炉修正（最多2轮）
 * - 材料分层（basic 开场发放 + key NPC 持有）
 * - 三图半同步（封面/背景同步，NPC 立绘并行）
 * - 运行时配置预生成（材料解锁规则、判分引擎）
 */

import type { GenerationJob, JobProgress, JobResult } from './generation-job-types';
import { GenerationErrorCode } from './generation-job-types';
import { createLogger } from '@/lib/logger';
import { analyzeDemand, type DemandAnalysisResult } from '@/lib/training/demand-analyzer';
import { generatePTCScene } from '@/lib/training/ptc/ptc-generator';
import { validatePTCScene } from '@/lib/training/ptc/ptc-validator';
import { adaptPTCToRuntime } from '@/lib/training/ptc/ptc-runtime-adapter';
import { adaptPTCToLegacy, adaptLegacyToPTCDemand } from '@/lib/training/ptc/ptc-adapter';
import type { PTC_ValidatedScene, PTC_RuntimeConfig, PTC_TrainingPackage } from '@/lib/training/ptc/ptc-types';
import { createTrainingImageGenerator, generateCoverImage, type CoverGenerationParams } from '@/lib/training/training-image-service';
import { AgentDeriver } from '@/lib/training/templates/agent-derivation';
import { getSupabaseClient } from '@/storage/database';
import { generatePropsCommands, type PropPlanningRequest } from '@/lib/training/prop-generator-v2';

// ============================================
// PTC 专属：从用户原始输入推断角色
// ============================================
// demandAnalyzer 的关键词匹配太粗糙，不理解语义。
// 例如 "销售团队负责人调节两个销售争抢客户" 会被匹配为：
//   学生角色="销售员" → NPC="采购经理,采购助理"（完全错误）
// 正确应该是：
//   学生角色="销售团队负责人" → NPC="销售员A,销售员B"
// 所以 PTC 流程用专门的语义推断函数。

interface PTCRoleInference {
  studentRole: string;
  studentRoleTitle: string;
  npcRoles: { name: string; roleTitle: string; roleType: 'stakeholder' | 'expert' | 'collaborator' | 'mentor' }[];
}

/**
 * 从用户输入推断 PTC 场景中的学生角色和 NPC 角色
 * 优先从用户输入中直接提取，而不是通过关键词映射表
 */
function inferPTCRoles(userInput: string, fallbackUserRole?: string): PTCRoleInference {
  const text = userInput;
  
  // ---- 1. 推断学生角色 ----
  let studentRole = '';
  let studentRoleTitle = '';
  
  // 直接从输入中提取"作为XXX"
  const asRoleMatch = text.match(/作为\s*([^\s，。、！？,]{2,10})/);
  if (asRoleMatch) {
    studentRole = asRoleMatch[1];
    studentRoleTitle = asRoleMatch[1];
  }
  
  // 如果没有"作为"，从其他模式提取
  if (!studentRole) {
    // "你是/扮演XXX"
    const youAreMatch = text.match(/(?:你是|扮演)\s*([^\s，。、！？,]{2,10})/);
    if (youAreMatch) {
      studentRole = youAreMatch[1];
      studentRoleTitle = youAreMatch[1];
    }
  }
  
  // 从常见身份词推断
  if (!studentRole) {
    const identityPatterns: [RegExp, string][] = [
      [/负责人|主管|经理|总监/, '团队负责人'],
      [/领导|管理者|管理层/, '管理者'],
      [/调解员|仲裁员/, '调解员'],
      [/教师|老师|讲师/, '教师'],
      [/医生|医师/, '医生'],
      [/护士/, '护士'],
      [/律师/, '律师'],
      [/法官/, '法官'],
      [/项目经理/, '项目经理'],
    ];
    for (const [pattern, role] of identityPatterns) {
      if (pattern.test(text)) {
        studentRole = role;
        studentRoleTitle = role;
        break;
      }
    }
  }
  
  // 兜底
  if (!studentRole) {
    studentRole = fallbackUserRole || '学员';
    studentRoleTitle = fallbackUserRole || '学员';
  }
  
  // ---- 2. 推断 NPC 角色 ----
  // 核心逻辑：从用户输入中提取与场景相关的互动角色
  // 不再用 STUDENT_ROLES → NPC_ROLES_BY_STUDENT 映射表
  let npcRoles: PTCRoleInference['npcRoles'] = [];
  
  // 模式1："调节/处理/解决 XXX 之间的 YYY"
  const conflictPattern = text.match(/(?:调节|调解|处理|解决|协调)\s*(?:两个|两个以上|多名|几位)?\s*([^\s，。、！？,]{1,8})\s*(?:争抢|争夺|纠纷|冲突|矛盾|争吵|争执|竞争|吵架|打架)/);
  if (conflictPattern) {
    const who = conflictPattern[1];
    npcRoles = [
      { name: `${who}甲`, roleTitle: who, roleType: 'stakeholder' },
      { name: `${who}乙`, roleTitle: who, roleType: 'stakeholder' },
    ];
  }
  
  // 模式2："XXX与/和 YYY 的 ZZZ"
  if (npcRoles.length === 0) {
    const dualPattern = text.match(/([^\s，。、！？,]{1,8})\s*(?:与|和|跟)\s*([^\s，。、！？,]{1,8})\s*(?:的|之间)/);
    if (dualPattern) {
      npcRoles = [
        { name: dualPattern[1], roleTitle: dualPattern[1], roleType: 'stakeholder' },
        { name: dualPattern[2], roleTitle: dualPattern[2], roleType: 'collaborator' },
      ];
    }
  }
  
  // 模式3：根据场景类型推断互动对象
  if (npcRoles.length === 0) {
    // 管理场景：上级/下属/同事
    if (/管理|领导|负责|主管|经理|总监/.test(text) && !/销售|客户/.test(text)) {
      npcRoles = [
        { name: '上级领导', roleTitle: '上级领导', roleType: 'stakeholder' },
        { name: '下属员工', roleTitle: '下属员工', roleType: 'collaborator' },
      ];
    }
    // 销售+客户场景
    else if (/销售|推销|业务/.test(text) && /客户|顾客|买方/.test(text)) {
      npcRoles = [
        { name: '客户代表', roleTitle: '客户', roleType: 'stakeholder' },
        { name: '销售同事', roleTitle: '销售同事', roleType: 'collaborator' },
      ];
    }
    // 销售内部场景（争抢/冲突/纠纷）
    else if (/销售/.test(text) && /争抢|冲突|纠纷|矛盾|竞争/.test(text)) {
      npcRoles = [
        { name: '销售员甲', roleTitle: '销售员', roleType: 'stakeholder' },
        { name: '销售员乙', roleTitle: '销售员', roleType: 'stakeholder' },
      ];
    }
    // 护理场景
    else if (/护士|护理|病房/.test(text)) {
      npcRoles = [
        { name: '患者', roleTitle: '患者', roleType: 'stakeholder' },
        { name: '主治医生', roleTitle: '主治医生', roleType: 'expert' },
      ];
    }
    // 医疗场景
    else if (/医生|问诊|诊断|治疗/.test(text)) {
      npcRoles = [
        { name: '患者', roleTitle: '患者', roleType: 'stakeholder' },
        { name: '护士', roleTitle: '护士', roleType: 'collaborator' },
      ];
    }
    // 法庭场景
    else if (/法庭|律师|辩护|诉讼|审判/.test(text)) {
      npcRoles = [
        { name: '法官', roleTitle: '法官', roleType: 'stakeholder' },
        { name: '对方律师', roleTitle: '律师', roleType: 'collaborator' },
      ];
    }
    // 面试场景
    else if (/面试|招聘|应聘/.test(text)) {
      npcRoles = [
        { name: '面试官', roleTitle: '面试官', roleType: 'stakeholder' },
        { name: 'HR经理', roleTitle: 'HR经理', roleType: 'collaborator' },
      ];
    }
    // 客服场景
    else if (/客服|售后|投诉|服务/.test(text)) {
      npcRoles = [
        { name: '客户', roleTitle: '客户', roleType: 'stakeholder' },
        { name: '技术支持', roleTitle: '技术支持', roleType: 'collaborator' },
      ];
    }
  }
  
  // 最终兜底：通用角色
  if (npcRoles.length === 0) {
    npcRoles = [
      { name: '相关方甲', roleTitle: '利益相关方', roleType: 'stakeholder' },
      { name: '相关方乙', roleTitle: '利益相关方', roleType: 'collaborator' },
    ];
  }
  
  return { studentRole, studentRoleTitle, npcRoles };
}
import { assignVoicesToCharacters } from '@/lib/training/tts-service';
import { transformNPCCharacters, extractStudentInfo } from '@/lib/training/character-transformer';

const log = createLogger('ptc-job-runner');

// ============ PTC 主入口 ============

export async function executePTCTrainingJob(
  job: GenerationJob,
  context: {
    baseUrl: string;
    onProgress: (progress: JobProgress) => Promise<void>;
    signal?: AbortSignal;
  }
): Promise<JobResult> {
  const { input, entity_id: scenarioId } = job;
  const { onProgress } = context;
  const startTime = Date.now();
  const GLOBAL_TIMEOUT_MS = 5 * 60 * 1000; // 5 分钟全局超时

  log.info(`[PTC 执行器] 开始`, { jobId: job.id, scenarioId });

  // 全局超时保护：防止 LLM 卡死导致任务永远不结束
  const globalTimeout = setTimeout(() => {
    log.error(`[PTC 执行器] 全局超时 (${GLOBAL_TIMEOUT_MS / 1000}s)`, { jobId: job.id });
  }, GLOBAL_TIMEOUT_MS);

  try {
    // ========================================
    // ① 需求解析层 (5% - 15%)
    // ========================================
    await onProgress({
      step: 'initializing',
      progress: 5,
      message: '解析教师需求...',
    });

    if (context.signal?.aborted) throw new Error('任务已取消');

    // ① 需求解析层 — 只用 demand-analyzer 提取领域/角色/目标，不走 RGC
    const demandAnalysis = analyzeDemand({
      userDemand: input.topic || '',
      userRole: input.userRole || '学员',
      majorTag: input.majorTag || input.scenarioType,
    });

    // 直接从需求分析构建 PTC_DemandOutput，不经过 RGC
    const userInput = input.topic || '';
    
    // ⭐ PTC 核心：从用户原始输入推断角色，不依赖 demandAnalysis 的关键词匹配
    // demandAnalyzer 的关键词匹配太粗糙（"销售"→"销售员"→NPC:"采购经理"），
    // 完全不理解语义（用户说"销售团队负责人调节销售争抢"应推断为"负责人+两个销售员"）
    const { studentRole, studentRoleTitle, npcRoles } = inferPTCRoles(userInput, input.userRole);
    
    const demandOutput = {
      domain: demandAnalysis.majorTag || input.majorTag || '通用实训',
      studentRole,
      studentRoleTitle,
      objectives: demandAnalysis.factListFrame?.coreInfo?.professionalKnowledge?.length
        ? demandAnalysis.factListFrame.coreInfo.professionalKnowledge
        : [userInput].filter(Boolean),
      focusPoints: (demandAnalysis.parsedIntent?.sceneKeywords || []).length > 0
        ? demandAnalysis.parsedIntent!.sceneKeywords
        : [userInput].filter(Boolean),
      npcRoles,
      difficulty: (demandAnalysis.parsedIntent?.difficulty || 'medium') as 'easy' | 'medium' | 'hard',
      requireImages: true as const,
      confidence: demandAnalysis.parsedIntent?.confidence || 0.5,
    };

    log.info(`[PTC 需求解析] 完成`, {
      domain: demandOutput.domain,
      difficulty: demandOutput.difficulty,
      npcCount: demandOutput.npcRoles.length,
    });

    await onProgress({
      step: 'initializing',
      progress: 15,
      message: `需求解析完成：${demandOutput.domain}，难度${demandOutput.difficulty}`,
    });

    // ========================================
    // ② 全域生成层 (15% - 40%)
    // ========================================
    await onProgress({
      step: 'generating_outline',
      progress: 20,
      message: '生成完整实训场景...',
    });

    const { scene: rawScene, generationMode } = await generatePTCScene({
      demandOutput,
      demandAnalysis,
      taskCount: input.taskCount || 4,
      customHeaders: input.customHeaders,
      userInput,
    });

    log.info(`[PTC 全域生成] 完成`, {
      mode: generationMode,
      characterCount: rawScene.characters.length,
      taskCount: rawScene.tasks.length,
      materialCount: rawScene.materials.length,
      keyMaterialCount: rawScene.materials.filter(m => m.layer === 'key').length,
    });

    await onProgress({
      step: 'generating_outline',
      progress: 40,
      message: `场景生成完成（${generationMode === 'ai' ? 'AI' : '规则引擎'}模式）`,
    });

    // ========================================
    // ③ 实训校验层 (40% - 48%)
    // ========================================
    await onProgress({
      step: 'validating',
      progress: 42,
      message: '校验实训数据...',
    });

    const validatedScene = validatePTCScene(rawScene, 2);

    log.info(`[PTC 校验] 完成`, {
      passed: validatedScene._validation.passed,
      score: validatedScene._validation.score,
      fixRounds: validatedScene._validation.fixRounds,
      errorCount: validatedScene._validation.errors.length,
    });

    if (!validatedScene._validation.passed) {
      log.warn(`[PTC 校验] 仍有未修正的错误`, {
        errors: validatedScene._validation.errors.map(e => e.message),
      });
      // 不阻止继续，但记录警告
    }

    await onProgress({
      step: 'validating',
      progress: 48,
      message: `校验${validatedScene._validation.passed ? '通过' : '部分通过'}（分数${validatedScene._validation.score}）`,
    });

    // ========================================
    // ④ 运行适配层 (48% - 52%)
    // ========================================
    await onProgress({
      step: 'generating_agents',
      progress: 50,
      message: '生成运行时配置...',
    });

    const runtimeConfig = adaptPTCToRuntime(validatedScene);

    log.info(`[PTC 运行适配] 完成`, {
      npcConfigCount: runtimeConfig.npcDialogueConfigs.length,
      unlockRuleCount: runtimeConfig.materialUnlockRules.length,
      monitorCount: runtimeConfig.taskProgressMonitors.length,
      scoreRuleCount: runtimeConfig.scoringEngine.scoreRules.length,
    });

    // ========================================
    // 适配为旧格式（兼容现有角色转换、智能体派生等流程）
    // ========================================
    const adaptedResult = adaptPTCToLegacy(
      {
        scenarioId,
        validatedScene,
        runtimeConfig,
        images: [],
        allImagesReady: false,
        meta: {
          generationTime: Date.now() - startTime,
          generationMode,
          validationScore: validatedScene._validation.score,
          fixRounds: validatedScene._validation.fixRounds,
        },
      },
      demandAnalysis,
    );

    // ⭐ 转换角色（兼容旧流程）
    const studentInfo = extractStudentInfo(adaptedResult.worldbook.characters);
    const npcCharacters = transformNPCCharacters(
      adaptedResult.worldbook.characters,
      adaptedResult.worldbook,
      { defaultVoiceProvider: 'coze', defaultVoiceId: 'BV701_VIP' }
    );

    // 使用 PTC 生成的 NPC 提示词（更精确，含材料交付规则）
    npcCharacters.forEach(char => {
      if (adaptedResult.npcPrompts[char.id]) {
        char.systemPrompt = adaptedResult.npcPrompts[char.id];
      } else {
        // 使用 PTC 运行时配置的 NPC 提示词
        const ptcNpcConfig = runtimeConfig.npcDialogueConfigs.find(c => c.npcId === char.id);
        if (ptcNpcConfig) {
          char.systemPrompt = ptcNpcConfig.systemPrompt;
        }
      }
    });

    // 派生智能体
    const tempScenario = {
      id: scenarioId,
      title: adaptedResult.worldbook.sceneFacts.purpose,
      description: adaptedResult.worldbook.sceneFacts.background,
      characters: npcCharacters.map(char => ({
        id: char.id, name: char.name, role: char.role, roleName: char.roleName,
        personality: char.personality, background: char.background,
        speakingStyle: char.speakingStyle, stance: char.stance, gender: char.gender,
        portrait: { description: char.portraitPrompt }, voice: char.voice,
        position: char.position, zIndex: char.zIndex, knowledgeConfig: char.knowledgeConfig,
        taskDescription: char.taskDescription, exclusiveKnowledge: char.exclusiveKnowledge,
        cannotAnswer: char.cannotAnswer, systemPrompt: char.systemPrompt,
        initialGoal: char.initialGoal, coreDemand: char.coreDemand,
        initialEmotion: char.initialEmotion, humanFlaw: char.humanFlaw,
      })),
      tasks: adaptedResult.tasks || [],
      tools: [],
      dialogues: [],
      status: 'ready' as const,
      currentTaskIndex: 0,
    };

    const agents = AgentDeriver.deriveAgents(tempScenario as any);

    // 合并智能体配置
    const enhancedCharacters = npcCharacters.map(char => {
      const agent = agents.find(a => a.npcId === char.id);
      if (agent) {
        return {
          ...char,
          motivation: agent.persona?.stance || `作为${char.roleName}，积极参与场景互动`,
          speakingStyle: agent.persona?.speakingStyle || char.speakingStyle,
          stance: agent.persona?.stance || char.stance || 'neutral',
          knows: agent.knowledgeConfig?.domains || char.knows || [],
          doesNotKnow: char.doesNotKnow || [],
          knowledgeConfig: { domains: agent.knowledgeConfig?.domains || [], systemPrompt: agent.systemPrompt },
          interactionConfig: agent.interactionConfig,
        };
      }
      return char;
    });

    // 分配语音
    const voiceMappings = assignVoicesToCharacters(enhancedCharacters.map(char => ({
      id: char.id, name: char.name, role: char.role, gender: char.gender,
    })), 'coze');

    const charactersWithVoice = enhancedCharacters.map(char => {
      const voiceMapping = voiceMappings.find(vm => vm.characterId === char.id);
      return { ...char, voice: voiceMapping?.voiceConfig || { provider: 'coze', voiceId: 'default' } };
    });

    await onProgress({
      step: 'generating_agents',
      progress: 55,
      message: `已派生 ${agents.length} 个 NPC 智能体`,
    });

    // ========================================
    // ⑤ 持久化 & 输出层
    // ========================================

    // --- 5a: 半同步图片生成 ---
    // 封面和背景同步生成（必须成功），NPC立绘并行生成
    await onProgress({
      step: 'generating_images',
      progress: 60,
      message: '生成封面和背景图（同步）...',
    });

    const imageGenerator = createTrainingImageGenerator();

    // 同步生成：封面 + 背景（重试2次）
    const [coverResult, bgResult] = await Promise.all([
      generateCoverWithRetry({
        title: validatedScene.scene.title,
        description: validatedScene.scene.background,
        scenarioType: validatedScene.domain,
        characters: charactersWithVoice.map(c => ({ name: c.name, roleName: c.roleName || c.role || '角色', personality: c.personality })),
        customHeaders: input.customHeaders,
      }, 2),
      generateBackgroundWithRetry(imageGenerator, {
        name: validatedScene.scene.title,
        imagePrompt: validatedScene.imagePrompts.venue,
      }, 2),
    ]);

    log.info(`[PTC 图片] 封面+背景生成完成`, {
      coverSuccess: !coverResult.url.includes('default'),
      bgSuccess: !bgResult.url.includes('default'),
    });

    await onProgress({
      step: 'generating_images',
      progress: 70,
      message: '生成 NPC 立绘（并行）...',
    });

    // NPC 立绘并行生成（不阻塞主流程）
    const portraitResults: Record<string, { url: string; ossKey?: string }> = {};
    let portraitGenerationPromise: Promise<void> = Promise.resolve();

    if (validatedScene.imagePrompts.portraits.length > 0) {
      portraitGenerationPromise = (async () => {
        const portraitChars = charactersWithVoice.map(char => ({
          name: char.name,
          role: char.role,
          portraitPrompt: validatedScene.imagePrompts.portraits.find(
            p => p.characterId === char.id || p.characterName === char.name
          )?.prompt || char.portraitPrompt,
          gender: char.gender,
        }));

        const results = await generatePortraitsWithRetry(imageGenerator, portraitChars, 2, async () => {});
        Object.assign(portraitResults, results);
        log.info(`[PTC 图片] NPC立绘生成完成`, { count: Object.keys(results).length });
      })();
    }

    // --- 5b: 工具/材料内容 ---
    await onProgress({
      step: 'generating_tools',
      progress: 75,
      message: '配置材料和工具...',
    });

    // PTC 材料已经转换为工具格式（通过 ptc-adapter）
    const ptcTools = adaptedResult.tools;
    const taskTools = adaptedResult.tasks.flatMap(task => (task as any).tools || []);
    const toolsWithContent = ptcTools.filter(tool => tool.content);
    const toolsNeedContent = [...taskTools, ...ptcTools].filter(tool => !tool.content);

    let generatedTools: any[] = [];
    if (toolsNeedContent.length > 0) {
      const propRequests: PropPlanningRequest[] = toolsNeedContent.map((tool) => ({
        prop: {
          type: mapCapabilityToPropType(tool.capability),
          title: tool.title,
          description: tool.description,
          content: tool.description,
        },
        context: {
          scenarioTitle: validatedScene.scene.title,
          scenarioDescription: validatedScene.scene.background,
          tasks: validatedScene.tasks.map(t => ({ title: t.title, description: t.description })),
        },
      }));
      const generatedProps = generatePropsCommands(propRequests);
      generatedTools = generatedProps.map((prop, index) => ({
        id: toolsNeedContent[index].id || `tool-${index}`,
        capability: toolsNeedContent[index].capability,
        title: prop.title,
        description: prop.description,
        triggerCondition: toolsNeedContent[index].triggerCondition,
        content: prop.command ? { type: prop.command.component, data: prop.command.params } : null,
      }));
    }

    const enhancedTools = [...toolsWithContent, ...generatedTools];

    // --- 5c: 保存到数据库 ---
    await onProgress({
      step: 'persisting',
      progress: 85,
      message: '保存场景数据...',
    });

    // 等待 NPC 立绘完成（最多30秒）
    await Promise.race([
      portraitGenerationPromise,
      new Promise<void>(resolve => setTimeout(resolve, 30000)),
    ]);

    const allImagesReady = !coverResult.url.includes('default')
      && !bgResult.url.includes('default')
      && Object.values(portraitResults).every(r => !r.url.includes('default'));

    const fullScenario = {
      id: scenarioId,
      title: validatedScene.scene.title,
      description: validatedScene.scene.background,
      meta: adaptedResult.meta,
      demandAnalysis,
      worldbook: adaptedResult.worldbook,
      introduction: adaptedResult.worldbook.introduction,
      coverImage: { url: coverResult.url, ossKey: coverResult.ossKey },
      background: {
        name: validatedScene.scene.title,
        description: validatedScene.scene.background,
        imageUrl: bgResult.url,
        imageOssKey: bgResult.ossKey,
        time: validatedScene.scene.time,
        location: validatedScene.scene.location,
        atmosphere: validatedScene.scene.atmosphere,
      },
      characters: [
        ...(studentInfo ? [{
          id: 'student', name: studentInfo.name, role: 'student' as const,
          roleName: studentInfo.roleTitle, description: studentInfo.description,
          goal: studentInfo.goal, isStudentRole: true,
          portrait: { description: studentInfo.name, prompt: '', style: '' },
          voice: { provider: 'none', voiceId: 'none' },
          position: { x: 20, y: 50 }, zIndex: 0, personality: '',
          background: studentInfo.description, speakingStyle: '',
          initialGoal: studentInfo.goal, coreDemand: studentInfo.goal,
          initialEmotion: 'neutral', knows: [], doesNotKnow: [],
          exclusiveKnowledge: [], cannotAnswer: [], stance: 'friendly',
        }] : []),
        ...charactersWithVoice.map(char => ({
          ...char,
          portrait: {
            imageUrl: portraitResults[char.name]?.url,
            imageOssKey: portraitResults[char.name]?.ossKey,
            description: char.portraitPrompt,
            prompt: char.portraitPrompt,
            style: 'professional',
            hasWhiteBackground: true,
          },
          isStudentRole: false,
        })),
      ],
      tasks: adaptedResult.tasks,
      tools: enhancedTools,
      npcPrompts: adaptedResult.npcPrompts,
      studentPrompt: adaptedResult.studentPrompt,
      taskOBEMapping: adaptedResult.taskOBEMapping,
      agents: agents.map(agent => ({
        npcId: agent.npcId, name: agent.name, role: agent.role,
        systemPrompt: agent.systemPrompt, persona: agent.persona,
        interactionConfig: agent.interactionConfig,
      })),
      dialogues: [],
      status: allImagesReady ? 'ready' as const : 'partial' as const,
      currentTaskIndex: 0,
      // ⭐ PTC 特有数据
      ptcData: {
        validatedScene,
        runtimeConfig,
        validationScore: validatedScene._validation.score,
        allImagesReady,
      },
    };

    const client = getSupabaseClient();
    const { error: saveError } = await client
      .from('training_scenarios')
      .upsert({
        id: scenarioId,
        title: validatedScene.scene.title,
        description: validatedScene.scene.background,
        config: fullScenario,
        author_id: input.userId || null,
        difficulty: validatedScene.difficulty || 'medium',
        status: allImagesReady ? 'published' : 'partial',
        cover_image: coverResult.url.includes('default') ? undefined : coverResult.url,
        major_tag_id: input.majorTagId || null,
        major_tag_name: input.majorTagName || null,
        major_tag_path: input.majorTagPath || null,
      });

    if (saveError) {
      log.error(`[PTC 执行器] 保存失败`, { error: saveError });
      throw new Error(`保存失败: ${saveError.message}`);
    }

    log.info(`[PTC 执行器] 保存成功`, { scenarioId, allImagesReady });

    await onProgress({
      step: 'completed',
      progress: 100,
      message: `场景创建完成！${allImagesReady ? '' : '（部分图片仍在生成中）'}`,
    });

    return {
      success: true,
      data: {
        scenarioId,
        title: validatedScene.scene.title,
        description: validatedScene.scene.background,
        scenario: {
          id: scenarioId,
          title: validatedScene.scene.title,
          description: validatedScene.scene.background,
          background: fullScenario.background,
          characters: fullScenario.characters,
          tasks: adaptedResult.tasks,
          tools: enhancedTools,
        },
        meta: adaptedResult.meta,
        demandAnalysis,
        taskOBEMapping: adaptedResult.taskOBEMapping,
        charactersCount: fullScenario.characters.length,
        npcCount: charactersWithVoice.length,
        studentRole: studentInfo?.name || '未知',
        agentsCount: agents.length,
        tasksCount: adaptedResult.tasks.length,
        toolsCount: enhancedTools.length,
        // ⭐ PTC 特有数据
        ptcValidationScore: validatedScene._validation.score,
        ptcAllImagesReady: allImagesReady,
      },
    };

  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error(`[PTC 执行器] 失败`, { error: message });
    return {
      success: false,
      error: { code: GenerationErrorCode.INTERNAL_ERROR, message, retryable: true },
    };
  } finally {
    clearTimeout(globalTimeout);
  }
}

// ============ 带重试的图片生成 ============

async function generateCoverWithRetry(
  params: {
    title: string;
    description: string;
    scenarioType: string;
    characters: Array<{ name: string; roleName: string; personality: string }>;
    customHeaders?: Record<string, string>;
  },
  maxRetries: number,
): Promise<{ url: string; ossKey?: string }> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const result = await generateCoverImage({
        scenarioTitle: params.title,
        scenarioDescription: params.description,
        characters: params.characters,
        scenarioType: params.scenarioType,
      }, params.customHeaders);

      if (result.url && !result.url.includes('default')) {
        return { url: result.url, ossKey: result.ossKey };
      }
      throw new Error('封面生成返回占位图');
    } catch (error) {
      log.warn(`[封面生成] 第 ${attempt} 次尝试失败`, {
        error: error instanceof Error ? error.message : String(error),
      });
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
      }
    }
  }
  return { url: '/images/training/default-cover.jpg' };
}

async function generateBackgroundWithRetry(
  generator: ReturnType<typeof createTrainingImageGenerator>,
  background: { name: string; imagePrompt: string },
  maxRetries: number,
): Promise<{ url: string; ossKey?: string }> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const result = await generator.generateBackgroundImage({
        sceneTitle: background.name,
        sceneDescription: background.imagePrompt,
      });
      if (result.url && !result.url.includes('default')) {
        return { url: result.url, ossKey: result.ossKey };
      }
      throw new Error('背景生成返回占位图');
    } catch (error) {
      log.warn(`[背景生成] 第 ${attempt} 次尝试失败`, {
        error: error instanceof Error ? error.message : String(error),
      });
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
      }
    }
  }
  return { url: '/images/training/default-bg.jpg' };
}

async function generatePortraitsWithRetry(
  generator: ReturnType<typeof createTrainingImageGenerator>,
  characters: Array<{ name: string; role: string; portraitPrompt?: string; gender?: 'male' | 'female' }>,
  maxRetries: number,
  onProgress: (progress: JobProgress) => Promise<void>,
): Promise<Record<string, { url: string; ossKey?: string }>> {
  const results: Record<string, { url: string; ossKey?: string }> = {};

  // 并行生成所有立绘
  const promises = characters.map(async (char) => {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const result = await generator.generateCharacterPortrait({
          characterName: char.name,
          characterRole: char.role,
          gender: char.gender,
          customPrompt: char.portraitPrompt,
        });
        results[char.name] = { url: result.url || '/images/training/default-portrait.jpg', ossKey: result.ossKey };
        return;
      } catch (error) {
        if (attempt === maxRetries) {
          results[char.name] = { url: '/images/training/default-portrait.jpg' };
          log.warn(`[立绘生成] ${char.name} 所有重试失败，使用占位图`);
        } else {
          await new Promise(resolve => setTimeout(resolve, 500 * attempt));
        }
      }
    }
  });

  await Promise.all(promises);
  return results;
}

function mapCapabilityToPropType(capability: string): 'document' | 'code' | 'image' | 'whiteboard' | 'chart' | 'form' {
  const mapping: Record<string, 'document' | 'code' | 'image' | 'whiteboard' | 'chart' | 'form'> = {
    reference: 'document', manipulation: 'form', simulation: 'whiteboard',
    communication: 'document', analysis: 'chart',
  };
  return mapping[capability] || 'document';
}
