/**
 * 班级模块类型定义
 */

// 班级教师角色
export type ClassTeacherRole = 'head_teacher' | 'assistant_teacher';

// 加入方式
export type JoinType = 'creator' | 'invited';

// 邀请状态
export type InvitationStatus = 'pending' | 'accepted' | 'rejected' | 'expired';

// 班级状态
export type ClassStatus = 'active' | 'archived' | 'deleted';

// 班级成员状态
export type MemberStatus = 'enrolled' | 'dropped';

// ==================== 数据库模型 ====================

// 班级
export interface TeachingClass {
  id: string;
  tenant_id: string;
  name: string;
  semester: string;
  academic_year?: string;
  course_id?: string;
  
  // 加入码
  join_code?: string;
  
  // 成员统计
  student_count: number;
  max_students?: number;
  teacher_count?: number;
  
  // 课程安排
  schedule?: ClassSchedule;
  classroom?: string;
  
  // 状态
  status: ClassStatus;
  
  // 时间戳
  created_at: string;
  updated_at?: string;
}

// 课程安排
export interface ClassSchedule {
  dayOfWeek?: number; // 1-7
  startTime?: string; // "08:00"
  endTime?: string;   // "10:00"
  location?: string;
  weeks?: number[];   // 上课周次
}

// 班级-教师关联
export interface ClassTeacher {
  id: string;
  class_id: string;
  teacher_id: string;
  role: ClassTeacherRole;
  join_type: JoinType;
  invited_by?: string;
  status: 'active' | 'removed';
  joined_at: string;
  created_at: string;
  updated_at?: string;
  
  // 关联的教师信息
  teacher?: TeacherInfo;
}

// 教师信息
export interface TeacherInfo {
  id: string;
  nickname: string;
  real_name?: string;
  email?: string;
  avatar?: string;
}

// 班级-学生关联
export interface ClassStudent {
  id: string;
  class_id: string;
  student_id: string;
  status: MemberStatus;
  enrolled_at: string;
  created_at: string;
  
  // 关联的学生信息
  student?: StudentInfo;
}

// 学生信息
export interface StudentInfo {
  id: string;
  nickname: string;
  real_name?: string;
  email?: string;
  avatar?: string;
  identity_number?: string; // 学号
}

// 班级邀请
export interface ClassInvitation {
  id: string;
  class_id: string;
  inviter_id: string;
  invitee_email: string;
  role: ClassTeacherRole;
  invite_code: string;
  status: InvitationStatus;
  expires_at: string;
  created_at: string;
  updated_at?: string;
  handled_at?: string;
  
  // 关联信息
  class?: TeachingClass;
  inviter?: TeacherInfo;
}

// ==================== API 请求/响应类型 ====================

// 创建班级请求
export interface CreateClassRequest {
  name: string;
  semester: string;
  academic_year?: string;
  course_id?: string;
  max_students?: number;
  schedule?: ClassSchedule;
  classroom?: string;
}

// 更新班级请求
export interface UpdateClassRequest {
  name?: string;
  semester?: string;
  academic_year?: string;
  max_students?: number;
  schedule?: ClassSchedule;
  classroom?: string;
  status?: ClassStatus;
}

// 邀请教师请求
export interface InviteTeacherRequest {
  class_id: string;
  email: string;
  role: ClassTeacherRole;
}

// 通过邀请码加入班级请求
export interface JoinByInviteCodeRequest {
  invite_code: string;
}

// 学生通过加入码加入班级请求
export interface JoinClassByCodeRequest {
  join_code: string;
}

// 添加学生请求
export interface AddStudentsRequest {
  class_id: string;
  student_ids: string[];
}

// 移除成员请求
export interface RemoveMemberRequest {
  class_id: string;
  member_id: string;
  member_type: 'teacher' | 'student';
}

// 更新教师角色请求
export interface UpdateTeacherRoleRequest {
  class_id: string;
  teacher_id: string;
  role: ClassTeacherRole;
}

// ==================== 权限检查 ====================

// 班级权限
export type ClassPermission = 
  | 'view'           // 查看班级
  | 'manage_members' // 管理成员（添加/删除）
  | 'manage_content' // 管理内容（教材、作业、考试等）
  | 'view_analytics' // 查看数据分析
  | 'manage_class'   // 管理班级设置
  | 'invite_teacher' // 邀请教师
  | 'remove_teacher' // 移除教师
  ;

