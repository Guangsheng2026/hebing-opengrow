/**
 * 实训场景生成任务执行器
 * 
 * 复用 OpenMAIC 的成熟任务管理机制：
 * - 状态机跟踪（queued → running → succeeded/failed）
 * - 失败重试（最多 3 次）
 * - 进度追踪（step + percentage）
 * - 任务依赖（LLM → Images → Agents）
 */

import type { GenerationJob, JobProgress, JobResult } from './generation-job-types';
import { GenerationErrorCode } from './generation-job-types';
import { createLogger } from '@/lib/logger';
// ⭐ 改为使用简化版场景生成器（1 次 LLM 调用 + 规则引擎兜底）
import { generateSimpleScenario } from '@/lib/training/simple-scenario-generator';
import { createTrainingImageGenerator } from '@/lib/training/training-image-service';
import { AgentDeriver } from '@/lib/training/templates/agent-derivation';
import { getSupabaseClient } from '@/storage/database';
// 导入确定性道具生成器（不再使用 AI 生成）
import { generatePropsCommands, type PropPlanningRequest } from '@/lib/training/prop-generator-v2';
// 封面生成服务
import { generateCoverImage, type CoverGenerationParams } from '@/lib/training/training-image-service';
// ⭐ TTS 语音服务（用于按性别匹配音色）
import { assignVoicesToCharacters } from '@/lib/training/tts-service';
// ⭐ RGC 角色转换服务
import { transformCharacters, transformNPCCharacters, extractStudentInfo } from '@/lib/training/character-transformer';

const log = createLogger('training-scenario-job-runner');

// ============ 实训场景完整生成执行器 ============

