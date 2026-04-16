/**
 * GET /api/training/scenario/[id]
 * 
 * 获取实训场景
 * 
 * 支持两种模式：
 * 1. 数据库中的场景：直接加载配置
 * 2. 预置演示场景：返回模拟数据
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';

export const dynamic = 'force-dynamic';

/**
 * 生成演示场景（客户投诉）
 */
function generateDemoScenario() {
  return {
    id: 'scenario-customer-complaint-001',
    title: '客户投诉处理',
    description: '模拟处理客户投诉的场景，练习沟通技巧',
    background: {
      name: '客服中心',
      description: '明亮的客服中心办公室',
    },
    characters: [
      {
        id: 'customer',
        name: '客户',
        role: 'complainant',
        personality: '情绪激动，需要安抚',
      },
      {
        id: 'agent',
        name: '客服专员',
        role: 'protagonist',
        personality: '专业、耐心',
      },
    ],
    tasks: [
      {
        id: 'task-1',
        title: '安抚客户情绪',
        description: '通过倾听和共情，安抚客户的激动情绪',
        type: 'communication',
      },
    ],
  };
}

/**
 * 生成初始对话
 * 
 * ⚠️ 不再硬编码开场白！
 * 开场由以下机制自然触发：
 * 1. 旁白系统：场景开始时，旁白会描述场景背景
 * 2. 调度器：根据场景状态决定哪个角色先发言
 * 3. NPC智能体：根据角色设定和场景情境自然开场
 * 
 * 这样可以：
 * - 避免千篇一律的"你好，我是xxx"套话
 * - 让NPC根据场景情境自然地开场
 * - 保持角色独立人格，更像真实职场人
 */
function generateInitialDialogues(characters: any[], scenarioConfig?: any): any[] {
  // 检查是否有预设的开场对话
  if (scenarioConfig?.initialDialogues && Array.isArray(scenarioConfig.initialDialogues)) {
    // ⭐ 过滤掉 speakerId === 'student' 的消息
    // LLM 生成大纲时可能生成学生视角的消息，这些不是学生真正输入的
    // 保留这些会导致"系统替学生发言"的 Bug
    return scenarioConfig.initialDialogues
      .filter((d: any) => d.speakerId !== 'student')
      .map((d: any, index: number) => ({
        id: d.id || `dialogue-initial-${index}`,
        speakerId: d.speakerId,
        speakerName: d.speakerName,
        content: d.content,
        type: d.type || 'dialogue',
        timestamp: d.timestamp || new Date().toISOString(),
      }));
  }
  
  // 如果没有预设开场对话，返回空数组
  // 让旁白系统和调度器自然触发开场
  return [];
}

/**
 * ⭐ 从场景配置自动构建开场介绍
 * 当场景没有 introduction 字段时，使用 worldbook 等数据构建
 * 
 * v4.2: 完整匹配 ScenarioIntroduction 接口，确保前端所有字段都能正确展示
 * v4.3: 修复旧数据兼容问题，避免角色名重复
 */
