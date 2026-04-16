/**
 * 专业建设异步任务服务
 * 
 * 支持后台静默生成培养目标、映射矩阵、课程体系等
 */

import { getSupabaseClient } from '@/storage/database';
import { majorAIService } from './ai-service';
import { trainingGoalService, mappingService, graduateRequirementService } from './services';

// 任务类型
export type MajorJobType = 
  | 'generate_goals'       // 生成培养目标
  | 'generate_mappings'    // 生成映射矩阵
  | 'generate_courses';    // 生成课程体系

// 任务状态
export type MajorJobStatus = 'pending' | 'running' | 'completed' | 'failed';

// 任务定义
export interface MajorGenerationJob {
  id: string;
  majorId: string;
  tenantId: string;
  userId: string;
  jobType: MajorJobType;
  status: MajorJobStatus;
  inputData?: any;
  outputData?: any;
  progress: number;
  progressMessage?: string;
  errorMessage?: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
}

// 任务创建参数
export interface CreateJobParams {
  majorId: string;
  tenantId: string;
  userId: string;
  jobType: MajorJobType;
  inputData?: any;
}

/**
 * 专业建设任务服务
 */
export class MajorGenerationJobService {
  private supabase = getSupabaseClient();
  
  /**
   * 创建任务
   */
  async createJob(params: CreateJobParams): Promise<string> {
    const jobId = `job_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
    
    const { error } = await this.supabase
      .from('major_generation_jobs')
      .insert({
        id: jobId,
        major_id: params.majorId,
        tenant_id: params.tenantId,
        user_id: params.userId,
        job_type: params.jobType,
        input_data: params.inputData || {},
        status: 'pending',
        progress: 0,
      });
    
    if (error) {
      throw new Error(`创建任务失败: ${error.message}`);
    }
    
    // 异步执行任务（不等待）
    this.executeJob(jobId).catch(err => {
      console.error(`任务 ${jobId} 执行失败:`, err);
    });
    
    return jobId;
  }
  
  /**
   * 获取任务状态
   */
  async getJobStatus(jobId: string): Promise<MajorGenerationJob | null> {
    const { data, error } = await this.supabase
      .from('major_generation_jobs')
      .select('*')
      .eq('id', jobId)
      .single();
    
    if (error || !data) {
      return null;
    }
    
    return {
      id: data.id,
      majorId: String(data.major_id),
      tenantId: String(data.tenant_id),
      userId: data.user_id,
      jobType: data.job_type,
      status: data.status,
      inputData: data.input_data,
      outputData: data.output_data,
      progress: data.progress || 0,
      progressMessage: data.progress_message,
      errorMessage: data.error_message,
      createdAt: new Date(data.created_at),
      startedAt: data.started_at ? new Date(data.started_at) : undefined,
      completedAt: data.completed_at ? new Date(data.completed_at) : undefined,
    };
  }
  
  /**
   * 获取专业的任务列表
   */
  async listJobsByMajor(majorId: string, limit: number = 10): Promise<MajorGenerationJob[]> {
    const { data, error } = await this.supabase
      .from('major_generation_jobs')
      .select('*')
      .eq('major_id', majorId)
      .order('created_at', { ascending: false })
      .limit(limit);
    
    if (error || !data) {
      return [];
    }
    
    return data.map(row => ({
      id: row.id,
      majorId: String(row.major_id),
      tenantId: String(row.tenant_id),
      userId: row.user_id,
      jobType: row.job_type,
      status: row.status,
      inputData: row.input_data,
      outputData: row.output_data,
      progress: row.progress || 0,
      progressMessage: row.progress_message,
      errorMessage: row.error_message,
      createdAt: new Date(row.created_at),
      startedAt: row.started_at ? new Date(row.started_at) : undefined,
      completedAt: row.completed_at ? new Date(row.completed_at) : undefined,
    }));
  }
  
  /**
   * 执行任务
   */
  private async executeJob(jobId: string): Promise<void> {
    try {
      // 更新状态为运行中
      await this.updateJobStatus(jobId, 'running', 10, '任务开始执行');
      
      const job = await this.getJobStatus(jobId);
      if (!job) {
        throw new Error('任务不存在');
      }
      
      let result: any;
      
      // 根据任务类型执行不同的逻辑
      switch (job.jobType) {
        case 'generate_goals':
          result = await this.executeGenerateGoals(job);
          break;
        case 'generate_mappings':
          result = await this.executeGenerateMappings(job);
          break;
        case 'generate_courses':
          result = await this.executeGenerateCourses(job);
          break;
        default:
          throw new Error(`未知任务类型: ${job.jobType}`);
      }
      
      // 更新状态为完成
      await this.updateJobStatus(jobId, 'completed', 100, '任务完成', result);
      
    } catch (error) {
      console.error(`任务 ${jobId} 执行失败:`, error);
      await this.updateJobStatus(
        jobId, 
        'failed', 
        0, 
        undefined, 
        undefined, 
        error instanceof Error ? error.message : '任务执行失败'
      );
    }
  }
  
  /**
   * 执行生成培养目标
   */
  private async executeGenerateGoals(job: MajorGenerationJob): Promise<any> {
    const { content } = job.inputData;
    
    await this.updateJobStatus(job.id, 'running', 20, 'AI正在分析内容...');
    
    // 调用AI服务
    const aiResult = await majorAIService.parseGoals(content);
    
    await this.updateJobStatus(job.id, 'running', 60, `AI生成了${aiResult.goals.length}条培养目标`);
    
    // 批量创建
    if (aiResult.goals.length > 0) {
      const goals = await trainingGoalService.createBatch(
        job.majorId,
        job.tenantId,
        aiResult.goals
      );
      
      await this.updateJobStatus(job.id, 'running', 90, '保存到数据库...');
      
      return {
        thinking: aiResult.thinking,
        suggestions: aiResult.suggestions,
        goalsCount: goals.length,
        goals: goals,
      };
    }
    
    return {
      thinking: aiResult.thinking,
      suggestions: aiResult.suggestions,
      goalsCount: 0,
      goals: [],
    };
  }
  
  /**
   * 执行生成映射矩阵
   */
  private async executeGenerateMappings(job: MajorGenerationJob): Promise<any> {
    await this.updateJobStatus(job.id, 'running', 10, '获取培养目标...');
    
    const goals = await trainingGoalService.listByMajor(job.majorId);
    const grs = await graduateRequirementService.listAll();
    
    if (goals.length === 0) {
      throw new Error('请先添加培养目标');
    }
    
    const allMappings = [];
    const reasons = [];
    
    for (let i = 0; i < goals.length; i++) {
      const goal = goals[i];
      const progress = 20 + Math.floor((i / goals.length) * 70);
      
      await this.updateJobStatus(
        job.id, 
        'running', 
        progress, 
        `正在生成第 ${i + 1}/${goals.length} 个培养目标的映射...`
      );
      
      const result = await majorAIService.generateGoalGrMapping(goal);
      
      for (const mapping of result.mappings) {
        const gr = grs.find(g => g.code === mapping.grCode);
        if (gr) {
          const created = await mappingService.createGoalGrMapping(
            goal.id,
            String(gr.id),
            job.tenantId,
            mapping.level,
            mapping.reason
          );
          
          allMappings.push(created);
          reasons.push({
            goalId: goal.id,
            grCode: gr.code,
            grName: gr.name,
            goalContent: goal.content,
            level: mapping.level,
            reason: mapping.reason,
          });
        }
      }
    }
    
    await this.updateJobStatus(job.id, 'running', 95, '保存完成，生成报告...');
    
    return {
      mappingsCount: allMappings.length,
      coverageCount: new Set(reasons.map(r => r.grCode)).size,
      mappings: allMappings,
      reasons: reasons,
    };
  }
  
  /**
   * 执行生成课程体系
   */
  private async executeGenerateCourses(job: MajorGenerationJob): Promise<any> {
    // TODO: 实现课程体系生成
    throw new Error('课程体系生成功能尚未实现');
  }
  
  /**
   * 更新任务状态
   */
  private async updateJobStatus(
    jobId: string,
    status: MajorJobStatus,
    progress: number,
    message?: string,
    outputData?: any,
    errorMessage?: string
  ): Promise<void> {
    const updates: Record<string, any> = {
      status,
      progress,
    };
    
    if (message) {
      updates.progress_message = message;
    }
    
    if (outputData) {
      updates.output_data = outputData;
    }
    
    if (errorMessage) {
      updates.error_message = errorMessage;
    }
    
    if (status === 'running') {
      updates.started_at = new Date().toISOString();
    }
    
    if (status === 'completed' || status === 'failed') {
      updates.completed_at = new Date().toISOString();
    }
    
    const { error } = await this.supabase
      .from('major_generation_jobs')
      .update(updates)
      .eq('id', jobId);
    
    if (error) {
      console.error(`更新任务状态失败: ${error.message}`);
    }
  }
  
  /**
   * 清理旧任务（保留最近30天）
   */
  async cleanOldJobs(): Promise<void> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const { error } = await this.supabase
      .from('major_generation_jobs')
      .delete()
      .lt('created_at', thirtyDaysAgo.toISOString())
      .in('status', ['completed', 'failed']);
    
    if (error) {
      console.error(`清理旧任务失败: ${error.message}`);
    }
  }
}

// 导出单例
export const majorGenerationJobService = new MajorGenerationJobService();