export async function executeTrainingScenarioJob(
  job: GenerationJob,
  context: {
    baseUrl: string;
    onProgress: (progress: JobProgress) => Promise<void>;
    signal?: AbortSignal;
  }
): Promise<JobResult> {
  const { input, entity_id: scenarioId } = job;
  const { onProgress } = context;

  log.info(`[执行实训场景任务] 开始`, { jobId: job.id, scenarioId });

  try {
    // ========================================
    // Step 1: 初始化 (5%)
    // ========================================
    await onProgress({
      step: 'initializing',
      progress: 5,
      message: '正在初始化...',
      details: { topic: input.topic },
    });

    // 检查是否被取消
    if (context.signal?.aborted) {
      throw new Error('任务已取消');
    }

    // ========================================
    // ⭐ Step 2: 简化版场景生成（1 次 LLM + 规则引擎兜底）
    // 旧版：3 次串行 LLM（需求分析 → 世界书 → 任务），容易超时卡住
    // 新版：1 次 LLM 综合生成，失败自动回退规则引擎
    // ========================================
    await onProgress({
      step: 'generating_outline',
      progress: 15,
      message: '场景生成中...',
    });

    // 使用简化版场景生成器
    const scenarioResult = await generateSimpleScenario({
      userInput: input.topic,
      userRole: input.userRole || '学员',
      majorTag: input.majorTag || input.scenarioType,
      // 专业标签详细信息
      majorTagId: input.majorTagId,
      majorTagName: input.majorTagName,
      majorTagPath: input.majorTagPath,
      taskCount: input.taskCount || 4,
      includeChallengeTask: false,
      customHeaders: input.customHeaders,
    });

    log.info(`[场景生成] 完成`, {
      sceneType: scenarioResult.meta.sceneType,
      taskCount: scenarioResult.tasks.length,
      characterCount: scenarioResult.worldbook.characters.length,
      generationMode: scenarioResult.meta.generationMode,
    });

    await onProgress({
      step: 'generating_outline',
      progress: 45,
      message: `场景生成完成（${scenarioResult.meta.generationMode === 'ai' ? 'AI' : '规则引擎'}模式）`,
      details: {
        title: scenarioResult.worldbook.sceneFacts.purpose,
        taskCount: scenarioResult.tasks.length,
        characterCount: scenarioResult.worldbook.characters.length,
      },
    });

    // ========================================
    // Step 2: 转换角色（CharacterDefinition → TrainingCharacter）
    // ⚠️ 重要：区分 NPC 角色和学生角色
    // - NPC 角色：完整转换，参与智能体派生、立绘生成、语音分配
    // - 学生角色：仅提取基本信息，不参与 NPC 流程
    // ========================================
    log.info(`[执行实训场景任务] 即将转换角色...`);

    await onProgress({
      step: 'generating_agents',
      progress: 45,
      message: '转换角色定义...',
    });

    // ⭐ 提取学生角色信息（仅用于前端展示"你的角色"卡片）
    const studentInfo = extractStudentInfo(scenarioResult.worldbook.characters);
    log.info(`[执行实训场景任务] 学生角色: ${studentInfo?.name || '未知'}`);

    // ⭐ 仅转换 NPC 角色（排除学生角色）
    const npcCharacters = transformNPCCharacters(
      scenarioResult.worldbook.characters,
      scenarioResult.worldbook,
      {
        defaultVoiceProvider: 'coze',
        defaultVoiceId: 'BV701_VIP',
      }
    );

    // 使用 npcPrompts 更新 NPC 的系统提示词
    npcCharacters.forEach(char => {
      if (char.id in scenarioResult.npcPrompts) {
        char.systemPrompt = scenarioResult.npcPrompts[char.id];
      }
    });

    log.info(`[执行实训场景任务] 角色转换完成`, {
      npcCount: npcCharacters.length,
      studentRole: studentInfo?.name || '未知',
    });

    // ========================================
    // Step 3: 派生智能体 (45% - 55%) — 仅对 NPC 角色
    // ========================================
    log.info(`[执行实训场景任务] 即将派生智能体...`);

    await onProgress({
      step: 'generating_agents',
      progress: 48,
      message: '派生 NPC 智能体...',
    });

    const tempScenario = {
      id: scenarioId,
      title: scenarioResult.worldbook.sceneFacts.purpose,
      description: scenarioResult.worldbook.sceneFacts.background,
      characters: npcCharacters.map(char => ({
        id: char.id,
        name: char.name,
        role: char.role,
        roleName: char.roleName,
        personality: char.personality,
        background: char.background,
        speakingStyle: char.speakingStyle,
        stance: char.stance,
        gender: char.gender,
        portrait: { description: char.portraitPrompt },
        voice: char.voice,
        position: char.position,
        zIndex: char.zIndex,
        knowledgeConfig: char.knowledgeConfig,
        taskDescription: char.taskDescription,
        // ⭐ 传递 RGC 约束
        exclusiveKnowledge: char.exclusiveKnowledge,
        cannotAnswer: char.cannotAnswer,
        systemPrompt: char.systemPrompt,
        initialGoal: char.initialGoal,
        coreDemand: char.coreDemand,
        initialEmotion: char.initialEmotion,
        humanFlaw: char.humanFlaw,
      })),
      tasks: scenarioResult.tasks || [],
      tools: [], // 工具从任务中获取
      dialogues: [],
      status: 'ready' as const,
      currentTaskIndex: 0,
    };

    const agents = AgentDeriver.deriveAgents(tempScenario as any);

    log.info(`[执行实训场景任务] 智能体派生完成（仅 NPC）`, {
      agentsCount: agents.length,
      agentNames: agents.map(a => a.name),
    });

    await onProgress({
      step: 'generating_agents',
      progress: 55,
      message: `已派生 ${agents.length} 个 NPC 智能体`,
      details: { agentsCount: agents.length },
    });

    // 将智能体配置合并到 NPC 角色中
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
          knowledgeConfig: {
            domains: agent.knowledgeConfig?.domains || [],
            systemPrompt: agent.systemPrompt,
          },
          interactionConfig: agent.interactionConfig,
        };
      }
      return char;
    });

    // ========================================
    // ⭐ Step 3.5: 为角色分配语音（按性别匹配 TTS 音色）
    // ========================================
    await onProgress({
      step: 'assigning_voices',
      progress: 54,
      message: '分配角色语音...',
    });

    // 为每个角色分配语音（根据性别自动选择匹配的音色）
    const voiceMappings = assignVoicesToCharacters(enhancedCharacters.map(char => ({
      id: char.id,
      name: char.name,
      role: char.role,
      gender: char.gender,
    })), 'coze');

    log.info(`[执行实训场景任务] 语音分配完成`, {
      voiceMappingsCount: voiceMappings.length,
      voiceDetails: voiceMappings.map(vm => ({
        name: vm.characterName,
        gender: vm.gender,
        voiceId: vm.voiceConfig.voiceId,
      })),
    });

    // 将语音配置合并到角色中
    const charactersWithVoice = enhancedCharacters.map(char => {
      const voiceMapping = voiceMappings.find(vm => vm.characterId === char.id);
      return {
        ...char,
        voice: voiceMapping?.voiceConfig || { provider: 'coze', voiceId: 'default' },
      };
    });

    // ========================================
    // ⭐ Step 4: 图片生成（非阻塞！先保存占位图，后台异步生成真实图片）
    // 旧版：图片生成阻塞主流程，一次失败就卡住
    // 新版：先用占位图保存场景，图片在后台生成完成后更新数据库
    // ========================================
    await onProgress({
      step: 'generating_images',
      progress: 60,
      message: '图片后台生成中（不阻塞主流程）...',
    });

    // 占位图（立即可用）
    const backgroundResult = { url: '/images/training/default-bg.jpg', ossKey: undefined as string | undefined };
    const portraitResults: Record<string, { url: string; ossKey?: string }> = {};
    const coverResult = { url: '/images/training/default-cover.jpg', ossKey: undefined as string | undefined };

    // 后台异步生成真实图片（不阻塞主流程）
    const imageGenerationPromise = (async () => {
      try {
        log.info('[后台图片生成] 开始生成背景和立绘...');
        
        const imageGenerator = createTrainingImageGenerator();

        // 并行生成背景和立绘
        const [bgResult, ptResults] = await Promise.all([
          generateBackgroundWithRetry(imageGenerator, {
            name: scenarioResult.worldbook.sceneFacts.purpose || '场景背景',
            imagePrompt: scenarioResult.worldbook.sceneFacts.background,
          }, 2), // 减少重试次数，更快失败
          generatePortraitsWithRetry(imageGenerator, enhancedCharacters, 2, async () => {}),
        ]);

        // 生成封面
        const coverParams: CoverGenerationParams = {
          scenarioTitle: scenarioResult.worldbook.sceneFacts.purpose,
          scenarioDescription: scenarioResult.worldbook.sceneFacts.background,
          characters: charactersWithVoice.map(char => ({
            name: char.name,
            roleName: char.roleName,
            personality: char.personality,
            appearance: 'appearance' in char ? (char as any).appearance : undefined,
          })),
          scenarioType: scenarioResult.meta.sceneType,
        };
        let coverImg: { url: string; ossKey?: string } = { url: '/images/training/default-cover.jpg' };
        try {
          const coverGenResult = await generateCoverImage(coverParams, input.customHeaders);
          coverImg = { url: coverGenResult.url || '/images/training/default-cover.jpg', ossKey: coverGenResult.ossKey };
        } catch (e) {
          log.warn('[后台图片生成] 封面生成失败，使用占位图');
        }

        // 更新数据库中的图片 URL
        const client = getSupabaseClient();
        const existingData = await client
          .from('training_scenarios')
          .select('config')
          .eq('id', scenarioId)
          .single();

        if (existingData.data?.config) {
          const config = existingData.data.config;
          // 更新背景图
          if (!bgResult.url.includes('default')) {
            config.background = {
              ...config.background,
              imageUrl: bgResult.url,
              imageOssKey: bgResult.ossKey,
            };
          }
          // 更新角色立绘
          for (const char of config.characters || []) {
            if (!char.isStudentRole && ptResults[char.name]) {
              char.portrait = {
                ...char.portrait,
                imageUrl: ptResults[char.name].url,
                imageOssKey: ptResults[char.name].ossKey,
              };
            }
          }
          // 更新封面
          if (!coverImg.url.includes('default')) {
            config.coverImage = { url: coverImg.url, ossKey: coverImg.ossKey };
          }

          await client
            .from('training_scenarios')
            .update({
              config,
              cover_image: coverImg.url.includes('default') ? undefined : coverImg.url,
            })
            .eq('id', scenarioId);

          log.info('[后台图片生成] 数据库更新完成', {
            backgroundSuccess: !bgResult.url.includes('default'),
            portraitCount: Object.keys(ptResults).length,
            coverSuccess: !coverImg.url.includes('default'),
          });
        }
      } catch (err) {
        log.warn('[后台图片生成] 异步图片生成失败（不影响场景使用）', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();

    // 不等待图片生成完成，直接继续
    log.info('[执行实训场景任务] 图片生成已在后台启动，主流程继续');

    // ========================================
    // Step 5: 生成工具内容 (65% - 80%) - 从任务中提取工具
    // ========================================
    await onProgress({
      step: 'generating_tools',
      progress: 65,
      message: '生成工具内容...',
    });

    // ⭐ 从任务中提取工具配置（task-generator 已经为每个任务分配了工具）
    const taskTools = scenarioResult.tasks.flatMap(task => task.tools || []);
    
    // ⭐ 关键修复：区分已有内容的工具和需要生成内容的工具
    // - 来自 materials 的工具已经有 HTML 内容，直接使用
    // - 没有内容的工具才需要用 generatePropsCommands 生成
    const toolsWithContent = taskTools.filter(tool => tool.content);
    const toolsNeedContent = taskTools.filter(tool => !tool.content);
    
    log.info(`[执行实训场景任务] 工具统计`, {
      total: taskTools.length,
      withContent: toolsWithContent.length,
      needContent: toolsNeedContent.length,
    });
    
    // 为没有内容的工具生成实际内容
    let generatedTools: any[] = [];
    
    if (toolsNeedContent.length > 0) {
      log.info(`[执行实训场景任务] 开始为 ${toolsNeedContent.length} 个工具生成内容（确定性模式）`);
      
      // 构建道具生成请求
      const propRequests: PropPlanningRequest[] = toolsNeedContent.map((tool, index) => ({
        prop: {
          type: mapCapabilityToPropType(tool.capability),
          title: tool.title,
          description: tool.description,
          content: tool.description, // 用 description 作为内容
        },
        context: {
          scenarioTitle: scenarioResult.worldbook.sceneFacts.purpose,
          scenarioDescription: scenarioResult.worldbook.sceneFacts.background,
          tasks: scenarioResult.tasks.map(t => ({ title: t.title, description: t.description })),
        },
      }));

      // 确定性生成（不会失败）
      const generatedProps = generatePropsCommands(propRequests);

      // 转换为存储格式 { type, data }
      generatedTools = generatedProps.map((prop, index) => ({
        id: toolsNeedContent[index].id || `tool-${index}`,
        capability: toolsNeedContent[index].capability,
        title: prop.title,
        description: prop.description,
        triggerCondition: toolsNeedContent[index].triggerCondition,
        content: prop.command ? {
          type: prop.command.component,
          data: prop.command.params,
        } : null,
      }));
    }
    
    // ⭐ 合并：已有内容的工具 + 新生成的工具
    const enhancedTools = [...toolsWithContent, ...generatedTools];
      
    log.info(`[执行实训场景任务] 工具内容处理完成`, {
      toolsCount: enhancedTools.length,
      toolsWithContent: enhancedTools.filter(t => t.content).length,
      preservedFromMaterials: toolsWithContent.length,
    });

    await onProgress({
      step: 'generating_tools',
      progress: 70,
      message: '工具配置完成',
    });

    // ========================================
    // ⭐ Step 5.5: 封面已移到后台异步生成
    // ========================================
    await onProgress({
      step: 'generating_cover',
      progress: 75,
      message: '封面图片后台生成中...',
    });

    // ========================================
    // Step 6: 保存到数据库 (75% - 95%)
    // ========================================
    await onProgress({
      step: 'persisting',
      progress: 80,
      message: '保存场景数据...',
    });

    const fullScenario = {
      id: scenarioId,
      title: scenarioResult.worldbook.sceneFacts.purpose,
      description: scenarioResult.worldbook.sceneFacts.background,
      // ⭐ 保存 RGC 元数据
      meta: scenarioResult.meta,
      // ⭐ 保存 RGC 配置（用于 NPC 立场关系约束）
      rgcConfig: {
        rCode: scenarioResult.demandAnalysis.rCode,
        gCodes: scenarioResult.demandAnalysis.gCodes,
        cCode: scenarioResult.demandAnalysis.cCode,
      },
      // ⭐ 保存需求分析结果（用于 NPC 知识边界）
      demandAnalysis: scenarioResult.demandAnalysis,
      // ⭐ 保存 RGC 约束文本
      rgcConstraints: scenarioResult.rgcConstraints,
      // ⭐ 保存世界书（包含角色定义、场景事实等）
      worldbook: scenarioResult.worldbook,
      // ⭐ 保存开场介绍（从世界书中提取）
      introduction: scenarioResult.worldbook.introduction,
      // ⭐ 封面图片
      coverImage: {
        url: coverResult.url,
        ossKey: coverResult.ossKey,
      },
      background: {
        name: scenarioResult.worldbook.sceneFacts.purpose,
        description: scenarioResult.worldbook.sceneFacts.background,
        imageUrl: backgroundResult.url,
        imageOssKey: backgroundResult.ossKey,
        time: scenarioResult.worldbook.sceneFacts.time,
        location: scenarioResult.worldbook.sceneFacts.location,
        atmosphere: scenarioResult.worldbook.sceneFacts.atmosphere,
      },
      // ⭐ NPC 角色（包含按性别匹配的语音配置、立绘、智能体等完整数据）
      characters: [
        // ⭐ 学生角色（仅基本信息，不参与智能体派生/立绘/语音）
        ...(studentInfo ? [{
          id: 'student',
          name: studentInfo.name,
          role: 'student' as const,
          // ⭐ roleName = AI 生成的职务名称，如"销售顾问"
          roleName: studentInfo.roleTitle,
          description: studentInfo.description,
          goal: studentInfo.goal,
          // 学生角色标记：前端据此区分显示"你的角色"卡片 vs NPC 立绘
          isStudentRole: true,
          // 学生角色不需要以下字段，但保留空值防止前端报错
          portrait: { description: studentInfo.name, prompt: '', style: '' },
          voice: { provider: 'none', voiceId: 'none' },
          position: { x: 20, y: 50 },
          zIndex: 0,
          personality: '',
          background: studentInfo.description,
          speakingStyle: '',
          initialGoal: studentInfo.goal,
          coreDemand: studentInfo.goal,
          initialEmotion: 'neutral',
          knows: [],
          doesNotKnow: [],
          exclusiveKnowledge: [],
          cannotAnswer: [],
          stance: 'friendly',
        }] : []),
        // ⭐ NPC 角色（含立绘、语音、智能体配置）
        ...charactersWithVoice.map(char => ({
        ...char,
        portrait: {
          imageUrl: portraitResults[char.name]?.url,
          imageOssKey: portraitResults[char.name]?.ossKey,
          description: char.portraitPrompt,
          prompt: char.portraitPrompt,
          style: 'professional',
          // ⭐ 白底立绘标记（前端用于判断是否已抠像）
          hasWhiteBackground: true,
        },
        // ⭐ NPC 角色标记
        isStudentRole: false,
      })),
      ],
      // ⭐ 任务（包含完整内涵数据）
      tasks: scenarioResult.tasks,
      // ⭐ 工具（从任务中提取）
      tools: enhancedTools,
      // ⭐ NPC 提示词（使用世界书中回填姓名后重新生成的版本）
      npcPrompts: scenarioResult.worldbook.npcPrompts,
      // ⭐ 学生提示词
      studentPrompt: scenarioResult.studentPrompt,
      // ⭐ OBE 能力映射
      taskOBEMapping: scenarioResult.taskOBEMapping,
      // 智能体派生结果
      agents: agents.map(agent => ({
        npcId: agent.npcId,
        name: agent.name,
        role: agent.role,
        systemPrompt: agent.systemPrompt,
        persona: agent.persona,
        interactionConfig: agent.interactionConfig,
      })),
      dialogues: [],
      status: 'ready' as const,
      currentTaskIndex: 0,
    };

    const client = getSupabaseClient();
    const { error: saveError } = await client
      .from('training_scenarios')
      .upsert({
        id: scenarioId,
        title: scenarioResult.worldbook.sceneFacts.purpose,
        description: scenarioResult.worldbook.sceneFacts.background,
        config: fullScenario,
        author_id: input.userId || null,
        difficulty: scenarioResult.meta.difficulty || 'medium',
        status: 'published',
        cover_image: coverResult.url, // 保存封面URL供列表展示
        // ⭐ 专业标签
        major_tag_id: input.majorTagId || null,
        major_tag_name: input.majorTagName || null,
        major_tag_path: input.majorTagPath || null,
      });

    if (saveError) {
      log.error(`[执行实训场景任务] 保存失败`, { error: saveError });
      throw new Error(`保存失败: ${saveError.message}`);
    }

    log.info(`[执行实训场景任务] 保存成功`, { scenarioId });

    await onProgress({
      step: 'completed',
      progress: 100,
      message: '场景创建完成！',
    });

    return {
      success: true,
      data: {
        scenarioId,
        title: scenarioResult.worldbook.sceneFacts.purpose,
        description: scenarioResult.worldbook.sceneFacts.background,
        // ⭐ 添加完整场景数据，供前端展示
        scenario: {
          id: scenarioId,
          title: scenarioResult.worldbook.sceneFacts.purpose,
          description: scenarioResult.worldbook.sceneFacts.background,
          background: fullScenario.background,
          characters: fullScenario.characters,
          tasks: scenarioResult.tasks,
          tools: enhancedTools,
        },
        // ⭐ RGC 附加数据
        meta: scenarioResult.meta,
        demandAnalysis: scenarioResult.demandAnalysis,
        taskOBEMapping: scenarioResult.taskOBEMapping,
        charactersCount: fullScenario.characters.length,
        npcCount: charactersWithVoice.length,
        studentRole: studentInfo?.name || '未知',
        agentsCount: agents.length,
        tasksCount: scenarioResult.tasks.length,
        toolsCount: enhancedTools.length,
      },
    };

  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error(`[执行实训场景任务] 失败`, { error: message });
    
    return {
      success: false,
      error: {
        code: GenerationErrorCode.INTERNAL_ERROR,
        message,
        retryable: true,
      },
    };
  }
}

// ============ 带重试的图片生成 ============

async function generateBackgroundWithRetry(
  generator: ReturnType<typeof createTrainingImageGenerator>,
  background: { name: string; imagePrompt: string },
  maxRetries: number
): Promise<{ url: string; ossKey?: string }> {
  let lastError: Error | null = null;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const result = await generator.generateBackgroundImage({
        sceneTitle: background.name,
        sceneDescription: background.imagePrompt,
      });
      
      if (result.url && !result.url.includes('default')) {
        return { url: result.url, ossKey: result.ossKey };
      }
      
      // 如果返回了占位图，视为失败
      throw new Error('图片生成返回占位图');
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      log.warn(`[背景图生成] 第 ${attempt} 次尝试失败`, { error: lastError.message });
      
      if (attempt < maxRetries) {
        // 等待一段时间后重试
        await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
      }
    }
  }
  
  log.error(`[背景图生成] 所有重试失败，使用占位图`, { maxRetries });
  return {
    url: '/images/training/default-bg.jpg',
  };
}

