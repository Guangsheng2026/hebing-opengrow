import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth/auth-utils';

/**
 * DELETE /api/platform/settings/cache - 清空系统缓存
 */
export async function DELETE(request: NextRequest) {
  try {
    // 验证权限
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    if (!token) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const tokenData = verifyToken(token);
    if (!tokenData.valid || !tokenData.payload || tokenData.payload.userType !== 'platform_admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    // 在沙箱环境中，我们主要清空临时文件
    // 实际生产环境可能需要清理 Redis、CDN 缓存等
    const fs = require('fs');
    const path = require('path');
    
    const tmpDir = '/tmp';
    let clearedCount = 0;

    try {
      // 清理 /tmp 目录下的临时文件（保留某些系统文件）
      const files = fs.readdirSync(tmpDir);
      for (const file of files) {
        if (file.startsWith('cache_') || file.startsWith('temp_') || file.endsWith('.tmp')) {
          try {
            fs.unlinkSync(path.join(tmpDir, file));
            clearedCount++;
          } catch (e) {
            // 忽略单个文件删除失败
          }
        }
      }
    } catch (e) {
      console.error('清理临时文件失败:', e);
    }

    return NextResponse.json({
      success: true,
      message: `缓存已清空，共清理 ${clearedCount} 个临时文件`,
      clearedCount,
    });
  } catch (error) {
    console.error('清空缓存失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '清空失败' },
      { status: 500 }
    );
  }
}
