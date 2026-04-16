/**
 * 统一登出工具函数
 * 
 * 核心问题：生产环境的 accessToken 是 HttpOnly cookie，设置在 .coze.site 域名上。
 * 客户端 JS 的 document.cookie 无法清除 HttpOnly cookie，也无法清除跨域 cookie。
 * 唯一可靠的方式是调用 /api/auth/logout，由服务端通过 Set-Cookie 响应头清除。
 * 
 * 因此所有登出操作都必须：
 * 1. 调用 /api/auth/logout（清除 HttpOnly cookies）
 * 2. 清除 localStorage（清除本地存储的 token）
 * 3. 用 window.location.href 强制刷新（避免 React 状态残留 + cookie 残留导致循环）
 */

/**
 * 执行登出操作
 * 调用后页面会强制刷新到登录页，所以不需要返回值
 */
export async function performLogout() {
  // 1. 调用服务端 API 清除 HttpOnly cookies（唯一可靠方式）
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } catch (err) {
    console.error('[performLogout] 登出 API 调用失败:', err);
  }

  // 2. 清除 localStorage
  if (typeof window !== 'undefined') {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    localStorage.removeItem('textbook_user');

    // 3. 尽量清除客户端可读 cookie（.coze.site 域的仍需服务端清除）
    document.cookie = 'accessToken=; path=/; max-age=0';
    document.cookie = 'user=; path=/; max-age=0';
  }

  // 4. 强制整页刷新到登录页（避免 React 状态残留 + cookie 残留导致循环）
  //    使用 window.location.href 而非 router.push，确保：
  //    - 所有 React 状态清零
  //    - 重新读取 cookies（此时已被服务端清除）
  //    - 避免认证检查 → 重定向 → 认证检查的死循环
  //    - ?logout=true 参数防止 auth 页面自动跳回（UserContext 可能读到残留 cookie）
  if (typeof window !== 'undefined') {
    window.location.href = '/auth?logout=true';
  }
}
