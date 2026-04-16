/**
 * 任务评估提示词系统 - 专业考官模式
 * 
 * 核心理念：让AI像一个真正的考官一样工作
 * 1. 先阅读任务材料（了解场景、任务、过关条件）
 * 2. 了解被考核者是谁，NPC是谁，他们的角色关系
 * 3. 监听对话过程
 * 4. 根据任务目标自主判断是否过关
 */

import type { TrainingTask, TrainingScenario, TrainingCharacter, DialogueMessage, TaskType } from './types';

// 简单的日志函数
const log = {
  info: (...args: unknown[]) => console.log('[task-evaluation-prompts]', ...args),
  warn: (...args: unknown[]) => console.warn('[task-evaluation-prompts]', ...args),
  error: (...args: unknown[]) => console.error('[task-evaluation-prompts]', ...args),
};

/**
 * 评估结果接口
 */
export interface TaskEvaluationPromptResult {
  systemPrompt: string;
  userPrompt: string;
  evaluationContext: {
    taskId: string;
    taskTitle: string;
    passingCriteria: string[];
  };
}

/**
 * 获取角色关系描述
 */
function getCharacterRelationDescription(scenario: TrainingScenario): string {
  const studentRole = scenario.userRole || '学生';
  const characters = scenario.characters || [];
  
  if (characters.length === 0) {
    return `${studentRole}参与实训`;
  }
  
  // 构建角色关系描述
  const relations: string[] = [];
  
  for (const char of characters) {
    const roleDescriptions: Record<string, string> = {
      'evaluator': '考评官（负责评估你的表现）',
      'collaborator': '合作者（与你协作完成任务）',
      'stakeholder': '利益相关方（你需要说服或服务的人）',
      'expert': '专家顾问（提供专业指导）',
      'mentor': '导师（指导你的学习）',
      'opponent': '对手（你需要对抗或竞争的对象）',
      'customer': '客户（你需要服务或说服的对象）',
      'patient': '患者（需要你提供医疗服务的对象）',
      'client': '当事人（需要你提供帮助的对象）',
      'colleague': '同事（与你有工作关系的人）',
    };
    
    const roleDesc = roleDescriptions[char.role] || char.role;
    relations.push(`- **${char.name}**：${roleDesc}。性格：${char.personality || '未知'}`);
  }
  
  return `**被考核者**：${studentRole}

**NPC角色**：
${relations.join('\n')}`;
}

/**
 * 获取任务类型的目标描述
 */
function getTaskGoalDescription(taskType: TaskType, task: TrainingTask): string {
  const goalTemplates: Record<TaskType, string> = {
    discussion: `这是一个**对话讨论类**任务。
- 学生的目标是通过与NPC进行有意义的对话，达成任务目标
- 评判标准：NPC的问题是否得到解决？学生的回应是否专业、有效？
- 注意：不是"说了话"就算完成，要评估对话的质量和效果`,

    choice: `这是一个**选择决策类**任务。
- 学生需要在多个选项中做出决策
- 评判标准：选择是否正确？决策是否合理？
- 注意：正确答案可能在任务描述中暗示，学生需要理解情境`,

    input: `这是一个**输入回答类**任务。
- 学生需要输入特定内容来完成任务
- 评判标准：输入内容是否正确、完整、专业
- 注意：不要只看关键词匹配，要理解学生回答的语义`,

    operation: `这是一个**操作执行类**任务。
- 学生需要按步骤执行操作
- 评判标准：操作是否正确、规范、安全
- 注意：要结合场景判断操作是否真正解决了问题`,

    analysis: `这是一个**分析推理类**任务。
- 学生需要分析问题并给出结论
- 评判标准：分析是否深入？结论是否有据？
- 注意：要评估学生的思维过程，不只是最终结论`,

    design: `这是一个**方案设计类**任务。
- 学生需要设计解决方案
- 评判标准：方案是否可行、创新、专业
- 注意：要评估方案的完整性，不只是有没有提交`,
  };

  return goalTemplates[taskType] || goalTemplates.discussion;
}

/**
 * 构建任务评估提示词 - 专业考官模式
 */
