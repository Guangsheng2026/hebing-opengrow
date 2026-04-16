/**
 * 学生能力画像服务
 * 
 * 负责管理学生的10维能力画像，包括：
 * - 获取/创建能力画像
 * - 更新能力分数
 * - 记录历史
 * - 分析薄弱点和优势
 * - 生成成长曲线数据
 */

import { getSupabaseClient } from '@/storage/database';
import {
  CAPABILITY_DIMENSIONS,
  getTrainingFocusDimensions,
  calculateCapabilityLevel,
  getLevelDescription,
} from '@/lib/capability-model';
import type {
  CapabilityDimensionId,
  CapabilityLevel,
  CapabilityTrend,
  StudentCapabilityProfile,
  CapabilityProfileEntry,
  CapabilityHistoryEntry,
  CapabilityEvaluationReport,
} from '@/lib/capability-model/types';

// ============================================
// 类型定义
// ============================================

/**
 * 更新能力画像的输入数据
 */
export interface UpdateProfileInput {
  studentId: string;
  scenarioId: string;
  scenarioName: string;
  evaluationReport: CapabilityEvaluationReport;
}

/**
 * 能力画像服务
 */
export class CapabilityProfileService {
  private client = getSupabaseClient();

  /**
   * 获取学生能力画像
   * 如果不存在则创建新画像
   */
  async getProfile(studentId: string): Promise<StudentCapabilityProfile> {
    // 尝试获取现有画像
    const { data: existingProfile, error } = await this.client
      .from('student_capability_profiles')
      .select('*')
      .eq('student_id', studentId)
      .single();

    if (existingProfile) {
      return this.dbToProfile(existingProfile);
    }

    // 创建新画像
    return this.createProfile(studentId);
  }

  /**
   * 创建新的学生能力画像
   */
  async createProfile(studentId: string, major?: string, grade?: number): Promise<StudentCapabilityProfile> {
    const now = new Date().toISOString();
    const id = `profile_${studentId}_${Date.now()}`;

    // 初始化10维能力状态
    const capabilities: Record<CapabilityDimensionId, CapabilityProfileEntry> = {} as any;
    
    for (const dimensionId of Object.keys(CAPABILITY_DIMENSIONS) as CapabilityDimensionId[]) {
      capabilities[dimensionId] = {
        score: 0,
        level: 1,
        trend: 'stable',
        lastUpdated: now,
        assessmentCount: 0,
        averageScore: 0,
        highestScore: 0,
        lowestScore: 0,
      };
    }

    const profile: StudentCapabilityProfile = {
      id,
      studentId,
      major,
      grade,
      capabilities,
      weaknesses: [],
      strengths: [],
      history: [],
      createdAt: now,
      updatedAt: now,
    };

    // 保存到数据库
    const { error } = await this.client
      .from('student_capability_profiles')
      .insert({
        id,
        student_id: studentId,
        major,
        grade,
        capabilities: this.capabilitiesToDB(capabilities),
        weaknesses: [],
        strengths: [],
        history: [],
        created_at: now,
        updated_at: now,
      });

    if (error) {
      console.error('[CapabilityProfileService] 创建画像失败:', error);
      // 返回内存中的画像，即使保存失败
    }

    return profile;
  }

