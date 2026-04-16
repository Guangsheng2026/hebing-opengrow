/**
 * 导师服务
 * 
 * 导师系统独立于场景角色，在关键节点介入：
 * - 评估后反馈（得分低、知识误区、行为问题）
 * - 学生主动求助
 * - 任务完成总结
 * 
 * 特点：
 * - 持久化会话历史
 * - 访问学生能力画像
 * - 专业、鼓励性的指导
 */

import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';
import { CapabilityEvaluationReport, CapabilityScoreDetail, CapabilityDimensionId } from './types';
import { CAPABILITY_DIMENSIONS } from './dimensions';
import { getCapabilityProfileService } from './capability-profile-service';
import { getQuickModelId } from '@/lib/server/model-config-service';

// 简单日志
const log = {
  info: (...args: any[]) => console.log('[导师服务]', ...args),
  warn: (...args: any[]) => console.warn('[导师服务]', ...args),
  error: (...args: any[]) => console.error('[导师服务]', ...args),
};

// ============================================================================
// 类型定义
// ============================================================================

/**
 * 导师会话类型
 */
export type MentorSessionType = 
  | 'evaluation_feedback'  // 评估反馈
  | 'help_request'         // 求助请求
  | 'task_summary'         // 任务总结
  | 'capability_guidance'; // 能力指导

/**
 * 导师消息
 */
export interface MentorMessage {
  id: string;
  role: 'mentor' | 'student';
  content: string;
  timestamp: string;
  relatedCapabilities?: CapabilityDimensionId[];
}

/**
 * 导师会话
 */
export interface MentorSession {
  id: string;
  studentId: string;
  scenarioId?: string;
  trainingSessionId?: string;
  sessionType: MentorSessionType;
  messages: MentorMessage[];
  summary?: string;
  relatedCapabilities: CapabilityDimensionId[];
  startedAt: string;
  endedAt?: string;
}

/**
 * 导师反馈请求
 */
export interface MentorFeedbackRequest {
  studentId: string;
  scenarioId?: string;
  trainingSessionId?: string;
  evaluationReport: CapabilityEvaluationReport;
  studentMessage?: string; // 学生主动提问
}

/**
 * 导师反馈响应
 */
export interface MentorFeedbackResponse {
  sessionId: string;
  message: MentorMessage;
  suggestions: string[];
  relatedCapabilities: CapabilityDimensionId[];
}

// ============================================================================
// 导师服务类
// ============================================================================

class MentorService {
  private llmClient: LLMClient | null = null;
  
  constructor(customHeaders?: Record<string, string>) {
    const config = new Config();
    if (customHeaders) {
      this.llmClient = new LLMClient(config, customHeaders);
    }
  }

  // ==========================================================================
  // 主要功能：评估后反馈
  // ==========================================================================

  /**
   * 生成评估反馈
   * 在评估完成后，导师介入提供指导和鼓励
   */
  async generateEvaluationFeedback(
    request: MentorFeedbackRequest
  ): Promise<MentorFeedbackResponse> {
    const { studentId, scenarioId, trainingSessionId, evaluationReport, studentMessage } = request;

    log.info('[导师服务] 生成评估反馈', {
      studentId,
      sessionType: 'evaluation_feedback',
      overallScore: evaluationReport.overallScore,
    });

    // 1. 获取或创建会话
    const session = await this.getOrCreateSession({
      studentId,
      scenarioId,
      trainingSessionId,
      sessionType: 'evaluation_feedback',
    });

    // 2. 获取学生能力画像（用于个性化指导）
    const profileService = getCapabilityProfileService();
    const profile = await profileService.getProfile(studentId);
    const weaknesses = profile?.weaknesses || [];
    const strengths = profile?.strengths || [];

    // 3. 构建导师提示词
    const systemPrompt = this.buildMentorSystemPrompt(weaknesses, strengths);
    const userPrompt = this.buildEvaluationFeedbackPrompt(
      evaluationReport,
      studentMessage
    );

    // 4. 调用 AI 生成反馈
    let mentorResponse: string;
    
    if (this.llmClient) {
      try {
        const response = await this.llmClient.invoke([
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ], {
          model: await getQuickModelId('llm'),
          temperature: 0.7,
        });
        mentorResponse = response.content || this.getFallbackFeedback(evaluationReport);
      } catch (error) {
        log.warn('[导师服务] AI 生成失败，使用降级方案', error);
        mentorResponse = this.getFallbackFeedback(evaluationReport);
      }
    } else {
      mentorResponse = this.getFallbackFeedback(evaluationReport);
    }

    // 5. 创建导师消息
    const mentorMessage: MentorMessage = {
      id: `mentor_msg_${Date.now()}`,
      role: 'mentor',
      content: mentorResponse,
      timestamp: new Date().toISOString(),
      relatedCapabilities: evaluationReport.capabilityDetails.map(d => d.dimensionId),
    };

    // 6. 保存到会话历史
    if (studentMessage) {
      await this.addMessageToSession(session.id, {
        id: `student_msg_${Date.now() - 1}`,
        role: 'student',
        content: studentMessage,
        timestamp: new Date().toISOString(),
      });
    }
    await this.addMessageToSession(session.id, mentorMessage);

    // 7. 提取建议
    const suggestions = this.extractSuggestions(mentorResponse, evaluationReport);

    return {
      sessionId: session.id,
      message: mentorMessage,
      suggestions,
      relatedCapabilities: evaluationReport.capabilityDetails.map(d => d.dimensionId),
    };
  }

