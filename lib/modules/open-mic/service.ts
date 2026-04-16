// 开放麦系统服务层

import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';
import type {
  OpenMicSession,
  OpenMicParticipant,
  OpenMicDialogue,
  OpenMicSummary,
  OpenMicReport,
  OpenMicSettings,
  CreateOpenMicRequest,
  GenerateDialogueRequest,
  GenerateSummaryRequest,
  GenerateReportRequest,
  OpenMicSessionWithDetails,
  OpenMicStatus,
  ParticipantRole,
} from './types';
import { generateUUID } from '@/lib/core/utils';
import { resolveModel } from '@/lib/server/resolve-model';
import type { LanguageModel } from 'ai';
import { generateText } from 'ai';

const log = createLogger('OpenMicService');

// 简单的LLM客户端wrapper
export class SimpleLLMClient {
  constructor(private model: LanguageModel) {}

  async chat(messages: any): Promise<string> {
    const result = await generateText({
      model: this.model,
      messages,
    });
    return result.text;
  }
}

export class OpenMicService {
  // 每次都获取新的客户端，避免 schema cache 问题
  private getClient() {
    return getSupabaseClient();
  }

  // ==================== 会话管理 ====================

  async createSession(
    request: CreateOpenMicRequest,
    creatorId: string,
    creatorRole: 'teacher' | 'student'
  ): Promise<OpenMicSession> {
    const client = this.getClient();
    const sessionId = generateUUID();

    const session: Partial<OpenMicSession> = {
      id: sessionId,
      title: request.title,
      description: request.description,
      topic: request.topic,
      creator_id: creatorId,
      creator_role: creatorRole,
      status: 'draft',
      settings: request.settings,
    };

    const { data, error } = await client
      .from('open_mic_sessions')
      .insert(session)
      .select()
      .single();

    if (error) {
      log.error('Failed to create open mic session:', error);
      throw new Error(`创建开放麦会话失败: ${error.message}`);
    }

    // 自动创建默认的 AI 参与者
    await this.createDefaultParticipants(sessionId);

    log.info(`Created open mic session: ${sessionId}`);
    return data as OpenMicSession;
  }

