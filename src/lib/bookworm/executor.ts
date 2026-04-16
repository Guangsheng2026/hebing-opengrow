/**
 * 书虫动作执行器
 * 
 * 统一处理各种工具调用
 */

import { BookwormAction, parseTimeToHHMM, parseFrequency, CONTENT_TYPE_MAP, CHANNEL_MAP } from './tools';
import { getSupabaseClient } from '@/storage/database';

/**
 * 发送消息到社交平台
 */
async function sendToPlatform(
  platform: string,
  webhookUrl: string,
  content: string
): Promise<{ success: boolean; error?: string }> {
  // 确保消息包含"书虫"（钉钉安全设置关键词）
  if (platform === 'dingtalk' && !content.includes('书虫')) {
    content = '🐛 书虫：' + content;
  }
  
  try {
    let url = webhookUrl;
    let body: any = {};

    if (platform === 'dingtalk') {
      body = {
        msgtype: 'text',
        text: { content }
      };
    } else if (platform === 'feishu') {
      body = {
        msg_type: 'text',
        content: JSON.stringify({ text: content })
      };
    } else if (platform === 'qq') {
      // QQ 通过其他方式发送
      body = { content };
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    const result = await response.json();
    
    // 钉钉返回 errcode
    if (platform === 'dingtalk') {
      return result.errcode === 0 ? { success: true } : { success: false, error: result.errmsg };
    }
    
    // 飞书返回 code
    if (platform === 'feishu') {
      return result.code === 0 ? { success: true } : { success: false, error: result.msg };
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * 执行书虫动作
 */
export async function executeAction(
  action: BookwormAction,
  userId: string,
  context: {
    socialBindings?: any[];
    schedules?: any[];
  }
): Promise<{ success: boolean; data?: any; error?: string }> {
  const client = getSupabaseClient();

  switch (action.tool) {
    case 'update_memory':
      return executeUpdateMemory(action.parameters, userId, client);

    case 'send_message':
      return executeSendMessage(action.parameters, userId, client, context);

    case 'create_schedule':
      return executeCreateSchedule(action.parameters, userId, client, context);

    case 'query_schedules':
      return executeQuerySchedules(userId, client);

    case 'delete_schedule':
      return executeDeleteSchedule(action.parameters, userId, client);

    default:
      return { success: false, error: `未知工具: ${action.tool}` };
  }
}

/**
 * 更新用户记忆
 */
async function executeUpdateMemory(
  params: Record<string, any>,
  userId: string,
  client: ReturnType<typeof getSupabaseClient>
): Promise<{ success: boolean; error?: string }> {
  const updates: Record<string, any> = {};

  if (params.name) updates.master_name = params.name;
  if (params.birthday) updates.birthday = params.birthday;
  if (params.currentBook) updates.current_book = params.currentBook;
  
  // 书虫自我成长的字段
  if (params.speakingStyle) updates.speaking_style = params.speakingStyle;
  if (params.interactionStyle) updates.interaction_style = params.interactionStyle;

  // 数组字段需要合并
  if (params.weakSubjects?.length) {
    const { data: current } = await client
      .from('bookworm_memory')
      .select('weak_subjects')
      .eq('student_id', userId)
      .single();
    const existing = current?.weak_subjects || [];
    updates.weak_subjects = [...new Set([...existing, ...params.weakSubjects])];
  }

  if (params.strongSubjects?.length) {
    const { data: current } = await client
      .from('bookworm_memory')
      .select('strong_subjects')
      .eq('student_id', userId)
      .single();
    const existing = current?.strong_subjects || [];
    updates.strong_subjects = [...new Set([...existing, ...params.strongSubjects])];
  }

  // 书虫自主记录近期话题（最多保留10个）
  if (params.recentTopic) {
    const { data: current } = await client
      .from('bookworm_memory')
      .select('recent_topics')
      .eq('student_id', userId)
      .single();
    const existing = current?.recent_topics || [];
    // 新话题放最前面，去重，保留最近10个
    const newTopics = [params.recentTopic, ...existing.filter((t: string) => t !== params.recentTopic)];
    updates.recent_topics = newTopics.slice(0, 10);
  }

  // 书虫自主记录重要事件
  if (params.importantEvent) {
    const { data: current } = await client
      .from('bookworm_memory')
      .select('important_events')
      .eq('student_id', userId)
      .single();
    const existing = current?.important_events || [];
    updates.important_events = [...existing, {
      event: params.importantEvent,
      date: new Date().toISOString().split('T')[0]
    }];
  }

  if (Object.keys(updates).length === 0) {
    return { success: true };
  }

  const { error } = await client
    .from('bookworm_memory')
    .upsert({ student_id: userId, ...updates }, { onConflict: 'student_id' });

  return { success: !error, error: error?.message };
}

/**
 * 创建推送计划
 */
async function executeCreateSchedule(
  params: Record<string, any>,
  userId: string,
  client: ReturnType<typeof getSupabaseClient>,
  context: { socialBindings?: any[]; schedules?: any[] }
): Promise<{ success: boolean; data?: any; error?: string }> {
  // 解析时间 - 格式为 HH:MM
  const time = parseTimeToHHMM(params.time || '08:00');
  const [hours, minutes] = time.split(':').map(Number);

  // 解析频率
  const freqResult = parseFrequency(params.frequency || '每天');
  const scheduleType = freqResult.frequency;
  const scheduleDays = freqResult.weekdays;

  // 确定渠道
  let channel = params.channel || 'dingtalk';
  
  // 如果用户指定了渠道名称，转换一下
  if (CHANNEL_MAP[channel]) {
    channel = CHANNEL_MAP[channel];
  }

  // 检查用户是否绑定了该渠道
  const binding = context.socialBindings?.find((b: any) => b.platform === channel);
  if (!binding) {
    // 尝试使用用户绑定的第一个渠道
    const firstBinding = context.socialBindings?.[0];
    if (firstBinding) {
      channel = firstBinding.platform;
    } else {
      return { success: false, error: '用户未绑定任何社交账号' };
    }
  }

  // 确定内容类型
  let contentType = params.contentType || 'fortune';
  if (CONTENT_TYPE_MAP[contentType]) {
    contentType = CONTENT_TYPE_MAP[contentType];
  }

  // 创建计划名称
  const contentTypeNames: Record<string, string> = {
    fortune: '运势',
    reminder: '提醒',
    news: '新闻',
    learning: '学习提醒',
    book_recommend: '推书',
  };
  const name = `每天${time}${contentTypeNames[contentType] || '提醒'}`;

  // 检查是否已存在相同计划
  const existingSchedule = context.schedules?.find(
    (s: any) => {
      const existingTime = s.schedule_time || '';
      return existingTime.startsWith(time) && s.content_type === contentType;
    }
  );
  if (existingSchedule) {
    return { success: true, data: { message: '该计划已存在', schedule: existingSchedule } };
  }

  // 计算下次执行时间
  const now = new Date();
  const nextRun = new Date();
  nextRun.setHours(hours, minutes, 0, 0);
  if (nextRun <= now) {
    nextRun.setDate(nextRun.getDate() + 1);
  }

  // 插入数据库 - schedule_time 使用字符串格式 "HH:MM:SS"
  const { data, error } = await client
    .from('bookworm_schedules')
    .insert({
      user_id: userId,
      name,
      schedule_type: scheduleType,
      schedule_time: `${time}:00`,  // 格式：HH:MM:SS
      schedule_days: scheduleDays || [],
      content_type: contentType,
      content_config: { customMessage: params.customMessage },
      channels: [channel],
      enabled: true,
      next_run_at: nextRun.toISOString(),
    })
    .select()
    .single();

  return { success: !error, data, error: error?.message };
}

/**
 * 查询推送计划
 */
async function executeQuerySchedules(
  userId: string,
  client: ReturnType<typeof getSupabaseClient>
): Promise<{ success: boolean; data?: any; error?: string }> {
  const { data, error } = await client
    .from('bookworm_schedules')
    .select('id, name, schedule_time, content_type, channels, enabled')
    .eq('user_id', userId)
    .eq('enabled', true);

  if (error) {
    return { success: false, error: error.message };
  }

  // 格式化返回数据
  const schedules = data.map((s: any) => ({
    id: s.id,
    name: s.name,
    time: `${s.schedule_time?.hours?.toString().padStart(2, '0')}:${s.schedule_time?.minutes?.toString().padStart(2, '0')}`,
    contentType: s.content_type,
    channel: s.channels?.[0] || 'dingtalk',
  }));

  return { success: true, data: schedules };
}

/**
 * 删除推送计划
 */
async function executeDeleteSchedule(
  params: Record<string, any>,
  userId: string,
  client: ReturnType<typeof getSupabaseClient>
): Promise<{ success: boolean; error?: string }> {
  const scheduleId = params.scheduleId;

  if (!scheduleId) {
    return { success: false, error: '缺少计划ID或名称' };
  }

  // 尝试按 ID 或名称删除
  const { error } = await client
    .from('bookworm_schedules')
    .update({ enabled: false })
    .eq('user_id', userId)
    .or(`id.eq.${scheduleId},name.ilike.%${scheduleId}%`);

  return { success: !error, error: error?.message };
}

/**
 * 立即发送消息到社交平台
 */
async function executeSendMessage(
  params: Record<string, any>,
  userId: string,
  client: ReturnType<typeof getSupabaseClient>,
  context: { socialBindings?: any[]; schedules?: any[] }
): Promise<{ success: boolean; data?: any; error?: string }> {
  const platform = params.platform || 'dingtalk';
  const content = params.content;

  if (!content) {
    return { success: false, error: '消息内容不能为空' };
  }

  // 查找用户的社交绑定
  let binding = context.socialBindings?.find((b: any) => b.platform === platform);
  
  // 如果指定的平台没有绑定，尝试使用用户绑定的第一个平台
  if (!binding && context.socialBindings && context.socialBindings.length > 0) {
    binding = context.socialBindings[0];
    console.log(`[Bookworm] 用户未绑定 ${platform}，使用 ${binding.platform} 代替`);
  }

  if (!binding) {
    return { success: false, error: '用户未绑定任何社交账号，请先在设置页面绑定钉钉/飞书/QQ' };
  }

  const webhookUrl = binding.webhook_url;
  if (!webhookUrl) {
    return { success: false, error: `${binding.platform} 未配置 Webhook 地址` };
  }

  // 发送消息
  const result = await sendToPlatform(binding.platform, webhookUrl, content);

  // 记录发送历史
  if (result.success) {
    await client.from('social_messages').insert({
      user_id: userId,
      platform: binding.platform,
      direction: 'outbound',
      content: content,
    });
  }

  return result;
}