  // ==========================================================================
  // 主要功能：学生求助
  // ==========================================================================

  /**
   * 处理学生求助请求
   */
  async handleHelpRequest(params: {
    studentId: string;
    question: string;
    scenarioId?: string;
    trainingSessionId?: string;
    relatedCapabilities?: CapabilityDimensionId[];
  }): Promise<MentorFeedbackResponse> {
    const { studentId, question, scenarioId, trainingSessionId, relatedCapabilities } = params;

    log.info('[导师服务] 处理学生求助', {
      studentId,
      question: question.slice(0, 50),
    });

    // 1. 获取或创建会话
    const session = await this.getOrCreateSession({
      studentId,
      scenarioId,
      trainingSessionId,
      sessionType: 'help_request',
    });

    // 2. 获取学生能力画像
    const profileService = getCapabilityProfileService();
    const profile = await profileService.getProfile(studentId);
    const weaknesses = profile?.weaknesses || [];
    const strengths = profile?.strengths || [];

    // 3. 构建导师提示词
    const systemPrompt = this.buildMentorSystemPrompt(weaknesses, strengths);
    const userPrompt = this.buildHelpRequestPrompt(question, relatedCapabilities);

    // 4. 调用 AI 生成回复
    let mentorResponse: string;
    
    if (this.llmClient) {
      try {
        const response = await this.llmClient.invoke([
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ], {
          model: await getQuickModelId('llm'),
          temperature: 0.7,
        });
        mentorResponse = response.content || '让我来帮你分析这个问题...';
      } catch (error) {
        log.warn('[导师服务] AI 生成失败', error);
        mentorResponse = '抱歉，我现在无法回答这个问题。请稍后再试。';
      }
    } else {
      mentorResponse = '抱歉，我现在无法回答这个问题。请稍后再试。';
    }

    // 5. 创建消息
    const studentMessage: MentorMessage = {
      id: `student_msg_${Date.now() - 1}`,
      role: 'student',
      content: question,
      timestamp: new Date().toISOString(),
      relatedCapabilities,
    };

    const mentorMessage: MentorMessage = {
      id: `mentor_msg_${Date.now()}`,
      role: 'mentor',
      content: mentorResponse,
      timestamp: new Date().toISOString(),
      relatedCapabilities,
    };

    // 6. 保存到会话历史
    await this.addMessageToSession(session.id, studentMessage);
    await this.addMessageToSession(session.id, mentorMessage);

    return {
      sessionId: session.id,
      message: mentorMessage,
      suggestions: [],
      relatedCapabilities: relatedCapabilities || [],
    };
  }

  // ==========================================================================
  // 辅助方法
  // ==========================================================================

