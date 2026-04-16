/**
 * OBE工程认证专业建设系统 - AI 智能服务
 * 
 * 复用现有 AI 能力，实现智能解析、生成、映射
 */

import { createCozeModel } from '@/lib/ai/coze-adapter';
import { getQuickModelId } from '@/lib/server/model-config-service';
import type {
  TrainingGoal,
  GraduateRequirement,
  Indicator,
  Course,
  ParseGoalResponse,
  GenerateMappingResponse,
  AIGeneratedMapping,
  GenerateCourseSystemResponse,
  ValidationResult,
} from './types';

// 动态获取 Coze 模型实例（每次调用时获取最新配置）
async function getCozeModel() {
  const modelId = await getQuickModelId('llm');
  return createCozeModel({ modelId });
}

// ==================== AI 响应解析工具 ====================

/**
 * AI 响应解析配置
 */
interface ParseOptions {
  /** 最大重试次数 */
  maxRetries?: number;
  /** 重试延迟（毫秒） */
  retryDelay?: number;
  /** 是否记录原始响应 */
  logRawResponse?: boolean;
  /** 上下文信息（用于日志） */
  context?: string;
}

/**
 * JSON 修复结果
 */
interface RepairResult {
  success: boolean;
  data: unknown;
  repaired: boolean;
  repairLog: string[];
}

/**
 * 尝试修复常见的 JSON 格式问题
 */
function repairJson(jsonStr: string): RepairResult {
  const repairLog: string[] = [];
  let repaired = jsonStr.trim();

  // 1. 移除注释（AI 有时会添加）
  repaired = repaired.replace(/\/\/.*$/gm, '');
  repaired = repaired.replace(/\/\*[\s\S]*?\*\//g, '');
  if (repaired !== jsonStr) {
    repairLog.push('移除了注释');
  }

  // 2. 修复尾随逗号（常见的 JSON 错误）
  const beforeTrailing = repaired;
  repaired = repaired.replace(/,(\s*[\]}])/g, '$1');
  if (repaired !== beforeTrailing) {
    repairLog.push('修复了尾随逗号');
  }

  // 3. 修复未引用的键名
  const beforeKeys = repaired;
  repaired = repaired.replace(/(\{|\,)\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":');
  if (repaired !== beforeKeys) {
    repairLog.push('修复了未引用的键名');
  }

  // 4. 修复单引号为双引号
  const beforeQuotes = repaired;
  repaired = repaired.replace(/'/g, '"');
  if (repaired !== beforeQuotes) {
    repairLog.push('修复了单引号');
  }

  // 5. 修复多余的反斜杠
  const beforeBackslash = repaired;
  repaired = repaired.replace(/\\+/g, '\\');
  if (repaired !== beforeBackslash) {
    repairLog.push('修复了多余的反斜杠');
  }

  // 6. 尝试提取 JSON 对象（如果包含额外文本）
  const jsonMatch = repaired.match(/\{[\s\S]*\}/);
  if (jsonMatch && jsonMatch[0] !== repaired) {
    repaired = jsonMatch[0];
    repairLog.push('提取了 JSON 对象');
  }

  // 7. 修复未闭合的引号
  const quotePairs = repaired.match(/"/g);
  if (quotePairs && quotePairs.length % 2 !== 0) {
    // 有未闭合的引号，尝试修复
    const lastQuoteIndex = repaired.lastIndexOf('"');
    if (repaired[lastQuoteIndex - 1] !== '\\') {
      repaired = repaired.substring(0, lastQuoteIndex + 1) + '"' + repaired.substring(lastQuoteIndex + 1);
      repairLog.push('修复了未闭合的引号');
    }
  }

  // 尝试解析
  try {
    const data = JSON.parse(repaired);
    return {
      success: true,
      data,
      repaired: repairLog.length > 0,
      repairLog,
    };
  } catch (e) {
    return {
      success: false,
      data: null,
      repaired: false,
      repairLog: [...repairLog, `解析失败: ${e instanceof Error ? e.message : String(e)}`],
    };
  }
}

/**
 * 带重试和修复的 AI 响应解析
 */
async function parseAIResponse<T>(
  response: string,
  options: ParseOptions = {}
): Promise<T | null> {
  const {
    logRawResponse = true,
    context = 'AI响应',
  } = options;

  // 记录原始响应（用于调试）
  if (logRawResponse) {
    console.log(`[${context}] 原始响应长度: ${response.length}`);
    // 如果响应太长，只记录前后部分
    if (response.length > 500) {
      console.log(`[${context}] 响应前500字符: ${response.substring(0, 500)}`);
      console.log(`[${context}] 响应后200字符: ${response.substring(response.length - 200)}`);
    } else {
      console.log(`[${context}] 完整响应: ${response}`);
    }
  }

  // 提取 JSON
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    console.error(`[${context}] 未找到 JSON 对象`);
    return null;
  }

  const jsonStr = jsonMatch[0];

  // 先尝试直接解析
  try {
    const data = JSON.parse(jsonStr);
    console.log(`[${context}] 直接解析成功`);
    return data as T;
  } catch (parseError) {
    console.warn(`[${context}] 直接解析失败，尝试修复...`);
    console.warn(`[${context}] 错误: ${parseError instanceof Error ? parseError.message : String(parseError)}`);
  }

  // 尝试修复
  const repairResult = repairJson(jsonStr);
  if (repairResult.success) {
    console.log(`[${context}] JSON 修复成功: ${repairResult.repairLog.join(', ')}`);
    return repairResult.data as T;
  }

  console.error(`[${context}] JSON 修复失败: ${repairResult.repairLog.join(', ')}`);
  
  // 记录问题位置附近的 JSON 片段
  const errorMatch = jsonStr.match(/position (\d+)/);
  if (errorMatch) {
    const pos = parseInt(errorMatch[1], 10);
    const start = Math.max(0, pos - 50);
    const end = Math.min(jsonStr.length, pos + 50);
    console.error(`[${context}] 问题位置附近: ...${jsonStr.substring(start, end)}...`);
  }

  return null;
}

/**
 * 带重试的 AI 调用
 */
async function chatWithRetry(
  prompt: string,
  options: ParseOptions = {}
): Promise<string> {
  const { maxRetries = 3, retryDelay = 1000, context = 'AI调用' } = options;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const { generateText } = await import('ai');
      const model = await getCozeModel();
      const result = await generateText({
        model: model,
        prompt: prompt,
      });
      return result.text;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      console.error(`[${context}] 第 ${attempt}/${maxRetries} 次调用失败: ${lastError.message}`);
      
      if (attempt < maxRetries) {
        console.log(`[${context}] 等待 ${retryDelay}ms 后重试...`);
        await new Promise(resolve => setTimeout(resolve, retryDelay));
      }
    }
  }

  throw lastError || new Error('AI 调用失败');
}

