/**
 * 对话视野隔离系统
 * 
 * 核心原理：
 * - NPC 只能看到自己有权限看到的对话
 * - 对话分为：公开、私密、系统消息
 * - 基于 R/G/C 立场关系决定视野范围
 */

import type { DialogueMessage, TrainingCharacter, TrainingScenario } from './types';

// ============================================
// 类型定义
// ============================================

/**
 * 对话可见性类型
 */
export type DialogueVisibility = 
  | 'public'           // 所有在场角色可见
  | 'private'          // 仅指定角色可见
  | 'system_only'       // 仅系统可见
  | 'speaker_only';     // 仅发言者可见（如内心独白）

/**
 * 对话隐私配置
 */
export interface DialoguePrivacy {
  /** 对话 ID */
  dialogueId: string;
  
  /** 可见性类型 */
  visibility: DialogueVisibility;
  
  /** 可以看到这条对话的角色 ID 列表 */
  visibleTo: string[];
  
  /** 发言者 ID */
  speakerId: string;
  
  /** 位置信息（用于距离计算） */
  location?: {
    x: number;
    y: number;
    radius?: number;  // 听力范围
  };
}

/**
 * NPC 视野上下文
 */
export interface NPCVisionContext {
  /** NPC ID */
  npcId: string;
  
  /** NPC 位置 */
  position: { x: number; y: number };
  
  /** NPC 听力范围 */
  hearingRadius: number;
  
  /** NPC 的立场关系 */
  relationToStudent: 'R1' | 'R2' | 'R3' | 'R4';
  
  /** 当前对话的参与者 */
  participants: string[];
}

// ============================================
// 视野规则定义
// ============================================

/**
 * 基于 R/G/C 立场关系的视野规则
 */
const VISION_RULES_BY_RELATION = {
  // R1 服务型：可以看到与用户的公开对话，可能有私密对话
  R1: {
    canSeePublicDialogues: true,
    canSeeOtherNPCDialogues: true,
    canSeePrivateDialogues: false,
    hasPrivateDialogues: true,  // 可能与用户有私密对话
  },
  
  // R2 对等型：平等协作，可以看到所有公开对话
  R2: {
    canSeePublicDialogues: true,
    canSeeOtherNPCDialogues: true,
    canSeePrivateDialogues: false,
    hasPrivateDialogues: false,
  },
  
  // R3 指导型：可以看到与学生的所有对话，但可能不知道学生与其他 NPC 的对话
  R3: {
    canSeePublicDialogues: true,
    canSeeOtherNPCDialogues: false,  // 不知道其他 NPC 与学生的对话
    canSeePrivateDialogues: false,
    hasPrivateDialogues: false,
  },
  
  // R4 对立型：不知道学生与其他角色的私密对话
  R4: {
    canSeePublicDialogues: true,
    canSeeOtherNPCDialogues: false,  // 不知道学生与其他角色说了什么
    canSeePrivateDialogues: false,
    hasPrivateDialogues: true,  // 可能有与学生的私密对话
  },
};

/**
 * 基于角色类型的视野规则
 */
const VISION_RULES_BY_ROLE = {
  evaluator: {
    canSeePublicDialogues: true,
    canSeeOtherNPCDialogues: false,
    canSeePrivateDialogues: false,
    hasPrivateDialogues: false,
  },
  collaborator: {
    canSeePublicDialogues: true,
    canSeeOtherNPCDialogues: true,
    canSeePrivateDialogues: false,
    hasPrivateDialogues: false,
  },
  stakeholder: {
    canSeePublicDialogues: true,
    canSeeOtherNPCDialogues: false,
    canSeePrivateDialogues: true,
    hasPrivateDialogues: true,
  },
  expert: {
    canSeePublicDialogues: true,
    canSeeOtherNPCDialogues: false,
    canSeePrivateDialogues: false,
    hasPrivateDialogues: false,
  },
  mentor: {
    canSeePublicDialogues: true,
    canSeeOtherNPCDialogues: false,
    canSeePrivateDialogues: true,
    hasPrivateDialogues: true,
  },
  opponent: {
    canSeePublicDialogues: true,
    canSeeOtherNPCDialogues: false,
    canSeePrivateDialogues: true,
    hasPrivateDialogues: true,
  },
};

// ============================================
// 视野计算
// ============================================

