/**
 * 实训创建对话 API
 * POST /api/training/create-chat - AI 对话引导创建实训
 * 
 * 功能：
 * 1. AI 自动提示知识库中的专业信息
 * 2. 共同商定选择课程章节的教学目标
 * 3. 总结最终方案
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { getMajorDbPool } from '@/lib/major/services';
import { searchUserKnowledge } from '@/lib/knowledge/user-knowledge-service';
import { STANDARD_GRADUATE_REQUIREMENTS, STANDARD_INDICATORS } from '@/lib/major/constants';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatContext {
  courseId?: string;
  courseName?: string;
  majorId?: string;
  majorName?: string;
  selectedChapter?: { id: string; title: string };
  selectedObjectives?: string[];
  knowledgeContext?: string;
  finalizedPrompt?: string;
  conversationStage: 'greeting' | 'knowledge_prompt' | 'chapter_selection' | 'objective_selection' | 'summary' | 'ready';
}

// 系统提示词
const SYSTEM_PROMPT = `你是一位资深的实训教学设计专家，专门帮助教师设计沉浸式实训场景。

你的任务是引导教师一步步完成实训场景的设计：
1. 首先介绍课程信息，询问是否需要参考知识库中的 OBE 配置（培养目标、毕业要求）
2. 帮助教师选择合适的章节进行实训设计
3. 引导教师确定该章节的教学目标和实训场景
4. 最后总结并确认实训方案

**对话风格**：
- 亲切、专业、有条理
- 每次只问一个问题，不要一次问太多
- 主动提供建议，但尊重教师的选择
- 使用 Markdown 格式美化回复

**重要**：你的回复必须是 JSON 格式：
{
  "message": "你的回复内容",
  "stage": "当前阶段（greeting/knowledge_prompt/chapter_selection/objective_selection/summary/ready）",
  "suggestions": ["可选建议1", "可选建议2"], // 可选，提供快速选项
  "chapters": [...], // 如果是章节选择阶段，提供章节列表
  "objectives": [...], // 如果是目标选择阶段，提供目标列表
  "finalPrompt": "..." // 如果是 summary 阶段，提供最终生成的提示词
}`;

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { 
      messages, 
      context,
      action // 'chat' | 'get_chapters' | 'get_objectives' | 'finalize'
    } = body as { 
      messages: Message[]; 
      context: ChatContext;
      action?: string;
    };

    // 获取课程信息
    const pool = getMajorDbPool();
    let courseInfo: any = null;
    let chapters: any[] = [];
    let objectives: any[] = [];
    let obeInfo: string = '';

    if (context.courseId) {
      // 获取课程基本信息
      const courseResult = await pool.query(`
        SELECT c.*, m.name as major_name, m.id as major_id
        FROM courses c
        LEFT JOIN majors m ON c.major_id = m.id
        WHERE c.id = $1
      `, [context.courseId]);
      
      if (courseResult.rows.length > 0) {
        courseInfo = courseResult.rows[0];
      }

      // 获取章节列表
      const chaptersResult = await pool.query(`
        SELECT id, title, description, hours, order_index
        FROM course_chapters
        WHERE course_id = $1
        ORDER BY order_index
      `, [context.courseId]);
      chapters = chaptersResult.rows;

      // 获取课程目标
      const objectivesResult = await pool.query(`
        SELECT id, content, weight, order_index
        FROM course_objectives
        WHERE course_id = $1
        ORDER BY order_index
      `, [context.courseId]);
      objectives = objectivesResult.rows;

      // 获取知识库中的 OBE 配置
      if (context.majorId) {
        obeInfo = await getOBEInfo(pool, context.majorId, auth.userId);
      }
    }

    // 处理不同的 action
    if (action === 'get_chapters') {
      return NextResponse.json({
        success: true,
        data: {
          chapters: chapters.map(ch => ({
            id: ch.id,
            title: ch.title,
            description: ch.description,
            hours: ch.hours,
          })),
        },
      });
    }

    if (action === 'get_objectives') {
      return NextResponse.json({
        success: true,
        data: {
          objectives: objectives.map(obj => ({
            id: obj.id,
            content: obj.content,
            weight: obj.weight,
          })),
        },
      });
    }

    // 调用 AI 生成回复
    const aiResponse = await generateAIResponse(messages, {
      ...context,
      courseName: courseInfo?.name,
      majorName: courseInfo?.major_name,
      chapters,
      objectives,
      obeInfo,
    });

    return NextResponse.json({
      success: true,
      data: aiResponse,
    });

  } catch (error) {
    console.error('对话处理失败:', error);
    return NextResponse.json({ error: '对话处理失败' }, { status: 500 });
  }
}

/**
 * 获取 OBE 配置信息
 */
