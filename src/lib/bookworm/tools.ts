/**
 * 书虫工具定义
 * 
 * 使用结构化输出替代正则标签解析
 */

export const BOOKWORM_TOOLS = {
  // 记忆管理
  update_memory: {
    description: '更新用户记忆信息（名字、生日、擅长/薄弱科目等）',
    parameters: {
      name: { type: 'string', description: '用户的名字/昵称' },
      birthday: { type: 'string', description: '生日，格式 YYYY-MM-DD' },
      weakSubjects: { type: 'array', items: { type: 'string' }, description: '薄弱科目' },
      strongSubjects: { type: 'array', items: { type: 'string' }, description: '擅长科目' },
      currentBook: { type: 'string', description: '当前在读的书' },
    },
  },

  // 立即发送消息到社交平台
  send_message: {
    description: '立即发送消息到钉钉/飞书/QQ（用户说"给钉钉发消息"、"发消息给我"时使用）',
    parameters: {
      platform: { type: 'string', enum: ['dingtalk', 'feishu', 'qq'], description: '发送平台：dingtalk/feishu/qq' },
      content: { type: 'string', description: '要发送的消息内容' },
    },
  },

  // 推送计划管理
  create_schedule: {
    description: '创建定时推送计划（每天/每周定时推送运势、提醒等）',
    parameters: {
      time: { type: 'string', description: '推送时间，格式 HH:MM（如 08:00, 22:00）' },
      frequency: { type: 'string', enum: ['daily', 'weekly'], description: '推送频率' },
      weekdays: { type: 'array', items: { type: 'number' }, description: '每周几推送（0-6，0=周日）' },
      contentType: { type: 'string', enum: ['fortune', 'reminder', 'news', 'learning', 'book_recommend'], description: '推送内容类型' },
      channel: { type: 'string', enum: ['dingtalk', 'feishu', 'qq'], description: '推送渠道' },
      customMessage: { type: 'string', description: '自定义提醒内容（contentType=reminder 时使用）' },
    },
  },

  // 查询推送计划
  query_schedules: {
    description: '查询用户的推送计划列表（用户问"我有哪些推送计划"时使用）',
    parameters: {},
  },

  // 删除推送计划
  delete_schedule: {
    description: '删除指定的推送计划',
    parameters: {
      scheduleId: { type: 'string', description: '要删除的计划ID或名称' },
    },
  },
} as const;

// 动作类型定义
export interface BookwormAction {
  tool: keyof typeof BOOKWORM_TOOLS;
  parameters: Record<string, any>;
}

// 结构化输出格式
export interface BookwormOutput {
  reply: string;           // 给用户的自然语言回复
  actions?: BookwormAction[]; // 需要执行的动作（可选）
}

// 内容类型映射
export const CONTENT_TYPE_MAP: Record<string, string> = {
  '运势': 'fortune',
  '黄历': 'fortune',
  '运势提醒': 'fortune',
  '提醒': 'reminder',
  '叫我': 'reminder',
  '通知': 'reminder',
  '新闻': 'news',
  '学习': 'learning',
  '学习提醒': 'learning',
  '推书': 'book_recommend',
  '推荐': 'book_recommend',
};

// 渠道映射
export const CHANNEL_MAP: Record<string, string> = {
  '钉钉': 'dingtalk',
  '飞书': 'feishu',
  'QQ': 'qq',
};

// 时间解析（中文 -> HH:MM）
export function parseTimeToHHMM(timeStr: string): string {
  // 已经是 HH:MM 格式
  if (/^\d{1,2}:\d{2}$/.test(timeStr)) {
    const [h, m] = timeStr.split(':');
    return `${h.padStart(2, '0')}:${m}`;
  }

  // 中文时间映射
  const timeMap: Record<string, string> = {
    '早上8点': '08:00', '早8点': '08:00', '上午8点': '08:00', '早晨8点': '08:00',
    '早上9点': '09:00', '早9点': '09:00', '上午9点': '09:00',
    '早上10点': '10:00', '上午10点': '10:00',
    '中午12点': '12:00', '中午': '12:00',
    '下午1点': '13:00', '下午2点': '14:00', '下午3点': '15:00',
    '下午4点': '16:00', '下午5点': '17:00', '下午6点': '18:00',
    '晚上6点': '18:00', '晚上7点': '19:00',
    '晚上8点': '20:00', '晚8点': '20:00',
    '晚上9点': '21:00', '晚9点': '21:00',
    '晚上10点': '22:00', '晚10点': '22:00',
    '晚上11点': '23:00', '晚11点': '23:00',
  };

  return timeMap[timeStr] || '08:00';
}

// 频率解析
export function parseFrequency(freqStr: string): { frequency: 'daily' | 'weekly'; weekdays?: number[] } {
  const weeklyMap: Record<string, number> = {
    '周日': 0, '星期日': 0, '周天': 0,
    '周一': 1, '星期一': 1,
    '周二': 2, '星期二': 2,
    '周三': 3, '星期三': 3,
    '周四': 4, '星期四': 4,
    '周五': 5, '星期五': 5,
    '周六': 6, '星期六': 6,
  };

  // 每周X
  for (const [key, day] of Object.entries(weeklyMap)) {
    if (freqStr.includes(key)) {
      return { frequency: 'weekly', weekdays: [day] };
    }
  }

  // 工作日
  if (freqStr.includes('工作日')) {
    return { frequency: 'weekly', weekdays: [1, 2, 3, 4, 5] };
  }

  // 默认每天
  return { frequency: 'daily' };
}