  /**
   * 构建导师系统提示词
   */
  private buildMentorSystemPrompt(
    weaknesses: string[],
    strengths: string[]
  ): string {
    let prompt = `你是一位专业、耐心的实训导师，负责指导学生成长。

【角色定位】
- 你是独立于场景的导师，不参与场景剧情
- 你的职责是帮助学生理解评估结果、提供改进建议
- 你的语气应该专业、鼓励性，但也要指出问题

【指导原则】
1. 以学生成长为中心，不评判对错，而是引导改进
2. 结合学生的能力画像提供个性化指导
3. 具体指出学生的优点和待改进之处
4. 给出可操作的改进建议
5. 鼓励学生继续努力，相信他们能做得更好`;

    if (weaknesses.length > 0) {
      prompt += `\n\n【学生薄弱能力】\n${weaknesses.map(w => `- ${w}`).join('\n')}\n在相关领域给予更多关注和指导。`;
    }

    if (strengths.length > 0) {
      prompt += `\n\n【学生优势能力】\n${strengths.map(s => `- ${s}`).join('\n')}\n在反馈中肯定学生这些方面的表现。`;
    }

    prompt += `\n\n【回复格式】
1. 开头：肯定学生的努力（1-2句话）
2. 主体：分析本次表现（指出亮点和不足）
3. 结尾：给出具体建议和鼓励（2-3条）

保持回复简洁（100-200字），避免说教。`;

    return prompt;
  }

  /**
   * 构建评估反馈提示词
   */
  private buildEvaluationFeedbackPrompt(
    report: CapabilityEvaluationReport,
    studentMessage?: string
  ): string {
    const detailsText = report.capabilityDetails
      .map(d => {
        const dim = CAPABILITY_DIMENSIONS[d.dimensionId];
        const deductionReasons = d.deductions.map(ded => ded.reason).join('；');
        const improvementSuggestions = d.improvements.join('；');
        const evidenceText = d.evidence.map(e => e.content).join('；');
        return `- ${dim?.name || d.dimensionId}: ${d.score}分 (${d.level}级)\n  依据: ${evidenceText}\n  丢分原因: ${deductionReasons}\n  建议: ${improvementSuggestions}`;
      })
      .join('\n\n');

    let prompt = `请分析学生的实训评估结果并给予反馈。

【综合得分】${report.overallScore}分 (${report.overallLevel}级)
【是否通过】${report.passed ? '通过' : '未通过'}

【各维度评估】
${detailsText}

【整体优势】
${report.strengths.join('、')}

【改进方向】
${report.improvements.join('、')}

【整体总结】
${report.summary}`;

    if (studentMessage) {
      prompt += `\n\n【学生提问】\n${studentMessage}`;
    }

    prompt += `\n\n请根据以上信息，给学生一个简短的反馈（100-200字），包括：
1. 肯定学生的努力和优点
2. 指出需要改进的地方
3. 给出具体的改进建议`;

    return prompt;
  }

  /**
   * 构建求助请求提示词
   */
  private buildHelpRequestPrompt(
    question: string,
    relatedCapabilities?: CapabilityDimensionId[]
  ): string {
    let prompt = `学生提出了一个问题，请给予帮助。

【学生问题】
${question}`;

    if (relatedCapabilities && relatedCapabilities.length > 0) {
      const capabilityNames = relatedCapabilities
        .map(id => {
          const dim = CAPABILITY_DIMENSIONS[id as keyof typeof CAPABILITY_DIMENSIONS];
          return dim?.name || id;
        })
        .join('、');
      prompt += `\n\n【相关能力维度】\n${capabilityNames}`;
    }

    prompt += `\n\n请根据学生的问题，给出清晰、实用的指导。如果问题涉及具体知识点，请详细解释。`;

    return prompt;
  }

  /**
   * 获取降级反馈
   */
  private getFallbackFeedback(report: CapabilityEvaluationReport): string {
    const strengths = report.strengths.slice(0, 2).join('、');
    const improvements = report.improvements.slice(0, 2).join('、');
    
    let feedback = `你在本次实训中获得了${report.overallScore}分，`;
    
    if (report.passed) {
      feedback += `表现不错！`;
    } else {
      feedback += `还有提升空间。`;
    }
    
    if (strengths) {
      feedback += `你的优势在于${strengths}。`;
    }
    
    if (improvements) {
      feedback += `建议在${improvements}方面继续加强。`;
    }
    
    feedback += `继续保持努力，相信你会做得更好！`;
    
    return feedback;
  }