async function getOBEInfo(pool: any, majorId: string, userId?: string): Promise<string> {
  try {
    // 获取培养目标
    const goalsResult = await pool.query(`
      SELECT id, content, order_index
      FROM training_goals
      WHERE major_id = $1
      ORDER BY order_index
    `, [majorId]);

    // 使用固定常量获取毕业要求和指标点
    const requirementsText = STANDARD_GRADUATE_REQUIREMENTS.map(gr => {
      const indicators = STANDARD_INDICATORS.filter(ind => ind.grId === gr.id);
      const indicatorsText = indicators.map(ind => `  - ${ind.code}: ${ind.name}`).join('\n');
      return `${gr.code}. ${gr.name}\n${indicatorsText}`;
    }).join('\n\n');

    // 尝试从知识库获取更详细的信息
    let knowledgeInfo = '';
    if (userId) {
      try {
        const result = await searchUserKnowledge({
          userId,
          query: `专业培养目标 毕业要求 OBE配置`,
          topK: 5,
        });
        knowledgeInfo = result.chunks?.map((c) => c.content).join('\n') || '';
      } catch (e) {
        console.warn('知识库搜索失败:', e);
      }
    }

    let info = '## 📚 OBE 配置信息\n\n';
    
    if (goalsResult.rows.length > 0) {
      info += '### 培养目标\n';
      goalsResult.rows.forEach((g: any, i: number) => {
        info += `${i + 1}. ${g.content}\n`;
      });
      info += '\n';
    }

    // 使用固定常量展示毕业要求
    info += '### 毕业要求\n';
    STANDARD_GRADUATE_REQUIREMENTS.forEach(gr => {
      info += `- **${gr.code}** ${gr.name}\n`;
    });
    info += '\n';

    // 使用固定常量展示指标点
    info += '### 毕业要求指标点（部分）\n';
    STANDARD_INDICATORS.slice(0, 10).forEach(ind => {
      info += `- ${ind.grCode}-${ind.code}: ${ind.name}\n`;
    });
    if (STANDARD_INDICATORS.length > 10) {
      info += `*...共 ${STANDARD_INDICATORS.length} 个指标点*\n`;
    }

    if (knowledgeInfo) {
      info += '\n### 📖 知识库补充信息\n';
      info += knowledgeInfo.substring(0, 500);
      if (knowledgeInfo.length > 500) {
        info += '...';
      }
    }

    return info;
  } catch (error) {
    console.error('获取 OBE 信息失败:', error);
    return '';
  }
}

/**
 * 生成 AI 回复
 */
