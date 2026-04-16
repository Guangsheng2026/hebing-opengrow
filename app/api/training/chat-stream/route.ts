/**
 * POST /api/training/chat-stream
 * 
 * 学生发言，获取 AI 角色流式响应（SSE）
 * 
 * 流程：
 * 1. 从数据库加载真实场景
 * 2. 对话调度器选择发言NPC
 * 3. 使用模板系统生成NPC提示词
 * 4. 流式生成回复
 * 5. 任务判断服务检查任务完成情况
 */

import { NextRequest } from 'next/server';
import { HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import { createAIDialogueService } from '@/lib/training/ai-dialogue-service';
import { createCharacterScheduler } from '@/lib/training/character-scheduler';
import { buildNPCPrompt } from '@/lib/training/prompts/prompt-builder';
import {
  createSentenceSplitter,
  addChunkAndExtractSentences,
  filterTextForTTS,
} from '@/lib/training/sentence-splitter';
import { generateTTS, assignVoiceToCharacter, type TTSResult, type VoiceConfig } from '@/lib/training/tts-service';
import {
  loadMemoryFromDB,
  saveMemoryToDB,
  updateMemoryFromEvaluation,
  extractMemoryContext,
  memoryContextToPromptText,
  createNPCMemory,
  getCharacterEmotionConfig,
  memoryContextToPromptTextEnhanced,
} from '@/lib/training/npc-memory-service';
import {
  emotionStateToPromptText,
  getEmotionStyleGuidance,
  shouldExitDueToEmotion,
} from '@/lib/training/npc-emotion-state';
import {
  autoCheckPresence,
  initializeActiveCharacters,
  isCharacterInScene,
  getActiveCharacters,
  exitCharacter,
  enterCharacter,
  detectPresenceIntent,
  detectPresenceIntentWithLLM,
} from '@/lib/training/scene-presence-service';
import type { PresenceEvent } from '@/lib/training/types';
import { createEvaluationEngine, type EvaluationInput } from '@/lib/capability-model/server';
import type { TrainingScenario, TrainingCharacter, DialogueMessage, TrainingTask, RGCTriple, FactList, CharacterRelation } from '@/lib/training/types';
import { createLogger } from '@/lib/logger';

// ⭐ 导入圆桌讨论状态机（统一调度解说员和 NPC）
import {
  createRoundTableStateMachine,
  shouldUseRoundTableMode,
  type RoundTableStateMachine,
  type SpeakDecision,
  DiscussionMode,
} from '@/lib/training/roundtable-state-machine';

// ⭐ 导入解说员提示词构建
import { buildNarratorPrompt } from '@/lib/training/prompts/prompt-builder';

// ⭐ 导入任务状态机和判定器
import { 
  createTaskStateMachine, 
  createTaskJudge,
  type TaskJudgmentContext,
} from '@/lib/training/task-state-machine';

// ⭐ 导入任务AI评估服务
import { 
  createTaskEvaluationService,
  type AIEvaluationResult,
} from '@/lib/training/task-evaluation-service';

const log = createLogger('training/chat-stream');

/**
 * ⭐⭐ 角色权限过滤：协作者不能执行 tool_open/html_render/tool_update
 * 
 * 核心原则：协作者应该请示学生操作，而非代替学生
 * - collaborator: 不能执行任何工具动作（tool_open, tool_update, html_render）
 * - mentor: 不能执行工具动作（导师是引导者，不是执行者）
 * - evaluator/expert/stakeholder: 可以执行所有动作
 */
function filterActionsByRole(
  actions: Array<{ type: string; name?: string; params?: any; content?: string }>,
  role?: string
): Array<{ type: string; name?: string; params?: any; content?: string }> {
  if (!role) return actions;
  
  // 协作者和导师不能执行工具动作
  const restrictedRoles = ['collaborator', 'mentor'];
  if (!restrictedRoles.includes(role)) return actions;
  
  // 被禁止的动作名称
  const forbiddenActions = ['tool_open', 'tool_update', 'html_render'];
  
  return actions.filter(action => {
    const actionName = action.name || '';
    if (forbiddenActions.includes(actionName)) {
      log.info(`[角色权限过滤] ${role} 角色不能执行 ${actionName} 动作，已过滤`);
      return false;
    }
    return true;
  });
}

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  
  try {
    const body = await request.json();
    const { 
      sessionId, 
      scenarioId,  // 必须传入场景ID
      message, 
      characterId, 
      userName, 
      userRole,
      dialogues: clientDialogues,  // 客户端传来的对话历史
      lastEvaluation,  // ⭐ 上一次的评估结果
      targetAgentId,  // ⭐⭐ 前端指定的下一个发言者（前端驱动循环时传入）
      consecutiveNPCCount,  // ⭐⭐ NPC 连续发言计数（前端传入，用于恢复状态）
      activeCharacterIds: clientActiveCharacterIds,  // ⭐ 前端传入的当前在场角色列表
      presenceHistory: clientPresenceHistory,  // ⭐ 前端传入的在场变更历史
    } = body;

    log.info('[聊天请求]', {
      sessionId,
      scenarioId,
      message: message?.slice(0, 50) || '(空消息-触发场景开始)',
      characterId,
      userName,
      targetAgentId,
      consecutiveNPCCount,
    });

    // ⭐ 允许空消息（用于触发场景开始旁白）
    // 只检查 sessionId 和 scenarioId
    if (!sessionId) {
      return new Response(JSON.stringify({ error: '缺少必要参数 sessionId' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (!scenarioId) {
      return new Response(JSON.stringify({ error: '缺少场景ID scenarioId' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);

    // ========================================
    // Step 1: 从数据库加载真实场景
    // ========================================
    log.info('[Step 1] 加载场景数据...', { scenarioId });
    
    const client = getSupabaseClient();
    const { data: scenarioData, error: scenarioError } = await client
      .from('training_scenarios')
      .select('*')
      .eq('id', scenarioId)
      .single();

    if (scenarioError || !scenarioData) {
      log.error('[Step 1] 场景加载失败', { scenarioError });
      return new Response(JSON.stringify({ error: '场景不存在' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 构建场景对象
    const config = scenarioData.config as any;
    
    // ⭐ 提取 RGC 配置和事实清单（用于 NPC 约束）
    const rgcConfig = config?.rgcConfig;
    const factList = config?.factList;
    
    const scenario: TrainingScenario = {
      id: scenarioData.id,
      title: scenarioData.title,
      description: scenarioData.description || '',
      background: config?.background || {},
      characters: (config?.characters || []).map((char: any) => ({
        id: char.id,
        name: char.name,
        role: char.role,
        roleName: char.roleName || char.role,
        description: char.background || char.description,
        personality: char.personality,
        background: char.background,
        portrait: char.portrait || { description: '' },
        voice: char.voice || { provider: 'coze', voiceId: 'default' },
        position: char.position || { x: 50, y: 50 },
        zIndex: char.zIndex || 1,
        // ⭐ 性别字段（TTS 语音匹配必需）
        gender: char.gender,
        // 学生角色标记
        isStudentRole: char.isStudentRole || char.id === 'student',
        // 新增字段：智能体派生相关
        motivation: char.motivation,
        knows: char.knows,
        doesNotKnow: char.doesNotKnow,
        knowledgeConfig: char.knowledgeConfig,
        taskDescription: char.taskDescription,
        speakingStyle: char.speakingStyle,
        stance: char.stance,
        // ⭐ 新增：RGC 立场关系
        relationCode: char.relationCode,
        // 能力边界
        capabilityBoundary: char.capabilityBoundary,
        // 在场状态
        scenePresence: char.scenePresence || {
          isInScene: true, // 默认在场
        },
      })),
      tasks: (config?.tasks || []).map((task: any, index: number) => ({
        id: task.id,
        title: task.title,
        description: task.description,
        type: task.type,
        status: index === 0 ? 'available' : 'locked',
        config: task.config,
        completionCriteria: task.completionCriteria,
        scoringDimensions: task.scoringDimensions || [],
        requirements: task.requirements,
        location: task.location,
        required: task.required,
      })),
      props: (config?.props || []).map((prop: any) => ({
        id: prop.id,
        title: prop.title,
        type: prop.type,
        content: prop.content,
        defaultExpanded: prop.defaultExpanded,
      })),
      dialogues: clientDialogues || [],
      status: 'ready',
      currentTaskIndex: 0,
      createdAt: scenarioData.created_at,
      userRole: config?.userRole,
      userName: config?.userName,
      // ⭐ 新增：在场角色列表（优先使用前端传入的实时状态，其次从数据库恢复，最后初始化）
      activeCharacterIds: clientActiveCharacterIds || config?.activeCharacterIds,
      presenceHistory: clientPresenceHistory || config?.presenceHistory || [],
      // ⭐⭐ PTC 数据：材料分层 + 量化任务 + 评分 + 运行时配置
      ptcData: config?.ptcData || undefined,
    };

    // ⭐ 初始化在场角色（如果还没有初始化且前端没有传入）
    let finalScenario = scenario;
    if (!scenario.activeCharacterIds || scenario.activeCharacterIds.length === 0) {
      finalScenario = initializeActiveCharacters(scenario);
      log.info('[Step 1] 初始化在场角色', {
        activeCount: finalScenario.activeCharacterIds?.length,
        characterIds: finalScenario.activeCharacterIds,
      });
    } else {
      log.info('[Step 1] 使用前端传入的在场角色列表', {
        activeCount: scenario.activeCharacterIds.length,
        characterIds: scenario.activeCharacterIds,
      });
    }

    log.info('[Step 1] 场景加载成功', {
      title: finalScenario.title,
      charactersCount: finalScenario.characters.length,
      activeCharactersCount: finalScenario.activeCharacterIds?.length || finalScenario.characters.length,
      tasksCount: finalScenario.tasks.length,
      propsCount: finalScenario.props.length,
    });

    // 当前任务
    const currentTask: TrainingTask | null = finalScenario.tasks[finalScenario.currentTaskIndex] || null;

    // 对话历史
    const dialogues: DialogueMessage[] = clientDialogues || [];
    
    // ⭐ 自动检查进场/离场
    const presenceResult = autoCheckPresence(finalScenario, {
      currentTaskIndex: finalScenario.currentTaskIndex,
      dialogueCount: dialogues.length,
      recentEvents: [],
    });
    
    if (presenceResult.events.length > 0) {
      finalScenario = presenceResult.scenario;
      log.info('[Step 1] 进场/离场事件', {
        events: presenceResult.events.map(e => `${e.characterName} ${e.type}: ${e.reason}`),
      });
    }

    // ========================================
    // Step 1.5: 加载 NPC 长期记忆（增强版）
    // ========================================
    log.info('[Step 1.5] 加载 NPC 记忆...', { sessionId });
    
    // 获取当前角色的情绪配置
    const characterForEmotion = scenario.characters.find(c => c.id === characterId) || scenario.characters[0];
    const emotionConfig = characterForEmotion ? getCharacterEmotionConfig(
      characterForEmotion.role,
      characterForEmotion.personality
    ) : undefined;
    
    let npcMemory = await loadMemoryFromDB(
      scenarioId, 
      sessionId,
      characterForEmotion ? {
        role: characterForEmotion.role,
        personality: characterForEmotion.personality,
      } : undefined
    );
    
    if (!npcMemory) {
      npcMemory = createNPCMemory(
        scenarioId, 
        sessionId,
        characterForEmotion ? {
          role: characterForEmotion.role,
          personality: characterForEmotion.personality,
        } : undefined
      );
      log.info('[Step 1.5] 创建新记忆（含初始情绪）');
    } else {
      log.info('[Step 1.5] 记忆加载成功', { 
        behaviorCount: npcMemory.studentBehaviors.length,
        knowledgeCount: npcMemory.knowledgeRecords.length,
        emotion: npcMemory.emotionState?.primaryEmotion,
        trust: npcMemory.emotionState?.trustLevel?.toFixed(2),
      });
    }
    
    // 如果有上一次评估结果，更新记忆和情绪
    if (lastEvaluation) {
      npcMemory = updateMemoryFromEvaluation(
        npcMemory, 
        {
          behaviorType: lastEvaluation.evaluationDetails?.behavior?.type,
          behaviorDescription: lastEvaluation.evaluationDetails?.behavior?.description,
          knowledge: lastEvaluation.evaluationDetails?.knowledge ? {
            correctPoints: lastEvaluation.evaluationDetails.knowledge.correctPoints,
            misconceptions: lastEvaluation.evaluationDetails.knowledge.misconceptions,
          } : undefined,
          overallScore: lastEvaluation.score,
          strengths: lastEvaluation.strengths,
          improvements: lastEvaluation.improvements,
        },
        emotionConfig
      );
      
      // 保存更新后的记忆
      await saveMemoryToDB(npcMemory);
      log.info('[Step 1.5] 记忆和情绪已更新', {
        newEmotion: npcMemory.emotionState?.primaryEmotion,
        trust: npcMemory.emotionState?.trustLevel?.toFixed(2),
      });
    }
    
    // 提取增强版记忆上下文（包含情绪状态）
    const memoryPromptText = memoryContextToPromptTextEnhanced(
      npcMemory,
      true,  // 包含情绪状态
      true   // 包含知识图谱
    );
    
    // 提取情绪状态文本
    const emotionStateText = npcMemory.emotionState 
      ? emotionStateToPromptText(npcMemory.emotionState) 
      : '';
    
    // 提取情绪对回复风格的影响
    const emotionStyleGuidance = npcMemory.emotionState 
      ? getEmotionStyleGuidance(npcMemory.emotionState) 
      : '';

    // ========================================
    // Step 2: 角色调度器选择发言NPC（只选择在场角色）
    // ========================================
    log.info('[Step 2] 角色调度器选择发言NPC...');

    const scheduler = createCharacterScheduler();

    let character: TrainingCharacter | null = null;
    
    // ⭐ 发送进场/离场事件（如果有）
    const presenceEvents = presenceResult.events;

    // 如果客户端指定了角色，检查是否在场
    if (characterId) {
      // ⭐ 检查指定角色是否在场
      if (!isCharacterInScene(characterId, finalScenario)) {
        log.warn('[Step 2] 指定角色不在场，由调度器选择', { characterId });
      } else {
        character = finalScenario.characters.find(c => c.id === characterId) || null;
        log.info('[Step 2] 使用客户端指定的在场角色', { characterId, characterName: character?.name });
      }
    }

    // 否则使用调度器选择（只选择在场角色）
    if (!character) {
      const result = scheduler.selectNextCharacter(
        finalScenario.characters,
        dialogues,
        true, // 用户刚发言
        true, // 强制交替
        finalScenario // ⭐ 传入场景，用于过滤在场角色
      );
      
      character = finalScenario.characters.find(c => c.id === result.characterId) || null;
      
      if (character) {
        log.info('[Step 2] 调度器选择角色', { 
          characterId: character.id, 
          characterName: character.name,
          priority: result.priority,
          reason: result.reason,
        });
      }
    }

    // 兜底：选择第一个在场NPC（⭐ 修复：排除离场角色）
    if (!character) {
      const activeNPCs = finalScenario.characters.filter(c => 
        c.id !== 'student' && !(c as any).isStudentRole && isCharacterInScene(c.id, finalScenario)
      );
      character = activeNPCs[0] || finalScenario.characters.find(c => c.id !== 'student') || null;
      log.warn('[Step 2] 兜底选择在场角色', { characterName: character?.name, activeCount: activeNPCs.length });
    }

    if (!character) {
      return new Response(JSON.stringify({ error: '场景中没有可用的NPC角色' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // ========================================
    // Step 2.5: 使用圆桌状态机统一调度（解说员 + NPC）
    // ========================================
    
    // ⭐ 解说员调度信息（提前定义，供后续使用）
    let isNarratorFirst = false;
    let narratorSchedule: { triggerType: string; context: string } | null = null;
    
    // ⭐⭐⭐ 如果前端指定了下一个发言者，直接使用（前端驱动循环）
    // 但必须检查角色是否在场
    if (targetAgentId) {
      log.info('[Step 2.5] 前端指定发言者', { targetAgentId });
      const targetCharacter = scenario.characters.find(c => c.id === targetAgentId);
      if (targetCharacter && isCharacterInScene(targetAgentId, finalScenario)) {
        character = targetCharacter;
        log.info('[Step 2.5] 使用前端指定的角色', { characterId: character.id, characterName: character.name });
      } else {
        log.warn('[Step 2.5] 前端指定的角色不存在或已离场', { targetAgentId });
        // ⭐ 角色离场，选择另一个在场角色
        const activeNPCs = finalScenario.characters.filter(c => 
          c.id !== 'student' && !(c as any).isStudentRole && isCharacterInScene(c.id, finalScenario)
        );
        if (activeNPCs.length > 0) {
          character = activeNPCs[0];
          log.info('[Step 2.5] 替换为在场角色', { characterName: character.name });
        }
      }
    }
    
    // ⭐ 如果没有指定角色，使用圆桌状态机调度
    if (!character) {
      // 创建圆桌状态机
      const roundTable = createRoundTableStateMachine(scenario);
      
      // ⭐⭐⭐ 硬规则：场景开始时，旁白必须第一个发言
      const isScenarioStart = dialogues.length === 0 || dialogues.every(d => d.speakerId === 'student');
      
      if (isScenarioStart) {
        log.info('[Step 2.5] 场景开始，硬规则：旁白必须第一个发言');
        roundTable.markTaskSwitch();
        
        // 直接设置旁白调度，不选择 NPC
        narratorSchedule = {
          triggerType: 'scene_start',
          context: '场景开始，介绍时间地点、基本事实、在场角色、宣布开始',
        };
        isNarratorFirst = true;
        
        // ⭐⭐ 不选择 NPC，让旁白先发言完再请求下一个
        log.info('[Step 2.5] 场景开始模式：只触发旁白，不选择 NPC');
      } else {
        // 非场景开始，正常调度
        // 获取发言队列
        const speakQueue = roundTable.getSpeakQueue();
        
        log.info('[Step 2.5] 发言队列', {
          queueLength: speakQueue.length,
          queue: speakQueue.map(q => ({ id: q.characterId, priority: q.priority, reason: q.reason })),
        });
        
        // 检查第一个发言者是否是解说员
        const firstSpeaker = speakQueue.length > 0 ? speakQueue[0] : null;
        isNarratorFirst = firstSpeaker?.characterId === 'narrator';
        
        // 获取第一个 NPC（如果不是解说员）
        const firstNPC = speakQueue.find(q => q.characterId !== 'narrator');
        
        // 如果有 NPC，设置 character
        if (firstNPC && firstNPC.characterId !== 'narrator') {
          const npcCharacter = scenario.characters.find(c => c.id === firstNPC.characterId);
          if (npcCharacter) {
            character = npcCharacter;
            log.info('[Step 2.5] 队列中的 NPC', { npcId: character.id, npcName: character.name });
          }
        }
        
        // 解说员调度信息
        narratorSchedule = (isNarratorFirst && firstSpeaker) ? {
          triggerType: firstSpeaker.reason.includes('场景开始') ? 'scene_start' : 
                       firstSpeaker.reason.includes('任务') ? 'task_switch' :
                       firstSpeaker.reason.includes('在场') ? 'presence_change' : 'atmosphere',
          context: firstSpeaker.reason,
        } : null;
      }
    }

    // ========================================
    // Step 3: 使用模板系统生成NPC提示词（增强版）
    // ========================================
    
    // NPC 提示词（纯旁白模式时为空字符串）
    let npcPrompt = '';
    
    // 如果是纯旁白模式，跳过NPC提示词生成
    if (!character) {
      log.info('[Step 3] 纯旁白模式，跳过NPC提示词生成');
    } else {
      log.info('[Step 3] 使用模板系统生成NPC提示词...', { characterId: character.id });
      
      // ⭐ 构建角色关系（基于 RGC 和 factList）
      const characterRelations = buildCharacterRelations(scenario, rgcConfig, factList);
      
      // ⭐⭐ 构建 PTC 材料交付规则文本（PTC 场景专用）
      let ptcMaterialDeliveryText: string | undefined;
      const ptcDataForPrompt = (scenario as any)?.ptcData;
      if (ptcDataForPrompt?.runtimeConfig?.npcDialogueConfigs) {
        const npcConfig = ptcDataForPrompt.runtimeConfig.npcDialogueConfigs
          .find((c: any) => c.npcId === character.id || c.npcName === character.name);
        if (npcConfig?.materialDeliveryDialogues && Object.keys(npcConfig.materialDeliveryDialogues).length > 0) {
          const deliveryLines = Object.entries(npcConfig.materialDeliveryDialogues)
            .map(([matId, dialogue]: [string, any]) => `- 材料ID: ${matId}，交付台词："${dialogue}"`)
            .join('\n');
          ptcMaterialDeliveryText = `## 材料交付规则（⚠️ 必须严格遵守）\n你持有以下关键材料，当学生满足条件时你才会交付：\n\n${deliveryLines}\n\n### 交付规则注意：\n1. 不要主动提及你持有材料，除非学生提出相关问题\n2. 学生必须满足交付条件才能获得材料\n3. 交付时用自然对话方式，不要像机器人一样直接"给你"\n4. 如果学生态度不好或越权要求，你可以拒绝交付\n5. 绝对不要催促学生去查看材料或工具`;
        }
      }
      
      // ⭐⭐ 构建在场角色信息（让NPC知道谁在场/谁离场）
      let presenceInfo: string | undefined;
      const allCharacters = finalScenario.characters.filter(c => c.id !== 'student' && !(c as any).isStudentRole);
      const inSceneNames: string[] = [];
      const offSceneNames: string[] = [];
      for (const c of allCharacters) {
        if (isCharacterInScene(c.id, finalScenario)) {
          inSceneNames.push(c.name);
        } else {
          offSceneNames.push(c.name);
        }
      }
      if (offSceneNames.length > 0) {
        presenceInfo = `## 角色在场状态\n当前在场：${inSceneNames.join('、')}\n已离场：${offSceneNames.join('、')}\n\n⚠️ 重要规则：\n1. 已离场的角色不在现场，你无法看到他们，也无法与他们交流\n2. 不要提及已离场角色的言行，除非是你对他们的记忆\n3. 不要替已离场角色说话\n4. 如果学生提到已离场角色，你可以表示"ta已经走了/不在了"`;
      }
      
      npcPrompt = buildNPCPrompt({
        character: character,
        scenario: scenario,
        recentDialogues: dialogues,
        lastEvaluation: lastEvaluation,  // ⭐ 传递评估结果
        memoryContextText: memoryPromptText,  // ⭐ 传递增强版记忆（含情绪）
        emotionStateText: emotionStateText,   // ⭐ 新增：情绪状态文本
        emotionStyleGuidance: emotionStyleGuidance, // ⭐ 新增：情绪对风格的影响
        // ⭐ RGC 约束
        rgcConfig: rgcConfig || undefined,
        // ⭐ 事实清单约束
        factList: factList || undefined,
        // ⭐ 角色关系
        characterRelations: characterRelations,
        // ⭐ PTC 材料交付规则
        ptcMaterialDeliveryText,
        // ⭐ 在场角色信息
        presenceInfo,
      });

      log.info('[Step 3] NPC提示词生成完成', { 
        promptLength: npcPrompt.length,
        emotion: npcMemory.emotionState?.primaryEmotion,
      });
    }

    // ========================================
    // Step 4: 流式生成回复
    // ========================================
    log.info('[Step 4] 开始流式生成回复...');

    const dialogueService = createAIDialogueService(customHeaders);

    // 创建 SSE 流
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        // ⭐ 用于收集对话过程中的进场/离场事件
        const presenceChangeEvents: PresenceEvent[] = [];
        
        try {
          // ⭐ 1. 发送进场/离场事件（如果有）
          if (presenceEvents.length > 0) {
            for (const event of presenceEvents) {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({
                  type: 'presence_event',
                  event,
                })}\n\n`)
              );
            }
          }
          
          // ⭐ 2. 如果解说员在队列第一位，先生成解说员内容
          if (isNarratorFirst && narratorSchedule) {
            log.info('[Step 4] 生成解说员内容...', { triggerType: narratorSchedule.triggerType });
            
            try {
              // 构建解说员提示词
              const narratorPrompt = buildNarratorPrompt({
                scenario: scenario,
                presentCharacterIds: scenario.characters.map(c => c.id),
                studentRole: userRole,
                recentDialogues: dialogues,
                triggerType: narratorSchedule.triggerType as any,
                triggerReason: narratorSchedule.context,
              });
              
              // ⭐ 解说员固定配音（银色中性声音）
              const narratorVoiceConfig = {
                provider: 'coze' as const,
                voiceId: 'zh_female_tianmei',  // 甜美女声，适合解说
                speed: 0.95,
                pitch: 1.0,
              };
              
              // 创建解说员角色
              const narratorCharacter: TrainingCharacter = {
                id: 'narrator',
                name: '解说员',
                role: 'mentor' as const,
                portrait: { imageUrl: '', description: '解说员' },
                personality: '客观、描述性',
                background: '场景解说员',
                voice: narratorVoiceConfig,
                position: { x: 0, y: 0 },
                zIndex: 0,
              };
              
              // 生成解说员内容
              const narratorStream = dialogueService.generateResponseStreamWithPrompt(
                narratorPrompt,
                narratorCharacter,
                scenario,
                currentTask,
                dialogues,
                message,
                userName,
                userRole
              );
              
              // 完全缓冲模式
              let narratorContent = '';
              for await (const chunk of narratorStream) {
                narratorContent += chunk;
              }
              
              // 发送解说员内容
              if (narratorContent.trim()) {
                // 先发送文本内容
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({
                    type: 'narration',
                    content: narratorContent,
                    triggerType: narratorSchedule.triggerType,
                  })}\n\n`)
                );
                
                log.info('[Step 4] 解说员内容已发送', { contentLength: narratorContent.length });
                
                // ⭐⭐ 生成解说员 TTS（和 NPC 统一规则）
                try {
                  const ttsResult = await generateTTS(narratorContent, narratorVoiceConfig, { customHeaders });
                  
                  // 发送音频事件
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({
                      type: 'audio',
                      speakerId: 'narrator',
                      text: narratorContent,
                      audioUrl: ttsResult.audioUrl,
                      duration: ttsResult.duration,
                    })}\n\n`)
                  );
                  
                  log.info('[Step 4] 解说员 TTS 已生成', { duration: ttsResult.duration });
                } catch (ttsError) {
                  log.warn('[Step 4] 解说员 TTS 生成失败', { error: String(ttsError) });
                }
              }
            } catch (narratorError) {
              log.warn('[Step 4] 解说员生成失败，继续生成NPC回复', { error: String(narratorError) });
            }
          }

          // ⭐ 3. 如果没有 NPC 需要发言，结束
          if (!character) {
            // ⭐⭐ 旁白发言后，发送 roundtable_info 告诉前端下一个发言者是谁
            // 这样前端才能继续请求下一个 NPC
            const allCharacters = getActiveCharacters(scenario);
            const nextNPC = allCharacters.find(c => c.id !== 'narrator');
            
            if (nextNPC) {
              const nextAgentInfo = { id: nextNPC.id, name: nextNPC.name };
              log.info('[Step 4] 旁白发言完成，发送下一个 NPC 信息', { nextAgent: nextAgentInfo });
              
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({
                  type: 'roundtable_info',
                  currentRound: 1,
                  maxRounds: 5,
                  nextAgent: nextAgentInfo,
                  nextSpeakerId: nextNPC.id,
                  waitingForStudent: false,  // 旁白后允许第一个NPC发言
	                  consecutiveNPCCount: 1,    // 旁白算1次，NPC再发言就是2次，达到上限后等学生
	                  maxConsecutiveNPC: Math.min(allCharacters.filter(c => c.id !== 'narrator').length, 2),
                })}\n\n`)
              );
            }
            
            log.info('[Step 4] 无NPC需要发言（纯旁白模式）');
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: 'done' })}\n\n`)
            );
            controller.close();
            return;
          }
          
          // ⭐ 5. 发送角色信息（确认 character 不为 null 后）
          const characterInfo = {
            type: 'character',
            characterId: character.id,
            characterName: character.name,
          };
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(characterInfo)}\n\n`)
          );


          // 流式生成回复（使用新的提示词）
          let fullContent = '';
          
          // 创建句子分割器
          const sentenceSplitter = createSentenceSplitter();
          
          // TTS 结果缓存（句子索引 -> 音频 URL）
          const sentenceAudios: Map<number, { text: string; audioUrl: string; duration: number }> = new Map();
          let sentenceIndex = 0;
          
          // ⭐ 收集所有 TTS Promise，等待完成后再关闭流
          const ttsPromises: Promise<void>[] = [];
          
          // 角色语音配置
          const voiceMapping = assignVoiceToCharacter({
            id: character!.id,
            name: character!.name,
            role: character!.role,
            gender: (character as any).gender,
          }, 'coze');
          
          // 使用自定义提示词生成回复
          const streamGenerator = dialogueService.generateResponseStreamWithPrompt(
            npcPrompt,
            character!,
            scenario,
            currentTask,
            dialogues,
            message,
            userName,
            userRole
          );

          // ⭐⭐⭐ 完全缓冲模式：先收集完整内容，再判断格式
          // 避免 JSON 格式检测延迟导致部分内容被错误发送给 TTS
          const allChunks: string[] = [];
          
          for await (const chunk of streamGenerator) {
            fullContent += chunk;
            allChunks.push(chunk);
          }
          
          // 检测是否为 JSON 格式输出
          const trimmed = fullContent.trim();
          const isJsonFormat = trimmed.startsWith('[') || trimmed.startsWith('{') || trimmed.startsWith('```json');
          
          log.info('[Step 4] 流式生成完成', { 
            contentLength: fullContent.length, 
            isJsonFormat,
            preview: trimmed.slice(0, 50),
          });
          
          if (!isJsonFormat) {
            // ========================================
            // 纯文本格式：逐块发送 + 生成 TTS
            // ========================================
            for (const chunk of allChunks) {
              // 发送内容
              const chunkData = {
                type: 'content',
                content: chunk,
              };
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify(chunkData)}\n\n`)
              );
              
              // 检测完整句子（用于 TTS）
              const newSentences = addChunkAndExtractSentences(sentenceSplitter, chunk);
              
              // 为每个新句子生成 TTS（异步，不阻塞流）
              for (const sentence of newSentences) {
                const currentIndex = sentenceIndex++;
                
                // 过滤动作描写
                const ttsText = filterTextForTTS(sentence);
                if (ttsText.length < 5) continue;
                
                // ⭐ 收集 TTS Promise，等待完成后再关闭流
                const ttsPromise = generateTTS(ttsText, voiceMapping.voiceConfig, { customHeaders })
                  .then((result: TTSResult) => {
                    sentenceAudios.set(currentIndex, {
                      text: sentence,
                      audioUrl: result.audioUrl,
                      duration: result.duration,
                    });
                    
                    // 通过 SSE 返回音频
                    const audioData = {
                      type: 'audio',
                      sentenceIndex: currentIndex,
                      text: sentence,
                      audioUrl: result.audioUrl,
                      duration: result.duration,
                    };
                    controller.enqueue(
                      encoder.encode(`data: ${JSON.stringify(audioData)}\n\n`)
                    );
                  })
                  .catch(err => {
                    log.warn('[TTS 生成失败]', { sentence: sentence.slice(0, 20), err });
                  });
                ttsPromises.push(ttsPromise);
              }
            }
          }

          // ========================================
          // Step 4.5: 解析 JSON 数组格式，提取动作和文本
          // ========================================
          let actions: Array<{ type: string; name?: string; params?: any; content?: string }> = [];
          let textContent = fullContent;

          // 尝试解析 JSON 数组格式
          try {
            // 去除可能的 markdown 代码块标记
            let cleanedContent = fullContent.trim();
            if (cleanedContent.startsWith('```json')) {
              cleanedContent = cleanedContent.slice(7);
            } else if (cleanedContent.startsWith('```')) {
              cleanedContent = cleanedContent.slice(3);
            }
            if (cleanedContent.endsWith('```')) {
              cleanedContent = cleanedContent.slice(0, -3);
            }
            cleanedContent = cleanedContent.trim();

            // 尝试解析 JSON 数组
            if (cleanedContent.startsWith('[')) {
              const parsed = JSON.parse(cleanedContent);
              if (Array.isArray(parsed)) {
                actions = parsed.filter(item => item.type === 'action');
                const textItems = parsed.filter(item => item.type === 'text');
                if (textItems.length > 0) {
                  textContent = textItems.map(t => t.content).join(' ');
                }
                log.info('[Step 4.5] 解析到动作', { actionCount: actions.length, textLength: textContent.length });
              }
            }
          } catch (e) {
            // JSON 格式但解析失败，记录警告
            if (isJsonFormat) {
              log.warn('[Step 4.5] JSON 格式检测成功但解析失败，跳过文本发送', { 
                contentPreview: fullContent.slice(0, 100) 
              });
            } else {
              log.debug('[Step 4.5] 内容不是 JSON 数组格式，已在流式阶段处理');
            }
          }

          // ========================================
          // Step 4.6: 如果是 JSON 格式，发送解析后的文本内容
          // ========================================
          if (isJsonFormat && textContent !== fullContent) {
            // 发送解析后的文本内容（一次性发送，因为没有流式）
            const chunkData = {
              type: 'content',
              content: textContent,
            };
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(chunkData)}\n\n`)
            );
            log.info('[Step 4.6] 发送解析后的文本内容', { textLength: textContent.length });
            
            // ⭐ JSON 格式时，TTS 需要在这里生成（因为流式阶段没有生成）
            // 将文本按句子分割，为每个句子生成 TTS
            const sentences = textContent.split(/[。！？.!?]+/).filter(s => s.trim().length >= 5);
            for (const sentence of sentences) {
              const currentIndex = sentenceIndex++;
              const ttsText = sentence.trim();
              
              if (ttsText.length < 5) continue;
              
              const ttsPromise = generateTTS(ttsText, voiceMapping.voiceConfig, { customHeaders })
                .then((result: TTSResult) => {
                  sentenceAudios.set(currentIndex, {
                    text: ttsText,
                    audioUrl: result.audioUrl,
                    duration: result.duration,
                  });
                  
                  // 通过 SSE 返回音频
                  const audioData = {
                    type: 'audio',
                    sentenceIndex: currentIndex,
                    text: ttsText,
                    audioUrl: result.audioUrl,
                    duration: result.duration,
                  };
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify(audioData)}\n\n`)
                  );
                })
                .catch(err => {
                  log.warn('[TTS 生成失败]', { sentence: ttsText.slice(0, 20), err });
                });
              ttsPromises.push(ttsPromise);
            }
            log.info('[Step 4.6] JSON 格式 TTS 生成完成', { sentenceCount: sentences.length });
          }

          // 发送动作事件
          // ⭐⭐ 角色权限过滤：协作者不能执行 tool_open/html_render/tool_update
          if (actions.length > 0) {
            const filteredActions = filterActionsByRole(actions, character?.role);
            if (filteredActions.length > 0) {
              const actionData = {
                type: 'actions',
                actions: filteredActions,
              };
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify(actionData)}\n\n`)
              );
              log.info('[Step 4.5] 发送动作事件', { actionCount: filteredActions.length, filtered: actions.length - filteredActions.length, role: character?.role });
            } else if (actions.length > 0) {
              log.info('[Step 4.5] 协作者动作被过滤', { originalCount: actions.length, role: character?.role });
            }
          }

          // ========================================
          // Step 4.7: 圆桌讨论模式 - 生成后续 NPC 发言
          // ========================================
          
          // ⭐ 记录当前 NPC 回复，用于后续对话
          const firstNPCReply: DialogueMessage = {
            id: `dialogue-${Date.now()}`,
            speakerId: character!.id,
            speakerName: character!.name,
            content: textContent,
            type: 'dialogue',
            timestamp: new Date().toISOString(),
          };
          
          // ⭐ 检查是否需要圆桌讨论模式
          const discussionMode = shouldUseRoundTableMode(scenario, dialogues);
          
          if (discussionMode === DiscussionMode.ROUNDTABLE) {
            log.info('[Step 4.7] 启用圆桌讨论模式');
            
            // 创建圆桌状态机
            const roundTable = createRoundTableStateMachine(scenario);
            roundTable.setMode(DiscussionMode.ROUNDTABLE);
            
            // ⭐⭐⭐ 恢复 NPC 连续发言计数（从前端传入）
            // 如果前端传入了计数，说明是继续上一轮讨论
            const initialCount = typeof consecutiveNPCCount === 'number' ? consecutiveNPCCount : 0;
            
            // ⭐ 手动设置计数（需要在状态机中添加方法）
            // 由于状态机每次都是新创建的，我们需要根据对话历史推断计数
            // 或者从前端传入计数
            
            // 记录当前 NPC 发言（计数+1）
            roundTable.npcFinishedSpeaking(character!.id, textContent);
            
            // ⭐⭐⭐ 检查发言上限（强制保护）
            const scheduleState = roundTable.getScheduleState();
            const hasReachedMax = roundTable.hasReachedMaxConsecutive();
            
            // ⭐ 实际计数 = 初始计数 + 当前计数（因为 npcFinishedSpeaking 会 +1）
            const actualCount = initialCount + scheduleState.consecutiveNPCCount;
            const actualHasReachedMax = actualCount >= scheduleState.maxConsecutiveNPC;
            
            log.info('[Step 4.7] 圆桌讨论状态', {
              initialCount,
              currentCount: scheduleState.consecutiveNPCCount,
              actualCount,
              maxConsecutiveNPC: scheduleState.maxConsecutiveNPC,
              hasReachedMax: actualHasReachedMax,
            });
            
            // 判断下一个发言者
            const nextDecision = roundTable.shouldContinueDiscussion();
            
            // ⭐ 构建下一个发言者信息
            let nextAgentInfo = null;
            let waitingForStudent = false;
            let studentTriggerReason = '';
            
            // ⭐ 使用实际计数判断
            if (actualHasReachedMax) {
              // ⭐ 达到上限，强制等待用户
              waitingForStudent = true;
              studentTriggerReason = `NPC连续发言达到上限（${actualCount}/${scheduleState.maxConsecutiveNPC}），请发言`;
              log.info('[Step 4.7] 达到发言上限，强制等待用户');
            } else if (nextDecision.waitingForStudent) {
              // ⭐ AI 判断需要用户发言
              waitingForStudent = true;
              studentTriggerReason = nextDecision.studentTriggerReason || '等待学生发言';
              log.info('[Step 4.7] 状态机判断需要用户发言', { reason: studentTriggerReason });
            } else if (nextDecision.shouldContinue && nextDecision.nextSpeaker) {
              // ⭐ 继续 NPC 发言
              nextAgentInfo = {
                id: nextDecision.nextSpeaker.id,
                name: nextDecision.nextSpeaker.name,
              };
              log.info('[Step 4.7] 下一个发言者', { 
                nextAgent: nextAgentInfo,
                reason: nextDecision.reason 
              });
            } else {
              // ⭐ 没有更多发言者，等待用户
              waitingForStudent = true;
              studentTriggerReason = nextDecision.reason || '等待学生发言';
            }
            
            // ⭐ 发送圆桌讨论信息（包含 waitingForStudent 和实际计数）
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({
                type: 'roundtable_info',
                currentRound: 1,
                maxRounds: 5,
                nextAgent: nextAgentInfo,
                nextSpeakerId: nextDecision.nextSpeakerId,
                waitingForStudent,
                studentTriggerReason,
                consecutiveNPCCount: actualCount,  // ⭐ 返回实际计数
                maxConsecutiveNPC: scheduleState.maxConsecutiveNPC,
              })}\n\n`)
            );
            
            log.info('[Step 4.7] 圆桌讨论：NPC 发言完成', {
              waitingForStudent,
              nextAgent: nextAgentInfo,
              studentTriggerReason,
              consecutiveNPCCount: actualCount,
            });
            
          } else {
            log.info('[Step 4.7] 单轮对话模式，无需圆桌讨论');
          }

          // ========================================
          // Step 5: 能力评估（新的能力评估引擎）
          // ========================================
          log.info('[Step 5] 能力评估...');

          // 更新对话历史（添加学生消息和NPC回复）
          // ⭐ 修复：当 message 为空时（NPC 续接发言），不添加幽灵学生消息
          // 空消息来自 requestNextSpeaker（前端驱动多NPC轮换），学生并未真正发言
          // 添加幽灵消息会导致 studentSpeakCount 虚高，触发错误的任务评估
          const hasStudentMessage = message && message.trim().length > 0;
          const updatedDialogues: DialogueMessage[] = [
            ...dialogues,
            ...(hasStudentMessage ? [{
              id: `student-${Date.now()}`,
              speakerId: 'student',
              speakerName: userName || '学生',
              content: message,
              type: 'dialogue' as const,
              timestamp: new Date().toISOString(),
            }] : []),
            {
              id: `dialogue-${Date.now()}`,
              speakerId: character!.id,
              speakerName: character!.name,
              content: textContent,
              type: 'dialogue' as const,
              timestamp: new Date().toISOString(),
            },
          ];

          // ========================================
          // ⭐ Step 4.5: PTC 材料解锁检测
          //
          // 如果场景有 PTC 数据，检查学生发言是否触发了材料解锁
          // ========================================
          const ptcData = (scenario as any)?.ptcData;
          if (ptcData?.runtimeConfig?.materialUnlockRules) {
            try {
              const { checkMaterialUnlock } = await import('@/lib/training/ptc/ptc-material-unlock');
              const unlockResult = checkMaterialUnlock(
                message,
                ptcData.runtimeConfig.materialUnlockRules,
                ptcData.validatedScene,
              );

              if (unlockResult.unlockedMaterials.length > 0) {
                log.info('[PTC 材料解锁] 检测到材料解锁', {
                  materials: unlockResult.unlockedMaterials.map(m => m.id),
                });

                // 通过 SSE 发送材料解锁事件
                for (const mat of unlockResult.unlockedMaterials) {
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({
                      type: 'material_unlocked',
                      material: {
                        id: mat.id,
                        title: mat.title,
                        type: mat.type,
                        content: mat.content,
                        keyPoints: mat.keyPoints,
                        layer: mat.layer,
                        deliveredAtStart: mat.deliveredAtStart,
                        heldByNPC: mat.heldByNPC,
                        acquireCondition: mat.acquireCondition,
                      },
                      npcDelivery: unlockResult.npcDeliveryDialogue,
                    })}\n\n`)
                  );
                }
              }
            } catch (unlockErr) {
              log.warn('[PTC 材料解锁] 检测失败', {
                error: unlockErr instanceof Error ? unlockErr.message : String(unlockErr),
              });
            }
          }

          // ========================================
          // Step 5: 静默评估 + 任务完成判定
          //
          // 设计原则：沉浸式实训不因评分打断体验
          // - 评估在后台静默运行，用于 NPC 引导和记忆更新
          // - 只有任务真正完成（isCompleted）时才通知前端切换章节
          // - 中途的"未通过"不弹窗，NPC 通过对话自然引导
          // ========================================
          let taskEvaluationResult: AIEvaluationResult | null = null;
          const studentSpeakCount = updatedDialogues.filter(d => d.speakerId === 'student').length;

          // ⭐ 静默评估：学生发言 >= 3 次才触发 AI 评估
          // 评估结果用于 NPC 记忆更新和对话引导，不直接触发弹窗
          if (currentTask && studentSpeakCount >= 3) {
            try {
              const aiCallFn = async (systemPrompt: string, userPrompt: string): Promise<string> => {
                // 使用统一模型配置服务
                const { createLLMCaller } = await import('@/lib/server/model-config-service');
                const { invoke, modelId } = await createLLMCaller('llm');
                log.debug(`[AI评估] 使用模型: ${modelId}`);
                return await invoke([
                  { role: 'system', content: systemPrompt },
                  { role: 'user', content: userPrompt },
                ], { temperature: 0.3 });
              };
              
              const evaluationService = createTaskEvaluationService(aiCallFn);
              
              taskEvaluationResult = await evaluationService.evaluate({
                task: currentTask,
                scenario: finalScenario,
                dialogues: updatedDialogues,
                aiCallFn,
              });
              
              log.info('[Step 5] 静默评估完成', {
                taskId: currentTask.id,
                source: taskEvaluationResult.source,
                isPassed: taskEvaluationResult.isPassed,
                behaviorType: taskEvaluationResult.behaviorType,
                score: taskEvaluationResult.score,
              });
            } catch (evalError) {
              log.error('[Step 5] 静默评估失败，使用规则兜底', { error: evalError });
              // ⭐⭐ 关键修复：AI评估失败时，用规则兜底
              // 根据发言轮次和内容长度给出基础分数，确保剧情能推进
              const avgLength = updatedDialogues
                .filter(d => d.speakerId === 'student')
                .reduce((sum, d) => sum + d.content.length, 0) / Math.max(studentSpeakCount, 1);
              const baseScore = avgLength > 20 ? 55 : avgLength > 10 ? 45 : 35;
              taskEvaluationResult = {
                isPassed: baseScore >= 60,
                score: baseScore,
                behaviorType: avgLength > 20 ? 'learning' as const : 'casual' as const,
                feedback: 'AI评估暂不可用，基于互动参与度给出基础评分',
                suggestions: ['请继续与角色积极互动'],
                source: 'fallback' as const,
                nextAction: baseScore >= 60 ? 'pass' as const : 'continue' as const,
                reason: `基于参与度的基础评分（发言${studentSpeakCount}轮，平均${Math.round(avgLength)}字）`,
                analysis: 'AI评估服务暂时不可用，系统根据互动参与度自动评分',
              };
            }
          }

          // ========================================
          // Step 5.5: 任务完成判定
          //
          // 只有 isCompleted=true 才通知前端（章节切换/通关）
          // 其他状态（continue/wait/hint）全部静默处理
          // ========================================
          let taskJudgmentResult = null;
          let shouldAdvanceTask = false;

          if (currentTask) {
            try {
              finalScenario.tasks = scenario.tasks;
              finalScenario.currentTaskIndex = scenario.currentTaskIndex;

              const judgmentContext: TaskJudgmentContext = {
                task: currentTask,
                scenario: finalScenario,
                dialogues: updatedDialogues,
                studentSpeakCount,
                evaluation: taskEvaluationResult ? {
                  // ⭐⭐ 使用 AI 评估的实际分数
                  overallScore: taskEvaluationResult.score || (taskEvaluationResult.isPassed ? 65 : 45),
                  passed: taskEvaluationResult.isPassed,
                  strengths: taskEvaluationResult.suggestions || [],
                  improvements: taskEvaluationResult.suggestions || [],
                  behaviorType: taskEvaluationResult.behaviorType,
                  feedback: taskEvaluationResult.feedback,
                } : undefined,
              };

              const stateMachine = createTaskStateMachine(finalScenario);
              const judge = createTaskJudge();
              taskJudgmentResult = judge.judge(judgmentContext);
              
              log.info('[Step 5.5] 任务判定', {
                taskId: currentTask.id,
                isCompleted: taskJudgmentResult.isCompleted,
                nextAction: taskJudgmentResult.nextAction,
                score: taskJudgmentResult.score,
              });

              // ⭐⭐ 关键修复：参与度推进机制
              // 当 AI 评估分数不够但学生已经充分互动时，仍应推进剧情
              // 条件：发言 ≥ 6 轮 + 无破坏性行为 + 评估分数 ≥ 35
              if (!taskJudgmentResult.isCompleted && studentSpeakCount >= 6) {
                const behaviorType = taskEvaluationResult?.behaviorType;
                const isNegativeBehavior = behaviorType === 'disruptive' || behaviorType === 'avoidant';
                const evalScore = taskEvaluationResult?.score || 0;
                
                if (!isNegativeBehavior && evalScore >= 35) {
                  log.info('[Step 5.5] ⭐ 参与度推进：学生已充分互动，强制推进到下一阶段', {
                    studentSpeakCount,
                    evalScore,
                    behaviorType,
                  });
                  taskJudgmentResult = {
                    ...taskJudgmentResult,
                    isCompleted: true,
                    isPassed: true,
                    nextAction: 'advance',
                    newStatus: 'completed',
                    score: Math.max(evalScore, 60),
                    feedback: '互动充分，阶段目标已达成！进入下一阶段。',
                    reasons: [
                      ...(taskJudgmentResult.reasons || []),
                      `参与度推进：已完成 ${studentSpeakCount} 轮互动`,
                    ],
                  };
                }
              }

              if (taskJudgmentResult.newStatus && taskJudgmentResult.newStatus !== currentTask.status) {
                stateMachine.transition(currentTask.id, taskJudgmentResult.newStatus as import('@/lib/training/types').TaskStatus, {
                  judgment: taskJudgmentResult,
                });
              }

              if (taskJudgmentResult.nextAction === 'advance') {
                const advanceResult = stateMachine.advanceToNextTask();
                shouldAdvanceTask = advanceResult.completed;
              }

              finalScenario = stateMachine.getUpdatedScenario() as typeof finalScenario;
            } catch (judgeError) {
              log.error('[Step 5.5] 任务判定失败', { error: judgeError });
            }
          }

          // ========================================
          // Step 5.6: 离场意图检测
          //
          // 检测学生发言和 NPC 回复中的离场意图
          // 自动触发角色进场/离场
          // ========================================
          let presenceChangeEvents: PresenceEvent[] = [];
          
          try {
            // 1. 检测学生发言中的离场意图
            if (hasStudentMessage) {
              const studentIntent = detectPresenceIntent('student', userName || '学生', message, finalScenario);
              
              if (studentIntent.hasIntent) {
                log.info('[Step 5.6] 学生发言触发扬离场意图', {
                  intentType: studentIntent.intentType,
                  charactersToExit: studentIntent.charactersToExit,
                  charactersToEnter: studentIntent.charactersToEnter,
                  reason: studentIntent.reason,
                });
                
                // 执行离场
                for (const charId of studentIntent.charactersToExit) {
                  const result = exitCharacter(charId, finalScenario, studentIntent.reason);
                  finalScenario = result.scenario;
                  presenceChangeEvents.push(result.event);
                }
                
                // 执行进场
                for (const charId of studentIntent.charactersToEnter) {
                  const result = enterCharacter(charId, finalScenario, studentIntent.reason);
                  finalScenario = result.scenario;
                  presenceChangeEvents.push(result.event);
                }
              }
            }
            
            // 2. 检测 NPC 回复中的离场意图
            const npcIntent = detectPresenceIntent(character!.id, character!.name, textContent, finalScenario);
            
            if (npcIntent.hasIntent) {
              log.info('[Step 5.6] NPC 回复触发离场意图', {
                intentType: npcIntent.intentType,
                charactersToExit: npcIntent.charactersToExit,
                charactersToEnter: npcIntent.charactersToEnter,
                reason: npcIntent.reason,
              });
              
              // 执行离场
              for (const charId of npcIntent.charactersToExit) {
                const result = exitCharacter(charId, finalScenario, npcIntent.reason);
                finalScenario = result.scenario;
                presenceChangeEvents.push(result.event);
              }
              
              // 执行进场
              for (const charId of npcIntent.charactersToEnter) {
                const result = enterCharacter(charId, finalScenario, npcIntent.reason);
                finalScenario = result.scenario;
                presenceChangeEvents.push(result.event);
              }
            }
            
            // 3. 发送进场/离场事件
            if (presenceChangeEvents.length > 0) {
              for (const event of presenceChangeEvents) {
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({
                    type: 'presence_event',
                    event,
                  })}\n\n`)
                );
              }
              
              log.info('[Step 5.6] 发送进场/离场事件', {
                count: presenceChangeEvents.length,
                events: presenceChangeEvents.map(e => `${e.characterName} ${e.type}`),
              });
            }
          } catch (presenceError) {
            log.error('[Step 5.6] 离场意图检测失败', { error: presenceError });
          }

          // ========================================
          // Step 5.7: 情绪驱动的离场检测
          //
          // 当 NPC 情绪状态达到某些阈值时，自动触发离场
          // ========================================
          try {
            // 检查当前发言 NPC 的情绪状态
            if (npcMemory?.emotionState) {
              const exitTrigger = shouldExitDueToEmotion(npcMemory.emotionState);
              
              if (exitTrigger.shouldExit) {
                log.info('[Step 5.7] 情绪触发离场', {
                  characterId: character!.id,
                  characterName: character!.name,
                  exitType: exitTrigger.exitType,
                  reason: exitTrigger.reason,
                  emotionState: {
                    primaryEmotion: npcMemory.emotionState.primaryEmotion,
                    attitudeTowardStudent: npcMemory.emotionState.attitudeTowardStudent,
                    trustLevel: npcMemory.emotionState.trustLevel,
                    frustrationLevel: npcMemory.emotionState.frustrationLevel,
                  },
                });
                
                // 添加离场前的情绪化对话（可选）
                if (exitTrigger.possibleDialogue.length > 0) {
                  const randomDialogue = exitTrigger.possibleDialogue[
                    Math.floor(Math.random() * exitTrigger.possibleDialogue.length)
                  ];
                  
                  // 在 NPC 的下一句对话中提示情绪化内容（可选）
                  // 这里只是记录，实际对话内容由 LLM 生成
                  log.info('[Step 5.7] 离场前可能的情绪表达', {
                    dialogue: randomDialogue,
                  });
                }
                
                // 执行离场
                const result = exitCharacter(character!.id, finalScenario, exitTrigger.reason);
                finalScenario = result.scenario;
                
                // 发送离场事件
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({
                    type: 'presence_event',
                    event: {
                      ...result.event,
                      exitType: exitTrigger.exitType,
                      emotionDriven: true,
                    },
                  })}\n\n`)
                );
                
                log.info('[Step 5.7] 情绪离场事件已发送', {
                  characterName: character!.name,
                  exitType: exitTrigger.exitType,
                });
              }
            }
          } catch (emotionExitError) {
            log.error('[Step 5.7] 情绪驱动离场检测失败', { error: emotionExitError });
          }

          // ========================================
          // 发送完成信号
          //
          // ⭐ 核心改变：只有任务完成（isCompleted）才发送 taskJudgment
          // 中途的评估结果只用于 NPC 引导，不发送到前端弹窗
          // ========================================
          const isTaskCompleted = taskJudgmentResult?.isCompleted === true;
          
          const completeData = {
            type: 'complete',
            dialogue: {
              id: `dialogue-${Date.now()}`,
              speakerId: character!.id,
              speakerName: character!.name,
              content: textContent,
              type: 'dialogue',
              timestamp: new Date().toISOString(),
              expression: 'neutral',
            },
            // ⭐ 静默评估结果：用于 NPC 记忆和引导，不触发前端弹窗
            taskEvaluation: taskEvaluationResult ? {
              behaviorType: taskEvaluationResult.behaviorType,
              feedback: taskEvaluationResult.feedback,
              suggestions: taskEvaluationResult.suggestions,
              source: taskEvaluationResult.source,
            } : null,
            // ⭐ 只有任务完成时才发送 taskJudgment，触发章节切换弹窗
            taskJudgment: isTaskCompleted ? {
              taskId: currentTask?.id,
              taskTitle: currentTask?.title,
              isCompleted: true,
              isPassed: taskJudgmentResult!.isPassed,
              progress: taskJudgmentResult!.progress,
              feedback: taskJudgmentResult!.feedback,
              nextAction: taskJudgmentResult!.nextAction,
              score: taskJudgmentResult!.score,
            } : null,
            shouldAdvanceTask: isTaskCompleted ? shouldAdvanceTask : false,
            taskStatuses: scenario.tasks.map(t => ({
              id: t.id,
              title: t.title,
              status: t.status,
              type: t.type,
            })),
            currentTaskIndex: scenario.currentTaskIndex,
          };
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(completeData)}\n\n`)
          );

          log.info('[聊天完成]', {
            duration: Date.now() - startTime,
            characterName: character!.name,
            hasTaskEvaluation: !!taskEvaluationResult,
            hasTaskJudgment: !!taskJudgmentResult,
            shouldAdvanceTask,
          });

          // ========================================
          // Step 6: 保存更新的 NPC 记忆和情绪状态
          // ========================================
          try {
            // 如果有评估结果，更新情绪状态
            if (taskEvaluationResult && npcMemory) {
              const updatedMemory = updateMemoryFromEvaluation(
                npcMemory,
                {
                  behaviorType: taskEvaluationResult.behaviorType,
                  behaviorDescription: taskEvaluationResult.feedback,
                  overallScore: taskEvaluationResult.behaviorType === 'professional' ? 80 : 
                                taskEvaluationResult.behaviorType === 'learning' ? 60 : 
                                taskEvaluationResult.behaviorType === 'casual' ? 40 :
                                taskEvaluationResult.behaviorType === 'passive' ? 30 :
                                taskEvaluationResult.behaviorType === 'avoidant' ? 20 :
                                taskEvaluationResult.behaviorType === 'disruptive' ? 10 : 50,
                  strengths: taskEvaluationResult.suggestions?.filter(s => s.includes('做得好')) || [],
                  improvements: taskEvaluationResult.suggestions?.filter(s => !s.includes('做得好')) || [],
                },
                emotionConfig
              );
              
              await saveMemoryToDB(updatedMemory);
              log.info('[Step 6] NPC 记忆和情绪已保存', {
                newEmotion: updatedMemory.emotionState?.primaryEmotion,
                trust: updatedMemory.emotionState?.trustLevel?.toFixed(2),
                frustration: updatedMemory.emotionState?.frustrationLevel?.toFixed(2),
                attitude: updatedMemory.emotionState?.attitudeTowardStudent?.toFixed(2),
              });
              
              // 更新 npcMemory 引用（用于后续可能的情绪离场检测）
              npcMemory = updatedMemory;
            }
          } catch (memorySaveError) {
            log.error('[Step 6] 保存 NPC 记忆失败', { error: memorySaveError });
          }

          // ⭐ 等待所有 TTS Promise 完成，再关闭流
          if (ttsPromises.length > 0) {
            log.info('[等待 TTS 完成]', { count: ttsPromises.length });
            await Promise.allSettled(ttsPromises);
            log.info('[TTS 全部完成]', { audioCount: sentenceAudios.size });
          }

          controller.close();
        } catch (error) {
          log.error('[流式生成失败]', { error });
          const errorData = {
            type: 'error',
            message: error instanceof Error ? error.message : '生成失败',
          };
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(errorData)}\n\n`)
          );
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    log.error('[聊天失败]', { error });
    return new Response(JSON.stringify({ error: '聊天失败' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

// ========================================
// ⭐ 辅助函数：构建角色关系
// ========================================
function buildCharacterRelations(
  scenario: TrainingScenario,
  rgcConfig?: RGCTriple | null,
  factList?: FactList | null
): CharacterRelation[] {
  if (!rgcConfig || !factList) {
    return [];
  }

  const relations: CharacterRelation[] = [];
  
  // 遍历所有角色（除了学生）
  for (const character of scenario.characters) {
    if (character.id === 'student') continue;
    
    // 获取该角色的立场（基于角色角色类型）
    const isEvaluator = character.role === 'evaluator';
    const isCoordinator = character.role === 'collaborator'; // 协作角色可作为协调方
    const isProposer = !isEvaluator && !isCoordinator;
    
    // 构建关系描述
    const relation: CharacterRelation = {
      characterId: character.id,
      characterName: character.name,
      stance: isEvaluator ? 'evaluator' : isCoordinator ? 'coordinator' : isProposer ? 'proposer' : 'participant',
      publicFacts: [],  // 公开事实
      privateFacts: [],  // 私密事实
      availableRequests: [],  // 可提出的请求
    };
    
    // 根据立场确定可见事实
    // 提案方：可以看到核心目标相关的事实
    // 评估方：可以看到评估标准和判断依据
    // 协调方：可以看到所有公开事实
    
    // 核心信息（roleFacts -> coreInfo.professionalKnowledge）
    if (factList.coreInfo?.professionalKnowledge) {
      if (isProposer || isCoordinator) {
        relation.publicFacts.push(...factList.coreInfo.professionalKnowledge.slice(0, 5));
      }
      if (isEvaluator) {
        relation.publicFacts.push(...factList.coreInfo.professionalKnowledge.slice(0, 3));
      }
    }
    
    // 角色专属事实（roleFacts）
    if (factList.roleFacts) {
      const roleFacts = factList.roleFacts.filter(
        (rf) => rf.characterId === character.id || rf.characterName === character.name
      );
      if (isEvaluator || isCoordinator) {
        // 评估方和协调方可以看到所有角色的专属事实
        relation.publicFacts.push(...roleFacts.map((rf) => rf.knownInfo).flat());
      } else {
        // 提案方只能看到自己的专属事实
        const ownFacts = roleFacts.filter((rf) => rf.characterId === character.id);
        relation.publicFacts.push(...ownFacts.map((rf) => rf.knownInfo).flat());
        // 其他角色的专属事实为私密
        const otherFacts = roleFacts.filter((rf) => rf.characterId !== character.id);
        relation.privateFacts.push(...otherFacts.map((rf) => rf.knownInfo).flat());
      }
    }
    
    // 互动边界（interactionBoundary）
    if (factList.interactionBoundary) {
      const boundary = factList.interactionBoundary;
      if (boundary.forbiddenContent?.length) {
        relation.publicFacts.push(`禁止谈论：${boundary.forbiddenContent.join('、')}`);
      }
      if (boundary.bottomLines?.length) {
        relation.publicFacts.push(`行为底线：${boundary.bottomLines.join('、')}`);
      }
    }
    
    // 延展规则（extendRules）
    if (factList.extendRules) {
      if (isCoordinator) {
        relation.publicFacts.push(factList.extendRules.extendRange);
        relation.publicFacts.push(factList.extendRules.checkStandard);
      }
    }
    
    // 核心目标相关的可提请求
    if (factList.coreInfo?.professionalKnowledge) {
      for (const info of factList.coreInfo.professionalKnowledge) {
        if (info.includes('提交') || info.includes('审核') || info.includes('评估')) {
          relation.availableRequests.push({
            type: info.includes('提交') ? 'submit' : info.includes('审核') ? 'review' : 'evaluate',
            description: info,
            targetCharacter: 'student',
          });
        }
      }
    }
    
    // 添加立场描述
    if (isProposer) {
      relation.stanceDescription = '提案方：需要提出方案并说服他人';
      relation.interest = factList.roleFacts?.find(rf => rf.characterId === character.id)?.coreDemand || '提出自己的观点';
    } else if (isEvaluator) {
      relation.stanceDescription = '评估方：客观评价方案，给出专业意见';
      relation.interest = factList.roleFacts?.find(rf => rf.characterId === character.id)?.coreDemand || '评估方案的可行性';
    } else {
      relation.stanceDescription = '协调方：促进讨论，引导达成共识';
      relation.interest = factList.roleFacts?.find(rf => rf.characterId === character.id)?.coreDemand || '推动讨论顺利进行';
    }
    
    relations.push(relation);
  }
  
  return relations;
}
