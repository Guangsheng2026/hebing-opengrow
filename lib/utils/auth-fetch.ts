/**
 * 认证请求工具
 * 自动从 localStorage 读取 token 并添加到 Authorization header
 */

export async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  // 从 localStorage 读取 token
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  
  const headers = new Headers(options.headers as Record<string, string>);
  
  // 如果有 token，添加 Authorization header
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  
  return fetch(url, {
    ...options,
    headers,
  });
}

/**
 * GET 请求
 */
export async function authGet(url: string): Promise<Response> {
  return authFetch(url, { method: 'GET' });
}

/**
 * POST 请求
 */
export async function authPost(url: string, data: unknown): Promise<Response> {
  return authFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

/**
 * PUT 请求
 */
export async function authPut(url: string, data: unknown): Promise<Response> {
  return authFetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

/**
 * DELETE 请求
 */
export async function authDelete(url: string): Promise<Response> {
  return authFetch(url, { method: 'DELETE' });
}
