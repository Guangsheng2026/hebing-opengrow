/**
 * 实训场景道具后台续生成执行器
 *
 * 设计原则：
 * 1. 道具生成失败时，自动创建后台续生成任务
 * 2. 后台任务会在调度器中继续执行
 * 3. 生成完成后，更新场景数据
 * 4. 教师可以实时查看进度
 * 5. 完成后自动通知教师
 */

import type { GenerationJob, JobProgress, JobResult } from './generation-job-types';
import { GenerationErrorCode } from './generation-job-types';
import { createLogger } from '@/lib/logger';
import { getSupabaseClient } from '@/storage/database';
import { generatePropsWithOpenMAIC, type PropContentHTML } from '@/lib/training/prop-generator-openmaic';

const log = createLogger('TrainingScenarioPropResumeExecutor');

/**
 * 执行实训场景道具续生成任务
 */
export async function executeTrainingScenarioPropResumeJob(
  job: GenerationJob,
  context: {
    baseUrl: string;
    onProgress: (progress: JobProgress) => Promise<void>;
    signal?: AbortSignal;
  }
): Promise<JobResult> {
  const { input } = job;
  const { onProgress } = context;

  log.info(`[道具续生成任务] 开始`, { jobId: job.id, scenarioId: input.scenarioId });

  try {
    // 解析输入参数
    const scenarioId = input.scenarioId;
    const failedProps = input.failedProps || [];
    const scenarioContext = input.scenarioContext || {};

    if (!scenarioId || failedProps.length === 0) {
      throw new Error('无效的续生成参数');
    }

    await onProgress({
      step: 'generating_props',
      progress: 5,
      message: `准备续生成 ${failedProps.length} 个失败的道具...`,
    });

    // 检查取消信号
    if (context.signal?.aborted) {
      throw new Error('任务已取消');
    }

    // 使用 OpenMAIC 重新生成失败的道具
    const result = await generatePropsWithOpenMAIC(
      failedProps.map((p: any) => ({
        id: p.id,
        capability: p.type as any,
        title: p.title,
        description: p.description,
        language: p.language,
      })),
      {
        scenarioTitle: scenarioContext.scenarioTitle || '',
        scenarioDescription: scenarioContext.scenarioDescription || '',
        tasks: scenarioContext.tasks || [],
      },
      {
        timeout: 30000,
        maxRetries: 3,
        onProgress: async (current, total, propTitle) => {
          await onProgress({
            step: 'generating_props',
            progress: 5 + (current / total) * 90,
            message: `正在续生成: ${propTitle} (${current}/${total})`,
          });
        },
      }
    );

    if (context.signal?.aborted) {
      throw new Error('任务已取消');
    }

    // 检查结果
    if (result.failedProps.length > 0) {
      log.warn(`[道具续生成任务] 部分道具仍生成失败`, {
        failedProps: result.failedProps,
      });
    }

    // 更新场景数据
    await onProgress({
      step: 'persisting',
      progress: 95,
      message: '更新场景数据...',
    });

    const client = getSupabaseClient();

    // 获取当前场景
    const { data: scenario } = await client
      .from('training_scenarios')
      .select('config')
      .eq('id', scenarioId)
      .single();

    if (!scenario) {
      throw new Error('场景不存在');
    }

    const config = scenario.config || {};
    const currentProps = config.props || [];

    // 更新成功生成的道具
    const updatedProps = currentProps.map((prop: any) => {
      const successProp = result.props.find(p => p.id === prop.id);
      if (successProp) {
        return {
          ...prop,
          interactiveContent: successProp.content,
        };
      }
      return prop;
    });

    // 保存更新后的场景
    const { error: updateError } = await client
      .from('training_scenarios')
      .update({
        config: {
          ...config,
          props: updatedProps,
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', scenarioId);

    if (updateError) {
      throw new Error(`更新场景失败: ${updateError.message}`);
    }

    log.info(`[道具续生成任务] 完成`, {
      scenarioId,
      successCount: result.props.length,
      failedCount: result.failedProps.length,
    });

    await onProgress({
      step: 'completed',
      progress: 100,
      message: `道具续生成完成！成功 ${result.props.length} 个，失败 ${result.failedProps.length} 个`,
    });

    return {
      success: true,
      data: {
        scenarioId,
        successCount: result.props.length,
        failedCount: result.failedProps.length,
      },
    };

  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error(`[道具续生成任务] 失败`, { error: message });

    return {
      success: false,
      error: {
        code: GenerationErrorCode.INTERNAL_ERROR,
        message: `道具续生成失败: ${message}`,
        retryable: false,
      },
    };
  }
}
