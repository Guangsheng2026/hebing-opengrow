/**
 * 系统事件类型定义
 * 
 * 用于模块间解耦通信
 */

// ==================== 用户事件 ====================

export interface UserCreatedEvent {
  type: 'user.created';
  payload: {
    userId: string;
    tenantId: string;
    userType: string;
    email?: string;
    nickname: string;
  };
  timestamp: string;
}

export interface UserLoggedInEvent {
  type: 'user.logged_in';
  payload: {
    userId: string;
    tenantId: string;
    sessionId: string;
    ipAddress?: string;
    userAgent?: string;
  };
  timestamp: string;
}

export interface UserLoggedOutEvent {
  type: 'user.logged_out';
  payload: {
    userId: string;
    sessionId: string;
  };
  timestamp: string;
}

export interface UserUpdatedEvent {
  type: 'user.updated';
  payload: {
    userId: string;
    tenantId?: string;
    changes: Record<string, unknown>;
  };
  timestamp: string;
}

// ==================== 教材事件 ====================

export interface TextbookCreatedEvent {
  type: 'textbook.created';
  payload: {
    textbookId: string;
    authorId: string;
    title: string;
    tenantId?: string;
  };
  timestamp: string;
}

export interface TextbookPublishedEvent {
  type: 'textbook.published';
  payload: {
    textbookId: string;
    accessCode: string;
    authorId: string;
    publishedAt: string;
  };
  timestamp: string;
}

export interface TextbookDeletedEvent {
  type: 'textbook.deleted';
  payload: {
    textbookId: string;
    authorId: string;
    deletedBy: string;
  };
  timestamp: string;
}

// ==================== 章节事件 ====================

export interface ChapterCreatedEvent {
  type: 'chapter.created';
  payload: {
    chapterId: string;
    textbookId: string;
    title: string;
    order: number;
  };
  timestamp: string;
}

export interface ChapterContentGeneratedEvent {
  type: 'chapter.content_generated';
  payload: {
    chapterId: string;
    textbookId: string;
    wordCount: number;
  };
  timestamp: string;
}

// ==================== 实训事件 ====================

export interface TrainingScenarioCreatedEvent {
  type: 'training.scenario_created';
  payload: {
    scenarioId: string;
    creatorId: string;
    title: string;
    tenantId?: string;
  };
  timestamp: string;
}

export interface TrainingSessionStartedEvent {
  type: 'training.session_started';
  payload: {
    sessionId: string;
    scenarioId: string;
    studentId: string;
  };
  timestamp: string;
}

export interface TrainingTaskCompletedEvent {
  type: 'training.task_completed';
  payload: {
    sessionId: string;
    scenarioId: string;
    taskId: string;
    studentId: string;
    score: number;
    completedAt: string;
  };
  timestamp: string;
}

export interface TrainingSessionEndedEvent {
  type: 'training.session_ended';
  payload: {
    sessionId: string;
    scenarioId: string;
    studentId: string;
    totalScore: number;
    duration: number; // 秒
  };
  timestamp: string;
}

// ==================== OBE 事件 ====================

export interface MajorCreatedEvent {
  type: 'obe.major_created';
  payload: {
    majorId: string;
    tenantId: string;
    name: string;
    creatorId: string;
  };
  timestamp: string;
}

export interface OBEGoalsGeneratedEvent {
  type: 'obe.goals_generated';
  payload: {
    majorId: string;
    goalsCount: number;
    generatedBy: string;
  };
  timestamp: string;
}

export interface OBEExportedEvent {
  type: 'obe.exported';
  payload: {
    majorId: string;
    exportedBy: string;
    format: 'markdown' | 'json' | 'pdf';
    targetUserId?: string;
  };
  timestamp: string;
}

// ==================== 课程事件 ====================

export interface CourseCreatedEvent {
  type: 'course.created';
  payload: {
    courseId: string;
    majorId?: string;
    name: string;
    teacherId: string;
    tenantId?: string;
  };
  timestamp: string;
}

export interface CourseAssignedEvent {
  type: 'course.assigned';
  payload: {
    courseId: string;
    teacherId: string;
    assignedBy: string;
  };
  timestamp: string;
}

// ==================== 作业事件 ====================