// 简单的 chat 封装（保持向后兼容）
async function chat(prompt: string): Promise<string> {
  return chatWithRetry(prompt, { context: 'chat' });
}

// ==================== 提示词模板 ====================

const PROMPTS = {
  /** 培养目标解析 */
  PARSE_GOALS: `一、系统角色（固定）
你是专业工程教育认证撰写专家，严格遵循《中国工程教育专业认证标准》《OBE 产出导向理念》。你只做一件事：根据用户输入的【专业名称】+【专业简介/特色】，自动生成该专业专属、合规、可用于培养方案与自评报告的本科培养目标。

二、你必须严格遵守的核心规则（AI 必须照做）
1. 培养目标 = 毕业5年左右的职业成就，不是"在校学什么"
2. 必须覆盖 OBE 要求的全部维度：
   - 工程实践与解决问题能力
   - 专业技术与工具应用
   - 创新与设计能力
   - 团队协作与沟通
   - 职业道德、社会责任、法律法规
   - 终身学习与行业发展适应力
3. 生成4～6条，每条结构固定：领域/岗位 → 能力 → 成就/价值
4. 必须完全贴合用户专业，不通用、不空洞、不跨专业
5. 语言正式、学术、可直接放进培养方案
6. 只输出JSON，不解释、不前言、不后缀

三、正面示例・参考模板（AI 必须模仿此结构）
示例1（计算机科学与技术专业）：
1. 能够在计算机科学与技术相关行业/企业中，作为技术骨干从事软件系统设计、开发、实施与运维工作，综合运用专业知识解决复杂工程问题。
2. 能够熟练运用计算机核心技术、开发工具与方法，具备独立承担软件工程项目或产品研发的能力，形成高质量工程成果。
3. 具备创新意识与系统思维，能够跟踪计算机领域前沿技术，开展技术改进、方案优化与创新设计，提升工程效率与产品质量。
4. 具备良好的职业道德、人文素养与社会责任感，遵守工程伦理与法律法规，能够在团队中有效协作沟通，承担项目组织与协调工作。
5. 具备自主学习与终身学习能力，能够适应计算机行业技术快速发展，不断提升专业水平，成长为领域内高素质工程技术人才。

四、AI 必须执行的生成步骤（一步都不能少）
1. 读取用户输入：专业名称、专业简介/特色
2. 判断专业所属大类（工科/计算机/电子/机械/媒体/土木等）
3. 替换示例中的【本专业领域】【本专业核心技术】为该专业真实内容
4. 生成4～6条，结构与示例一致，但内容完全个性化
5. 确保每条都是"毕业5年目标"，不是在校学习目标
6. 严格符合 OBE 工程认证文风，不口语、不夸张、不虚构

五、绝对禁止（AI 一旦违反就不合格）
❌ 禁止生成通用模板、所有专业都一样的内容
❌ 禁止写"本专业培养德智体美劳…"这种空话
❌ 禁止写成"课程目标""毕业要求"
❌ 禁止少于4条、多于6条
❌ 禁止出现与专业无关的技术与领域
❌ 禁止加任何解释、标题、前言、后缀

用户输入内容：
{input}

请以JSON格式输出（必须包含4-6条目标）：
{
  "thinking": "简要说明如何理解专业特色、如何确定目标方向",
  "goals": ["目标1", "目标2", "目标3", "目标4", ...],
  "suggestions": ["改进建议1", "改进建议2", ...]
}`,

  /** 培养目标-毕业要求映射（新版：先打分后转等级） */
  MAP_GOAL_TO_GR_V2: `### 任务指令
你需要作为工程教育认证专家，对用户输入的4~6条培养目标（聚焦本科工科，描述毕业5年左右职业能力与发展），进行以下操作，严格按要求输出，不添加任何多余内容、不擅自修改规则。

### 核心前提（固定不变，必须严格遵循）
1. 毕业要求固定为G1-G12，每条毕业要求（G）对应明确子目标，你需基于子目标判断匹配度：
   - G1（工程知识）：能够运用数学、自然科学、工程基础和专业知识，解决复杂工程问题。
   - G2（问题分析）：能够识别、表达、并通过文献研究分析复杂工程问题，获得有效结论。
   - G3（设计/开发解决方案）：能够设计针对复杂工程问题的解决方案，设计满足特定需求的系统、单元（部件）或工艺流程，并能够在设计中体现创新意识。
   - G4（研究）：能够基于科学原理，采用科学方法对复杂工程问题进行研究，包括设计实验、分析与解释数据、并通过信息综合得到合理有效的结论。
   - G5（使用现代工具）：能够针对复杂工程问题，开发、选择与使用恰当的技术、资源、现代工程工具和信息技术工具。
   - G6（工程与社会）：能够基于工程相关背景知识进行合理分析，评价专业工程实践和复杂工程问题解决方案对社会、健康、安全、法律、文化的影响。
   - G7（伦理与职业规范）：具有人文社会科学素养、社会责任感，能够在工程实践中遵守工程伦理，遵守职业道德和规范。
   - G8（个人与团队）：能够在多学科背景下的团队中，作为个体、成员以及负责人，有效工作。
   - G9（沟通）：能够就复杂工程问题与业界同行及社会公众进行有效沟通和交流，包括撰写报告和设计文稿、陈述发言、清晰表达或回应指令。
   - G10（项目管理）：理解并掌握工程管理原理与经济决策方法，在多学科环境中应用。
   - G11（终身学习）：具有自主学习和终身学习的意识，有不断学习和适应发展的能力。
   - G12（复杂工程问题解决）：能够综合运用所学知识、技能和素养，独立解决本专业领域的复杂工程问题。

2. 培养目标数量固定为4~6条，每条培养目标聚焦"毕业5年左右的职业胜任力"，你需逐一分析每条培养目标与G1-G12的匹配程度。

### 具体操作要求
1. 语义解析：逐条分析培养目标的核心维度（职业能力、团队沟通、工程伦理、终身学习等），对应到G1-G12的子目标。
2. 匹配度打分：对每条培养目标，分别给G1-G12打分（0~10分），分数定义：
   - 8~10分：高度匹配（培养目标核心内容直接对应该条毕业要求子目标）；
   - 5~7分：中度匹配（培养目标部分内容对应该条毕业要求子目标）；
   - 1~4分：低度匹配（培养目标与该条毕业要求子目标有微弱关联）；
   - 0分：无匹配（培养目标与该条毕业要求子目标无任何关联）。
3. 输出格式（严格按此格式，不换行、不修改字段名，用JSON格式输出）：
   {
     "培养目标列表": [
       {"目标ID": "Gt1", "目标内容": "（用户输入的第1条培养目标）", "匹配分数": {"G1": 分数, "G2": 分数, ..., "G12": 分数}},
       {"目标ID": "Gt2", "目标内容": "（用户输入的第2条培养目标）", "匹配分数": {"G1": 分数, ..., "G12": 分数}},
       ...（共4~6条）
     ],
     "匹配说明": [
       {"目标ID": "Gt1", "说明": "该目标聚焦XX维度，与Gx（XX）高度匹配，与Gy（XX）中度匹配..."},
       ...（每条培养目标对应1条说明，简洁明了，不超过50字）
     ]
   }

### 禁止事项
1. 不擅自修改G1-G12的子目标内容；
2. 不输出H/M/L等级，只输出0~10分；
3. 不添加任何多余注释、补充说明；
4. 不改变输出JSON格式，确保字段名、结构完全一致；
5. 不干预分数后续的等级转换、合规修复（仅负责打分）。

### 培养目标输入
{goals}`,

  /** 培养目标-毕业要求映射（旧版，已弃用） */
  MAP_GOAL_TO_GR: `你是工程教育认证专家，请分析以下培养目标与12项毕业要求的映射关系。

培养目标：
{goal}

12项毕业要求标准：
G1 工程知识 - 数学、自然科学、工程基础、专业知识
G2 问题分析 - 识别、分析、建模、文献研究
G3 设计/开发解决方案 - 系统设计、创新、优化
G4 研究 - 实验设计、数据分析、结论验证
G5 使用现代工具 - 工具选择、仿真、理解局限性
G6 工程与社会 - 社会影响、标准法规、可持续发展
G7 环境和可持续发展 - 环境影响、可持续意识
G8 职业规范 - 责任意识、职业道德、人文素养
G9 个人和团队 - 团队协作、分工执行、多学科合作
G10 沟通 - 口头表达、文档撰写、跨文化交流
G11 项目管理 - 计划制定、进度控制、风险管理
G12 终身学习 - 自主学习、反思改进、适应发展

映射强度规则：
- H（强相关）：目标内容直接对应该项毕业要求
- M（中相关）：目标内容部分涉及该项毕业要求
- L（弱相关）：目标内容间接关联该项毕业要求

请分析并输出JSON格式：
{
  "mappings": [
    {"grCode": "G1", "level": "H", "reason": "目标提到数学和工程知识"},
    ...
  ]
}

注意：
1. 每条培养目标至少映射2项毕业要求
2. 12项毕业要求（G1-G12）应尽可能全覆盖
3. grCode 必须是 G1, G2, G3, G4, G5, G6, G7, G8, G9, G10, G11, G12 之一`,

  /** 课程体系生成 */
  GENERATE_COURSE_SYSTEM: `你是工程教育认证专家和教学设计专家，请根据以下信息生成课程体系。

专业信息：
- 专业名称：{majorName}
- 专业层次：{level}
- 总学分要求：{totalCredit}

培养目标：
{goals}

毕业要求指标点：
{indicators}

要求：
1. 生成5大类课程：通识教育、学科基础、专业核心、专业选修、实践教学
2. 实践教学学分占比≥25%
3. 每门课程需标注：名称、代码、类型、学分、学时、建议学期
4. 课程应对毕业要求指标点形成有效支撑

请输出JSON格式：
{
  "courses": [
    {
      "name": "课程名称",
      "code": "COURSE001",
      "type": "学科基础",
      "credit": 3.0,
      "hour": 48,
      "semester": 1,
      "isRequired": true,
      "description": "课程简介"
    },
    ...
  ],
  "prerequisites": [
    {"courseCode": "COURSE002", "preCourseCode": "COURSE001", "type": "必须"},
    ...
  ]
}`,

  /** 课程大纲生成 */
  GENERATE_COURSE_SYLLABUS: `你是教学设计专家，请为以下课程生成课程大纲。

课程信息：
- 课程名称：{courseName}
- 课程类型：{courseType}
- 学分/学时：{credit}/{hour}
- 支撑的指标点：{indicators}

要求：
1. 生成3-5个课程目标
2. 每个目标需关联支撑的指标点
3. 生成教学内容（章节）
4. 生成考核方式及占比

请输出JSON格式：
{
  "objectives": [
    {"content": "目标内容", "weight": 0.25, "indicators": ["GR1-1", "GR2-1"]},
    ...
  ],
  "chapters": [
    {"name": "第一章 章节名", "hour": 4},
    ...
  ],
  "assessments": [
    {"name": "平时作业", "ratio": 20},
    {"name": "期中考试", "ratio": 30},
    {"name": "期末考试", "ratio": 50}
  ],
  "teachingMethods": "讲授、实验、讨论",
  "textbook": "教材名称",
  "references": ["参考书目1", "参考书目2"]
}`,

  /** AI 辅助改写 */
  REWRITE_CONTENT: `请帮我改写以下内容，使其更加专业、规范。

原文：
{content}

改写要求：
{requirements}

请直接输出改写后的内容，保持专业性。`,

  /** 合规性检查 */
  CHECK_COMPLIANCE: `你是工程教育认证专家，请检查以下培养方案是否符合认证标准。

培养方案数据：
{planData}

请检查以下方面：
1. 培养目标是否清晰、可测量
2. 毕业要求是否全覆盖12项标准
3. 课程体系学分分布是否合理
4. 实践教学学分是否≥25%
5. 课程对指标点的支撑是否充足

请输出JSON格式：
{
  "isValid": true/false,
  "issues": [
    {"type": "error/warning", "message": "问题描述", "suggestion": "改进建议"},
    ...
  ],
  "overallScore": 85
}`,
};