/**
 * 判断某个 NPC 是否能看到某条对话
 * 
 * v4.0 支持新的隐私字段：
 * - privacy: 'public' | 'private' | 'whisper'
 * - targetId: 私密目标角色 ID
 * - targetName: 私密目标角色名称
 */
export function canNPCSeeDialogue(
  dialogue: DialogueMessage,
  npc: TrainingCharacter,
  scenario: TrainingScenario,
  allDialogues?: DialogueMessage[]
): { visible: boolean; reason: string } {
  // 1. 系统消息只有系统可见
  if (dialogue.type === 'system') {
    return { visible: false, reason: '系统消息' };
  }
  
  // 2. 发言者本人始终可以看到自己的发言
  if (dialogue.speakerId === npc.id) {
    return { visible: true, reason: '发言者本人' };
  }
  
  // 3. 学生发言：根据隐私字段判断
  if (dialogue.speakerId === 'student') {
    // 默认公开 → 所有在场 NPC 可见
    if (!dialogue.privacy || dialogue.privacy === 'public') {
      return { visible: true, reason: '公开讨论' };
    }
    
    // 仅学生可见 → NPC 不可见
    if (dialogue.privacy === 'private') {
      return { visible: false, reason: '学生私密对话' };
    }
    
    // 耳语 → 只有目标 NPC 可见
    if (dialogue.privacy === 'whisper') {
      if (dialogue.targetId === npc.id) {
        return { visible: true, reason: `悄悄话目标：${dialogue.targetName || dialogue.targetId}` };
      }
      return { visible: false, reason: '不是悄悄话目标' };
    }
  }
  
  // 4. NPC 之间的对话：根据视野规则判断
  const npcRole = npc.role;
  const visionRules = VISION_RULES_BY_ROLE[npcRole as keyof typeof VISION_RULES_BY_ROLE] || {
    canSeePublicDialogues: true,
    canSeeOtherNPCDialogues: true,
    canSeePrivateDialogues: false,
    hasPrivateDialogues: false,
  };
  
  // 检查对话的私密标记
  const isPrivate = (dialogue as any).isPrivate === true;
  
  if (isPrivate || dialogue.privacy === 'whisper') {
    // 私密对话只对参与者和学生可见
    const participants = [dialogue.speakerId, 'student'];
    if (dialogue.targetId) {
      participants.push(dialogue.targetId);
    }
    const visible = participants.includes(npc.id);
    return { 
      visible, 
      reason: visible ? '私密对话参与者' : '不是私密对话参与者' 
    };
  }
  
  // 公开对话按视野规则判断
  if (!visionRules.canSeeOtherNPCDialogues) {
    // 如果 NPC 不能看到其他 NPC 的对话，只有发言者和学生可见
    const visible = dialogue.speakerId === npc.id || dialogue.speakerId === 'student';
    return { 
      visible, 
      reason: visible ? '对话参与者' : '视野限制' 
    };
  }
  
  return { visible: true, reason: '公开讨论' };
}

/**
 * 简化版：判断 NPC 是否能看到对话（仅返回布尔值）
 */
export function canNPCSeeDialogueSimple(
  dialogue: DialogueMessage,
  npcId: string
): boolean {
  // 发言者本人始终可见
  if (dialogue.speakerId === npcId) {
    return true;
  }
  
  // 非学生发言，且没有隐私标记 → 可见
  if (dialogue.speakerId !== 'student' && !dialogue.privacy) {
    return true;
  }
  
  // 学生发言
  if (dialogue.speakerId === 'student') {
    // 公开 → 可见
    if (!dialogue.privacy || dialogue.privacy === 'public') {
      return true;
    }
    // 私密 → 不可见
    if (dialogue.privacy === 'private') {
      return false;
    }
    // 耳语 → 只有目标可见
    if (dialogue.privacy === 'whisper' && dialogue.targetId === npcId) {
      return true;
    }
  }
  
  return false;
}

/**
 * 获取 NPC 可见的对话历史
 */
