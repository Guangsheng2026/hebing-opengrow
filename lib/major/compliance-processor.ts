/**
 * 映射矩阵合规处理函数
 * 
 * 功能：将 AI 输出的分数（0-10）转换为 H/M/L 等级，并应用硬规则确保合规
 * 
 * 三条硬规则：
 * 1. 每条培养目标支撑数 ≥2（不足则补 M）
 * 2. G1-G12 必须全覆盖（未覆盖则补 L）
 * 3. 单条目标支撑数 ≤6（超过则降级/删除低分项）
 */

import type { 
  AIMappingOutput, 
  ComplianceResult, 
  ComplianceMatrixItem,
  MappingLevel 
} from './types';

/** 毕业要求列表（固定） */
const GR_LIST = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G10', 'G11', 'G12'];

/** 分数转等级 */
function scoreToLevel(score: number): MappingLevel | '' {
  if (score >= 8) return 'H';
  if (score >= 5) return 'M';
  if (score >= 1) return 'L';
  return '';
}

/** 等级转分数（用于排序比较） */
function levelToScore(level: MappingLevel | ''): number {
  switch (level) {
    case 'H': return 3;
    case 'M': return 2;
    case 'L': return 1;
    default: return 0;
  }
}

/**
 * 合规处理主函数
 * @param aiOutput AI 输出的分数 JSON
 * @param goalIds 培养目标数据库 ID 列表（按顺序对应 Gt1, Gt2, ...）
 * @returns 合规处理结果
 */
export function processCompliance(
  aiOutput: AIMappingOutput,
  goalIds: string[]
): ComplianceResult {
  const goalList = aiOutput.培养目标列表;
  const matchExplain = aiOutput.匹配说明;
  const goalCount = goalList.length;
  const repairLog: string[] = [];

  // 校验培养目标数量（4~6条）
  if (goalCount < 4 || goalCount > 6) {
    throw new Error(`培养目标数量必须为4~6条，当前为${goalCount}条`);
  }

  // 校验 ID 数量匹配
  if (goalIds.length !== goalCount) {
    throw new Error(`培养目标ID数量(${goalIds.length})与AI输出数量(${goalCount})不匹配`);
  }

  // 第一步：分数转等级，初始化矩阵
  const matrix: ComplianceMatrixItem[] = goalList.map((goal, idx) => {
    const scores = goal.匹配分数;
    const support: Record<string, MappingLevel | ''> = {};
    
    for (const gr of GR_LIST) {
      const score = scores[gr] ?? 0;
      support[gr] = scoreToLevel(score);
    }

    return {
      goalId: goalIds[idx],
      goalIndex: idx + 1,
      support,
      scores, // 保留原始分数用于后续修复
    } as ComplianceMatrixItem & { scores: Record<string, number> };
  });

  // 第二步：规则1 - 每条培养目标支撑数 ≥2
  for (let idx = 0; idx < matrix.length; idx++) {
    const item = matrix[idx] as ComplianceMatrixItem & { scores: Record<string, number> };
    const levels = Object.values(item.support);
    let supportCount = levels.filter(l => l !== '').length;

    if (supportCount < 2) {
      // 获取分数>0 且当前无等级的 GR，按分数降序
      const availableGRs = GR_LIST
        .filter(gr => item.scores[gr] > 0 && item.support[gr] === '')
        .sort((a, b) => item.scores[b] - item.scores[a]);

      const need = 2 - supportCount;
      for (let i = 0; i < need && i < availableGRs.length; i++) {
        item.support[availableGRs[i]] = 'M';
        repairLog.push(`规则1修复：目标${idx + 1}支撑数不足，补充 ${availableGRs[i]} 为 M`);
      }
    }
  }

  // 第三步：规则2 - G1-G12 必须全覆盖
  for (const gr of GR_LIST) {
    const isCovered = matrix.some(item => item.support[gr] !== '');
    
    if (!isCovered) {
      // 找到对该 GR 分数最高且支撑数最少的目标
      const candidates = matrix
        .map((item, idx) => ({
          idx,
          score: (item as any).scores[gr] ?? 0,
          supportCount: Object.values(item.support).filter(l => l !== '').length,
        }))
        .filter(c => c.score > 0)
        .sort((a, b) => {
          // 先按分数降序，再按支撑数升序
          if (b.score !== a.score) return b.score - a.score;
          return a.supportCount - b.supportCount;
        });

      if (candidates.length > 0) {
        const targetIdx = candidates[0].idx;
        matrix[targetIdx].support[gr] = 'L';
        repairLog.push(`规则2修复：${gr} 未被覆盖，在目标${targetIdx + 1}补充为 L`);
      }
    }
  }

  // 第四步：规则3 - 单条目标支撑数 ≤6
  for (let idx = 0; idx < matrix.length; idx++) {
    const item = matrix[idx] as ComplianceMatrixItem & { scores: Record<string, number> };
    const levels = Object.entries(item.support);
    let supportCount = levels.filter(([, l]) => l !== '').length;

    if (supportCount > 6) {
      // 收集所有有等级的 GR，按等级（L<M<H）和分数排序
      const grInfo = levels
        .filter(([, l]) => l !== '')
        .map(([gr, level]) => ({
          gr,
          level,
          score: item.scores[gr] ?? 0,
        }))
        .sort((a, b) => {
          // 先按等级排序（L 最先被处理），同等级按分数升序
          const levelOrder: Record<string, number> = { '': 0, 'L': 1, 'M': 2, 'H': 3 };
          if (levelOrder[a.level] !== levelOrder[b.level]) {
            return levelOrder[a.level] - levelOrder[b.level];
          }
          return a.score - b.score;
        });

      const exceed = supportCount - 6;
      for (let i = 0; i < exceed && i < grInfo.length; i++) {
        const { gr, level } = grInfo[i];
        // 降级：H→M, M→L, L→删除
        if (level === 'H') {
          item.support[gr] = 'M';
          repairLog.push(`规则3修复：目标${idx + 1}支撑数超限，${gr} 从 H 降为 M`);
        } else if (level === 'M') {
          item.support[gr] = 'L';
          repairLog.push(`规则3修复：目标${idx + 1}支撑数超限，${gr} 从 M 降为 L`);
        } else {
          item.support[gr] = '';
          repairLog.push(`规则3修复：目标${idx + 1}支撑数超限，删除 ${gr}`);
        }
      }
    }
  }

  // 生成最终说明
  const finalExplain = matchExplain.map(e => e.说明);
  
  // 添加合规总结
  for (let idx = 0; idx < matrix.length; idx++) {
    const item = matrix[idx];
    const supportCount = Object.values(item.support).filter(l => l !== '').length;
    finalExplain.push(`目标${idx + 1}：支撑 ${supportCount} 项毕业要求（合规）`);
  }

  // 计算覆盖率
  const coveredGRs = new Set<string>();
  for (const item of matrix) {
    for (const gr of GR_LIST) {
      if (item.support[gr] !== '') {
        coveredGRs.add(gr);
      }
    }
  }
  const coverage = (coveredGRs.size / 12) * 100;

  return {
    status: '合规',
    finalMatrix: matrix,
    matchExplain: finalExplain,
    repairLog,
  };
}

