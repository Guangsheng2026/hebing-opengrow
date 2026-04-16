/**
 * 通知模块 API 路由
 */

import { NextRequest, NextResponse } from 'next/server';
import { getNotificationService } from './service';
import type { GetNotificationsQuery, CreateNotificationRequest } from './types';

// ==================== GET /api/notifications ====================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    
    const userId = searchParams.get('userId');
    if (!userId) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: '缺少 userId 参数' } },
        { status: 400 }
      );
    }
    
    const query: GetNotificationsQuery = {
      userId,
      type: searchParams.get('type') as any || undefined,
      status: searchParams.get('status') as any || undefined,
      page: parseInt(searchParams.get('page') || '1', 10),
      pageSize: parseInt(searchParams.get('pageSize') || '20', 10),
    };
    
    const service = getNotificationService();
    const result = await service.getNotifications(query);
    
    return NextResponse.json({
      success: true,
      data: result.data,
      meta: {
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
      },
    });
  } catch (error) {
    console.error('[NotificationAPI] GET error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: '获取通知失败' } },
      { status: 500 }
    );
  }
}

// ==================== POST /api/notifications ====================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    const { userId, type, title, content, priority, entityType, entityId, metadata, expiresIn } = body;
    
    if (!userId || !type || !title) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: '缺少必要参数' } },
        { status: 400 }
      );
    }
    
    const service = getNotificationService();
    const notification = await service.create({
      userId,
      type,
      title,
      content,
      priority,
      entityType,
      entityId,
      metadata,
      expiresIn,
    });
    
    return NextResponse.json({
      success: true,
      data: notification,
    });
  } catch (error) {
    console.error('[NotificationAPI] POST error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: '创建通知失败' } },
      { status: 500 }
    );
  }
}

// ==================== PATCH /api/notifications ====================

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, notificationId, userId, type } = body;
    
    const service = getNotificationService();
    
    switch (action) {
      case 'markRead': {
        if (!notificationId || !userId) {
          return NextResponse.json(
            { success: false, error: { code: 'VALIDATION_ERROR', message: '缺少参数' } },
            { status: 400 }
          );
        }
        
        const result = await service.markAsRead(notificationId, userId);
        return NextResponse.json({ success: !!result, data: result });
      }
      
      case 'markAllRead': {
        if (!userId) {
          return NextResponse.json(
            { success: false, error: { code: 'VALIDATION_ERROR', message: '缺少 userId' } },
            { status: 400 }
          );
        }
        
        const count = await service.markAllAsRead(userId, type);
        return NextResponse.json({ success: true, data: { count } });
      }
      
      case 'archive': {
        if (!notificationId || !userId) {
          return NextResponse.json(
            { success: false, error: { code: 'VALIDATION_ERROR', message: '缺少参数' } },
            { status: 400 }
          );
        }
        
        const result = await service.archive(notificationId, userId);
        return NextResponse.json({ success: result });
      }
      
      default:
        return NextResponse.json(
          { success: false, error: { code: 'VALIDATION_ERROR', message: '未知操作' } },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('[NotificationAPI] PATCH error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: '操作失败' } },
      { status: 500 }
    );
  }
}

// ==================== DELETE /api/notifications ====================

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    
    const notificationId = searchParams.get('id');
    const userId = searchParams.get('userId');
    
    if (!notificationId || !userId) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: '缺少参数' } },
        { status: 400 }
      );
    }
    
    const service = getNotificationService();
    const result = await service.delete(notificationId, userId);
    
    return NextResponse.json({ success: result });
  } catch (error) {
    console.error('[NotificationAPI] DELETE error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: '删除失败' } },
      { status: 500 }
    );
  }
}