  // 创建默认的 AI 参与者
  private async createDefaultParticipants(sessionId: string): Promise<void> {
    const client = this.getClient();

    // 获取会话信息
    const { data: sessionData } = await client
      .from('open_mic_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();

    const topic = sessionData?.topic || '通用话题';

    // 使用已有的中国风格头像
    const avatarBase = '/avatars/';

    // 主持人 + 辩手 + 观察员（使用真实照片风格）
    const participants = [
      {
        id: generateUUID(),
        session_id: sessionId,
        name: '书韵老师',
        role: 'moderator' as const,
        personality: '温文尔雅、循循善诱的教育专家，从事教育工作20年，擅长引导深度讨论，帮助参与者理清思路，能够用生动的例子解释复杂概念。',
        perspective: '作为主持人，我的任务是引导讨论、总结要点、确保每个人都有发言机会。',
        avatar_url: `${avatarBase}teacher-female.jpeg`,
        is_ai: true,
        metadata: { 
          color: '#FF8C42',
          isHost: true,
          gender: 'female',
          voice: 'zh_female_xiaohe_uranus_bigtts',
        },
      },
      {
        id: generateUUID(),
        session_id: sessionId,
        name: '明志同学',
        role: 'debater' as const,
        personality: '积极进取的年轻学者，对新事物充满好奇，善于从乐观角度分析问题，喜欢提出创新性想法，乐于接受挑战。',
        perspective: '我倾向于支持创新方案，认为变革往往带来机遇，即使有风险也值得尝试。',
        avatar_url: `${avatarBase}student-male.jpeg`,
        is_ai: true,
        metadata: { 
          color: '#4CAF50',
          gender: 'male',
          voice: 'zh_male_m191_uranus_bigtts',
        },
      },
      {
        id: generateUUID(),
        session_id: sessionId,
        name: '慎行学者',
        role: 'debater' as const,
        personality: '严谨稳重的学者，注重逻辑推理和数据支撑，做决策前必进行全面风险评估，观点有理有据。',
        perspective: '我更关注潜在风险和实施难度，倾向于稳健的方案，但会在认可优点的同时指出需要改进的地方。',
        avatar_url: `${avatarBase}teacher-male.jpeg`,
        is_ai: true,
        metadata: { 
          color: '#2196F3',
          gender: 'male',
          voice: 'zh_male_dayi_saturn_bigtts',
        },
      },
      {
        id: generateUUID(),
        session_id: sessionId,
        name: '旁观者清',
        role: 'observer' as const,
        personality: '睿智客观的旁观者，不偏不倚，擅长从多角度分析问题，冷静总结各方观点，提供全面平衡的视角。',
        perspective: '我不偏袒任何一方，专注于发现每种观点的合理之处和不足，帮助大家形成更全面的认识。',
        avatar_url: `${avatarBase}teacher-avatar.jpeg`,
        is_ai: true,
        metadata: { 
          color: '#9C27B0',
          gender: 'female',
          voice: 'zh_female_vv_uranus_bigtts',
        },
      },
    ];

    const { error } = await client
      .from('open_mic_participants')
      .insert(participants);

    if (error) {
      log.warn('Failed to create default participants:', error);
    } else {
      log.info(`Created ${participants.length} default participants for session ${sessionId}`);
    }
  }

  async getSession(sessionId: string): Promise<OpenMicSession | null> {
    const client = this.getClient();
    const { data, error } = await client
      .from('open_mic_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();

    if (error || !data) {
      return null;
    }

    return data as OpenMicSession;
  }

  async listSessions(
    creatorId: string,
    status?: OpenMicStatus
  ): Promise<OpenMicSession[]> {
    const client = this.getClient();
    let query = client
      .from('open_mic_sessions')
      .select('*')
      .eq('creator_id', creatorId)
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    const { data, error } = await query;

    if (error) {
      log.error('Failed to list open mic sessions:', error);
      throw new Error(`获取开放麦列表失败: ${error.message}`);
    }

    return data || [];
  }

  async updateSessionStatus(
    sessionId: string,
    status: OpenMicStatus
  ): Promise<void> {
    const client = this.getClient();
    const updates: Partial<OpenMicSession> = {
      status,
      updated_at: new Date().toISOString(),
    };

    if (status === 'active' && !await this.getSessionStarted(sessionId)) {
      updates.started_at = new Date().toISOString();
    }

    if (status === 'completed') {
      updates.ended_at = new Date().toISOString();
    }

    const { error } = await client
      .from('open_mic_sessions')
      .update(updates)
      .eq('id', sessionId);

    if (error) {
      log.error('Failed to update session status:', error);
      throw new Error(`更新会话状态失败: ${error.message}`);
    }
  }

  private async getSessionStarted(sessionId: string): Promise<boolean> {
    const session = await this.getSession(sessionId);
    return session?.started_at !== null && session?.started_at !== undefined;
  }

  // ==================== 参与者管理 ====================

  async createParticipant(
    sessionId: string,
    name: string,
    role: 'moderator' | 'debater' | 'observer' | 'expert',
    personality?: string,
    perspective?: string,
    isAi: boolean = true
  ): Promise<OpenMicParticipant> {
    const client = this.getClient();
    const participant: Partial<OpenMicParticipant> = {
      id: generateUUID(),
      session_id: sessionId,
      name,
      role,
      personality,
      perspective,
      is_ai: isAi,
    };

    const { data, error } = await client
      .from('open_mic_participants')
      .insert(participant)
      .select()
      .single();

    if (error) {
      log.error('Failed to create participant:', error);
      throw new Error(`创建参与者失败: ${error.message}`);
    }

    return data as OpenMicParticipant;
  }

  async getParticipants(sessionId: string): Promise<OpenMicParticipant[]> {
    const client = this.getClient();

    // 尝试使用 Supabase 客户端查询
    const { data, error } = await client
      .from('open_mic_participants')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at');

    // 如果有错误或没有数据，尝试 SQL fallback
    if (error || !data || data.length === 0) {
      log.warn(`Supabase query failed or no data, trying raw SQL`);

      try {
        // 尝试使用 pg Pool
        const { Pool } = await import('pg');
        const pool = new Pool({ connectionString: process.env.PGDATABASE_URL || process.env.DATABASE_URL });
        const result = await pool.query(
          'SELECT * FROM open_mic_participants WHERE session_id = $1 ORDER BY created_at',
          [sessionId]
        );
        await pool.end();
        if (result.rows && result.rows.length > 0) {
          log.info(`SQL fallback returned ${result.rows.length} participants`);
          return result.rows;
        }
      } catch (sqlError) {
        log.error('Raw SQL query also failed:', sqlError);
      }

      if (error) {
        log.error('Failed to get participants:', error);
        throw new Error(`获取参与者列表失败: ${error.message}`);
      }
    }

    if (!data || data.length === 0) {
      log.warn(`No participants found for session ${sessionId}`);
      return [];
    }

    return data;
  }

  // ==================== 对话管理 ====================

  async addDialogue(
    sessionId: string,
    participantId: string,
    content: string,
    turnOrder: number
  ): Promise<OpenMicDialogue> {
    const client = this.getClient();
    const dialogue: Partial<OpenMicDialogue> = {
      id: generateUUID(),
      session_id: sessionId,
      participant_id: participantId,
      content,
      turn_order: turnOrder,
      metadata: {},
    };

    const { data, error } = await client
      .from('open_mic_dialogues')
      .insert(dialogue)
      .select()
      .single();

    if (error) {
      log.error('Failed to add dialogue:', error);
      throw new Error(`添加对话记录失败: ${error.message}`);
    }

    return data as OpenMicDialogue;
  }

  async getDialogues(sessionId: string): Promise<OpenMicDialogue[]> {
    const client = this.getClient();
    const { data, error } = await client
      .from('open_mic_dialogues')
      .select('*')
      .eq('session_id', sessionId)
      .order('turn_order');

    // 如果有错误或没有数据，尝试 SQL fallback
    if (error || !data || data.length === 0) {
      log.warn(`Supabase query failed or no data for dialogues, trying raw SQL`);

      try {
        const { Pool } = await import('pg');
        const pool = new Pool({ connectionString: process.env.PGDATABASE_URL || process.env.DATABASE_URL });
        const result = await pool.query(
          'SELECT * FROM open_mic_dialogues WHERE session_id = $1 ORDER BY turn_order',
          [sessionId]
        );
        await pool.end();
        if (result.rows && result.rows.length > 0) {
          log.info(`SQL fallback returned ${result.rows.length} dialogues`);
          return result.rows;
        }
      } catch (sqlError) {
        log.error('Raw SQL query also failed:', sqlError);
      }

      if (error) {
        log.error('Failed to get dialogues:', error);
        throw new Error(`获取对话记录失败: ${error.message}`);
      }
    }

    return data || [];
  }

  // ==================== AI 生成对话 ====================

  async generateAIDialogues(
    sessionId: string,
    llmClient: SimpleLLMClient,
    turnCount: number = 10
  ): Promise<void> {
    const session = await this.getSession(sessionId);
    if (!session) {
      throw new Error('会话不存在');
    }

    const participants = await this.getParticipants(sessionId);
    const aiParticipants = participants.filter(p => p.is_ai);

    if (aiParticipants.length === 0) {
      throw new Error('没有AI参与者');
    }

    // 构建提示词
    const systemPrompt = this.buildDialoguePrompt(session, aiParticipants);

    // 生成对话
    const response = await llmClient.chat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `请生成 ${turnCount} 轮多角色讨论对话。` }
    ]);