/**
 * 将合规矩阵转换为保存格式
 * @param result 合规处理结果
 * @param goals 培养目标列表（含内容和顺序）
 * @returns 保存到数据库的映射列表
 */
export function convertToSaveFormat(
  result: ComplianceResult,
  goals: Array<{ id: string; content: string; orderIndex: number }>
): Array<{
  goalId: string;
  goalIndex: number;
  goalContent: string;
  mappings: Array<{
    grCode: string;
    grId: number;
    level: MappingLevel;
    reason: string;
  }>;
}> {
  return result.finalMatrix.map(item => {
    const goal = goals.find(g => g.id === item.goalId);
    const mappings: Array<{
      grCode: string;
      grId: number;
      level: MappingLevel;
      reason: string;
    }> = [];

    for (const gr of GR_LIST) {
      const level = item.support[gr];
      if (level) {
        mappings.push({
          grCode: gr,
          grId: parseInt(gr.replace('G', ''), 10), // G1 → 1
          level,
          reason: result.matchExplain.find(e => e.includes(`目标${item.goalIndex}`)) || 'AI分析',
        });
      }
    }

    return {
      goalId: item.goalId,
      goalIndex: item.goalIndex,
      goalContent: goal?.content || '',
      mappings,
    };
  });
}

/**
 * 计算覆盖率统计
 */
export function calculateCoverage(matrix: ComplianceMatrixItem[]): {
  coverage: number;
  totalMappings: number;
  grCoverage: Record<string, number>;
} {
  let totalMappings = 0;
  const grCoverage: Record<string, number> = {};

  for (const gr of GR_LIST) {
    grCoverage[gr] = 0;
  }

  for (const item of matrix) {
    for (const gr of GR_LIST) {
      if (item.support[gr] !== '') {
        totalMappings++;
        grCoverage[gr]++;
      }
    }
  }

  const coveredCount = Object.values(grCoverage).filter(c => c > 0).length;
  const coverage = (coveredCount / 12) * 100;

  return { coverage, totalMappings, grCoverage };
}