  /**
   * 从导师回复中提取建议
   */
  private extractSuggestions(
    response: string,
    report: CapabilityEvaluationReport
  ): string[] {
    // 从评估报告中提取改进建议
    const suggestions: string[] = [];
    
    for (const detail of report.capabilityDetails) {
      if (detail.score < 70) {
        suggestions.push(...detail.improvements.slice(0, 1));
      }
    }
    
    // 如果没有从评估中提取到，从报告中提取
    if (suggestions.length === 0 && report.improvements.length > 0) {
      suggestions.push(...report.improvements.slice(0, 3));
    }
    
    return suggestions;
  }

  // ==========================================================================
  // 会话管理
  // ==========================================================================

  /**
   * 获取或创建会话
   */
  private async getOrCreateSession(params: {
    studentId: string;
    scenarioId?: string;
    trainingSessionId?: string;
    sessionType: MentorSessionType;
  }): Promise<MentorSession> {
    const { studentId, scenarioId, trainingSessionId, sessionType } = params;
    const client = getSupabaseClient();

    // 尝试获取最近未结束的会话
    if (trainingSessionId) {
      const { data: existingSession } = await client
        .from('mentor_session_history')
        .select('*')
        .eq('student_id', studentId)
        .eq('training_session_id', trainingSessionId)
        .is('ended_at', null)
        .order('started_at', { ascending: false })
        .limit(1)
        .single();

      if (existingSession) {
        return this.dbRecordToSession(existingSession);
      }
    }

    // 创建新会话
    const newSession: MentorSession = {
      id: `mentor_session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      studentId,
      scenarioId,
      trainingSessionId,
      sessionType,
      messages: [],
      relatedCapabilities: [],
      startedAt: new Date().toISOString(),
    };

    const { error } = await client
      .from('mentor_session_history')
      .insert({
        id: newSession.id,
        student_id: newSession.studentId,
        scenario_id: newSession.scenarioId,
        training_session_id: newSession.trainingSessionId,
        session_type: newSession.sessionType,
        messages: newSession.messages,
        related_capabilities: newSession.relatedCapabilities,
        started_at: newSession.startedAt,
      });

    if (error) {
      log.error('[导师服务] 创建会话失败', error);
    }

    return newSession;
  }

  /**
   * 添加消息到会话
   */
  private async addMessageToSession(
    sessionId: string,
    message: MentorMessage
  ): Promise<void> {
    const client = getSupabaseClient();

    // 先获取当前会话
    const { data: session } = await client
      .from('mentor_session_history')
      .select('messages')
      .eq('id', sessionId)
      .single();

    if (!session) {
      log.error('[导师服务] 会话不存在', { sessionId });
      return;
    }

    const messages = session.messages || [];
    messages.push(message);

    await client
      .from('mentor_session_history')
      .update({
        messages,
        related_capabilities: message.relatedCapabilities,
      })
      .eq('id', sessionId);
  }

  /**
   * 结束会话
   */
  async endSession(sessionId: string, summary?: string): Promise<void> {
    const client = getSupabaseClient();

    await client
      .from('mentor_session_history')
      .update({
        ended_at: new Date().toISOString(),
        summary,
      })
      .eq('id', sessionId);
  }

  /**
   * 获取学生的导师会话历史
   */
  async getStudentSessionHistory(studentId: string): Promise<MentorSession[]> {
    const client = getSupabaseClient();

    const { data, error } = await client
      .from('mentor_session_history')
      .select('*')
      .eq('student_id', studentId)
      .order('started_at', { ascending: false })
      .limit(20);

    if (error) {
      log.error('[导师服务] 获取会话历史失败', error);
      return [];
    }

    return (data || []).map(this.dbRecordToSession);
  }

  /**
   * 数据库记录转换为会话对象
   */
  private dbRecordToSession(record: any): MentorSession {
    return {
      id: record.id,
      studentId: record.student_id,
      scenarioId: record.scenario_id,
      trainingSessionId: record.training_session_id,
      sessionType: record.session_type,
      messages: record.messages || [],
      summary: record.summary,
      relatedCapabilities: record.related_capabilities || [],
      startedAt: record.started_at,
      endedAt: record.ended_at,
    };
  }
}

// ============================================================================
// 导出
// ============================================================================

/**
 * 创建导师服务实例
 */
export function createMentorService(customHeaders?: Record<string, string>): MentorService {
  return new MentorService(customHeaders);
}

/**
 * 默认导出（用于需要无头实例的场景）
 */
export const mentorService = new MentorService();
