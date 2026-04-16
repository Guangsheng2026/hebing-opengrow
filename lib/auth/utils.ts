/**
 * 认证工具统一导出
 */

export { verifyToken, generateAccessToken, generateRefreshToken, hashPassword, verifyPassword } from './auth-utils';
export { getCurrentUserId, getCurrentUserIdFromRequest } from './auth-utils';

// 获取当前用户完整信息
import { getCurrentUserId } from './auth-utils';
import { userService } from '@/lib/services/user-service';

export async function getCurrentUser() {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  return userService.getCurrentUser(userId);
}
