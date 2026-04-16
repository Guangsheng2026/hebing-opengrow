/**
 * SSE 实时推送服务
 * 
 * 用于通知等实时推送场景，无需自定义服务器
 */

import { createLogger } from '@/lib/core';

const log = createLogger('SSEService');

// ==================== 类型定义 ====================

export interface SSEMessage {
  type: string;
  payload: unknown;
}

export interface SSEClient {
  id: string;
  userId: string;
  controller: ReadableStreamDefaultController;
  encoder: TextEncoder;
  lastHeartbeat: number;
}

// ==================== SSE 客户端管理 ====================

class SSEManager {
  private clients: Map<string, SSEClient> = new Map();
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // 每30秒发送心跳
    this.heartbeatInterval = setInterval(() => {
      this.sendHeartbeats();
    }, 30000);
  }

  /**
   * 添加客户端
   */
  addClient(userId: string): { clientId: string; stream: ReadableStream } {
    const clientId = `sse_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    
    const stream = new ReadableStream({
      start: (controller) => {
        const client: SSEClient = {
          id: clientId,
          userId,
          controller,
          encoder: new TextEncoder(),
          lastHeartbeat: Date.now(),
        };

        this.clients.set(clientId, client);
        log.info(`SSE 客户端连接: ${clientId} (用户: ${userId})`);

        // 发送连接成功消息
        this.sendToClient(client, {
          type: 'connected',
          payload: { clientId },
        });
      },
      cancel: () => {
        this.removeClient(clientId);
      },
    });

    return { clientId, stream };
  }

  /**
   * 移除客户端
   */
  removeClient(clientId: string): void {
    const client = this.clients.get(clientId);
    if (client) {
      this.clients.delete(clientId);
      log.info(`SSE 客户端断开: ${clientId} (用户: ${client.userId})`);
    }
  }

  /**
   * 发送消息给特定客户端
   */
  private sendToClient(client: SSEClient, message: SSEMessage): void {
    try {
      const data = `data: ${JSON.stringify(message)}\n\n`;
      client.controller.enqueue(client.encoder.encode(data));
    } catch (error) {
      log.error(`发送消息失败: ${client.id}`, error);
      this.removeClient(client.id);
    }
  }

  /**
   * 发送消息给特定用户的所有客户端
   */
  sendToUser(userId: string, message: SSEMessage): number {
    let count = 0;
    
    for (const client of this.clients.values()) {
      if (client.userId === userId) {
        this.sendToClient(client, message);
        count++;
      }
    }
    
    return count;
  }

  /**
   * 广播消息给所有客户端
   */
  broadcast(message: SSEMessage): number {
    let count = 0;
    
    for (const client of this.clients.values()) {
      this.sendToClient(client, message);
      count++;
    }
    
    return count;
  }

  /**
   * 发送心跳
   */
  private sendHeartbeats(): void {
    const now = Date.now();
    
    for (const client of this.clients.values()) {
      // 超过2分钟没有心跳，断开连接
      if (now - client.lastHeartbeat > 120000) {
        log.warn(`SSE 客户端超时断开: ${client.id}`);
        this.removeClient(client.id);
        continue;
      }
      
      this.sendToClient(client, { type: 'heartbeat', payload: { timestamp: now } });
    }
  }

  /**
   * 获取连接数
   */
  getClientCount(): number {
    return this.clients.size;
  }

  /**
   * 获取用户的连接数
   */
  getUserClientCount(userId: string): number {
    let count = 0;
    for (const client of this.clients.values()) {
      if (client.userId === userId) count++;
    }
    return count;
  }

  /**
   * 清理所有连接
   */
  cleanup(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    
    for (const client of this.clients.values()) {
      try {
        client.controller.close();
      } catch {
        // 忽略关闭错误
      }
    }
    
    this.clients.clear();
    log.info('SSE 服务已清理');
  }
}

// 单例实例
let sseManagerInstance: SSEManager | null = null;

export function getSSEManager(): SSEManager {
  if (!sseManagerInstance) {
    sseManagerInstance = new SSEManager();
  }
  return sseManagerInstance;
}

// 便捷函数
export const sendToUser = (userId: string, message: SSEMessage) => 
  getSSEManager().sendToUser(userId, message);

export const broadcast = (message: SSEMessage) => 
  getSSEManager().broadcast(message);