function buildIntroductionFromConfig(config: any, dbScenario: any): any {
  if (!config) return undefined;
  
  const worldbook = config.worldbook || config.rgcConfig?.worldbook;
  const characters = config.characters || [];
  const tasks = config.tasks || [];
  
  // 从 worldbook 提取场景信息
  const sceneBase = worldbook?.sceneFacts || worldbook?.sceneBase || {};
  const background = config.background || {};
  
  // 构建学生角色信息
  const studentChar = characters.find((c: any) => c.isStudentRole || c.id === 'student');
  const studentName = studentChar?.name || '学员';
  // ⭐ 修复旧数据兼容：如果 roleName 和 name 相同，说明是旧数据，尝试从 description 提取职务
  let studentRoleTitle = studentChar?.roleTitle || studentChar?.roleName || '学员';
  if (studentRoleTitle === studentName && studentChar?.description) {
    // 从 description 中提取职务信息
    const descMatch = studentChar.description.match(/(?:是|担任|作为)([^，。、]+)/);
    if (descMatch) {
      studentRoleTitle = descMatch[1];
    }
  }
  const studentGoal = studentChar?.coreDemand || studentChar?.goal || '';
  const studentDescription = studentChar?.description || studentChar?.background || '';
  
  // 构建 NPC 列表
  const npcChars = characters.filter((c: any) => !c.isStudentRole && c.id !== 'student');
  
  // 当前任务
  const firstTask = tasks[0];
  
  // ⭐ 构建介绍文本（主展示区）
  // v4.3: 修复角色名重复问题，不再重复显示 name 和 roleName
  const npcIntros = npcChars.map((c: any) => {
    // 提取职务信息：优先 roleTitle，否则尝试从 description 提取
    let roleInfo = c.roleTitle || '';
    if (!roleInfo || roleInfo === c.name) {
      // 从 description 或 background 中提取职务
      const desc = c.description || c.background || '';
      const roleMatch = desc.match(/(?:是|担任|作为)([^，。、]+)/);
      if (roleMatch) {
        roleInfo = roleMatch[1];
      } else {
        // 最后 fallback 到角色类型
        roleInfo = getRoleLabel(c.role);
      }
    }
    return `${c.name}（${roleInfo}）：${c.background || c.description || ''}`;
  }).join('\n');
  
  // ⭐ 学生角色展示：不再重复显示 name 和 roleName
  const studentIdentity = studentRoleTitle !== studentName 
    ? `${studentName}，${studentRoleTitle}` 
    : studentName;
  
  const introText = [
    `【场景】${sceneBase.purpose || dbScenario.title || '实训场景'}`,
    sceneBase.background ? `\n【背景】${sceneBase.background}` : '',
    `\n【你的身份】你是${studentIdentity}。${studentDescription ? studentDescription : ''}`,
    studentGoal ? `\n【你的目标】${studentGoal}` : '',
    npcChars.length > 0 ? `\n【相关人物】\n${npcIntros}` : '',
    firstTask ? `\n【当前任务】${firstTask.title}：${firstTask.description || ''}` : '',
  ].filter(Boolean).join('');
  
  // ⭐ 构建 NPC 角色的 role 信息
  const buildNPCRoleInfo = (c: any) => {
    let roleInfo = c.roleTitle || '';
    if (!roleInfo || roleInfo === c.name) {
      const desc = c.description || c.background || '';
      const roleMatch = desc.match(/(?:是|担任|作为)([^，。、]+)/);
      if (roleMatch) {
        roleInfo = roleMatch[1];
      } else {
        roleInfo = getRoleLabel(c.role);
      }
    }
    return roleInfo;
  };
  
  // ⭐ 构建符合 ScenarioIntroduction 接口的完整数据结构
  return {
    played: false,
    text: introText,
    
    // 1. 场景设定：事件来龙去脉
    sceneContext: {
      time: {
        label: sceneBase.time || '现在',
        description: '实训即将开始',
      },
      location: {
        label: sceneBase.location || background.name || '实训场地',
        description: sceneBase.purpose || background.description || '',
      },
      event: {
        trigger: sceneBase.purpose || '',
        summary: sceneBase.coreEvent || dbScenario.description || '',
        background: sceneBase.background || '',
        urgency: 'medium' as const,
      },
      atmosphere: {
        visual: sceneBase.atmosphere || '专业的工作环境',
        emotional: '紧张但有序，需要认真对待',
      },
    },
    
    // 2. 学生角色：你是谁
    studentProfile: {
      identity: {
        title: studentRoleTitle,
        level: '新人',
        description: studentDescription || '今天是你参与这个实训的日子',
      },
      responsibilities: studentGoal ? [studentGoal] : ['完成任务', '学习技能'],
      backstory: studentDescription || '',
      personalGoals: studentGoal ? [studentGoal] : ['完成本次实训'],
      gender: studentChar?.gender,
      age: studentChar?.age,
    },
    
    // 3. NPC角色：跟谁在一起
    npcProfiles: npcChars.map((c: any) => ({
      name: c.name,
      role: buildNPCRoleInfo(c),
      firstImpression: c.personality || '表情严肃，等待你的表现',
      emotion: c.initialEmotion || 'neutral',
      demand: c.coreDemand || c.goal || '',
      bottomLine: c.cannotAnswer?.[0] || '',
      personality: c.personality || '',
      gender: c.gender,
      age: c.age,
    })),
    
    // 4. 任务动机：为什么要解决这个问题
    taskMotivation: firstTask ? {
      businessContext: {
        title: firstTask.title,
        description: firstTask.description || firstTask.objective || '',
      },
      personalImpact: {
        positive: ['完成任务', '获得经验', '提升能力'],
        negative: ['任务失败', '影响评价'],
      },
      longTermValue: ['提升专业技能', '积累实战经验'],
    } : undefined,
    
    // 5. 学习目标：通过这个任务能学到什么
    learningObjectives: {
      coreSkills: tasks.slice(0, 3).map((t: any) => ({
        skill: t.title,
        level: 'application' as const,
        realWorldApplication: t.description || '',
      })),
      successCriteria: {
        quantitative: firstTask?.successConditions?.filter((s: string) => /\d/.test(s)) || [],
        qualitative: firstTask?.successConditions?.filter((s: string) => !/\d/.test(s)) || ['认真完成', '态度端正'],
      },
      knowledgePoints: firstTask?.keyPoints || [],
    },
    
    // 6. 任务分解：具体要做什么
    taskBreakdown: tasks.slice(0, 4).map((t: any, i: number) => ({
      phase: i + 1,
      title: t.title,
      objective: t.objective || t.description || '',
      hints: t.keyPoints || [],
    })),
    
    // 7. 引导配置
    guidance: {
      showTaskHints: true,
      showKnowledgeCards: true,
      showRealtimeFeedback: true,
      feedbackDelay: 500,
    },
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: scenarioId } = await params;
    
    // 检查是否是预置演示场景
    if (scenarioId === 'scenario-customer-complaint-001' || scenarioId === 'customer-complaint') {
      const scenario = generateDemoScenario();
      return NextResponse.json({
        success: true,
        scenario,
        session: { id: `session-${Date.now()}` },
      });
    }
    
    // 从数据库加载场景
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('training_scenarios')
      .select('*')
      .eq('id', scenarioId)
      .single();
    
    if (error || !data) {
      return NextResponse.json(
        { error: '场景不存在' },
        { status: 404 }
      );
    }
    
    const dbScenario = data as any;
    const config = dbScenario.config as any;
    
    // 转换为前端需要的格式
    const scenario = {
      id: dbScenario.id,
      title: dbScenario.title,
      description: dbScenario.description || '',
      background: {
        imageUrl: config?.background?.imageUrl || '/images/training/default-bg.jpg',
        imageOssKey: config?.background?.imageOssKey,
        name: config?.background?.name || '实训场景',
        description: config?.background?.description || '',
        atmosphere: config?.background?.atmosphere || 'professional',
      },
      characters: (config?.characters || []).map((char: any) => {
        // ⭐ 尝试从 background 中提取职务
        // background 格式如："40岁左右，戴黑框眼镜，穿深色商务衬衫，是星图设计工作室的采购经理，负责所有办公设备的采购决策"
        const extractRoleTitle = (background: string, name: string): string | null => {
          if (!background) return null;
          // 尝试匹配"是XXX的YYY"模式（如"是星图设计工作室的采购经理"）
          const match1 = background.match(/是[^，。！？]*?的([^，。！？，和与]+?)[，。！？]/);
          if (match1 && match1[1]) {
            return match1[1].trim();
          }
          // 尝试匹配"是YYY"模式（如"是采购经理"）
          const match2 = background.match(/是([^，。！？，和与]{2,10}?)[，。！？]/);
          if (match2 && match2[1] && !match2[1].includes(name)) {
            return match2[1].trim();
          }
          return null;
        };
        
        const extractedRoleTitle = extractRoleTitle(char.background || char.description, char.name);
        
        return {
          id: char.id,
          name: char.name,
          role: char.role,
          // ⭐ 显示优先级：
          // 1. 如果 roleName 是具体职务（非通用标签且非名字），使用 roleName
          // 2. 从 background/description 中提取的职务
          // 3. 学生角色：使用 name（如"销售学员"）
          // 4. 角色类型标签（如"协作者"）
          roleName: (() => {
            // 检查 roleName 是否有效（不是名字，不是通用标签）
            const genericLabels = ['协作者', '评审专家', '利益相关方', '领域专家', '导师', '对手', 'student'];
            if (char.roleName && char.roleName !== char.name && !genericLabels.includes(char.roleName)) {
              return char.roleName;
            }
            // 尝试提取职务
            if (extractedRoleTitle) {
              return extractedRoleTitle;
            }
            // ⭐ 学生角色：使用 name 作为职务显示（如"销售学员"）
            if (char.id === 'student' || char.isStudentRole || char.role === 'student') {
              return char.name; // name 可能是"销售学员"
            }
            // 回退到角色类型标签
            return getRoleLabel(char.role);
          })(),
          description: char.background,
          personality: char.personality,
          background: char.background,
          speakingStyle: char.speakingStyle,
          stance: char.stance,
          // ⭐ 学生角色不渲染立绘（由真人扮演）
          portrait: (char.id === 'student' || char.isStudentRole) 
            ? { description: char.name } 
            : {
              imageUrl: char.portrait?.imageUrl,
              imageOssKey: char.portrait?.imageOssKey,
              description: char.portrait?.description,
              position: char.position,
            },
          voice: char.voice,
          position: char.position,
          // 学生角色标记
          isStudentRole: char.isStudentRole || char.id === 'student',
          // 智能体派生相关字段
          motivation: char.motivation,
          knows: char.knows,
          doesNotKnow: char.doesNotKnow,
          knowledgeConfig: char.knowledgeConfig,
          taskDescription: char.taskDescription,
        };
      }),
      // ⭐ 添加开场介绍（如果不存在，从 worldbook 数据自动构建）
      introduction: config?.introduction || buildIntroductionFromConfig(config, dbScenario),
      tasks: (config?.tasks || []).map((task: any, index: number) => ({
        id: task.id,
        title: task.title,
        description: task.description,
        type: task.type,
        status: index === 0 ? 'available' : 'locked',
        requirements: task.requirements,
        scoringDimensions: task.scoringDimensions,
        location: {
          name: config?.background?.description || '实训场地',
        },
      })),
      props: (config?.props || []).map((prop: any) => ({
        id: prop.id,
        title: prop.title || prop.name,
        name: prop.title || prop.name,
        type: prop.type,
        content: prop.content,
        description: prop.description || prop.content,
        defaultExpanded: prop.defaultExpanded,
      })),
      // 工具字段映射（核心修复）
      tools: (config?.tools || []).map((tool: any, index: number) => ({
        id: tool.id || `tool-${index + 1}`,
        capability: tool.capability,
        title: tool.title,
        description: tool.description,
        triggerCondition: tool.triggerCondition,
        renderHint: tool.renderHint,
        // 如果有 content 也传递
        content: tool.content,
      })),
      atmosphere: config?.background?.atmosphere || 'professional',
      userRole: config?.userRole || '学员',
      difficulty: dbScenario.difficulty || 'medium',
      currentTaskIndex: 0,
      // ⭐ 在场角色列表（用于角色离场功能）
      activeCharacterIds: config?.activeCharacterIds || undefined,
      // ⭐ 进场/离场历史
      presenceHistory: config?.presenceHistory || [],
      // ⭐ 初始化对话列表：支持预设开场对话或自然开场
      dialogues: generateInitialDialogues(config?.characters || [], config),
      createdAt: dbScenario.created_at,
      // ⭐ PTC 数据：材料分层 + 量化任务 + 评分 + 运行时配置
      ptcData: config?.ptcData || undefined,
    };
    
    // 创建临时会话ID
    const sessionId = `session-${Date.now()}`;
    
    return NextResponse.json({
      success: true,
      scenario,
      session: { id: sessionId },
    });
    
  } catch (error) {
    console.error('获取场景失败:', error);
    return NextResponse.json(
      { error: '获取场景失败' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/training/scenario/[id]
 * 
 * 更新场景的部分信息（如开场介绍状态、发布状态等）
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: scenarioId } = await params;
    const body = await request.json();
    
    const client = getSupabaseClient();
    
    // 获取现有数据
    const { data: existingData, error: fetchError } = await client
      .from('training_scenarios')
      .select('config')
      .eq('id', scenarioId)
      .single();
    
    if (fetchError || !existingData) {
      return NextResponse.json(
        { error: '场景不存在' },
        { status: 404 }
      );
    }
    
    const config = (existingData as any).config || {};
    const updates: Record<string, any> = {};
    
    // 更新开场介绍状态
    if (body.introductionPlayed !== undefined) {
      config.introduction = {
        ...config.introduction,
        played: body.introductionPlayed,
      };
      updates.config = config;
    }
    
    // 更新发布状态
    if (body.status !== undefined) {
      updates.status = body.status;
      
      // 如果是发布，生成教材码
      if (body.status === 'published') {
        // 检查是否已有教材码
        const { data: existingScenario } = await client
          .from('training_scenarios')
          .select('access_code')
          .eq('id', scenarioId)
          .single();
        
        if (!(existingScenario as any)?.access_code) {
          // 生成6位教材码
          const accessCode = generateAccessCode();
          updates.access_code = accessCode;
        }
      }
    }
    
    // 保存更新
    const { error: updateError } = await client
      .from('training_scenarios')
      .update(updates)
      .eq('id', scenarioId);
    
    if (updateError) {
      return NextResponse.json(
        { error: '更新失败' },
        { status: 500 }
      );
    }
    
    // 返回更新后的数据
    const { data: updatedScenario } = await client
      .from('training_scenarios')
      .select('status, access_code')
      .eq('id', scenarioId)
      .single();
    
    return NextResponse.json({ 
      success: true,
      status: (updatedScenario as any)?.status,
      accessCode: (updatedScenario as any)?.access_code,
    });
    
  } catch (error) {
    console.error('更新场景失败:', error);
    return NextResponse.json(
      { error: '更新场景失败' },
      { status: 500 }
    );
  }
}