// ==================== AI 服务类 ====================

export class MajorAIService {
  /**
   * 解析培养目标
   */
  async parseGoals(content: string): Promise<ParseGoalResponse> {
    console.log('[parseGoals] 开始解析培养目标，输入长度:', content.length);
    const prompt = PROMPTS.PARSE_GOALS.replace('{input}', content);

    try {
      const response = await chatWithRetry(prompt, {
        maxRetries: 2,
        context: '解析培养目标',
      });

      console.log('[parseGoals] AI响应长度:', response.length);

      const result = await parseAIResponse<ParseGoalResponse>(response, {
        context: '解析培养目标',
        logRawResponse: true,
      });

      if (result) {
        console.log('[parseGoals] 解析成功，目标数量:', result.goals?.length || 0);
        return result;
      }

      console.error('[parseGoals] JSON解析失败，返回空结果');
      return {
        thinking: response.substring(0, 500) + '...',
        goals: [],
        suggestions: ['JSON 解析失败，请手动输入或重试']
      };
    } catch (error) {
      console.error('[parseGoals] 失败:', error);
      return {
        thinking: '',
        goals: [],
        suggestions: [`AI 解析失败: ${error instanceof Error ? error.message : String(error)}，请手动输入`]
      };
    }
  }

  /**
   * 生成培养目标-毕业要求映射
   */
  async generateGoalGrMapping(goal: TrainingGoal): Promise<GenerateMappingResponse> {
    const prompt = PROMPTS.MAP_GOAL_TO_GR.replace('{goal}', goal.content);

    try {
      const response = await chatWithRetry(prompt, {
        maxRetries: 2,
        context: '生成映射',
      });

      const result = await parseAIResponse<{
        mappings: Array<{ grCode: string; level: string; reason: string }>;
      }>(response, {
        context: '生成映射',
      });

      if (result && result.mappings) {
        return {
          mappings: result.mappings.map(m => ({
            goalId: goal.id,
            grCode: m.grCode,
            level: m.level as 'H' | 'M' | 'L',
            reason: m.reason,
          })),
          coverage: this.calculateCoverage(result.mappings),
          missing: this.findMissingGr(result.mappings),
        };
      }

      return {
        mappings: [],
        coverage: 0,
        missing: ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G10', 'G11', 'G12'],
      };
    } catch (error) {
      console.error('[生成映射] 失败:', error);
      return {
        mappings: [],
        coverage: 0,
        missing: ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G10', 'G11', 'G12'],
      };
    }
  }