export function getVisibleDialoguesForNPC(
  npc: TrainingCharacter,
  scenario: TrainingScenario,
  allDialogues: DialogueMessage[]
): DialogueMessage[] {
  // 获取视野规则
  const visionRules = VISION_RULES_BY_ROLE[npc.role as keyof typeof VISION_RULES_BY_ROLE] || {
    canSeePublicDialogues: true,
    canSeeOtherNPCDialogues: true,
    canSeePrivateDialogues: false,
    hasPrivateDialogues: false,
  };
  
  // 过滤对话
  const visibleDialogues: DialogueMessage[] = [];
  
  for (const dialogue of allDialogues) {
    const { visible, reason } = canNPCSeeDialogue(dialogue, npc, scenario);
    
    if (visible) {
      // 如果是学生的私密对话但 NPC 是目标，添加私密标记提示
      if (dialogue.speakerId === 'student' && dialogue.privacy === 'whisper' && dialogue.targetId === npc.id) {
        visibleDialogues.push({
          ...dialogue,
          content: `[悄悄话] ${dialogue.content}`,
        });
      } else {
        visibleDialogues.push(dialogue);
      }
    }
  }
  
  return visibleDialogues;
}

// ============================================
// 对话历史构建（带视野隔离）
// ============================================

/**
 * 为特定 NPC 构建隔离后的对话历史
 */
export function buildNPCDialogueHistory(
  npc: TrainingCharacter,
  scenario: TrainingScenario,
  allDialogues: DialogueMessage[],
  maxMessages: number = 10
): string {
  // 获取该 NPC 可见的对话
  const visibleDialogues = getVisibleDialoguesForNPC(npc, scenario, allDialogues);
  
  // 只保留最近的消息
  const recentDialogues = visibleDialogues.slice(-maxMessages);
  
  // 格式化对话历史
  const formatted = recentDialogues.map(d => {
    // 如果是悄悄话，添加私密标记
    if (d.speakerId === 'student' && d.privacy === 'whisper') {
      return `学生: [悄悄话] ${d.content}`;
    }
    
    // ⭐ 学生消息统一标注为"学生"，而非使用角色名
    // 避免角色名（如"销售员"）与 NPC 混淆，导致 LLM 替学生发言
    return `${d.speakerId === 'student' ? '学生' : d.speakerName}: ${d.content}`;
  });
  
  return formatted.join('\n');
}

/**
 * 为 NPC 生成"不知道"的提示
 */
export function getVisionBlindSpotHint(npc: TrainingCharacter): string {
  const visionRules = VISION_RULES_BY_ROLE[npc.role as keyof typeof VISION_RULES_BY_ROLE];
  
  if (!visionRules.canSeeOtherNPCDialogues) {
    return `注意：你不知道 ${npc.name} 与其他角色（如导师、专家）私下交流的内容。`;
  }
  
  return '';
}

// ============================================
// 对话隐私标记
// ============================================

/**
 * 标记对话的隐私级别
 */
export function markDialoguePrivacy(
  dialogue: DialogueMessage,
  privacy: 'public' | 'private' | 'with_specific',
  specificTargets?: string[]
): DialogueMessage {
  const marked = { ...dialogue } as any;
  
  switch (privacy) {
    case 'public':
      marked.isPrivate = false;
      marked.privacy = 'public';
      break;
      
    case 'private':
      marked.isPrivate = true;
      marked.privacy = 'private';
      marked.visibleTo = [dialogue.speakerId, 'student'];
      break;
      
    case 'with_specific':
      // 与特定角色私聊
      marked.isPrivate = true;
      marked.privacy = 'whisper';
      marked.visibleTo = specificTargets || [dialogue.speakerId];
      marked.targetId = specificTargets?.[0];
      break;
  }
  
  return marked;
}

// ============================================
// 视野范围计算（用于位置）
// ============================================

/**
 * 计算两点之间的距离
 */
function calculateDistance(
  pos1: { x: number; y: number },
  pos2: { x: number; y: number }
): number {
  const dx = pos1.x - pos2.x;
  const dy = pos1.y - pos2.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * 判断 NPC 是否在听力范围内
 */
export function isWithinHearingRange(
  speakerPosition: { x: number; y: number },
  listenerPosition: { x: number; y: number },
  hearingRadius: number = 50
): boolean {
  return calculateDistance(speakerPosition, listenerPosition) <= hearingRadius;
}

/**
 * 获取某位置的 NPC 列表
 */
export function getNPCsInRange(
  position: { x: number; y: number },
  characters: TrainingCharacter[],
  radius: number = 50
): TrainingCharacter[] {
  return characters.filter(char => {
    if (!char.position) return false;
    return isWithinHearingRange(position, char.position, radius);
  });
}
