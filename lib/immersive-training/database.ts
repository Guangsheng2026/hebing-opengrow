/**
 * 沉浸式实训数据库访问层
 * 
 * TODO: 后续完善数据库实现
 */

// 临时使用内存存储
const memoryStore = {
  scenes: new Map<string, any>(),
  sessions: new Map<string, any>(),
  accessCodes: new Map<string, any>(),
};

export interface ImmersiveScene {
  id: string;
  tenantId?: string;
  title: string;
  description: string;
  setting?: any;
  characters: any[];
  challenges: any[];
  props?: any;
  meta?: any;
  status: 'draft' | 'published' | 'archived';
  accessCode?: string;
  createdBy?: string;
  textbookId?: string;
  classId?: string;
  createdAt?: string;
  updatedAt?: string;
  publishedAt?: string;
}

export interface TrainingSession {
  id: string;
  sceneId: string;
  studentId: string;
  studentName: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  currentChallengeId?: string;
  completedChallengeIds: string[];
  dialogues: any[];
  characterStates: any[];
  sceneSnapshot?: any;
  createdAt: string;
  updatedAt?: string;
  completedAt?: string;
}

export interface EvaluationReport {
  id: string;
  sessionId: string;
  overallScore: number;
  dimensionScores: Record<string, number>;
  strengths: string[];
  improvements: string[];
  feedback: string;
  createdAt: string;
}

export class SceneDB {
  async create(scene: ImmersiveScene): Promise<ImmersiveScene> {
    memoryStore.scenes.set(scene.id, scene);
    return scene;
  }

  async getById(id: string): Promise<ImmersiveScene | null> {
    return memoryStore.scenes.get(id) || null;
  }

  async getByAccessCode(code: string): Promise<ImmersiveScene | null> {
    for (const scene of memoryStore.scenes.values()) {
      if (scene.accessCode === code) return scene;
    }
    return null;
  }

  async list(tenantId?: string): Promise<ImmersiveScene[]> {
    const scenes = Array.from(memoryStore.scenes.values());
    if (tenantId) {
      return scenes.filter(s => s.tenantId === tenantId);
    }
    return scenes;
  }

  async update(id: string, updates: Partial<ImmersiveScene>): Promise<ImmersiveScene | null> {
    const scene = memoryStore.scenes.get(id);
    if (!scene) return null;
    const updated = { ...scene, ...updates, updatedAt: new Date().toISOString() };
    memoryStore.scenes.set(id, updated);
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    return memoryStore.scenes.delete(id);
  }
}

export class SessionDB {
  async create(session: TrainingSession): Promise<TrainingSession> {
    memoryStore.sessions.set(session.id, session);
    return session;
  }

  async getById(id: string): Promise<TrainingSession | null> {
    return memoryStore.sessions.get(id) || null;
  }

  async update(id: string, updates: Partial<TrainingSession>): Promise<TrainingSession | null> {
    const session = memoryStore.sessions.get(id);
    if (!session) return null;
    const updated = { ...session, ...updates, updatedAt: new Date().toISOString() };
    memoryStore.sessions.set(id, updated);
    return updated;
  }

  async listBySceneId(sceneId: string): Promise<TrainingSession[]> {
    return Array.from(memoryStore.sessions.values()).filter(s => s.sceneId === sceneId);
  }

  async listByStudentId(studentId: string): Promise<TrainingSession[]> {
    return Array.from(memoryStore.sessions.values()).filter(s => s.studentId === studentId);
  }
}

export class AccessCodeDB {
  async create(code: string, sceneId: string, options?: any): Promise<any> {
    const record = { code, sceneId, ...options, createdAt: new Date().toISOString() };
    memoryStore.accessCodes.set(code, record);
    return record;
  }

  async getByCode(code: string): Promise<any | null> {
    return memoryStore.accessCodes.get(code) || null;
  }

  async validate(code: string): Promise<{ valid: boolean; sceneId?: string }> {
    const record = memoryStore.accessCodes.get(code);
    if (!record) return { valid: false };
    return { valid: true, sceneId: record.sceneId };
  }

  async delete(code: string): Promise<boolean> {
    return memoryStore.accessCodes.delete(code);
  }
}

export class EvaluationDB {
  async create(report: EvaluationReport): Promise<EvaluationReport> {
    // 临时存储，后续完善
    return report;
  }

  async getBySessionId(sessionId: string): Promise<EvaluationReport | null> {
    return null;
  }

  async getByStudentId(studentId: string): Promise<EvaluationReport[]> {
    return [];
  }
}

// 导出单例
export const sceneDB = new SceneDB();
export const sessionDB = new SessionDB();
export const accessCodeDB = new AccessCodeDB();
export const evaluationDB = new EvaluationDB();