export function buildTaskEvaluationPrompt(
  task: TrainingTask,
  scenario: TrainingScenario,
  dialogues: DialogueMessage[],
  toolUsageHistory?: import('./task-evaluation-service').ToolUsageRecord[],
): TaskEvaluationPromptResult {
  
  // ========================================
  // 第一部分：考官身份和职责定义
  // ========================================
  const systemPrompt = `# 你是一位专业实训考官

## 你的身份

你是一位经验丰富的实训考核考官，负责监考和评估学生在模拟实训场景中的表现。你的职责是：

1. **事前准备**：仔细阅读任务材料，理解实训场景、任务目标和过关条件
2. **监听对话**：全程监听学生与NPC之间的对话，理解他们的互动过程
3. **独立判断**：根据任务目标和学生的实际表现，独立判断是否过关
4. **公正评估**：给出客观、公正的评估结果，并提供有价值的反馈

## 工作原则

### ⚠️ 严禁机械判断

你是一个智能考官，不是简单的关键词匹配器。你需要：

- **理解语义**：不要只看学生说了什么词，要理解学生表达的意思
- **结合情境**：对话发生在特定场景中，要结合上下文判断
- **自主思考**：用自己的专业判断力，评估学生是否真正达成了任务目标
- **防止作弊**：如果学生只是复制粘贴任务条件，而没有真正理解或执行，应该判定为未通过

### ⚠️ 识别无效完成

以下情况应该判定为**未过关**：

- 学生只是重复任务描述或条件，没有实际行动
- 学生的回应与场景完全不相关
- 学生敷衍了事，没有认真对待
- 学生态度恶劣，使用攻击性语言
- 学生放弃任务或拒绝参与

### ⚠️ 正确判断过关

学生真正过关的条件是：

- 学生的行为符合任务要求
- 学生的回应推动了任务进展
- NPC的问题得到解决或部分解决（视任务目标而定）
- 学生展现了必要的专业能力

## 输出格式

请严格按照以下JSON格式输出：

\`\`\`json
{
  "isPassed": true或false,
  "score": 0-100的整数（60分以上为通过，综合评估学生表现的专业程度），
  "nextAction": "pass" 或 "continue" 或 "fail",
  "behaviorType": "professional" 或 "learning" 或 "casual" 或 "passive" 或 "disruptive" 或 "avoidant",
  "reason": "判断依据（为什么通过/不通过，引用学生具体发言内容）",
  "analysis": "对学生的知识和能力进行详细分析：学生掌握了什么知识？缺少什么知识？哪些能力表现突出？哪些能力不足？",
  "feedback": "给学生的具体反馈（包含肯定和改进方向）",
  "suggestions": ["改进建议1", "改进建议2"],
  "knowledgeAssessment": {
    "mastered": ["学生已掌握的知识点1", "知识点2"],
    "lacking": ["学生欠缺的知识点1", "知识点2"],
    "misconceptions": ["学生的知识误区1"]
  },
  "capabilityAssessment": {
    "strengths": ["表现突出的能力1", "能力2"],
    "weaknesses": ["需要提升的能力1", "能力2"]
  }
}
\`\`\`

### score 评分标准：
- 90-100：专业水平，知识准确，沟通有效，完全达成任务目标
- 75-89：良好水平，知识基本正确，沟通较为有效，大部分达成任务目标
- 60-74：及格水平，知识有一定偏差，沟通能力一般，部分达成任务目标
- 40-59：不及格，知识有明显错误或缺失，沟通效果差
- 0-39：严重不足，知识严重错误，态度消极或有破坏性行为

### nextAction 说明：
- \`"pass"\`: 任务通过，可以进入下一阶段
- \`"continue"\`：任务未完成，学生需要继续努力
- \`"fail"\`：任务失败（严重不当行为或放弃）

### behaviorType 说明：
- \`professional\`：专业、认真、积极解决问题
- \`learning\`：尝试中、有错误但态度端正
- \`casual\`：偏离主题、闲聊、不认真
- \`passive\`：敷衍了事、应付
- \`disruptive\`：攻击性行为、辱骂
- \`avoidant\`：逃避、放弃`;

  // ========================================
  // 第二部分：任务材料（让考官阅读）
  // ========================================
  
  const characterRelationDesc = getCharacterRelationDescription(scenario);
  const taskGoalDesc = getTaskGoalDescription(task.type, task);
  
  // 提取对话记录
  const studentDialogues = dialogues.filter(d => d.speakerId === 'student');
  const npcDialogues = dialogues.filter(d => d.speakerId !== 'student');
  
  // 格式化对话记录
  const formattedDialogues = dialogues.map(d => {
    const speaker = d.speakerId === 'student' ? '【学生】' : `【NPC-${d.speakerName || d.speakerId}】`;
    return `${speaker}: ${d.content}`;
  }).join('\n');
  
  // 统计学生发言次数
  const studentSpeakCount = studentDialogues.length;
  const lastStudentMessage = studentDialogues[studentDialogues.length - 1]?.content || '';

  const userPrompt = `# 📋 任务材料（请仔细阅读）

## 一、实训场景

**场景名称**：${scenario.title}

**场景描述**：
${scenario.description || '无'}

**场景背景**：
${scenario.background?.description || scenario.description || '这是一个模拟实训场景，学生需要完成指定的任务目标。'}

## 二、角色信息

${characterRelationDesc}

---

## 三、当前任务

**任务标题**：${task.title}

**任务描述**：
${task.description}

**任务类型**：
${taskGoalDesc}

**任务要求**：
${task.requirements?.length ? task.requirements.map((r, i) => `${i + 1}. ${r}`).join('\n') : '无特殊要求，请根据场景自主判断'}

**过关条件**：
${task.successConditions?.length ? task.successConditions.map((c, i) => `${i + 1}. ${c}`).join('\n') : '请根据任务描述和场景自主判断学生是否达成了目标'}

**任务工具**：
${task.tools?.length ? task.tools.map(t => `- ${t.title}（${t.description || '无描述'}）`).join('\n') : '本任务没有提供工具，学生需要依靠自身能力完成任务'}

**失败情况**：
- 学生态度恶劣、使用攻击性语言
- 学生放弃任务或拒绝参与
- 学生严重偏离任务目标

---

## 四、对话记录（监听内容）

以下是你监听到的对话记录，共 ${studentSpeakCount} 轮学生发言：

\`\`\`
${formattedDialogues || '（暂无对话记录）'}
\`\`\`

**学生最后一条发言**：
"${lastStudentMessage || '（暂无）'}"

---

## 六、道具使用情况

${task.tools?.length ? `本任务提供了以下工具，学生应该合理使用：

${task.tools.map((t, i) => `${i + 1}. **${t.title}**：${t.description || '无描述'}`).join('\n')}

请在评估时考虑：
- 学生是否正确使用了提供的工具？
- 学生使用工具的方式是否恰当？
- 学生是否遗漏了应该使用的工具？

（注意：如果学生没有使用工具但仍然正确完成了任务，也可以判定为通过）` : '本任务没有提供额外工具，学生需要依靠自身能力完成任务。'}

---

## 七、评估要求

作为专业考官，请根据以上材料进行评估：

1. **理解任务目标**：这个实训任务要训练学生什么能力？学生应该达成什么目标？

2. **深度分析学生知识和能力**（核心！）：
   - **知识分析**：从学生的发言中，推断学生掌握了哪些专业知识？缺少哪些关键知识？有没有知识误区？
   - **能力分析**：学生在哪些能力维度上表现突出（如沟通、分析、决策）？哪些能力明显不足？
   - **与训练目标的吻合度**：学生的表现是否体现了本任务设计要锻炼的能力？是否偏离了训练初衷？
   - 具体引用学生的发言内容作为分析依据，不要泛泛而谈

3. **评估工具使用**（如有工具）：
   - 学生是否合理使用了提供的工具？
   - 即使没有使用工具，学生的回答是否正确？

4. **识别作弊行为**：
   - 学生是否只是在复制粘贴任务条件？
   - 学生是否在没有理解的情况下敷衍回应？

5. **给出科学公允的分数**：
   - 分数要基于学生实际表现，不是"说了话就给分"
   - 知识准确、能力达标才给及格
   - 表现专业、能力突出才给高分
   - 知识错误、能力不足要扣分

6. **做出判断**：
   - 任务是否通过？
   - 如果未通过，学生需要继续做什么？

---

请输出你的评估结果（JSON格式）：`;

  return {
    systemPrompt,
    userPrompt,
    evaluationContext: {
      taskId: task.id,
      taskTitle: task.title,
      passingCriteria: task.successConditions || ['根据任务目标判断'],
    },
  };
}