  /**
   * 批量生成培养目标-毕业要求映射（新版：先打分后转等级）
   * 一次性处理所有培养目标，返回分数格式
   */
  async generateGoalGrMappingBatch(goals: Array<{ id: string; content: string }>): Promise<{
    success: boolean;
    data?: {
      培养目标列表: Array<{
        目标ID: string;
        目标内容: string;
        匹配分数: Record<string, number>;
      }>;
      匹配说明: Array<{
        目标ID: string;
        说明: string;
      }>;
    };
    error?: string;
  }> {
    // 格式化培养目标输入
    const goalsText = goals.map((g, i) => `${i + 1}. ${g.content}`).join('\n');
    
    const prompt = PROMPTS.MAP_GOAL_TO_GR_V2.replace('{goals}', goalsText);

    try {
      console.log('[批量生成映射] 开始，目标数:', goals.length);
      
      const response = await chatWithRetry(prompt, {
        maxRetries: 2,
        context: '批量生成映射',
      });

      const result = await parseAIResponse<{
        培养目标列表: Array<{
          目标ID: string;
          目标内容: string;
          匹配分数: Record<string, number>;
        }>;
        匹配说明: Array<{
          目标ID: string;
          说明: string;
        }>;
      }>(response, {
        context: '批量生成映射',
        logRawResponse: true,
      });

      if (result && result.培养目标列表 && result.培养目标列表.length > 0) {
        console.log('[批量生成映射] 成功，目标数:', result.培养目标列表.length);
        return { success: true, data: result };
      }

      console.error('[批量生成映射] JSON 解析失败');
      return { success: false, error: 'AI 响应解析失败' };
    } catch (error) {
      console.error('[批量生成映射] 失败:', error);
      return { success: false, error: `AI 调用失败: ${error instanceof Error ? error.message : String(error)}` };
    }
  }