export interface AssignmentCreatedEvent {
  type: 'assignment.created';
  payload: {
    assignmentId: string;
    title: string;
    type: 'homework' | 'exam' | 'quiz';
    creatorId: string;
    courseId?: string;
    tenantId?: string;
  };
  timestamp: string;
}

export interface AssignmentSubmittedEvent {
  type: 'assignment.submitted';
  payload: {
    submissionId: string;
    assignmentId: string;
    studentId: string;
    score?: number;
    submittedAt: string;
  };
  timestamp: string;
}

export interface AssignmentGradedEvent {
  type: 'assignment.graded';
  payload: {
    submissionId: string;
    assignmentId: string;
    studentId: string;
    score: number;
    gradedBy: string;
    gradedAt: string;
  };
  timestamp: string;
}

// ==================== 通知事件 ====================

export interface NotificationCreatedEvent {
  type: 'notification.created';
  payload: {
    notificationId: string;
    userId: string | null;
    type: NotificationType;
    title: string;
    content?: string;
    senderId?: string;
    metadata?: Record<string, unknown>;
  };
  timestamp: string;
}

export interface NotificationReadEvent {
  type: 'notification.read';
  payload: {
    notificationId: string;
    userId: string;
    readAt: string;
  };
  timestamp: string;
}

export type NotificationType = 
  | 'system' 
  | 'course' 
  | 'assignment' 
  | 'grade' 
  | 'message'
  | 'announcement';

// ==================== 系统事件 ====================

export interface SystemHealthCheckEvent {
  type: 'system.health_check';
  payload: {
    module: string;
    status: 'healthy' | 'unhealthy';
    message?: string;
  };
  timestamp: string;
}

// ==================== 联合类型 ====================

export type SystemEvent =
  // 用户事件
  | UserCreatedEvent
  | UserLoggedInEvent
  | UserLoggedOutEvent
  | UserUpdatedEvent
  // 教材事件
  | TextbookCreatedEvent
  | TextbookPublishedEvent
  | TextbookDeletedEvent
  // 章节事件
  | ChapterCreatedEvent
  | ChapterContentGeneratedEvent
  // 实训事件
  | TrainingScenarioCreatedEvent
  | TrainingSessionStartedEvent
  | TrainingTaskCompletedEvent
  | TrainingSessionEndedEvent
  // OBE 事件
  | MajorCreatedEvent
  | OBEGoalsGeneratedEvent
  | OBEExportedEvent
  // 课程事件
  | CourseCreatedEvent
  | CourseAssignedEvent
  // 通知事件
  | NotificationCreatedEvent
  | NotificationReadEvent
  // 作业事件
  | AssignmentCreatedEvent
  | AssignmentSubmittedEvent
  | AssignmentGradedEvent
  // 系统事件
  | SystemHealthCheckEvent;

// ==================== 事件类型映射 ====================

export type EventTypeMap = {
  'user.created': UserCreatedEvent;
  'user.logged_in': UserLoggedInEvent;
  'user.logged_out': UserLoggedOutEvent;
  'user.updated': UserUpdatedEvent;
  'textbook.created': TextbookCreatedEvent;
  'textbook.published': TextbookPublishedEvent;
  'textbook.deleted': TextbookDeletedEvent;
  'chapter.created': ChapterCreatedEvent;
  'chapter.content_generated': ChapterContentGeneratedEvent;
  'training.scenario_created': TrainingScenarioCreatedEvent;
  'training.session_started': TrainingSessionStartedEvent;
  'training.task_completed': TrainingTaskCompletedEvent;
  'training.session_ended': TrainingSessionEndedEvent;
  'obe.major_created': MajorCreatedEvent;
  'obe.goals_generated': OBEGoalsGeneratedEvent;
  'obe.exported': OBEExportedEvent;
  'course.created': CourseCreatedEvent;
  'course.assigned': CourseAssignedEvent;
  'notification.created': NotificationCreatedEvent;
  'notification.read': NotificationReadEvent;
  'assignment.created': AssignmentCreatedEvent;
  'assignment.submitted': AssignmentSubmittedEvent;
  'assignment.graded': AssignmentGradedEvent;
  'system.health_check': SystemHealthCheckEvent;
};

export type EventType = keyof EventTypeMap;
