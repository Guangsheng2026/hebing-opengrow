/**
 * 通知 API 路由
 * 
 * GET /api/notifications - 获取通知列表
 * POST /api/notifications - 创建通知
 * PATCH /api/notifications - 批量操作（标记已读、归档）
 * DELETE /api/notifications - 删除通知
 */

import { GET, POST, PATCH, DELETE } from '@/lib/modules/notification';

export { GET, POST, PATCH, DELETE };
