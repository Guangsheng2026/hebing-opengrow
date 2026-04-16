import { getSupabaseClient } from '@/storage/database';

/**
 * 推送消息到用户绑定的社交平台
 */
export async function pushToSocialPlatforms(
  userId: string,
  message: string
): Promise<{ feishu: boolean; dingtalk: boolean }> {
  const client_db = getSupabaseClient();
  
  // 获取用户的所有绑定
  const { data: bindings } = await client_db
    .from('user_social_bindings')
    .select('*')
    .eq('user_id', userId)
    .eq('is_active', true);

  if (!bindings || bindings.length === 0) {
    return { feishu: false, dingtalk: false };
  }

  const results = { feishu: false, dingtalk: false };

  for (const binding of bindings) {
    try {
      if (binding.platform === 'feishu') {
        const success = await sendFeishuMessage(binding.platform_user_id, message);
        results.feishu = success;
      } else if (binding.platform === 'dingtalk') {
        const success = await sendDingtalkMessage(binding.webhook_url, message);
        results.dingtalk = success;
      }

      // 记录发送的消息
      await client_db.from('social_messages').insert({
        user_id: userId,
        platform: binding.platform,
        direction: 'outbound',
        content: message,
      });
    } catch (error) {
      console.error(`[SocialPush] 发送到${binding.platform}失败:`, error);
    }
  }

  return results;
}

/**
 * 发送飞书消息
 */
async function sendFeishuMessage(openId: string, content: string): Promise<boolean> {
  const feishuWebhook = process.env.FEISHU_WEBHOOK_URL;
  
  if (!feishuWebhook) {
    console.log('[Feishu] 未配置 Webhook');
    return false;
  }

  try {
    const response = await fetch(feishuWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        msg_type: 'text',
        content: { text: content }
      })
    });

    return response.ok;
  } catch (error) {
    console.error('[Feishu] 发送失败:', error);
    return false;
  }
}

/**
 * 发送钉钉消息
 */
async function sendDingtalkMessage(webhookUrl: string | null, content: string): Promise<boolean> {
  if (!webhookUrl) {
    console.log('[DingTalk] 未配置 Webhook');
    return false;
  }

  // 确保消息包含"书虫"（钉钉安全设置关键词）
  if (!content.includes('书虫')) {
    content = '书虫提醒：' + content;
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        msgtype: 'text',
        text: { content }
      })
    });

    const result = await response.json();
    
    if (result.errcode !== 0) {
      console.error('[DingTalk] 发送失败:', result.errmsg);
      return false;
    }

    return true;
  } catch (error) {
    console.error('[DingTalk] 发送失败:', error);
    return false;
  }
}

/**
 * 发送学习提醒（定时任务调用）
 */
export async function sendLearningReminder(
  userId: string,
  bookTitle: string,
  chapterTitle: string
): Promise<void> {
  const message = `📚 学习提醒\n\n` +
    `你正在学习《${bookTitle}》\n` +
    `当前进度：${chapterTitle}\n\n` +
    `别忘了继续阅读哦～ 🐛`;
  
  await pushToSocialPlatforms(userId, message);
}

/**
 * 发送每日运势（可选功能）
 */
export async function sendDailyFortune(
  userId: string,
  fortune: string
): Promise<void> {
  const message = `☀️ 今日运势\n\n${fortune}\n\n` +
    `祝你今天学习顺利！🐛`;
  
  await pushToSocialPlatforms(userId, message);
}