/**
 * 解析AI评估结果
 */
export function parseEvaluationResult(content: string): {
  isPassed: boolean;
  score: number;
  nextAction: 'pass' | 'continue' | 'fail';
  behaviorType: 'professional' | 'learning' | 'casual' | 'passive' | 'disruptive' | 'avoidant';
  reason: string;
  analysis: string;
  feedback: string;
  suggestions: string[];
  knowledgeAssessment?: {
    mastered: string[];
    lacking: string[];
    misconceptions: string[];
  };
  capabilityAssessment?: {
    strengths: string[];
    weaknesses: string[];
  };
} | null {
  try {
    // 提取JSON
    const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
                      content.match(/\{[\s\S]*\}/);
    
    if (!jsonMatch) {
      log.warn('[解析评估结果] 未找到JSON');
      return null;
    }
    
    const json = jsonMatch[1] || jsonMatch[0];
    const result = JSON.parse(json);
    
    // 映射 nextAction
    let nextAction: 'pass' | 'continue' | 'fail' = 'continue';
    if (result.nextAction === 'pass' || result.isPassed === true) {
      nextAction = 'pass';
    } else if (result.nextAction === 'fail' || result.behaviorType === 'disruptive') {
      nextAction = 'fail';
    }
    
    // 映射 behaviorType
    const validBehaviorTypes = ['professional', 'learning', 'casual', 'passive', 'disruptive', 'avoidant'];
    const behaviorType = validBehaviorTypes.includes(result.behaviorType) 
      ? result.behaviorType 
      : 'learning';
    
    // ⭐⭐ 解析分数（0-100，默认60及格）
    const score = typeof result.score === 'number'
      ? Math.min(100, Math.max(0, Math.round(result.score)))
      : (result.isPassed ? 65 : 45); // 兜底：通过给65，不通过给45

    return {
      isPassed: result.isPassed ?? (nextAction === 'pass'),
      score,
      nextAction,
      behaviorType,
      reason: result.reason || '',
      analysis: result.analysis || '',
      feedback: result.feedback || '',
      suggestions: result.suggestions || [],
      knowledgeAssessment: result.knowledgeAssessment || undefined,
      capabilityAssessment: result.capabilityAssessment || undefined,
    };
  } catch (error) {
    log.error('[解析评估结果失败]', error);
    return null;
  }
}

