/**
 * 沉浸式实训运行时
 */

import type { 
  TrainingSession,
  SceneCharacter,
  SceneChallenge,
  DialogueMessage,
  EvaluationReport,
  CharacterStateSnapshot,
  SceneJudgmentResult,
  RuntimeEvent,
  RuntimeEventType,
} from './types';

/**
 * 创建沉浸式运行时
 */
export function createImmersiveRuntime() {
  return {
    /**
     * 处理学生对话
     */
    async processTurn(
      session: TrainingSession,
      message: string
    ): Promise<{
      npcMessage?: DialogueMessage;
      characterUpdates?: CharacterStateSnapshot[];
      challengeUpdate?: any;
      events?: RuntimeEvent[];
    }> {
      const dialogues = session.dialogues || [];
      
      // 添加用户消息
      const userMsg: DialogueMessage = {
        id: `msg-${Date.now()}`,
        speakerId: session.studentId,
        speakerName: session.studentName,
        content: message,
        timestamp: String(Date.now()),
        type: 'dialogue',
      };

      // 生成简单的 NPC 回复
      const npcMsg: DialogueMessage = {
        id: `npc-${Date.now()}`,
        speakerId: session.characterStates?.[0]?.characterId || 'npc-1',
        speakerName: session.characterStates?.[0]?.characterName || 'NPC',
        content: '我明白了，请继续。',
        timestamp: String(Date.now()),
        type: 'dialogue',
      };

      return {
        npcMessage: npcMsg,
        characterUpdates: session.characterStates,
        events: [],
      };
    },

    /**
     * 生成评估报告
     */
    async generateEvaluationReport(session: TrainingSession): Promise<EvaluationReport> {
      const dialogues = session.dialogues || [];
      const studentMessages = dialogues.filter((d: any) => d.speakerId === session.studentId);
      
      return {
        id: `report-${session.id}`,
        sessionId: session.id,
        overallScore: 75,
        dimensionScores: {
          knowledge: 70,
          communication: 75,
          professionalism: 80,
          problemSolving: 70,
          taskCompletion: 75,
        },
        strengths: ['积极参与对话', '表达较为清晰'],
        improvements: ['可以更深入地分析问题'],
        feedback: '整体表现良好，继续保持！',
        behaviorType: 'learning',
        createdAt: new Date().toISOString(),
      };
    },
  };
}
