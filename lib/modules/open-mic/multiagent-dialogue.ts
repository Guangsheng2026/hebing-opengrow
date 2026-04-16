/**
 * 开放麦多智能体对话服务
 * 
 * 使用真实的多智能体对话机制，类似于圆桌讨论：
 * 1. 每个 AI 参与者有独立的角色和观点
 * 2. 通过流式 SSE 实时返回对话
 * 3. 支持多种发言策略（顺序、随机、优先级）
 */

import { createLogger } from '@/lib/logger';
import { nanoid } from 'nanoid';
import { getQuickModelId } from '@/lib/server/model-config-service';

const log = createLogger('openmic-multiagent');

export interface OpenMicParticipant {
  id: string;
  name: string;
  role: 'host' | 'debater' | 'observer';
  personality?: string;
  perspective?: string;
  is_ai: boolean;
  metadata?: Record<string, any>;
}

export interface OpenMicDialogue {
  id: string;
  participant_id: string;
  participant_name: string;
  content: string;
  turn_order: number;
  timestamp: number;
}

export interface OpenMicScenario {
  id: string;
  title: string;
  topic: string;
  description?: string;
  language: string;
}

// ==================== 角色配置 ====================

interface AgentConfig {
  id: string;
  name: string;
  role: string;
  persona: string;
  voice: string;
  color: string;
  priority: number;
  is_ai?: boolean;
}

const COLOR_PALETTE = [
  '#3b82f6', // 蓝色
  '#10b981', // 绿色
  '#f59e0b', // 橙色
  '#ec4899', // 粉色
  '#06b6d4', // 青色
  '#8b5cf6', // 紫色
  '#f97316', // 深橙
  '#14b8a6', // 薄荷
];

// 发言策略
export type SpeakingStrategy = 'sequential' | 'random' | 'priority';

/**
 * 根据参与者创建 AI Agent 配置
 */
function createAgentConfigs(participants: OpenMicParticipant[]): AgentConfig[] {
  const aiParticipants = participants.filter(p => p.is_ai);
  
  return aiParticipants.map((p, index) => ({
    id: p.id,
    name: p.name,
    role: p.role === 'host' ? '主持人' : p.role === 'debater' ? '辩手' : '观察员',
    persona: p.personality || `${p.name}是一个睿智的角色，观点独特。`,
    voice: `coze-tts::BV035UCG`, // 默认音色
    color: COLOR_PALETTE[index % COLOR_PALETTE.length],
    priority: p.role === 'host' ? 10 : p.role === 'debater' ? 7 : 5,
  }));
}

// ==================== 对话生成器 ====================

export interface DialogueGeneratorOptions {
  scenario: OpenMicScenario;
  participants: OpenMicParticipant[];
  strategy: SpeakingStrategy;
  maxTurns?: number;
  customHeaders?: Record<string, string>;
}

/**
 * 创建流式对话生成器
 */
export async function* generateMultiAgentDialogue(
  options: DialogueGeneratorOptions,
  llmCall: (systemPrompt: string, userPrompt: string) => Promise<string>
): AsyncGenerator<OpenMicDialogue, void, unknown> {
  const { scenario, participants, strategy, maxTurns = 10 } = options;
  
  if (participants.filter(p => p.is_ai).length === 0) {
    throw new Error('没有 AI 参与者');
  }
  
  const agents = createAgentConfigs(participants);
  log.info(`[开放麦] 开始生成多智能体对话，策略: ${strategy}, 最大轮次: ${maxTurns}`);
  
  // 构建系统提示词
  const systemPrompt = buildMultiAgentSystemPrompt(scenario, agents);
  
  // 对话历史
  const dialogueHistory: Array<{ speaker: string; content: string }> = [];
  
  let turnOrder = 0;
  
  // 生成多轮对话
  while (turnOrder < maxTurns) {
    // 确定当前发言者
    const currentAgent = selectNextSpeaker(agents, strategy, dialogueHistory);
    
    // 构建用户提示词
    const userPrompt = buildTurnPrompt(
      scenario,
      currentAgent,
      agents,
      dialogueHistory,
      turnOrder + 1,
      maxTurns
    );
    
    log.info(`[开放麦] 第 ${turnOrder + 1} 轮，发言者: ${currentAgent.name}`);
    
    try {
      // 调用 LLM 生成回复
      const response = await llmCall(systemPrompt, userPrompt);
      
      // 解析回复
      const dialogue = parseAgentResponse(response, currentAgent);
      
      if (dialogue) {
        // 添加到历史
        dialogueHistory.push({
          speaker: currentAgent.name,
          content: dialogue.content,
        });
        
        // 流式输出
        yield {
          id: nanoid(),
          participant_id: currentAgent.id,
          participant_name: currentAgent.name,
          content: dialogue.content,
          turn_order: turnOrder,
          timestamp: Date.now(),
        };
        
        turnOrder++;
      }
    } catch (error) {
      log.error(`[开放麦] LLM 调用失败:`, error);
      break;
    }
  }
  
  log.info(`[开放麦] 对话生成完成，共 ${turnOrder} 轮`);
}