    // 解析并保存对话
    const dialogues = this.parseDialogues(response, sessionId, aiParticipants);

    for (const dialogue of dialogues) {
      await this.addDialogue(
        sessionId,
        dialogue.participant_id,
        dialogue.content,
        dialogue.turn_order
      );
    }

    log.info(`Generated ${dialogues.length} dialogues for session ${sessionId}`);
  }

  private buildDialoguePrompt(
    session: OpenMicSession,
    participants: OpenMicParticipant[]
  ): string {
    const participantInfo = participants.map(p =>
      `- ${p.name}（${p.role}${p.personality ? `，${p.personality}` : ''}${p.perspective ? `，观点：${p.perspective}` : ''}）`
    ).join('\n');

    return `你是一个专业的讨论模拟专家。

## 讨论主题
${session.title}
${session.description ? `详细描述：${session.description}` : ''}
核心议题：${session.topic}

## 参与者
${participantInfo}

## 要求
1. 模拟 ${participants.length} 位参与者的多角色讨论
2. 每位参与者都有自己的观点和立场
3. 对话要自然流畅，体现角色性格
4. 讨论要深入且有建设性
5. 避免重复和空话

## 输出格式
每一轮对话使用以下格式：
\`\`\`
[参与者姓名]
发言内容
\`\`\`

请开始生成对话。`;
  }

  private parseDialogues(
    response: string,
    sessionId: string,
    participants: OpenMicParticipant[]
  ): Array<{ participant_id: string; content: string; turn_order: number }> {
    const dialogues: Array<{ participant_id: string; content: string; turn_order: number }> = [];
    const lines = response.split('\n');
    let currentParticipant: OpenMicParticipant | null = null;
    let currentContent: string[] = [];
    let turnOrder = 0;

    for (const line of lines) {
      const trimmed = line.trim();

      // 匹配 [姓名] 格式
      const match = trimmed.match(/^\[(.+?)\]$/);
      if (match) {
        // 保存前一个对话
        if (currentParticipant && currentContent.length > 0) {
          dialogues.push({
            participant_id: currentParticipant.id,
            content: currentContent.join('\n').trim(),
            turn_order: turnOrder++,
          });
          currentContent = [];
        }

        // 查找匹配的参与者
        currentParticipant = participants.find(p => p.name === match[1]) || null;
      } else if (currentParticipant && trimmed) {
        currentContent.push(trimmed);
      }
    }

    // 保存最后一个对话
    if (currentParticipant && currentContent.length > 0) {
      dialogues.push({
        participant_id: currentParticipant.id,
        content: currentContent.join('\n').trim(),
        turn_order: turnOrder++,
      });
    }

    return dialogues;
  }

  // ==================== 纪要生成 ====================

  async generateSummary(
    sessionId: string,
    llmClient: SimpleLLMClient
  ): Promise<OpenMicSummary> {
    const client = this.getClient();
    const session = await this.getSession(sessionId);
    if (!session) {
      throw new Error('会话不存在');
    }

    const dialogues = await this.getDialogues(sessionId);
    const participants = await this.getParticipants(sessionId);

    // 构建对话摘要
    const dialogueSummary = dialogues.map(d => {
      const participant = participants.find(p => p.id === d.participant_id);
      return `${participant?.name || '未知'}: ${d.content}`;
    }).join('\n\n');

    // 生成纪要
    const systemPrompt = `你是一个专业的会议纪要生成专家。

## 讨论主题
${session.title}
核心议题：${session.topic}

## 对话记录
${dialogueSummary}

## 要求
请生成结构化的会议纪要，包含以下内容：
1. 主要观点（5-8个要点）
2. 结论（1-2段总结）
3. 行动项（建议的行动，每项包含：内容、优先级）
4. 关键要点（3-5个要点）
5. 标签（3-5个关键词）

请使用JSON格式返回，格式如下：
\`\`\`json
{
  "main_points": "要点1、要点2、...",
  "conclusions": "总结内容",
  "action_items": [
    { "text": "行动1", "priority": "high" }
  ],
  "key_takeaways": ["要点1", "要点2"],
  "tags": ["标签1", "标签2"]
}
\`\`\``;

    const response = await llmClient.chat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: '请生成会议纪要' }
    ]);

    // 解析JSON响应
    const summaryData = this.parseJSONResponse(response);

    // 保存纪要
    const summary: Partial<OpenMicSummary> = {
      id: generateUUID(),
      session_id: sessionId,
      main_points: summaryData.main_points || '',
      conclusions: summaryData.conclusions,
      action_items: summaryData.action_items || [],
      key_takeaways: summaryData.key_takeaways || [],
      tags: summaryData.tags || [],
    };

    const { data, error } = await client
      .from('open_mic_summaries')
      .upsert(summary, { onConflict: 'session_id' })
      .select()
      .single();

    if (error) {
      log.error('Failed to save summary:', error);
      throw new Error(`保存纪要失败: ${error.message}`);
    }

    log.info(`Generated summary for session ${sessionId}`);
    return data as OpenMicSummary;
  }

  // ==================== 可视化报告生成 ====================

  async generateReport(
    sessionId: string,
    chartType: 'wordcloud' | 'sankey' | 'timeline' | 'radar' = 'wordcloud',
    llmClient: SimpleLLMClient
  ): Promise<OpenMicReport> {
    const client = this.getClient();
    const summary = await this.getSummary(sessionId);
    if (!summary) {
      throw new Error('请先生成纪要');
    }

    const dialogues = await this.getDialogues(sessionId);

    // 根据图表类型生成可视化数据
    let visualData: any;

    switch (chartType) {
      case 'wordcloud':
        visualData = this.generateWordCloudData(dialogues, summary);
        break;
      case 'timeline':
        visualData = await this.generateTimelineData(dialogues);
        break;
      case 'radar':
        visualData = this.generateRadarData(summary);
        break;
      case 'sankey':
        visualData = this.generateSankeyData(dialogues);
        break;
      default:
        throw new Error(`不支持的图表类型: ${chartType}`);
    }

    // 生成洞察
    const insights = await this.generateInsights(sessionId, summary, llmClient);

    // 保存报告
    const report: Partial<OpenMicReport> = {
      id: generateUUID(),
      session_id: sessionId,
      summary_id: summary.id,
      visual_data: visualData,
      chart_type: chartType,
      insights: insights,
    };

    const { data, error } = await client
      .from('open_mic_reports')
      .upsert(report, { onConflict: 'session_id' })
      .select()
      .single();

    if (error) {
      log.error('Failed to save report:', error);
      throw new Error(`保存报告失败: ${error.message}`);
    }

    log.info(`Generated report for session ${sessionId}`);
    return data as OpenMicReport;
  }

  private generateWordCloudData(
    dialogues: OpenMicDialogue[],
    summary: OpenMicSummary
  ): any {
    // 从纪要标签和关键词生成词云数据
    const keywords = [...summary.tags, ...summary.key_takeaways];
    return {
      title: '关键词云',
      series: [{
        type: 'wordCloud',
        shape: 'circle',
        left: 'center',
        top: 'center',
        width: '70%',
        height: '80%',
        right: null,
        bottom: null,
        sizeRange: [12, 60],
        rotationRange: [-90, 90],
        rotationStep: 45,
        gridSize: 8,
        drawOutOfBound: false,
        textStyle: {
          fontFamily: 'sans-serif',
          fontWeight: 'bold',
          color: function () {
            return 'rgb(' + [
              Math.round(Math.random() * 160),
              Math.round(Math.random() * 160),
              Math.round(Math.random() * 160)
            ].join(',') + ')';
          }
        },
        data: keywords.map((word, index) => ({
          name: word,
          value: Math.max(10, 100 - index * 10)
        }))
      }]
    };
  }

  private async generateTimelineData(dialogues: OpenMicDialogue[]): Promise<any> {
    // 生成时间线数据
    const sessionId = dialogues[0]?.session_id || '';
    const participants = await this.getParticipants(sessionId);

    return {
      title: '讨论时间线',
      tooltip: {
        trigger: 'axis'
      },
      xAxis: {
        type: 'category',
        data: dialogues.map(d => `轮${d.turn_order + 1}`)
      },
      yAxis: {
        type: 'value',
        name: '发言长度'
      },
      series: participants.map(p => ({
        name: p.name,
        type: 'line',
        data: dialogues
          .filter(d => d.participant_id === p.id)
          .map(d => ({
            value: [d.turn_order, d.content.length]
          }))
      }))
    };
  }

  private generateRadarData(summary: OpenMicSummary): any {
    // 生成雷达图数据（基于行动项优先级）
    const priorityCount = {
      high: summary.action_items.filter(a => a.priority === 'high').length,
      medium: summary.action_items.filter(a => a.priority === 'medium').length,
      low: summary.action_items.filter(a => a.priority === 'low').length,
    };

    return {
      title: '行动优先级分布',
      radar: {
        indicator: [
          { name: '高优先级', max: Math.max(5, priorityCount.high * 2) },
          { name: '中优先级', max: Math.max(5, priorityCount.medium * 2) },
          { name: '低优先级', max: Math.max(5, priorityCount.low * 2) },
        ]
      },
      series: [{
        type: 'radar',
        data: [{
          value: [priorityCount.high, priorityCount.medium, priorityCount.low],
          name: '行动项分布'
        }]
      }]
    };
  }

  private generateSankeyData(dialogues: OpenMicDialogue[]): any {
    // 简化的桑基图（展示参与者之间的交互）
    return {
      title: '参与者交互流向',
      series: [{
        type: 'sankey',
        layout: 'none',
        emphasis: {
          focus: 'adjacency'
        },
        data: dialogues.map(d => ({ name: d.turn_order.toString() })),
        links: dialogues.slice(0, -1).map((d, i) => ({
          source: d.turn_order.toString(),
          target: dialogues[i + 1].turn_order.toString(),
          value: d.content.length
        }))
      }]
    };
  }

  private async generateInsights(
    sessionId: string,
    summary: OpenMicSummary,
    llmClient: SimpleLLMClient
  ): Promise<Array<{ title: string; description: string; importance: 'high' | 'medium' | 'low' }>> {
    const systemPrompt = `你是一个专业的讨论分析专家。

## 讨论纪要
主要观点：${summary.main_points}
结论：${summary.conclusions}
关键要点：${summary.key_takeaways.join('、')}
行动项：${summary.action_items.map(a => a.text).join('、')}

## 要求
基于以上纪要，生成3-5个洞察分析，每个洞察包含：
- 标题（简短概括）
- 描述（详细说明）
- 重要性（high/medium/low）

请使用JSON格式返回，格式如下：
\`\`\`json
[
  {
    "title": "洞察1",
    "description": "详细描述",
    "importance": "high"
  }
]
\`\`\``;

    const response = await llmClient.chat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: '请生成洞察分析' }
    ]);

    return this.parseJSONResponse(response);
  }

  // ==================== 辅助方法 ====================

  private async getSummary(sessionId: string): Promise<OpenMicSummary | null> {
    const client = this.getClient();
    const { data, error } = await client
      .from('open_mic_summaries')
      .select('*')
      .eq('session_id', sessionId)
      .single();

    if (error || !data) {
      return null;
    }

    return data as OpenMicSummary;
  }

  private parseJSONResponse(response: string): any {
    // 尝试提取JSON部分
    const jsonMatch = response.match(/```json\s*([\s\S]*?)\s*```/);
    const jsonStr = jsonMatch ? jsonMatch[1] : response;

    try {
      return JSON.parse(jsonStr);
    } catch (error) {
      log.error('Failed to parse JSON response:', error);
      return {};
    }
  }

  async getSessionWithDetails(sessionId: string): Promise<OpenMicSessionWithDetails | null> {
    const session = await this.getSession(sessionId);
    if (!session) {
      return null;
    }

    const [participants, dialogues, summary, report] = await Promise.all([
      this.getParticipants(sessionId),
      this.getDialogues(sessionId),
      this.getSummary(sessionId),
      this.getReport(sessionId),
    ]);

    return {
      ...session,
      participants,
      dialogues,
      summary: summary || undefined,
      report: report || undefined,
    };
  }

  private async getReport(sessionId: string): Promise<OpenMicReport | null> {
    const client = this.getClient();
    const { data, error } = await client
      .from('open_mic_reports')
      .select('*')
      .eq('session_id', sessionId)
      .single();

    if (error || !data) {
      return null;
    }

    return data as OpenMicReport;
  }
}

// 单例导出
let openMicServiceInstance: OpenMicService | null = null;

export function getOpenMicService(): OpenMicService {
  if (!openMicServiceInstance) {
    openMicServiceInstance = new OpenMicService();
  }
  return openMicServiceInstance;
}
