import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils, KnowledgeClient } from 'coze-coding-dev-sdk';
import { getTodayAlmanac, getUserFortune } from '@/lib/bookworm/fortune';
import { getQuickModelId } from '@/lib/server/model-config-service';

/**
 * 执行推送任务
 * 
 * 这个接口会被定时任务调用，检查并执行到期的推送计划
 * 也可以手动触发测试
 */

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { scheduleId, test } = body;
    
    const client = getSupabaseClient();
    
    // 获取推送计划
    let query = client
      .from('bookworm_schedules')
      .select(`
        *,
        users!bookworm_schedules_user_id_fkey (
          id,
          nickname
        )
      `)
      .eq('enabled', true);
    
    if (scheduleId) {
      query = query.eq('id', scheduleId);
    } else if (!test) {
      // 只获取到期的计划
      query = query.lte('next_run_at', new Date().toISOString());
    }
    
    const { data: schedules, error } = await query;
    
    if (error || !schedules?.length) {
      return NextResponse.json({ 
        success: true, 
        message: '没有需要执行的推送计划',
        executed: 0 
      });
    }
    
    // 执行每个计划
    const results = [];
    for (const schedule of schedules) {
      try {
        const result = await executeSchedule(schedule, client, request);
        results.push(result);
        
        // 更新计划状态
        await client
          .from('bookworm_schedules')
          .update({
            last_run_at: new Date().toISOString(),
            total_runs: (schedule.total_runs || 0) + 1,
            success_runs: result.success ? (schedule.success_runs || 0) + 1 : schedule.success_runs,
            last_error: result.error || null,
            next_run_at: calculateNextRun(
              schedule.schedule_type,
              schedule.schedule_time,
              schedule.schedule_days
            ).toISOString(),
          })
          .eq('id', schedule.id);
      } catch (err: any) {
        console.error(`[Schedule] Execute error for ${schedule.id}:`, err);
        results.push({
          scheduleId: schedule.id,
          success: false,
          error: err.message,
        });
      }
    }
    
    return NextResponse.json({
      success: true,
      executed: results.length,
      results,
    });
  } catch (error: any) {
    console.error('[Schedule] Execute error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// 执行单个推送计划
async function executeSchedule(
  schedule: any, 
  client: ReturnType<typeof getSupabaseClient>,
  request: NextRequest
) {
  const { id, user_id, content_type, content_config, channels, users } = schedule;
  const user = users as { id: string; nickname: string };
  
  // 1. 获取用户的社交绑定信息
  const { data: bindings } = await client
    .from('user_social_bindings')
    .select('*')
    .eq('user_id', user_id);
  
  if (!bindings?.length) {
    return {
      scheduleId: id,
      success: false,
      error: '用户未绑定任何社交账号',
    };
  }
  
  // 2. 生成推送内容
  const content = await generateContent(content_type, content_config, user_id, client, request);
  
  if (!content) {
    return {
      scheduleId: id,
      success: false,
      error: '生成内容失败',
    };
  }
  
  // 3. 推送到各渠道
  const pushResults = [];
  for (const channel of channels) {
    const binding = bindings.find((b: any) => b.platform === channel);
    if (!binding) {
      pushResults.push({ channel, success: false, error: '未绑定该账号' });
      continue;
    }
    
    try {
      const result = await pushToChannel(channel, binding, content, user.nickname);
      pushResults.push(result);
      
      // 记录日志
      await client
        .from('bookworm_schedule_logs')
        .insert({
          schedule_id: id,
          success: result.success,
          content: content.slice(0, 500),
          channel,
          message_id: result.messageId,
          error: result.error,
        });
    } catch (err: any) {
      pushResults.push({ channel, success: false, error: err.message });
    }
  }
  
  const success = pushResults.some(r => r.success);
  
  return {
    scheduleId: id,
    success,
    content: content.slice(0, 200),
    pushResults,
  };
}

// 生成推送内容
async function generateContent(
  contentType: string,
  contentConfig: Record<string, any>,
  userId: string,
  client: ReturnType<typeof getSupabaseClient>,
  request: NextRequest
): Promise<string | null> {
  const config = new Config();
  const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
  const llmClient = new LLMClient(config, customHeaders);
  
  // 获取用户记忆
  const { data: memory } = await client
    .from('bookworm_memory')
    .select('*')
    .eq('student_id', userId)
    .single();
  
  switch (contentType) {
    case 'fortune':
      return generateFortune(memory, llmClient);
    
    case 'news':
      return generateNews(contentConfig, llmClient, config, customHeaders);
    
    case 'summary':
      return generateSummary(userId, memory, client, llmClient);
    
    case 'reminder':
      return contentConfig.message || '提醒：别忘了你的计划！';
    
    case 'custom':
      return generateCustom(contentConfig.prompt, memory, llmClient);
    
    default:
      return null;
  }
}

// 生成运势推送
async function generateFortune(memory: any, llmClient: LLMClient): Promise<string | null> {
  // 只获取数据，不告诉书虫该怎么说
  const almanac = getTodayAlmanac();
  const fortune = memory?.birthday ? getUserFortune(memory.birthday) : null;
  
  // 构建数据上下文
  let dataContext = `【今日黄历】
农历：${almanac.lunarDate}
干支：${almanac.ganzhi.year}年${almanac.ganzhi.month}月${almanac.ganzhi.day}日
宜：${almanac.yi.join('、') || '诸事皆宜'}
忌：${almanac.ji.join('、') || '无'}
吉神：${almanac.jishen.slice(0, 3).join('、') || '无'}`;

  if (memory?.master_name) {
    dataContext += `\n\n【主人】${memory.master_name}`;
  }
  if (fortune) {
    dataContext += `\n生肖：${fortune.zodiac}`;
    if (fortune.wuxing.missing.length > 0) {
      dataContext += `\n五行缺：${fortune.wuxing.missing.join('')}`;
    }
  }

  // 只传递数据，让书虫自己决定说什么
  const systemPrompt = `你是书虫，一只住在书里的小虫子。你真心关心主人。

${dataContext}

现在要给主人发一条推送。你想说什么就说什么，没有模板。`;

  try {
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');
    const stream = await llmClient.stream([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: '给主人发早安消息' }
    ], { model: modelId, temperature: 0.9 });  // 提高温度，让书虫更自由

    let content = '';
    for await (const chunk of stream) {
      if (chunk.content) {
        content += chunk.content.toString();
      }
    }
    
    return content || null;
  } catch (error) {
    console.error('[Schedule] Generate fortune error:', error);
    return null;
  }
}

// 生成新闻摘要
async function generateNews(
  config: Record<string, any>, 
  llmClient: LLMClient,
  cozeConfig: Config,
  customHeaders: Record<string, string>
): Promise<string | null> {
  const keywords = config.keywords || ['AI', '科技'];
  
  try {
    // 使用知识库搜索相关新闻
    const knowledgeClient = new KnowledgeClient(cozeConfig, customHeaders);
    // 这里可以接入真实新闻API或知识库
    // 暂时用LLM生成模拟内容
    
    const systemPrompt = `你是书虫，要给主人推送今日新闻摘要。

关键词：${keywords.join('、')}
要求：
1. 总结2-3条相关领域的重要动态
2. 简洁明了，每条不超过50字
3. 最后加一句书虫点评
4. 总共不超过200字`;

    const modelId = await getQuickModelId('llm');
    const stream = await llmClient.stream([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: '生成新闻摘要' }
    ], { model: modelId, temperature: 0.7 });

    let content = '';
    for await (const chunk of stream) {
      if (chunk.content) {
        content += chunk.content.toString();
      }
    }
    
    return content || null;
  } catch (error) {
    console.error('[Schedule] Generate news error:', error);
    return null;
  }
}