  /**
   * 更新能力画像
   * 根据评估报告更新学生的能力分数
   */
  async updateProfile(input: UpdateProfileInput): Promise<StudentCapabilityProfile> {
    const { studentId, scenarioId, scenarioName, evaluationReport } = input;

    // 获取当前画像
    const profile = await this.getProfile(studentId);
    const now = new Date().toISOString();

    // 更新各维度能力
    for (const detail of evaluationReport.capabilityDetails) {
      const dimensionId = detail.dimensionId as CapabilityDimensionId;
      const currentEntry = profile.capabilities[dimensionId];
      
      if (!currentEntry) continue;

      const newScore = detail.score;
      const newLevel = calculateCapabilityLevel(newScore);
      const assessmentCount = currentEntry.assessmentCount + 1;
      
      // 计算新的平均分
      const totalScore = currentEntry.averageScore * currentEntry.assessmentCount + newScore;
      const newAverageScore = Math.round(totalScore / assessmentCount);

      // 更新最高/最低分
      const newHighestScore = Math.max(currentEntry.highestScore, newScore);
      const newLowestScore = currentEntry.assessmentCount === 0 
        ? newScore 
        : Math.min(currentEntry.lowestScore, newScore);

      // 计算趋势
      const trend = this.calculateTrend(currentEntry.score, newScore);

      profile.capabilities[dimensionId] = {
        score: newScore,
        level: newLevel,
        trend,
        lastUpdated: now,
        assessmentCount,
        averageScore: newAverageScore,
        highestScore: newHighestScore,
        lowestScore: newLowestScore,
      };
    }

    // 添加历史记录
    const historyEntry: CapabilityHistoryEntry = {
      date: now,
      sourceType: 'training',
      sourceId: scenarioId,
      sourceName: scenarioName,
      capabilities: this.extractCapabilityScores(profile.capabilities),
      overallScore: evaluationReport.overallScore,
    };
    profile.history.push(historyEntry);

    // 分析薄弱点和优势
    const { weaknesses, strengths } = this.analyzeCapabilities(profile.capabilities);
    profile.weaknesses = weaknesses;
    profile.strengths = strengths;

    profile.updatedAt = now;

    // 保存到数据库
    await this.saveProfile(profile);

    return profile;
  }

  /**
   * 保存能力画像到数据库
   */
  private async saveProfile(profile: StudentCapabilityProfile): Promise<void> {
    const { error } = await this.client
      .from('student_capability_profiles')
      .update({
        capabilities: this.capabilitiesToDB(profile.capabilities),
        weaknesses: profile.weaknesses,
        strengths: profile.strengths,
        history: profile.history as any,
        updated_at: profile.updatedAt,
      })
      .eq('student_id', profile.studentId);

    if (error) {
      console.error('[CapabilityProfileService] 保存画像失败:', error);
      throw new Error('保存能力画像失败');
    }
  }

  /**
   * 分析能力维度，找出薄弱点和优势
   */
  private analyzeCapabilities(
    capabilities: Record<CapabilityDimensionId, CapabilityProfileEntry>
  ): { weaknesses: CapabilityDimensionId[]; strengths: CapabilityDimensionId[] } {
    const entries = Object.entries(capabilities) as [CapabilityDimensionId, CapabilityProfileEntry][];
    
    // 过滤掉没有评估记录的维度
    const assessedEntries = entries.filter(([_, entry]) => entry.assessmentCount > 0);
    
    if (assessedEntries.length === 0) {
      return { weaknesses: [], strengths: [] };
    }

    // 按分数排序
    const sorted = [...assessedEntries].sort((a, b) => a[1].averageScore - b[1].averageScore);

    // 取最低的20%作为薄弱点
    const weakThreshold = Math.ceil(sorted.length * 0.2);
    const weaknesses = sorted.slice(0, weakThreshold).map(([id]) => id);

    // 取最高的20%作为优势
    const strengthThreshold = Math.ceil(sorted.length * 0.2);
    const strengths = sorted.slice(-strengthThreshold).map(([id]) => id);

    return { weaknesses, strengths };
  }

  /**
   * 计算趋势
   */
  private calculateTrend(oldScore: number, newScore: number): CapabilityTrend {
    const diff = newScore - oldScore;
    if (diff > 5) return 'improving';
    if (diff < -5) return 'declining';
    return 'stable';
  }

  /**
   * 提取能力分数（用于历史记录）
   */
  private extractCapabilityScores(
    capabilities: Record<CapabilityDimensionId, CapabilityProfileEntry>
  ): Record<CapabilityDimensionId, number> {
    const scores: Record<string, number> = {};
    for (const [id, entry] of Object.entries(capabilities)) {
      scores[id] = entry.score;
    }
    return scores as Record<CapabilityDimensionId, number>;
  }

