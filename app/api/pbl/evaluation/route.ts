/**
 * PBL Evaluation API
 *
 * 生成实训评价报告
 */

import { NextRequest } from 'next/server';
import { callLLM } from '@/lib/ai/llm';
import { resolveModel } from '@/lib/server/resolve-model';
import { apiError, apiSuccess } from '@/lib/server/api-response';
import { createLogger } from '@/lib/logger';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('PBL-Evaluation');

export const maxDuration = 60;

interface PBLEvaluationRequest {
  userId: string;
  scenarioTitle: string;
  scenarioId: string;
  sessionId: string;
  messages: { role: string; content: string }[];
  criteria?: {
    knowledge?: number;
    problemSolving?: number;
    communication?: number;
    professionalism?: number;
  };
}

const EVALUATION_PROMPT = `你是一个专业的实训评价专家。请根据学生的对话记录，生成一份详细的评价报告。

## 评价维度
1. 知识掌握程度 (knowledge) - 对专业知识的理解和应用
2. 问题解决能力 (problemSolving) - 分析问题、提出解决方案的能力
3. 沟通表达能力 (communication) - 表达清晰度、逻辑性
4. 职业素养 (professionalism) - 态度、责任感、专业性

## 评分标准
- 90-100分：优秀，完全掌握，表现出色
- 80-89分：良好，掌握较好，有少量不足
- 70-79分：中等，基本掌握，需要改进
- 60-69分：及格，有所了解，需要加强
- 0-59分：不及格，掌握不足，需要重新学习

## 输出要求
请以 JSON 格式输出评价报告，格式如下：
\`\`\`json
{
  "overall_score": 85,
  "dimensions": {
    "knowledge": { "score": 85, "feedback": "知识点掌握较好..." },
    "problemSolving": { "score": 80, "feedback": "能够分析问题..." },
    "communication": { "score": 90, "feedback": "表达清晰..." },
    "professionalism": { "score": 85, "feedback": "态度认真..." }
  },
  "strengths": ["优点1：...", "优点2：..."],
  "improvements": ["改进建议1：...", "改进建议2：..."],
  "summary": "总体评价...",
  "next_steps": ["下一步学习建议1", "下一步学习建议2"]
}
\`\`\``;

export async function POST(req: NextRequest) {
  try {
    const body: PBLEvaluationRequest = await req.json();

    if (!body.messages || body.messages.length === 0) {
      return apiError('MISSING_REQUIRED_FIELD', 400, 'Missing required field: messages');
    }

    log.info(`PBL Evaluation request: scenario=${body.scenarioTitle}, userId=${body.userId}`);

    const modelId = await getQuickModelId('llm');
    const { model: languageModel } = resolveModel({
      modelString: modelId,
    });

    // 构建消息
    const messages = [
      { role: 'system' as const, content: EVALUATION_PROMPT },
      {
        role: 'user' as const,
        content: `场景：${body.scenarioTitle}\n\n对话记录：\n${body.messages
          .map((m) => `${m.role === 'user' ? '学生' : 'NPC'}：${m.content}`)
          .join('\n')}`,
      },
    ];

    // 调用 LLM 生成评价
    const result = await callLLM(
      {
        model: languageModel,
        messages,
      },
      'pbl-evaluation',
    );

    // 解析 JSON
    try {
      const jsonMatch = result.text.match(/```json\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[1]);
        return apiSuccess({
          report: parsed,
          rawText: result.text,
          scenarioId: body.scenarioId,
          sessionId: body.sessionId,
        });
      }
      // 如果没有找到 JSON 格式，尝试直接解析
      const parsed = JSON.parse(result.text);
      return apiSuccess({
        report: parsed,
        rawText: result.text,
        scenarioId: body.scenarioId,
        sessionId: body.sessionId,
      });
    } catch {
      // 解析失败，返回原始文本
      return apiSuccess({
        report: null,
        rawText: result.text,
        scenarioId: body.scenarioId,
        sessionId: body.sessionId,
      });
    }
  } catch (error) {
    log.error('PBL Evaluation error:', error);
    return apiError(
      'INTERNAL_ERROR',
      500,
      error instanceof Error ? error.message : 'Failed to generate evaluation',
    );
  }
}