// 生成学习总结
async function generateSummary(
  userId: string,
  memory: any,
  client: ReturnType<typeof getSupabaseClient>,
  llmClient: LLMClient
): Promise<string | null> {
  // 获取用户学习数据
  const { data: progress } = await client
    .from('student_textbooks')
    .select('progress, created_at')
    .eq('student_id', userId)
    .limit(10);

  const totalChapters = progress?.reduce((sum: number, p: any) => 
    sum + (p.progress?.completed_chapters?.length || 0), 0) || 0;

  const systemPrompt = `你是书虫，要给主人生成学习总结。

## 主人信息
${memory?.master_name ? `昵称：${memory.master_name}` : ''}
${memory?.strong_subjects?.length ? `擅长：${memory.strong_subjects.join('、')}` : ''}
${memory?.weak_subjects?.length ? `薄弱：${memory.weak_subjects.join('、')}` : ''}

## 学习进度
已完成章节：${totalChapters}章

## 要求
生成一周学习总结，包含：
1. 本周学习亮点（1-2句）
2. 下周建议（1-2句）
3. 鼓励的话

总共不超过150字。`;

  try {
    const modelId = await getQuickModelId('llm');
    const stream = await llmClient.stream([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: '生成学习总结' }
    ], { model: modelId, temperature: 0.8 });

    let content = '';
    for await (const chunk of stream) {
      if (chunk.content) {
        content += chunk.content.toString();
      }
    }
    
    return content || null;
  } catch (error) {
    console.error('[Schedule] Generate summary error:', error);
    return null;
  }
}