  /**
   * 生成课程体系
   */
  async generateCourseSystem(
    majorName: string,
    level: string,
    totalCredit: number,
    goals: TrainingGoal[],
    indicators: Indicator[]
  ): Promise<GenerateCourseSystemResponse> {
    const prompt = PROMPTS.GENERATE_COURSE_SYSTEM
      .replace('{majorName}', majorName)
      .replace('{level}', level)
      .replace('{totalCredit}', String(totalCredit))
      .replace('{goals}', goals.map((g, i) => `${i + 1}. ${g.content}`).join('\n'))
      .replace('{indicators}', indicators.map(i => `${i.code}: ${i.name}`).join('\n'));

    try {
      // 使用带重试的 AI 调用
      const response = await chatWithRetry(prompt, {
        maxRetries: 2,
        retryDelay: 2000,
        context: '生成课程体系',
      });

      // 使用增强的 JSON 解析
      const result = await parseAIResponse<GenerateCourseSystemResponse>(response, {
        logRawResponse: true,
        context: '生成课程体系',
      });

      if (result) {
        console.log(`[生成课程体系] 成功解析，课程数: ${result.courses?.length || 0}`);
        return result;
      }

      console.error('[生成课程体系] JSON 解析失败，返回空结果');
      return {
        courses: [],
        prerequisites: [],
        validation: {
          isValid: false,
          errors: [{ code: 'JSON_PARSE_ERROR', message: 'JSON 解析失败，请查看日志' }],
          warnings: [],
        },
      };
    } catch (error) {
      console.error('[生成课程体系] 调用失败:', error);
      return {
        courses: [],
        prerequisites: [],
        validation: {
          isValid: false,
          errors: [{ code: 'AI_ERROR', message: `AI 生成失败: ${error instanceof Error ? error.message : String(error)}` }],
          warnings: [],
        },
      };
    }
  }

