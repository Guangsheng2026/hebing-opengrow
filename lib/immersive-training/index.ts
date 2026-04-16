// 沉浸式实训系统 - 统一导出

// 类型导出
export type { 
  DialogueMessage,
  SceneCharacter,
  SceneChallenge,
  SessionStatus,
  SceneRoleType,
  EmotionState,
  SceneSetting,
  ChallengeStatus,
  ImmersiveScene,
  TrainingSession,
  CharacterStateSnapshot,
  EvaluationReport,
} from './types';

// AI 服务导出
export { 
  generateNPCDialogue,
  streamNPCDialogue,
  generateOpeningDialogue,
  evaluateStudentResponse,
} from './npc-dialogue-service';

export type { NPCDialogueContext, GenerateNPCDialogueParams } from './npc-dialogue-service';

// 评判器导出
export {
  judgeChallenge,
  shouldTriggerEvaluation,
  calculateOverallScore,
} from './challenge-judge';

export type { 
  ChallengeJudgeContext,
  ChallengeJudgeResult,
} from './challenge-judge';

// 问题生成器导出
export {
  generateOpeningQuestions,
  generateFollowUpQuestion,
  generateHintQuestion,
  shouldGenerateNewQuestion,
} from './question-generator';

export type { 
  QuestionType,
  GeneratedQuestion,
  QuestionGeneratorContext,
} from './question-generator';

// 场景评判器导出
export {
  createSceneJudge,
  quickEvaluate,
} from './scene-judge';

export type {
  SceneJudgeState,
  SceneJudgeContext,
  SceneJudgeResult,
} from './scene-judge';

// 流式对话桥接
export { streamDialogue, sendDialogueMessage, getStreamFetchOptions } from './chat-stream-bridge';
export type { StreamDialogueParams, StreamEvent } from './chat-stream-bridge';