/**
 * 构建多智能体系统提示词
 */
function buildMultiAgentSystemPrompt(
  scenario: OpenMicScenario,
  agents: AgentConfig[]
): string {
  const agentDescriptions = agents.map(a => 
    `- ${a.name}（${a.role}）：${a.persona}`
  ).join('\n');
  
  return `你是"开放麦圆桌讨论"系统，参与一个多角色讨论节目。

## 节目规则
1. 每位参与者需要保持自己的角色设定和观点
2. 讨论要自然、深入、有建设性
3. 主持人负责引导话题，观察员负责总结点评
4. 避免重复和空话，鼓励提出新观点

## 讨论主题
标题：${scenario.title}
核心议题：${scenario.topic}
${scenario.description ? `背景说明：${scenario.description}` : ''}

## 参与者
${agentDescriptions}

## 发言格式
每次发言请使用以下格式：
【${scenario.language === 'zh-CN' ? '参与者姓名' : 'Speaker Name'}】
发言内容

请开始你的发言。`;
}

/**
 * 构建单轮对话提示词
 */
function buildTurnPrompt(
  scenario: OpenMicScenario,
  currentAgent: AgentConfig,
  allAgents: AgentConfig[],
  history: Array<{ speaker: string; content: string }>,
  currentTurn: number,
  maxTurns: number
): string {
  const historyText = history.length > 0
    ? `## 对话历史\n${history.map(h => `【${h.speaker}】\n${h.content}`).join('\n\n')}`
    : '## 对话历史\n（暂无，这是开场）';
  
  const otherAgents = allAgents.filter(a => a.id !== currentAgent.id);
  const otherNames = otherAgents.map(a => a.name).join('、');
  
  return `${historyText}

## 当前轮次
这是第 ${currentTurn} / ${maxTurns} 轮对话。

## 发言者
现在轮到【${currentAgent.name}】发言。

${currentAgent.name}的角色是${currentAgent.role}，性格特点：${currentAgent.persona}

${otherAgents.length > 0 ? `其他参与者包括：${otherNames}` : ''}

请以【${currentAgent.name}】的身份发言，保持角色特点，回应之前的讨论（如果有的话）。`;
}

/**
 * 解析 LLM 回复
 */
function parseAgentResponse(
  response: string,
  agent: AgentConfig
): { content: string } | null {
  if (!response || response.trim().length === 0) {
    return null;
  }
  
  // 移除【】标记，提取内容
  let content = response.trim();
  
  // 如果包含【角色名】，移除标记
  const match = content.match(/^【.+?】\s*(.+)/s);
  if (match) {
    content = match[1].trim();
  }
  
  if (content.length < 5) {
    return null;
  }
  
  return { content };
}

/**
 * 选择下一个发言者
 */
function selectNextSpeaker(
  agents: AgentConfig[],
  strategy: SpeakingStrategy,
  history: Array<{ speaker: string; content: string }>
): AgentConfig {
  // 统计每个发言者的发言次数
  const speakCount: Record<string, number> = {};
  for (const h of history) {
    speakCount[h.speaker] = (speakCount[h.speaker] || 0) + 1;
  }
  
  // 可发言的参与者
  const available = agents.filter(a => a.is_ai);
  
  if (available.length === 0) {
    throw new Error('没有可发言的 AI 参与者');
  }
  
  if (available.length === 1) {
    return available[0];
  }
  
  switch (strategy) {
    case 'sequential':
      // 轮询策略
      if (history.length === 0) {
        // 第一个发言：主持人
        return available.find(a => a.priority === 10) || available[0];
      }
      const lastSpeaker = history[history.length - 1]?.speaker;
      const lastIndex = available.findIndex(a => a.name === lastSpeaker);
      const nextIndex = (lastIndex + 1) % available.length;
      return available[nextIndex];
      
    case 'random':
      // 随机策略
      return available[Math.floor(Math.random() * available.length)];
      
    case 'priority':
      // 优先级策略：发言次数少的优先
      const withCount = available.map(a => ({
        agent: a,
        count: speakCount[a.name] || 0,
      }));
      withCount.sort((a, b) => a.count - b.count);
      return withCount[0].agent;
      
    default:
      return available[0];
  }
}

// ==================== 简单 LLM 调用 ====================

/**
 * 创建简单的 LLM 调用函数
 */
export function createSimpleLLMCall(
  customHeaders?: Record<string, string>
): (systemPrompt: string, userPrompt: string) => Promise<string> {
  return async (systemPrompt: string, userPrompt: string): Promise<string> => {
    const baseUrl = process.env.COZE_PROJECT_DOMAIN_DEFAULT || 'http://localhost:5000';
    
    const response = await fetch(`${baseUrl}/api/generate/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...customHeaders,
      },
      body: JSON.stringify({
        model: `coze:${await getQuickModelId('llm')}`,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        stream: false,
        temperature: 0.8,
      }),
    });
    
    if (!response.ok) {
      throw new Error(`LLM API 调用失败: ${response.status}`);
    }
    
    const data = await response.json();
    return data.choices?.[0]?.message?.content || '';
  };
}