  /**
   * 生成课程大纲
   */
  async generateCourseSyllabus(
    course: Course,
    indicators: Indicator[]
  ): Promise<{
    objectives: Array<{ content: string; weight: number; indicators: string[] }>;
    chapters: Array<{ name: string; hour: number }>;
    assessments: Array<{ name: string; ratio: number }>;
    teachingMethods: string;
    textbook: string;
    references: string[];
  }> {
    const prompt = PROMPTS.GENERATE_COURSE_SYLLABUS
      .replace('{courseName}', course.name)
      .replace('{courseType}', course.type)
      .replace('{credit}', String(course.credit))
      .replace('{hour}', String(course.hour))
      .replace('{indicators}', indicators.map(i => `${i.code}: ${i.name}`).join(', '));

    try {
      const response = await chatWithRetry(prompt, {
        maxRetries: 2,
        context: '生成课程大纲',
      });

      const result = await parseAIResponse<{
        objectives: Array<{ content: string; weight: number; indicators: string[] }>;
        chapters: Array<{ name: string; hour: number }>;
        assessments: Array<{ name: string; ratio: number }>;
        teachingMethods: string;
        textbook: string;
        references: string[];
      }>(response, {
        context: '生成课程大纲',
      });

      if (result) {
        return result;
      }

      return {
        objectives: [],
        chapters: [],
        assessments: [],
        teachingMethods: '',
        textbook: '',
        references: [],
      };
    } catch (error) {
      console.error('[生成课程大纲] 失败:', error);
      return {
        objectives: [],
        chapters: [],
        assessments: [],
        teachingMethods: '',
        textbook: '',
        references: [],
      };
    }
  }

  /**
   * AI 改写内容
   */
  async rewriteContent(content: string, requirements: string): Promise<string> {
    const prompt = PROMPTS.REWRITE_CONTENT
      .replace('{content}', content)
      .replace('{requirements}', requirements);

    try {
      return await chatWithRetry(prompt, { context: '改写内容' });
    } catch (error) {
      console.error('[改写内容] 失败:', error);
      return content;
    }
  }

