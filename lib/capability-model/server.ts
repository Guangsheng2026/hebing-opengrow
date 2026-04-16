/**
 * 能力模型服务端 API
 * 
 * 仅在服务端使用，包含数据库操作和 AI 调用
 * 
 * @module lib/capability-model/server
 */

// 服务导出（仅服务端）
export {
  CapabilityProfileService,
  getCapabilityProfileService,
  getStudentCapabilityProfile,
  updateStudentCapabilityProfile,
  getCapabilityGrowthCurve,
  getCapabilityRadarData,
  getCapabilityDetailedReport,
  type UpdateProfileInput,
} from './capability-profile-service';

// 评估引擎导出（仅服务端）
export {
  CapabilityEvaluationEngine,
  createEvaluationEngine,
  evaluateCapabilities,
  getEvaluationHistory,
  type EvaluationInput,
  type EvaluationResult,
} from './capability-evaluation-engine';

// 导师服务导出（仅服务端）
export {
  createMentorService,
  mentorService,
  type MentorSessionType,
  type MentorMessage,
  type MentorSession,
  type MentorFeedbackRequest,
  type MentorFeedbackResponse,
} from './mentor-service';
