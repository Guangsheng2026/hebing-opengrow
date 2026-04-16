/**
 * 学生能力模型
 * 
 * 基于工程教育认证标准的10维能力体系
 * 
 * @module lib/capability-model
 * 
 * ## 核心概念
 * 
 * 1. **能力维度**：10个能力维度，每个维度包含多个具体指标
 * 2. **能力等级**：1-5级，从入门到专家
 * 3. **能力画像**：学生的能力现状和历史记录
 * 4. **评估报告**：单次评估的详细结果
 * 
 * ## 使用示例
 * 
 * ```typescript
 * import { 
 *   CAPABILITY_DIMENSIONS, 
 *   getTrainingFocusDimensions,
 *   calculateCapabilityLevel,
 * } from '@/lib/capability-model';
 * 
 * // 获取实训重点评估维度
 * const focusDimensions = getTrainingFocusDimensions();
 * 
 * // 计算能力等级
 * const level = calculateCapabilityLevel(85); // 4 (精通)
 * ```
 */

// 类型导出
export * from './types';

// 常量导出（可在客户端和服务端使用）
export {
  CAPABILITY_DIMENSIONS,
  getCapabilityDimensions,
  getTrainingFocusDimensions,
  getCapabilityDimension,
  calculateCapabilityLevel,
  getLevelDescription,
  calculateOverallScore,
  getDefaultTrainingEvaluationConfig,
} from './dimensions';