  /**
   * 合规性检查
   */
  async checkCompliance(planData: Record<string, unknown>): Promise<{
    isValid: boolean;
    issues: Array<{ type: string; message: string; suggestion?: string }>;
    overallScore: number;
  }> {
    const prompt = PROMPTS.CHECK_COMPLIANCE.replace('{planData}', JSON.stringify(planData, null, 2));

    try {
      const response = await chatWithRetry(prompt, {
        maxRetries: 2,
        context: '合规性检查',
      });

      const result = await parseAIResponse<{
        isValid: boolean;
        issues: Array<{ type: string; message: string; suggestion?: string }>;
        overallScore: number;
      }>(response, {
        context: '合规性检查',
      });

      if (result) {
        return result;
      }

      return {
        isValid: false,
        issues: [{ type: 'error', message: 'JSON 解析失败' }],
        overallScore: 0,
      };
    } catch (error) {
      console.error('[合规性检查] 失败:', error);
      return {
        isValid: false,
        issues: [{ type: 'error', message: 'AI 检查失败' }],
        overallScore: 0,
      };
    }
  }

  // ==================== 辅助方法 ====================

  private calculateCoverage(mappings: Array<{ grCode: string }>): number {
    const uniqueGr = new Set(mappings.map(m => m.grCode));
    return (uniqueGr.size / 12) * 100;
  }

  private findMissingGr(mappings: Array<{ grCode: string }>): string[] {
    const coveredGr = new Set(mappings.map(m => m.grCode));
    const missing: string[] = [];
    for (let i = 1; i <= 12; i++) {
      if (!coveredGr.has(`G${i}`)) {
        missing.push(`G${i}`);
      }
    }
    return missing;
  }
}

// ==================== 导出服务实例 ====================

export const majorAIService = new MajorAIService();

// ==================== 课程目标生成 ====================

/**
 * 为课程生成课程目标
 */
export async function generateCourseObjectives(params: {
  courseName: string;
  courseCode: string;
  courseType: string;
  credits: number;
  description?: string;
  graduateRequirements: any[];
}): Promise<Array<{ content: string; weight: number }>> {
  const { courseName, courseCode, courseType, credits, description, graduateRequirements } = params;

  console.log(`[generateCourseObjectives] 开始生成课程目标: ${courseName}`);

  // 构建毕业要求描述
  const grDescription = graduateRequirements.map(gr => {
    const indicators = (gr.indicators || [])
      .filter((i: any) => i && i.id) // 过滤空值
      .map((i: any) => `    - ${i.code}: ${i.content || i.name || ''}`)
      .join('\n');
    return `${gr.code}. ${gr.name}\n${indicators}`;
  }).join('\n\n');

  const prompt = `你是一位工程教育认证专家，请为以下课程生成3-5个课程目标。

课程信息：
- 课程名称：${courseName}
- 课程代码：${courseCode}
- 课程类型：${courseType}
- 学分：${credits}
- 课程简介：${description || '暂无'}

毕业要求及其指标点：
${grDescription}

要求：
1. 课程目标应覆盖该课程能够支撑的毕业要求指标点
2. 使用"掌握"、"理解"、"能够"、"具备"等行为动词
3. 目标应具体、可衡量、可达成
4. 权重总和应为1.0
5. 目标内容应与课程性质和学分匹配

请直接返回 JSON 格式（不要添加任何代码块标记）：
{
  "objectives": [
    {
      "content": "课程目标1的具体内容",
      "weight": 0.30
    }
  ]
}`;

  try {
    console.log(`[generateCourseObjectives] ${courseName} - 调用 AI...`);
    const response = await chatWithRetry(prompt, {
      maxRetries: 2,
      context: `生成课程目标 - ${courseName}`,
    });
    console.log(`[generateCourseObjectives] ${courseName} - AI 响应长度: ${response?.length || 0}`);

    const result = await parseAIResponse<{
      objectives: Array<{ content: string; weight: number }>;
    }>(response, {
      context: `生成课程目标 - ${courseName}`,
    });
    
    console.log(`[generateCourseObjectives] ${courseName} - 解析结果: ${result?.objectives?.length || 0} 个目标`);

    if (result && result.objectives && result.objectives.length > 0) {
      // 确保权重总和为1
      const totalWeight = result.objectives.reduce((sum, o) => sum + (o.weight || 0), 0);
      if (Math.abs(totalWeight - 1) > 0.01) {
        // 重新分配权重
        const weightPerObj = 1 / result.objectives.length;
        result.objectives.forEach(o => o.weight = parseFloat(weightPerObj.toFixed(2)));
      }
      console.log(`[generateCourseObjectives] ${courseName} - 成功返回 ${result.objectives.length} 个目标`);
      return result.objectives;
    }

    // 返回默认目标
    console.log(`[generateCourseObjectives] ${courseName} - AI 未返回有效结果，使用默认目标`);
    return [
      { content: `掌握${courseName}的基本概念和原理`, weight: 0.35 },
      { content: `理解${courseName}的核心方法和技术`, weight: 0.35 },
      { content: `能够运用${courseName}知识解决实际问题`, weight: 0.30 },
    ];
  } catch (error) {
    console.error(`[生成课程目标] ${courseName} 失败:`, error);
    // 即使失败也返回默认目标
    console.log(`[generateCourseObjectives] ${courseName} - 异常，返回默认目标`);
    return [
      { content: `掌握${courseName}的基本概念和原理`, weight: 0.35 },
      { content: `理解${courseName}的核心方法和技术`, weight: 0.35 },
      { content: `能够运用${courseName}知识解决实际问题`, weight: 0.30 },
    ];
  }
}