async function generatePortraitsWithRetry(
  generator: ReturnType<typeof createTrainingImageGenerator>,
  characters: Array<{ 
    name: string; 
    role: string; 
    portraitPrompt?: string;
    age?: number;
    appearance?: string;
    clothing?: string;
    gender?: 'male' | 'female';
  }>,
  maxRetries: number,
  onProgress: (progress: JobProgress) => Promise<void>
): Promise<Record<string, { url: string; ossKey?: string }>> {
  const results: Record<string, { url: string; ossKey?: string }> = {};
  const total = characters.length;
  
  for (let i = 0; i < characters.length; i++) {
    const char = characters[i];
    let lastError: Error | null = null;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const result = await generator.generateCharacterPortrait({
          characterName: char.name,
          characterRole: char.role,
          age: char.age,
          appearance: char.appearance,
          clothing: char.clothing,
          gender: char.gender,
          customPrompt: char.portraitPrompt,
        });
        
        results[char.name] = { 
          url: result.url || '/images/training/default-portrait.jpg',
          ossKey: result.ossKey,
        };
        
        // 更新进度
        const progress = 55 + Math.round((i + 1) / total * 25);
        await onProgress({
          step: 'processing',
          progress,
          message: `生成角色立绘 ${i + 1}/${total}: ${char.name}`,
        });
        
        break; // 成功，跳出重试循环
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        log.warn(`[角色立绘生成] ${char.name} 第 ${attempt} 次尝试失败`, { error: lastError.message });
        
        if (attempt < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
        } else {
          // 所有重试都失败，使用占位图
          results[char.name] = {
            url: '/images/training/default-portrait.jpg',
          };
          log.error(`[角色立绘生成] ${char.name} 所有重试失败，使用占位图`);
        }
      }
    }
  }
  
  return results;
}

// ============ 工具配置（确定性生成）============

// ============ 辅助函数 ============

/**
 * 将 capability 类型映射到 prop 类型
 * 用于确定性道具生成
 */
function mapCapabilityToPropType(capability: string): 'document' | 'code' | 'image' | 'whiteboard' | 'chart' | 'form' {
  const mapping: Record<string, 'document' | 'code' | 'image' | 'whiteboard' | 'chart' | 'form'> = {
    reference: 'document',
    manipulation: 'form',
    simulation: 'whiteboard',
    communication: 'document',
    analysis: 'chart',
  };
  return mapping[capability] || 'document';
}