async function generateAIResponse(
  messages: Message[], 
  context: ChatContext & { 
    courseName?: string; 
    majorName?: string;
    chapters: any[];
    objectives: any[];
    obeInfo: string;
  }
): Promise<{
  message: string;
  stage: string;
  suggestions?: string[];
  chapters?: any[];
  objectives?: any[];
  finalPrompt?: string;
}> {
  // 根据对话阶段生成回复
  const userMessage = messages[messages.length - 1]?.content || '';
  const currentStage = context.conversationStage || 'greeting';
  
  // 构建上下文信息
  const contextInfo = `
**课程信息**：
- 课程名称：${context.courseName || '未知'}
- 所属专业：${context.majorName || '未知'}
- 章节数量：${context.chapters.length}
- 课程目标数量：${context.objectives.length}

${context.obeInfo}

**已选择**：
- 章节：${context.selectedChapter?.title || '未选择'}
- 教学目标：${context.selectedObjectives?.join('、') || '未选择'}
`;

  // 使用 LLM SDK 生成回复
  const { generateText } = await import('ai');
  const { createCozeModel } = await import('@/lib/ai/coze-adapter');
  const { getQuickModelId } = await import('@/lib/server/model-config-service');
  
  // 使用统一模型配置服务获取模型 ID
  const modelId = await getQuickModelId('llm');
  const model = createCozeModel({ modelId });
  
  const prompt = `${SYSTEM_PROMPT}

${contextInfo}

**当前阶段**：${currentStage}

**对话历史**：
${messages.map(m => `${m.role === 'user' ? '教师' : '助手'}：${m.content}`).join('\n')}

请根据当前阶段和对话历史，生成合适的回复。`;

  try {
    const { text } = await generateText({
      model,
      prompt,
    });

    // 尝试解析 JSON
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          message: parsed.message || text,
          stage: parsed.stage || currentStage,
          suggestions: parsed.suggestions,
          chapters: parsed.chapters || (currentStage === 'chapter_selection' ? context.chapters : undefined),
          objectives: parsed.objectives || (currentStage === 'objective_selection' ? context.objectives : undefined),
          finalPrompt: parsed.finalPrompt,
        };
      }
    } catch (e) {
      // JSON 解析失败，直接返回文本
    }

    return {
      message: text,
      stage: currentStage,
    };
  } catch (error) {
    console.error('AI 生成失败:', error);
    
    // 降级处理：根据阶段返回预设回复
    return generateFallbackResponse(currentStage, context);
  }
}

/**
 * 降级回复
 */
function generateFallbackResponse(
  stage: string, 
  context: ChatContext & { 
    courseName?: string; 
    majorName?: string;
    chapters: any[];
    objectives: any[];
  }
): { message: string; stage: string; suggestions?: string[] } {
  switch (stage) {
    case 'greeting':
      return {
        message: `您好！我是实训设计助手。\n\n我看到您正在为 **${context.courseName || '这门课程'}** 创建实训场景。\n\n这门课程属于 **${context.majorName || '专业'}**，共有 **${context.chapters.length} 个章节**。\n\n您是否需要参考知识库中的 OBE 配置（培养目标、毕业要求）来设计实训？`,
        stage: 'knowledge_prompt',
        suggestions: ['是，请帮我查看 OBE 配置', '不用，直接开始设计'],
      };
    
    case 'knowledge_prompt':
      return {
        message: `好的！这是课程的基本信息：\n\n**课程名称**：${context.courseName}\n\n请选择您要设计实训的章节：\n\n${context.chapters.map((ch, i) => `${i + 1}. ${ch.title}${ch.hours ? ` (${ch.hours}学时)` : ''}`).join('\n')}`,
        stage: 'chapter_selection',
        suggestions: context.chapters.slice(0, 3).map(ch => ch.title),
      };
    
    case 'chapter_selection':
      return {
        message: `好的！您选择了章节。\n\n请选择本次实训要达成的教学目标：\n\n${context.objectives.map((obj, i) => `${i + 1}. ${obj.content}`).join('\n')}`,
        stage: 'objective_selection',
        suggestions: context.objectives.slice(0, 3).map(obj => obj.content.substring(0, 30) + '...'),
      };
    
    case 'objective_selection':
      return {
        message: `很好！您已经完成了基本配置。\n\n接下来，请描述您想要的实训场景：\n- 学生扮演什么角色？\n- 实训的任务是什么？\n- 预期的学习成果是什么？`,
        stage: 'summary',
      };
    
    default:
      return {
        message: '请继续描述您的需求，我会帮您设计实训场景。',
        stage: stage,
      };
  }
}