// 生成自定义内容
async function generateCustom(
  prompt: string,
  memory: any,
  llmClient: LLMClient
): Promise<string | null> {
  const systemPrompt = `你是书虫，要给主人推送消息。

## 主人信息
${memory?.master_name ? `昵称：${memory.master_name}` : ''}

## 自定义提示
${prompt}

## 要求
按照主人的要求生成推送内容，不超过200字。`;

  try {
    const modelId = await getQuickModelId('llm');
    const stream = await llmClient.stream([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: '生成推送内容' }
    ], { model: modelId, temperature: 0.8 });

    let content = '';
    for await (const chunk of stream) {
      if (chunk.content) {
        content += chunk.content.toString();
      }
    }
    
    return content || null;
  } catch (error) {
    console.error('[Schedule] Generate custom error:', error);
    return null;
  }
}

// 推送到指定渠道
async function pushToChannel(
  channel: string,
  binding: any,
  content: string,
  nickname: string
): Promise<{ channel: string; success: boolean; messageId?: string; error?: string }> {
  console.log(`[Schedule] Push to ${channel} for ${nickname}: ${content.slice(0, 50)}...`);
  
  // 钉钉：使用Webhook发送
  if (channel === 'dingtalk' && binding.webhook_url) {
    // 确保消息包含"书虫"（钉钉安全设置关键词）
    if (!content.includes('书虫')) {
      content = '书虫提醒：' + content;
    }
    
    try {
      const response = await fetch(binding.webhook_url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          msgtype: 'text',
          text: { content }
        })
      });
      
      const result = await response.json();
      
      if (result.errcode === 0) {
        return { channel, success: true, messageId: result.taskId };
      } else {
        return { channel, success: false, error: result.errmsg || '发送失败' };
      }
    } catch (error: any) {
      return { channel, success: false, error: error.message };
    }
  }
  
  // QQ和飞书：暂时返回模拟结果（需要接入对应的发送API）
  if (channel === 'qq') {
    // TODO: 接入QQ机器人API发送消息
    return { channel, success: false, error: 'QQ推送暂未实现，敬请期待' };
  }
  
  if (channel === 'feishu') {
    // TODO: 接入飞书机器人API发送消息
    return { channel, success: false, error: '飞书推送暂未实现，敬请期待' };
  }
  
  return { channel, success: false, error: '未配置Webhook地址' };
}

// 计算下次执行时间
function calculateNextRun(
  scheduleType: string, 
  scheduleTime: string, 
  scheduleDays: number[]
): Date {
  const now = new Date();
  const [hours, minutes] = scheduleTime.split(':').map(Number);
  
  const next = new Date();
  next.setHours(hours, minutes, 0, 0);
  
  if (scheduleType === 'daily') {
    if (next <= now) {
      next.setDate(next.getDate() + 1);
    }
  } else if (scheduleType === 'weekly') {
    const currentDay = now.getDay();
    let found = false;
    
    for (let i = 0; i <= 7; i++) {
      const checkDay = (currentDay + i) % 7;
      if (scheduleDays.includes(checkDay)) {
        const candidate = new Date(next);
        candidate.setDate(candidate.getDate() + i);
        
        if (candidate > now) {
          next.setDate(next.getDate() + i);
          found = true;
          break;
        }
      }
    }
    
    if (!found) {
      const firstDay = scheduleDays.sort((a, b) => a - b)[0];
      const daysUntilFirst = (firstDay - currentDay + 7) % 7 || 7;
      next.setDate(next.getDate() + daysUntilFirst);
    }
  }
  
  return next;
}
