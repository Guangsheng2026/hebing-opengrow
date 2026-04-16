import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config, HeaderUtils, KnowledgeClient } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import { BOOKWORM_SYSTEM_PROMPT, STRUCTURED_OUTPUT_INSTRUCTION } from '@/lib/bookworm/prompt';
import { BookwormAction, BookwormOutput } from '@/lib/bookworm/tools';
import { executeAction } from '@/lib/bookworm/executor';
import { getUserFortune, getTodayAlmanac } from '@/lib/bookworm/fortune';
import { getQuickModelId } from '@/lib/server/model-config-service';

// 判断是否需要搜索知识库
function shouldSearchKnowledge(message: string, hasBooks: boolean): boolean {
  const bookKeywords = [
    '书', '讲', '内容', '意思', '理解', '解释', 
    '为什么', '怎么', '如何', '什么', '原因', '原理',
    '概念', '定义', '方法', '步骤', '分析', '总结',
    '帮我', '告诉我', '说说', '介绍一下', '讲讲',
    '章节', '段落', '作者', '观点', '思想', '主题',
    '主角', '人物', '故事', '情节', '结局', '开头'
  ];
  
  return hasBooks && bookKeywords.some(k => message.includes(k));
}

// 解析模型输出（支持 XML 标签和 JSON）
function parseModelOutput(rawReply: string): { reply: string; actions: BookwormAction[] } {
  const actions: BookwormAction[] = [];
  let cleanReply = rawReply;

  // 解析 XML 格式的动作标签
  const actionRegex = /<action\s+tool="([^"]+)"[^>]*>([\s\S]*?)<\/action>/g;
  let match;

  while ((match = actionRegex.exec(rawReply)) !== null) {
    const tool = match[1] as BookwormAction['tool'];
    const actionContent = match[2];
    
    // 解析参数
    const params: Record<string, string> = {};
    const paramRegex = /<param\s+name="([^"]+)"[^>]*>([^<]*)<\/param>/g;
    let paramMatch;
    
    while ((paramMatch = paramRegex.exec(actionContent)) !== null) {
      params[paramMatch[1]] = paramMatch[2].trim();
    }
    
    actions.push({ tool, parameters: params });
  }

  // 如果找到了 XML 动作，清理掉标签
  if (actions.length > 0) {
    cleanReply = rawReply.replace(actionRegex, '').trim();
  }

  // 尝试解析 JSON 格式
  if (actions.length === 0) {
    const jsonMatch = rawReply.match(/```json\s*([\s\S]*?)\s*```/);
    
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[1]) as BookwormOutput;
        cleanReply = parsed.reply || rawReply.replace(jsonMatch[0], '').trim();
        if (parsed.actions) {
          actions.push(...parsed.actions);
        }
      } catch (e) {
        // JSON 解析失败，忽略
      }
    }
  }

  // 兼容旧格式标签（过渡期保留）
  if (actions.length === 0) {
    // 解析记忆标签
    const memoryFields: Record<string, string> = {};
    const memoryPatterns = [
      { pattern: /\[记忆:名字=([^\]]+)\]/, field: 'name' },
      { pattern: /\[记忆:生日=([^\]]+)\]/, field: 'birthday' },
      { pattern: /\[记忆:薄弱=([^\]]+)\]/, field: 'weakSubjects' },
      { pattern: /\[记忆:擅长=([^\]]+)\]/, field: 'strongSubjects' },
    ];
    
    for (const { pattern, field } of memoryPatterns) {
      const m = rawReply.match(pattern);
      if (m) {
        memoryFields[field] = m[1];
        cleanReply = cleanReply.replace(pattern, '').trim();
      }
    }
    
    if (Object.keys(memoryFields).length > 0) {
      actions.push({ tool: 'update_memory', parameters: memoryFields });
    }

    // 解析计划标签
    const timeMatch = rawReply.match(/\[计划:时间=([^\]]+)\]/);
    const freqMatch = rawReply.match(/\[计划:频率=([^\]]+)\]/);
    const contentMatch = rawReply.match(/\[计划:内容=([^\]]+)\]/);
    const channelMatch = rawReply.match(/\[计划:渠道=([^\]]+)\]/);
    
    if (timeMatch && contentMatch) {
      actions.push({
        tool: 'create_schedule',
        parameters: {
          time: timeMatch[1],
          frequency: freqMatch?.[1] || '每天',
          contentType: contentMatch[1],
          channel: channelMatch?.[1] || '钉钉'
        }
      });
      
      cleanReply = cleanReply.replace(/\[计划:[^\]]+\]/g, '').trim();
    }
  }

  return { reply: cleanReply || rawReply, actions };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { message, textbookId, textbookTitle, currentChapter, studentId, history = [] } = body;

    if (!message) {
      return NextResponse.json({ error: '消息不能为空' }, { status: 400 });
    }

    const client_db = getSupabaseClient();
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    
    // 获取记忆
    let { data: memory } = await client_db
      .from('bookworm_memory')
      .select('*')
      .eq('student_id', studentId || 'anonymous')
      .single();
    
    if (!memory) {
      const { data: newMemory } = await client_db
        .from('bookworm_memory')
        .insert({ student_id: studentId || 'anonymous' })
        .select()
        .single();
      memory = newMemory;
    }

    // 获取用户的书籍（包含知识库数据集信息）
    const { data: userBooks } = await client_db
      .from('user_bookshelf')
      .select('book_title, book_author, status, knowledge_dataset')
      .eq('user_id', studentId || 'anonymous')
      .eq('status', 'ready');

    // 获取用户的社交绑定
    const { data: socialBindings } = await client_db
      .from('user_social_bindings')
      .select('platform, platform_user_name, webhook_url')
      .eq('user_id', studentId || 'anonymous')
      .eq('is_active', true);

    // 获取推送计划
    const { data: schedules } = await client_db
      .from('bookworm_schedules')
      .select('id, name, schedule_time, content_type, channels, enabled')
      .eq('user_id', studentId || 'anonymous')
      .eq('enabled', true);

    // 解析生日
    const birthdayPattern = /(\d{4})[-年\/](\d{1,2})[-月\/](\d{1,2})/;
    const birthdayMatch = message.match(birthdayPattern);
    const parsedBirthday = birthdayMatch ? `${birthdayMatch[1]}-${birthdayMatch[2].padStart(2, '0')}-${birthdayMatch[3].padStart(2, '0')}` : null;
    
    // 构建上下文
    const contextParts: string[] = [];
    if (memory?.master_name) contextParts.push(`主人叫「${memory.master_name}」`);
    if (memory?.birthday) {
      const fortune = getUserFortune(memory.birthday);
      if (fortune) {
        contextParts.push(`主人生日：${memory.birthday}，${fortune.bazi.year}年，属${fortune.zodiac}`);
      }
    }
    if (parsedBirthday) {
      const fortune = getUserFortune(parsedBirthday);
      if (fortune) {
        contextParts.push(`刚知道的生日：${parsedBirthday}，${fortune.bazi.year}年，属${fortune.zodiac}`);
      }
    }
    if (memory?.weak_subjects?.length) contextParts.push(`薄弱：${memory.weak_subjects.join('、')}`);
    if (memory?.strong_subjects?.length) contextParts.push(`擅长：${memory.strong_subjects.join('、')}`);
    if (currentChapter) contextParts.push(`当前学习：${currentChapter.title}`);
    
    // 书虫自己决定的说话风格
    if (memory?.speaking_style) contextParts.push(`我决定的说话风格：${memory.speaking_style}`);
    if (memory?.interaction_style) contextParts.push(`我决定的相处方式：${memory.interaction_style}`);
    
    // 近期话题
    if (memory?.recent_topics?.length) {
      contextParts.push(`近期话题：${memory.recent_topics.join('、')}`);
    }
    
    // 重要事件
    if (memory?.important_events?.length) {
      const events = memory.important_events.map((e: any) => `${e.event}（${e.date}）`);
      contextParts.push(`重要事件：${events.join('、')}`);
    }
    
    // 书架信息
    if (userBooks && userBooks.length > 0) {
      const bookList = userBooks.map(b => `《${b.book_title}》`).join('、');
      contextParts.push(`书架：${bookList}`);
    }
    
    // 社交绑定信息
    if (socialBindings && socialBindings.length > 0) {
      const platforms = socialBindings.map(b => {
        const name = b.platform === 'qq' ? 'QQ' : b.platform === 'feishu' ? '飞书' : '钉钉';
        return `${name}（${b.platform_user_name}）`;
      });
      contextParts.push(`社交绑定：${platforms.join('、')}`);
    }
    
    // 推送计划信息
    if (schedules && schedules.length > 0) {
      const scheduleList = schedules.map((s: any) => {
        const time = s.schedule_time?.hours ? 
          `${s.schedule_time.hours.toString().padStart(2, '0')}:${s.schedule_time.minutes?.toString().padStart(2, '0') || '00'}` : 
          '08:00';
        const channel = s.channels?.[0] === 'dingtalk' ? '钉钉' : s.channels?.[0] === 'feishu' ? '飞书' : 'QQ';
        return `${s.name}（${time}→${channel}）`;
      });
      contextParts.push(`定时任务：${scheduleList.join('、')}`);
    }

    // 构建数据上下文（只传递数据，不告诉书虫该怎么说）
    const todayAlmanac = getTodayAlmanac();
    const userFortune = (memory?.birthday || parsedBirthday) ? 
      getUserFortune(parsedBirthday || memory.birthday) : null;
    
    let context = '';
    
    // 记忆数据
    if (contextParts.length > 0) {
      context += `\n\n【记忆】\n${contextParts.join('\n')}`;
    }
    
    // 黄历数据（原始数据，书虫自己决定怎么用）
    context += `\n\n【今日黄历】\n农历：${todayAlmanac.lunarDate}\n干支：${todayAlmanac.ganzhi.year}年${todayAlmanac.ganzhi.month}月${todayAlmanac.ganzhi.day}日\n宜：${todayAlmanac.yi.join('、')}\n忌：${todayAlmanac.ji.join('、')}`;
    
    // 用户命理数据（如果有）
    if (userFortune) {
      context += `\n\n【主人的八字】\n生肖：${userFortune.zodiac}\n年柱：${userFortune.bazi.year}\n月柱：${userFortune.bazi.month}\n日柱：${userFortune.bazi.day}`;
      if (userFortune.wuxing.missing.length > 0) {
        context += `\n五行缺：${userFortune.wuxing.missing.join('')}`;
      }
    }

    // 知识库搜索（用户隔离：只搜索当前用户的数据集）
    let knowledgeContext = '';
    const hasBooks = !!(userBooks && userBooks.length > 0);
    if (shouldSearchKnowledge(message, hasBooks)) {
      try {
        // 获取用户专属的知识库数据集列表（去重）
        const userDatasets = [...new Set(
          userBooks
            ?.map((b: any) => b.knowledge_dataset)
            .filter((d: string | null) => d != null) || []
        )] as string[];
        
        if (userDatasets.length > 0) {
          const knowledgeClient = new KnowledgeClient(config, customHeaders);
          console.log(`[Bookworm] 搜索用户知识库: ${userDatasets.join(', ')}`);
          
          const searchResult = await knowledgeClient.search(
            message,
            userDatasets, // 只搜索用户专属的数据集
            5,
            0.5
          );
          
          if (searchResult.code === 0 && searchResult.chunks.length > 0) {
            const relevantContent = searchResult.chunks
              .map((chunk, i) => `[${i + 1}] ${chunk.content.slice(0, 500)}`)
              .join('\n\n');
            
            knowledgeContext = `\n\n## 📚 知识库搜索结果\n我从书架里的书找到了这些相关内容：\n\n${relevantContent}`;
          }
        }
      } catch (error) {
        console.error('[Bookworm] 知识库搜索失败:', error);
      }
    }

    // 构建系统提示词
    const systemPrompt = BOOKWORM_SYSTEM_PROMPT + 
      context + 
      knowledgeContext + 
      '\n\n' + STRUCTURED_OUTPUT_INSTRUCTION;

    // 构建消息
    const messages = [
      { role: 'system', content: systemPrompt },
      ...history.slice(-8).map((h: { role: string; content: string }) => ({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        content: h.content
      })),
      { role: 'user', content: message }
    ];

    // 调用 LLM
    const llmClient = new LLMClient(config, customHeaders);
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    const stream = await llmClient.stream(
      messages.map(m => ({ role: m.role as 'user' | 'assistant' | 'system', content: m.content })),
      { model: modelId, temperature: 0.85 }
    );

    let rawReply = '';
    for await (const chunk of stream) {
      if (chunk.content) {
        rawReply += chunk.content.toString();
      }
    }

    // 解析模型输出
    const { reply, actions } = parseModelOutput(rawReply);

    // 执行动作
    const contextData = {
      socialBindings: socialBindings || [],
      schedules: schedules || []
    };

    for (const action of actions) {
      try {
        const result = await executeAction(action, studentId || 'anonymous', contextData);
        
        // 如果是查询动作，可能需要补充回复
        if (action.tool === 'query_schedules' && result.success && result.data) {
          // 结果已经在上下文中了，模型应该能自己回答
        }
        
        console.log(`[Bookworm] Action ${action.tool}:`, result.success ? '成功' : result.error);
      } catch (error) {
        console.error(`[Bookworm] Action ${action.tool} 执行失败:`, error);
      }
    }
    
    // 更新对话计数
    await client_db
      .from('bookworm_memory')
      .update({ 
        total_chat_count: (memory.total_chat_count || 0) + 1,
        updated_at: new Date().toISOString()
      })
      .eq('student_id', studentId || 'anonymous');

    return NextResponse.json({ response: reply || '让我想想...' });

  } catch (error) {
    console.error('[Bookworm] Chat error:', error);
    return NextResponse.json({ error: '出了点小问题' }, { status: 500 });
  }
}