  /**
   * 将数据库格式转换为应用格式
   */
  private dbToProfile(dbRecord: any): StudentCapabilityProfile {
    return {
      id: dbRecord.id,
      studentId: dbRecord.student_id,
      major: dbRecord.major,
      grade: dbRecord.grade,
      capabilities: this.dbToCapabilities(dbRecord.capabilities),
      weaknesses: dbRecord.weaknesses || [],
      strengths: dbRecord.strengths || [],
      history: (dbRecord.history || []) as CapabilityHistoryEntry[],
      createdAt: dbRecord.created_at,
      updatedAt: dbRecord.updated_at,
    };
  }

  /**
   * 将数据库能力格式转换为应用格式
   */
  private dbToCapabilities(dbCapabilities: Record<string, any>): Record<CapabilityDimensionId, CapabilityProfileEntry> {
    const capabilities: Record<string, CapabilityProfileEntry> = {};
    
    for (const [id, entry] of Object.entries(dbCapabilities)) {
      capabilities[id] = {
        score: entry.score || 0,
        level: entry.level || 1,
        trend: entry.trend || 'stable',
        lastUpdated: entry.lastUpdated || new Date().toISOString(),
        assessmentCount: entry.assessmentCount || 0,
        averageScore: entry.averageScore || 0,
        highestScore: entry.highestScore || 0,
        lowestScore: entry.lowestScore || 0,
      };
    }

    // 确保所有维度都存在
    for (const dimensionId of Object.keys(CAPABILITY_DIMENSIONS) as CapabilityDimensionId[]) {
      if (!capabilities[dimensionId]) {
        capabilities[dimensionId] = {
          score: 0,
          level: 1,
          trend: 'stable',
          lastUpdated: new Date().toISOString(),
          assessmentCount: 0,
          averageScore: 0,
          highestScore: 0,
          lowestScore: 0,
        };
      }
    }

    return capabilities as Record<CapabilityDimensionId, CapabilityProfileEntry>;
  }

  /**
   * 将应用能力格式转换为数据库格式
   */
  private capabilitiesToDB(capabilities: Record<CapabilityDimensionId, CapabilityProfileEntry>): Record<string, any> {
    const dbCapabilities: Record<string, any> = {};
    
    for (const [id, entry] of Object.entries(capabilities)) {
      dbCapabilities[id] = {
        score: entry.score,
        level: entry.level,
        trend: entry.trend,
        lastUpdated: entry.lastUpdated,
        assessmentCount: entry.assessmentCount,
        averageScore: entry.averageScore,
        highestScore: entry.highestScore,
        lowestScore: entry.lowestScore,
      };
    }

    return dbCapabilities;
  }

  /**
   * 获取能力成长曲线数据
   */
  async getGrowthCurve(studentId: string): Promise<{
    dimensionId: CapabilityDimensionId;
    dimensionName: string;
    data: Array<{ date: string; score: number; sourceName: string }>;
  }[]> {
    const profile = await this.getProfile(studentId);
    const curves: any[] = [];

    for (const [dimensionId, dimension] of Object.entries(CAPABILITY_DIMENSIONS)) {
      const dimId = dimensionId as CapabilityDimensionId;
      
      // 从历史记录中提取该维度的数据
      const data = profile.history
        .filter(h => h.capabilities[dimId] !== undefined)
        .map(h => ({
          date: h.date,
          score: h.capabilities[dimId],
          sourceName: h.sourceName,
        }));

      curves.push({
        dimensionId: dimId,
        dimensionName: dimension.name,
        data,
      });
    }

    return curves;
  }

  /**
   * 获取能力雷达图数据
   */
  async getRadarData(studentId: string): Promise<{
    dimension: string;
    score: number;
    fullMark: number;
  }[]> {
    const profile = await this.getProfile(studentId);
    
    return Object.entries(CAPABILITY_DIMENSIONS).map(([id, dimension]) => ({
      dimension: dimension.name,
      score: profile.capabilities[id as CapabilityDimensionId]?.score || 0,
      fullMark: 100,
    }));
  }