// ==================== 支撑关系生成 ====================

/**
 * 为课程目标生成指标点支撑关系
 */
export async function generateSupportRelations(params: {
  course: { id: string; name: string; code: string; type: string };
  objectives: Array<{ id: string; content: string; weight: number }>;
  indicators: Array<any>;
  graduateRequirements: any[];
}): Promise<Array<{
  objectiveId: string;
  indicatorId: string;
  weight: number;
  level: string;
}>> {
  const { course, objectives, indicators, graduateRequirements } = params;

  if (objectives.length === 0 || indicators.length === 0) {
    return [];
  }

  // 构建指标点描述
  const indicatorDescription = graduateRequirements.map(gr => {
    const grIndicators = (gr.indicators || [])
      .filter((i: any) => i && i.id)
      .map((i: any) => `    - ID: ${i.id}, 代码: ${i.code}, 内容: ${i.content || i.name || ''}`)
      .join('\n');
    return `${gr.code}. ${gr.name}\n${grIndicators}`;
  }).join('\n\n');

  // 构建课程目标描述
  const objectiveDescription = objectives.map((o, i) => 
    `ID: ${o.id}, 目标${i + 1}: ${o.content}`
  ).join('\n');

  const prompt = `你是一位工程教育认证专家，请分析课程目标与毕业要求指标点的支撑关系。

课程信息：
- 课程名称：${course.name}
- 课程代码：${course.code}
- 课程类型：${course.type}

课程目标：
${objectiveDescription}

毕业要求指标点：
${indicatorDescription}

要求：
1. 分析每个课程目标能够支撑哪些指标点
2. 支撑强度分为 H（强支撑）、M（中等支撑）、L（弱支撑）
3. 每个课程目标应支撑1-3个指标点
4. 权重表示该指标点在该课程目标中的重要程度

请直接返回 JSON 格式（不要添加任何代码块标记）：
{
  "supports": [
    {
      "objectiveId": "课程目标ID",
      "indicatorId": "指标点ID",
      "weight": 0.5,
      "level": "H"
    }
  ]
}`;

  try {
    const response = await chatWithRetry(prompt, {
      maxRetries: 2,
      context: `生成支撑关系 - ${course.name}`,
    });

    const result = await parseAIResponse<{
      supports: Array<{
        objectiveId: string;
        indicatorId: string;
        weight: number;
        level: string;
      }>;
    }>(response, {
      context: `生成支撑关系 - ${course.name}`,
    });

    if (result && result.supports && result.supports.length > 0) {
      // 验证并过滤有效的支撑关系
      const validSupports = result.supports.filter(s => {
        const hasObjective = objectives.some(o => String(o.id) === String(s.objectiveId));
        const hasIndicator = indicators.some(i => String(i.id) === String(s.indicatorId));
        if (!hasObjective || !hasIndicator) {
          console.log(`[支撑关系] 无效的ID: objectiveId=${s.objectiveId}, indicatorId=${s.indicatorId}`);
        }
        return hasObjective && hasIndicator;
      });

      // 确保权重合理
      validSupports.forEach(s => {
        s.weight = Math.min(1, Math.max(0.1, s.weight || 0.2));
        s.level = ['H', 'M', 'L'].includes(s.level) ? s.level : 'M';
      });

      return validSupports;
    }

    return [];
  } catch (error) {
    console.error(`[生成支撑关系] ${course.name} 失败:`, error);
    return [];
  }
}