// 角色权限映射
export const ROLE_PERMISSIONS: Record<ClassTeacherRole, ClassPermission[]> = {
  head_teacher: [
    'view',
    'manage_members',
    'manage_content',
    'view_analytics',
    'manage_class',
    'invite_teacher',
    'remove_teacher',
  ],
  assistant_teacher: [
    'view',
    'manage_content',
    'view_analytics',
  ],
};

// 检查是否有权限
export function hasPermission(role: ClassTeacherRole, permission: ClassPermission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

// ==================== 前端展示类型 ====================

// 班级卡片（用于列表展示）
export interface ClassCard {
  id: string;
  name: string;
  semester: string;
  academic_year?: string;
  student_count: number;
  teacher_count: number;
  my_role: ClassTeacherRole;
  join_code: string;
  status: ClassStatus;
  created_at: string;
  
  // 最新活动
  latest_activity?: {
    type: string;
    title: string;
    time: string;
  };
}

// 班级详情
export interface ClassDetail extends TeachingClass {
  // 当前用户的角色
  my_role?: ClassTeacherRole;
  
  // 教师列表
  teachers: (ClassTeacher & { teacher: TeacherInfo })[];
  
  // 学生列表（分页）
  students?: {
    items: (ClassStudent & { student: StudentInfo })[];
    total: number;
    page: number;
    pageSize: number;
  };
  
  // 统计信息
  stats?: ClassStats;
}

// 班级统计
export interface ClassStats {
  // 内容统计
  textbook_count: number;
  assignment_count: number;
  exam_count: number;
  training_count: number;
  
  // 学生活动统计
  active_students_today: number;
  average_progress: number;
  
  // 作业统计
  pending_assignments: number;
  submitted_rate: number;
}

// ==================== 班级公告类型 ====================

// 公告类型
export type AnnouncementType = 'notice' | 'homework' | 'exam' | 'activity';

// 公告优先级
export type AnnouncementPriority = 'top' | 'normal';

// 公告状态
export type AnnouncementStatus = 'draft' | 'published';

// 班级公告
export interface ClassAnnouncement {
  id: string;
  class_id: string;
  author_id: string;
  
  title: string;
  content: string;
  type: AnnouncementType;
  priority: AnnouncementPriority;
  
  // 附件
  attachments?: AnnouncementAttachment[];
  
  status: AnnouncementStatus;
  published_at?: string;
  
  // 阅读统计
  read_count: number;
  
  created_at: string;
  updated_at?: string;
  
  // 关联信息
  author?: TeacherInfo;
  is_read?: boolean; // 当前用户是否已读
}

// 公告附件
export interface AnnouncementAttachment {
  name: string;
  url: string;
  size?: number;
  type?: string;
}

// 创建公告请求
export interface CreateAnnouncementRequest {
  class_id: string;
  title: string;
  content: string;
  type: AnnouncementType;
  priority?: AnnouncementPriority;
  attachments?: AnnouncementAttachment[];
  status?: AnnouncementStatus;
}

// 更新公告请求
export interface UpdateAnnouncementRequest {
  title?: string;
  content?: string;
  type?: AnnouncementType;
  priority?: AnnouncementPriority;
  attachments?: AnnouncementAttachment[];
  status?: AnnouncementStatus;
}

// ==================== 班级内容管理类型 ====================

// 内容类型
export type ContentType = 'textbook' | 'assignment' | 'exam' | 'resource' | 'training';

// 班级内容
export interface ClassContent {
  id: string;
  class_id: string;
  content_type: ContentType;
  content_id: string;
  publisher_id: string;
  title?: string;
  description?: string;
  
  published_at: string;
  deadline?: string;
  is_required: boolean;
  sort_order: number;
  status: 'active' | 'archived';
  
  created_at: string;
  
  // 关联的内容详情
  content_detail?: TextbookContent | AssignmentContent | ExamContent;
  
  // API 返回的兜底标题
  display_title?: string;
  
  // 发布者信息
  publisher?: TeacherInfo;
}

// 教材内容详情
export interface TextbookContent {
  id: string;
  title: string;
  description?: string;
  cover_url?: string;
  chapter_count?: number;
}

// 作业内容详情
export interface AssignmentContent {
  id: string;
  title: string;
  description?: string;
  total_score?: number;
  end_time?: string;
  submission_count?: number;
  total_students?: number;
}

// 考试内容详情
export interface ExamContent {
  id: string;
  title: string;
  description?: string;
  total_score?: number;
  start_time?: string;
  end_time?: string;
  duration?: number;
}

// 发布内容到班级请求
export interface PublishContentRequest {
  class_id: string;
  content_type: ContentType;
  content_id: string;
  deadline?: string;
  is_required?: boolean;
  sort_order?: number;
}

// ==================== 学生学习记录类型 ====================

// 学习记录类型
export type LearningRecordType = 'textbook' | 'assignment' | 'exam';

// 学生学习记录
export interface StudentLearningRecord {
  id: string;
  student_id: string;
  class_id?: string;
  
  record_type: LearningRecordType;
  content_id?: string;
  
  study_duration: number; // 学习时长（分钟）
  progress: number; // 学习进度（百分比）
  score?: number; // 分数
  is_completed: boolean;
  
  extra_data?: Record<string, unknown>;
  
  learned_at: string;
  created_at: string;
  
  // 关联学生信息
  student?: StudentInfo;
}

// ==================== 班级数据分析类型 ====================

// 学生学习概览
export interface StudentLearningOverview {
  student_id: string;
  student: StudentInfo;
  
  // 教材学习
  textbook_count: number;
  textbook_completed: number;
  textbook_progress: number; // 平均进度
  
  // 作业完成
  assignment_count: number;
  assignment_submitted: number;
  assignment_average_score: number;
  
  // 考试
  exam_count: number;
  exam_completed: number;
  exam_average_score: number;
  
  // 学习时长
  total_study_duration: number; // 总学习时长（分钟）
  
  // 最后活跃时间
  last_active_at?: string;
}

// 班级学习统计
export interface ClassLearningStatistics {
  class_id: string;
  
  // 总体统计
  total_students: number;
  active_students_today: number;
  active_students_week: number;
  
  // 平均学习时长
  average_study_duration: number;
  
  // 教材学习
  textbook_statistics: {
    total: number;
    average_progress: number;
    completion_rate: number;
  };
  
  // 作业统计
  assignment_statistics: {
    total: number;
    submitted_rate: number;
    average_score: number;
    pending_count: number;
  };
  
  // 考试统计
  exam_statistics: {
    total: number;
    completed_rate: number;
    average_score: number;
    pass_rate: number;
  };
  
  // 学习趋势（最近7天）
  learning_trend: {
    date: string;
    study_duration: number;
    active_students: number;
  }[];
  
  // 学生排行
  top_students: StudentLearningOverview[];
}

// ==================== 实训广场类型 ====================

// 广场类型
export type PlazaType = 
  | 'platform'    // 平台广场 - 全平台可见
  | 'campus'      // 校园广场 - 同租户可见
  | 'college'     // 学院广场 - 同学院可见
  | 'class'       // 班级广场 - 指定班级可见
  | 'personal';   // 我的创作 - 仅自己可见

// 实训发布范围
export interface TrainingPublishScope {
  id: string;
  training_id: string;
  plaza_type: PlazaType;
  
  // 发布目标（班级广场时为班级ID列表）
  target_ids?: string[];
  
  // 发布者
  publisher_id: string;
  
  // 发布状态
  status: 'active' | 'archived';
  
  // 发布时间
  published_at: string;
  
  // 统计数据
  view_count: number;
  join_count: number;
  
  created_at: string;
  updated_at?: string;
}

// 实训广场项（用于展示）
export interface TrainingPlazaItem {
  id: string;
  training_id: string;
  title: string;
  description?: string;
  difficulty?: string;
  poster_url?: string;
  
  // 发布信息
  plaza_type: PlazaType;
  publisher_id: string;
  publisher_name?: string;
  publisher_avatar?: string;
  published_at: string;
  
  // 所属范围信息
  tenant_name?: string;   // 校园名
  college_name?: string;  // 学院名
  class_name?: string;    // 班级名
  
  // 统计
  view_count: number;
  join_count: number;
  rating?: number;
  rating_count?: number;
  
  // 标签
  tags?: string[];
}

// 内容学习统计
export interface ContentLearningStatistics {
  content_id: string;
  content_type: ContentType;
  content_title: string;
  
  // 学习统计
  total_students: number;
  completed_students: number;
  average_progress: number;
  average_score?: number;
  
  // 学习时长
  total_study_duration: number;
  average_study_duration: number;
  
  // 最近学习
  recent_learners: {
    student: StudentInfo;
    progress: number;
    learned_at: string;
  }[];
}

// ==================== 授课会话类型 ====================

// 授课类型
export type SessionType = 'offline' | 'online' | 'hybrid';

// 授课状态
export type SessionStatus = 'preparing' | 'in_progress' | 'ended';

// 授课会话
export interface ClassSession {
  id: string;
  tenant_id?: string;
  
  // 授课班级
  class_ids: string[];
  
  // 授课教师
  teacher_id: string;
  
  // 授课主题
  title?: string;
  description?: string;
  
  // 授课类型和状态
  session_type: SessionType;
  status: SessionStatus;
  
  // 时间信息
  started_at?: string;
  ended_at?: string;
  duration: number;
  
  // 地点
  location?: string;
  
  // 参与学生统计
  total_students: number;
  present_students: number;
  
  // 互动功能开关
  features: SessionFeatures;
  
  // 课堂统计
  statistics: SessionStatistics;
  
  created_at: string;
  updated_at?: string;
  
  // 关联信息
  classes?: TeachingClass[];
  teacher?: TeacherInfo;
}

// 互动功能开关
export interface SessionFeatures {
  checkin: boolean;
  vote: boolean;
  survey: boolean;
  quiz: boolean;
  group: boolean;
  discussion: boolean;
}

// 课堂统计
export interface SessionStatistics {
  checkin_count: number;
  vote_count: number;
  survey_count: number;
  quiz_count: number;
  message_count: number;
  active_students: number;
}

// 创建授课会话请求
export interface CreateSessionRequest {
  class_ids: string[];
  title?: string;
  description?: string;
  session_type?: SessionType;
  location?: string;
  features?: Partial<SessionFeatures>;
}

// 签到状态
export type CheckinStatus = 'present' | 'late' | 'absent' | 'leave';

// 签到方式
export type CheckinMethod = 'manual' | 'qr' | 'location';

// 课堂签到记录
export interface ClassCheckin {
  id: string;
  session_id: string;
  student_id: string;
  status: CheckinStatus;
  checkin_at: string;
  checkin_method: CheckinMethod;
  remark?: string;
  
  student?: StudentInfo;
}

// 课堂投票
export interface ClassVote {
  id: string;
  session_id: string;
  title: string;
  description?: string;
  options: VoteOption[];
  is_anonymous: boolean;
  allow_multiple: boolean;
  show_result: boolean;
  status: 'active' | 'closed';
  total_votes: number;
  created_at: string;
  ended_at?: string;
}

// 投票选项
export interface VoteOption {
  id: string;
  text: string;
  count?: number;
}

// 投票记录
export interface VoteRecord {
  id: string;
  vote_id: string;
  student_id: string;
  selected_options: string[];
  voted_at: string;
}

// 课堂问卷
export interface ClassSurvey {
  id: string;
  session_id: string;
  title: string;
  description?: string;
  questions: SurveyQuestion[];
  status: 'active' | 'closed';
  total_responses: number;
  created_at: string;
  ended_at?: string;
}

// 问卷题目
export interface SurveyQuestion {
  id: string;
  type: 'single' | 'multiple' | 'text' | 'rating';
  title: string;
  options?: string[];
  required?: boolean;
}

// 课堂习题
export interface ClassQuiz {
  id: string;
  session_id: string;
  title: string;
  description?: string;
  questions: QuizQuestion[];
  time_limit?: number;
  show_answer: boolean;
  status: 'active' | 'closed';
  total_submissions: number;
  average_score?: number;
  created_at: string;
  ended_at?: string;
}

// 习题题目
export interface QuizQuestion {
  id: string;
  type: 'choice' | 'fill' | 'short';
  title: string;
  options?: string[];
  answer?: string;
  score?: number;
}

// 课堂分组
export interface ClassGroup {
  id: string;
  session_id: string;
  group_name: string;
  group_number: number;
  member_ids: string[];
  leader_id?: string;
  score?: number;
  created_at: string;
  
  members?: StudentInfo[];
  leader?: StudentInfo;
}

// 讨论消息
export interface DiscussionMessage {
  id: string;
  session_id: string;
  sender_id: string;
  sender_type: 'teacher' | 'student';
  content: string;
  reply_to?: string;
  like_count: number;
  status: 'active' | 'deleted' | 'hidden';
  created_at: string;
  
  sender?: StudentInfo | TeacherInfo;
}
