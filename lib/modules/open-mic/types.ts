// 开放麦系统类型定义

export type OpenMicStatus = 'draft' | 'active' | 'completed' | 'archived';
export type ParticipantRole = 'moderator' | 'debater' | 'observer' | 'expert';

export interface OpenMicSession {
  id: string;
  title: string;
  description?: string;
  topic: string;
  creator_id: string;
  creator_role: 'teacher' | 'student';
  status: OpenMicStatus;
  settings: OpenMicSettings;
  created_at: string;
  updated_at: string;
  started_at?: string;
  ended_at?: string;
  tenant_id?: string;
}

export interface OpenMicSettings {
  participantCount: number; // 参与者数量
  discussionDuration?: number; // 讨论时长（分钟）
  enableModerator?: boolean; // 是否启用主持人
  includeExpert?: boolean; // 是否包含专家角色
  language?: 'zh-CN' | 'en-US';
}

export interface OpenMicParticipant {
  id: string;
  session_id: string;
  name: string;
  role: ParticipantRole;
  personality?: string;
  perspective?: string;
  avatar_url?: string;
  avatar_oss_key?: string;
  is_ai: boolean;
  created_at: string;
  metadata?: {
    color?: string;
    isHost?: boolean;
    voice?: string;
    [key: string]: any;
  };
}

export interface OpenMicDialogue {
  id: string;
  session_id: string;
  participant_id: string;
  content: string;
  turn_order: number;
  timestamp: string;
  metadata: DialogueMetadata;
  created_at: string;
}

export interface DialogueMetadata {
  sentiment?: 'positive' | 'neutral' | 'negative';
  keywords?: string[];
  emotion_score?: number;
}

export interface OpenMicSummary {
  id: string;
  session_id: string;
  main_points: string;
  conclusions?: string;
  action_items: ActionItem[];
  key_takeaways: string[];
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface ActionItem {
  text: string;
  priority: 'high' | 'medium' | 'low';
  assignee?: string;
  due_date?: string;
}

export interface OpenMicReport {
  id: string;
  session_id: string;
  summary_id: string;
  visual_data: any; // ECharts配置
  chart_type: 'wordcloud' | 'sankey' | 'timeline' | 'radar';
  insights: Insight[];
  created_at: string;
  updated_at: string;
}

export interface Insight {
  title: string;
  description: string;
  importance: 'high' | 'medium' | 'low';
}

export interface CreateOpenMicRequest {
  title: string;
  description?: string;
  topic: string;
  settings: OpenMicSettings;
}

export interface GenerateDialogueRequest {
  session_id: string;
  turn_count?: number; // 生成轮次
}

export interface GenerateSummaryRequest {
  session_id: string;
}

export interface GenerateReportRequest {
  session_id: string;
  chart_type?: 'wordcloud' | 'sankey' | 'timeline' | 'radar';
}

export interface OpenMicSessionWithDetails extends OpenMicSession {
  participants: OpenMicParticipant[];
  dialogues: OpenMicDialogue[];
  summary?: OpenMicSummary;
  report?: OpenMicReport;
}