/**
 * 生成6位教材码
 */
function generateAccessCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 排除容易混淆的字符
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/**
 * DELETE /api/training/scenario/[id]
 * 
 * 删除实训场景（仅作者可删除）
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: scenarioId } = await params;
    
    // 获取当前用户（从请求头或 cookie）
    const userId = request.headers.get('x-user-id');
    
    const client = getSupabaseClient();
    
    // 先检查场景是否存在
    const { data: scenario, error: fetchError } = await client
      .from('training_scenarios')
      .select('id, author_id, title')
      .eq('id', scenarioId)
      .single();
    
    if (fetchError || !scenario) {
      return NextResponse.json(
        { error: '场景不存在' },
        { status: 404 }
      );
    }
    
    // 检查权限：只有作者可以删除
    // 如果没有用户信息，允许删除（开发环境）
    if (userId && (scenario as any).author_id && (scenario as any).author_id !== userId) {
      return NextResponse.json(
        { error: '无权删除此场景' },
        { status: 403 }
      );
    }
    
    // 删除场景
    const { error: deleteError } = await client
      .from('training_scenarios')
      .delete()
      .eq('id', scenarioId);
    
    if (deleteError) {
      console.error('删除场景失败:', deleteError);
      return NextResponse.json(
        { error: '删除失败' },
        { status: 500 }
      );
    }
    
    return NextResponse.json({ 
      success: true,
      message: '场景已删除' 
    });
    
  } catch (error) {
    console.error('删除场景失败:', error);
    return NextResponse.json(
      { error: '删除场景失败' },
      { status: 500 }
    );
  }
}

/**
 * 获取角色类型标签
 */
function getRoleLabel(role: string): string {
  const labels: Record<string, string> = {
    evaluator: '评审专家',
    collaborator: '协作者',
    stakeholder: '利益相关方',
    expert: '领域专家',
    mentor: '导师',
    opponent: '对手',
  };
  return labels[role] || role;
}
