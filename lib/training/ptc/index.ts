/**
 * PTC-Agent 模块统一导出
 */

// 类型导出
export * from './ptc-types';

// 全域生成层
export { generatePTCScene } from './ptc-generator';

// 实训校验层
export { validatePTCScene } from './ptc-validator';

// 运行适配层
export { adaptPTCToRuntime } from './ptc-runtime-adapter';

// 旧类型适配器
export { adaptPTCToLegacy, adaptLegacyToPTCDemand } from './ptc-adapter';
