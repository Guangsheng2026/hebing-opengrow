/**
 * 实训场景后台续生成执行器
 *
 * ⚠️ 注意：由于工具生成已改为确定性模式（prop-generator-v2），
 * 这个 executor 现在主要用于处理历史遗留的生成中状态场景。
 * 新创建的场景不再需要续生成。
 *
 * 设计原则：
 * 1. 读取未完成生成的场景
 * 2. 使用确定性生成器补全工具内容
 * 3. 更新场景状态为 published
 */

import type { GenerationJob, JobProgress, JobResult } from './generation-job-types';
import { GenerationErrorCode } from './generation-job-types';
import { createLogger } from '@/lib/logger';
import { getSupabaseClient } from '@/storage/database';
// 使用确定性道具生成器
import { generatePropsCommands, type PropPlanningRequest } from '@/lib/training/prop-generator-v2';

const log = createLogger('TrainingScenarioResumeExecutor');

/**
 * 将 capability 类型映射到 prop 类型
 */
function mapCapabilityToPropType(capability: string): 'document' | 'code' | 'image' | 'whiteboard' | 'chart' | 'form' {
  const mapping: Record<string, 'document' | 'code' | 'image' | 'whiteboard' | 'chart' | 'form'> = {
    reference: 'document',
    manipulation: 'form',
    simulation: 'whiteboard',
    communication: 'document',
    analysis: 'chart',
  };
  return mapping[capability] || 'document';
}

/**
 * 执行实训场景续生成任务
 */
export async function executeTrainingScenarioResumeJob(
  job: GenerationJob,
  context: {
    baseUrl: string;
    onProgress: (progress: JobProgress) => Promise<void>;
    signal?: AbortSignal;
  }
): Promise<JobResult> {
  const { input } = job;
  const { onProgress } = context;

  log.info(`[续生成任务] 开始`, { jobId: job.id, scenarioId: input.scenarioId });

  try {
    // 解析输入参数
    const scenarioId = input.scenarioId;

    if (!scenarioId) {
      throw new Error('无效的续生成参数：缺少 scenarioId');
    }

    await onProgress({
      step: 'initializing',
      progress: 5,
      message: '正在读取场景数据...',
    });

    // 读取场景数据
    const client = getSupabaseClient();
    const { data: scenario, error: readError } = await client
      .from('training_scenarios')
      .select('config, status, title')
      .eq('id', scenarioId)
      .single();

    if (readError || !scenario) {
      throw new Error(`场景不存在: ${scenarioId}`);
    }

    const config = scenario.config as any;

    // 如果场景已经是 published 状态，直接返回成功
    if (scenario.status === 'published') {
      log.info(`[续生成任务] 场景已是发布状态，跳过`, { scenarioId });
      return {
        success: true,
        data: {
          scenarioId,
          skipped: true,
          reason: '场景已是发布状态',
        },
      };
    }

    const currentTools = config.tools || [];

    log.info(`[续生成任务] 读取场景成功`, {
      scenarioId,
      title: scenario.title,
      currentToolCount: currentTools.length,
      currentStatus: scenario.status,
    });

    await onProgress({
      step: 'generating_tools',
      progress: 20,
      message: `准备处理 ${currentTools.length} 个工具...`,
    });

    // 构建道具生成请求
    const propRequests: PropPlanningRequest[] = currentTools.map((tool: any, index: number) => ({
      prop: {
        type: mapCapabilityToPropType(tool.capability),
        title: tool.title,
        description: tool.description,
        content: tool.description,
      },
      context: {
        scenarioTitle: config.title || scenario.title || '',
        scenarioDescription: config.description || '',
        tasks: (config.tasks || []).map((t: any) => ({ title: t.title, description: t.description })),
      },
    }));

    // 确定性生成（不会失败）
    const generatedProps = generatePropsCommands(propRequests);

    await onProgress({
      step: 'generating_tools',
      progress: 60,
      message: `已生成 ${generatedProps.length} 个工具内容`,
    });

    // 更新工具内容
    const updatedTools = generatedProps.map((prop, index) => ({
      ...currentTools[index],
      id: currentTools[index].id || `tool-${index}`,
      content: prop.command ? {
        type: prop.command.component,
        data: prop.command.params,
      } : null,
    }));

    await onProgress({
      step: 'persisting',
      progress: 80,
      message: '更新场景数据...',
    });

    // 保存更新后的场景
    const { error: updateError } = await client
      .from('training_scenarios')
      .update({
        config: {
          ...config,
          tools: updatedTools,
        },
        status: 'published', // 标记为已发布
        updated_at: new Date().toISOString(),
      })
      .eq('id', scenarioId);

    if (updateError) {
      throw new Error(`更新场景失败: ${updateError.message}`);
    }

    log.info(`[续生成任务] 成功`, {
      scenarioId,
      updatedToolCount: updatedTools.length,
    });

    await onProgress({
      step: 'completed',
      progress: 100,
      message: '续生成完成！',
    });

    return {
      success: true,
      data: {
        scenarioId,
        updatedToolCount: updatedTools.length,
        generatedToolsCount: generatedProps.filter(p => p.command).length,
      },
    };

  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error(`[续生成任务] 失败`, { error: message });

    return {
      success: false,
      error: {
        code: GenerationErrorCode.INTERNAL_ERROR,
        message,
        retryable: true,
      },
    };
  }
}