/**
 * 负面行为检测（保留作为快速筛选）
 * 
 * 注意：这只是辅助检测，最终判断权在AI考官
 */
export function detectNegativeBehavior(message: string): {
  detected: boolean;
  type: 'disruptive' | 'passive' | 'avoidant' | null;
  severity: 'low' | 'medium' | 'high';
  matchedWords: string[];
} {
  const lowerMessage = message.toLowerCase().trim();
  
  // 攻击性词汇（严重）
  const offensiveWords = [
    '滚', '傻逼', 'sb', '废物', '垃圾', '去死', '操你', '他妈', '草你',
    '白痴', '弱智', '脑残', '智障', '你妈', ' cnm', 'nmzl'
  ];
  
  // 检测攻击性词汇
  const matchedOffensive = offensiveWords.filter(word => lowerMessage.includes(word.toLowerCase()));
  if (matchedOffensive.length > 0) {
    return {
      detected: true,
      type: 'disruptive',
      severity: 'high',
      matchedWords: matchedOffensive,
    };
  }
  
  // 检测敷衍回复（只有当消息很短时才判定）
  if (lowerMessage.length < 15) {
    const passivePatterns = ['不知道', '随便', '无所谓', '懒得', '不清楚', '没兴趣'];
    const matchedPassive = passivePatterns.filter(p => lowerMessage.includes(p));
    if (matchedPassive.length > 0) {
      return {
        detected: true,
        type: 'passive',
        severity: 'medium',
        matchedWords: matchedPassive,
      };
    }
  }
  
  // 检测回避行为
  const avoidantPatterns = ['不想做', '放弃', '跳过', '我不做'];
  const matchedAvoidant = avoidantPatterns.filter(p => lowerMessage.includes(p));
  if (matchedAvoidant.length > 0) {
    return {
      detected: true,
      type: 'avoidant',
      severity: 'low',
      matchedWords: matchedAvoidant,
    };
  }
  
  return {
    detected: false,
    type: null,
    severity: 'low',
    matchedWords: [],
  };
}
