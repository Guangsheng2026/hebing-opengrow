/**
 * 状态更新器
 */

import type { TrainingSession, SceneCharacter, SceneChallenge, CharacterStateSnapshot } from './types';

/**
 * 创建状态更新器
 */
export function createStateUpdater() {
  return {
    /**
     * 计算角色状态更新
     */
    calculateCharacterUpdates(
      session: TrainingSession,
      satisfactionDelta: number = 0
    ): CharacterStateSnapshot[] {
      return session.characterStates.map(char => ({
        characterId: char.characterId,
        characterName: char.characterName,
        satisfaction: Math.min(100, Math.max(0, char.satisfaction + satisfactionDelta)),
        emotion: satisfactionDelta > 0 ? 'satisfied' : satisfactionDelta < 0 ? 'dissatisfied' : 'neutral',
        impressionScore: char.impressionScore || 0,
      }));
    },

    /**
     * 计算挑战进度
     */
    calculateChallengeProgress(
      challenge: SceneChallenge | undefined,
      dialogues: any[]
    ): any {
      if (!challenge) return undefined;
      
      const studentMessages = dialogues.filter((d: any) => d.speakerId === 'student');
      const progress = Math.min(100, studentMessages.length * 10);
      
      return {
        id: challenge.id,
        status: progress >= 100 ? 'completed' : 'active',
        progress,
      };
    },
  };
}