  /**
   * 获取能力详细报告
   */
  async getDetailedReport(studentId: string): Promise<{
    profile: StudentCapabilityProfile;
    radarData: Array<{ dimension: string; score: number; fullMark: number }>;
    weaknesses: Array<{ id: CapabilityDimensionId; name: string; score: number; suggestions: string[] }>;
    strengths: Array<{ id: CapabilityDimensionId; name: string; score: number }>;
    recentHistory: CapabilityHistoryEntry[];
  }> {
    const profile = await this.getProfile(studentId);
    const radarData = await this.getRadarData(studentId);

    // 薄弱点详细分析
    const weaknesses = profile.weaknesses.map(id => {
      const dimension = CAPABILITY_DIMENSIONS[id];
      const entry = profile.capabilities[id];
      return {
        id,
        name: dimension.name,
        score: entry.score,
        suggestions: this.generateImprovementSuggestions(id, entry.score),
      };
    });

    // 优势
    const strengths = profile.strengths.map(id => {
      const dimension = CAPABILITY_DIMENSIONS[id];
      const entry = profile.capabilities[id];
      return {
        id,
        name: dimension.name,
        score: entry.score,
      };
    });

    // 最近的历史记录（最近10条）
    const recentHistory = profile.history.slice(-10).reverse();

    return {
      profile,
      radarData,
      weaknesses,
      strengths,
      recentHistory,
    };
  }

  /**
   * 生成改进建议
   */
  private generateImprovementSuggestions(dimensionId: CapabilityDimensionId, score: number): string[] {
    const dimension = CAPABILITY_DIMENSIONS[dimensionId];
    const suggestions: string[] = [];

    if (score < 40) {
      suggestions.push(`建议加强${dimension.name}的基础知识学习`);
      suggestions.push(`可以参加相关的基础培训课程`);
    } else if (score < 60) {
      suggestions.push(`建议多做${dimension.assessmentMethods.join('、')}练习`);
      suggestions.push(`可以尝试更多实际项目来提升`);
    } else if (score < 80) {
      suggestions.push(`继续保持，可以尝试更复杂的任务`);
      suggestions.push(`可以考虑指导他人来巩固知识`);
    } else {
      suggestions.push(`表现优秀，继续保持并挑战更高难度`);
    }

    // 根据具体维度添加特定建议
    if (dimensionId === 'practical_operation') {
      suggestions.push('多动手实践，熟悉工具操作');
    } else if (dimensionId === 'innovation_design') {
      suggestions.push('多思考不同的解决方案，培养创新思维');
    } else if (dimensionId === 'teamwork') {
      suggestions.push('积极参与团队讨论，承担更多责任');
    }

    return suggestions;
  }
}

// ============================================
// 导出便捷函数
// ============================================

let _instance: CapabilityProfileService | null = null;

/**
 * 获取能力画像服务实例
 */
export function getCapabilityProfileService(): CapabilityProfileService {
  if (!_instance) {
    _instance = new CapabilityProfileService();
  }
  return _instance;
}

/**
 * 获取学生能力画像
 */
export async function getStudentCapabilityProfile(studentId: string): Promise<StudentCapabilityProfile> {
  return getCapabilityProfileService().getProfile(studentId);
}

/**
 * 更新学生能力画像
 */
export async function updateStudentCapabilityProfile(input: UpdateProfileInput): Promise<StudentCapabilityProfile> {
  return getCapabilityProfileService().updateProfile(input);
}

/**
 * 获取能力成长曲线
 */
export async function getCapabilityGrowthCurve(studentId: string) {
  return getCapabilityProfileService().getGrowthCurve(studentId);
}

/**
 * 获取能力雷达图数据
 */
export async function getCapabilityRadarData(studentId: string) {
  return getCapabilityProfileService().getRadarData(studentId);
}

/**
 * 获取能力详细报告
 */
export async function getCapabilityDetailedReport(studentId: string) {
  return getCapabilityProfileService().getDetailedReport(studentId);
}
