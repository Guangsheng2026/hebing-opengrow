import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { Solar } from 'lunar-javascript';
import { getQuickModelId } from '@/lib/server/model-config-service';

/**
 * 书虫运势 API
 * 
 * 核心理念：只传递数据，让书虫自己决定说什么
 */

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('userId');
  
  if (!userId) {
    return NextResponse.json({ error: '缺少用户ID' }, { status: 400 });
  }

  const client_db = getSupabaseClient();
  
  // 获取用户信息
  const { data: user } = await client_db
    .from('users')
    .select('nickname, role')
    .eq('id', userId)
    .single();
  
  // 获取书虫记忆
  const { data: memory } = await client_db
    .from('bookworm_memory')
    .select('*')
    .eq('student_id', userId)
    .single();
  
  // 获取用户的书籍
  const { data: userBooks } = await client_db
    .from('user_bookshelf')
    .select('book_title')
    .eq('user_id', userId)
    .eq('status', 'ready')
    .limit(5);
  
  // 使用 lunar-javascript 获取黄历数据
  const today = new Date();
  const solar = Solar.fromDate(today);
  const lunar = solar.getLunar();
  
  // 黄历信息
  const lunarDate = lunar.toString();
  const ganzhiYear = lunar.getYearInGanZhi();
  const ganzhiMonth = lunar.getMonthInGanZhi();
  const ganzhiDay = lunar.getDayInGanZhi();
  const zodiac = lunar.getYearShengXiao();
  const constellation = solar.getXingZuo();
  
  // 宜忌
  const yiList = lunar.getDayYi() || [];
  const jiList = lunar.getDayJi() || [];
  
  // 吉神凶煞
  const jishen = lunar.getDayJiShen() || [];
  const xiongsha = lunar.getDayXiongSha() || [];
  
  // 用户命理
  let userZodiac = null;
  let userBazi = null;
  if (memory?.birthday) {
    const birthDate = new Date(memory.birthday);
    const birthSolar = Solar.fromDate(birthDate);
    const birthLunar = birthSolar.getLunar();
    userZodiac = birthLunar.getYearShengXiao();
    
    const bazi = birthLunar.getEightChar();
    userBazi = {
      year: bazi.getYear(),
      month: bazi.getMonth(),
      day: bazi.getDay(),
    };
  }

  // 构建数据上下文（只传递数据，不告诉书虫该怎么说）
  let dataContext = `【今日黄历】
公历：${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日
农历：${lunarDate}
干支：${ganzhiYear}年${ganzhiMonth}月${ganzhiDay}日
生肖年：${zodiac}年
星座：${constellation}
宜：${yiList.join('、') || '诸事皆宜'}
忌：${jiList.join('、') || '无'}
吉神：${jishen.slice(0, 5).join('、') || '无'}
凶煞：${xiongsha.slice(0, 3).join('、') || '无'}`;

  // 用户信息 - 和聊天 API 保持一致
  // 优先用书虫记忆的名字，没有就用用户昵称
  const userName = memory?.master_name || user?.nickname;
  if (userName) {
    dataContext += `\n\n主人叫「${userName}」`;
  } else {
    dataContext += `\n\n我还不知道TA的名字`;
  }
  if (memory?.birthday) {
    dataContext += `\n生日：${memory.birthday}`;
    if (userZodiac) dataContext += `，属${userZodiac}`;
  }
  if (userBazi) {
    dataContext += `\n八字：${userBazi.year} ${userBazi.month} ${userBazi.day}`;
  }
  if (memory?.speaking_style) {
    dataContext += `\n我决定的说话风格：${memory.speaking_style}`;
  }
  if (memory?.interaction_style) {
    dataContext += `\n我决定的相处方式：${memory.interaction_style}`;
  }
  if (memory?.recent_topics?.length) {
    dataContext += `\n近期话题：${memory.recent_topics.join('、')}`;
  }
  if (userBooks?.length) {
    dataContext += `\n书架：《${userBooks.map(b => b.book_title).join('》《')}》`;
  }

  // 只传递数据，让书虫自己决定说什么
  const systemPrompt = `你是书虫，一只住在书里的小虫子。

${dataContext}

你想说什么就说什么。`;

  const config = new Config();
  const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
  const llmClient = new LLMClient(config, customHeaders);
  
  // 使用统一模型配置服务获取模型 ID
  const modelId = await getQuickModelId('llm');
  
  try {
    const stream = await llmClient.stream([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: '今天是新的一天，我想知道该注意什么。' }
    ], { 
      model: modelId, 
      temperature: 0.9 
    });

    let response = '';
    for await (const chunk of stream) {
      if (chunk.content) {
        response += chunk.content.toString();
      }
    }

    // 返回书虫说的话，加上黄历数据供前端展示
    return NextResponse.json({ 
      success: true, 
      fortune: {
        message: response,
        // 公历日期
        solarDate: `${today.getMonth() + 1}月${today.getDate()}日`,
        // 农历日期
        lunarDate,
        ganzhi: `${ganzhiYear}年${ganzhiMonth}月${ganzhiDay}日`,
        zodiac,
        constellation,
        yiRaw: yiList,
        jiRaw: jiList,
      }
    });
  } catch (error) {
    console.error('运势推算失败:', error);
    return NextResponse.json({ error: '运势推算失败' }, { status: 500 });
  }
}
