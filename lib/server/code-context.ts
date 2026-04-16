/**
 * 代码上下文服务
 * 读取项目代码文件，为 AI 提供上下文
 */

import { createLogger } from '@/lib/logger';
import * as fs from 'fs';
import * as path from 'path';

const log = createLogger('CodeContext');

// 项目根目录
const PROJECT_ROOT = process.cwd();

// 缓存的代码文件
const codeCache: Map<string, string> = new Map();

// 常用文件路径映射
const FILE_PATTERNS: Record<string, string[]> = {
  // 布局和入口
  'layout': ['app/layout.tsx', 'app/platform/layout.tsx', 'app/teacher/layout.tsx', 'app/student/layout.tsx'],
  
  // 用户相关
  'auth': ['lib/textbook/UserContext.tsx', 'lib/hooks/use-auth.ts', 'lib/auth/auth-utils.ts'],
  
  // API 路由
  'api-auth': ['app/api/auth/login/route.ts', 'app/api/auth/me/route.ts', 'app/api/auth/logout/route.ts'],
  'api-errors': ['app/api/errors/report/route.ts', 'app/api/errors/route.ts', 'app/api/errors/[id]/analyze/route.ts'],
  
  // 错误处理
  'error-handler': ['src/lib/error-reporter/index.tsx', 'src/lib/error-reporter/error-boundary.tsx', 'src/components/error-reporter-init.tsx'],
  
  // 组件
  'bookworm': ['src/components/bookworm-companion.tsx', 'src/lib/bookworm-context.tsx'],
  
  // 数据库
  'database': ['src/storage/database/index.ts', 'src/storage/database/supabase-client.ts'],
  
  // AI
  'ai': ['lib/ai/coze-adapter.ts', 'lib/ai/providers.ts', 'lib/ai/llm.ts'],
};

/**
 * 读取文件内容
 */
export function readCodeFile(filePath: string): string | null {
  const fullPath = path.join(PROJECT_ROOT, filePath);
  
  try {
    if (fs.existsSync(fullPath)) {
      return fs.readFileSync(fullPath, 'utf-8');
    }
    return null;
  } catch (error) {
    log.error(`[CodeContext] Failed to read file: ${filePath}`, error);
    return null;
  }
}

/**
 * 获取代码上下文
 */
export function getCodeContext(key: string): string {
  // 先检查缓存
  if (codeCache.has(key)) {
    return codeCache.get(key)!;
  }

  const files = FILE_PATTERNS[key] || [];
  const contents: string[] = [];

  for (const file of files) {
    const content = readCodeFile(file);
    if (content) {
      contents.push(`=== ${file} ===\n${content}`);
    }
  }

  const result = contents.join('\n\n');
  codeCache.set(key, result);
  
  return result;
}

/**
 * 获取项目概览
 */
export function getProjectOverview(): string {
  const overview = `
=== 项目概览 ===
项目名称: AI智能教学平台
技术栈: Next.js 16, React 19, TypeScript, Tailwind CSS
主要功能: 数字教材开发、AI课程生成、知识图谱、互动课堂、虚拟仿真实训

=== 目录结构 ===
- app/ - Next.js App Router 页面
  - api/ - API 路由
  - platform/ - 平台管理员后台
  - teacher/ - 教师端
  - student/ - 学生端
- src/ - 源代码
  - components/ - React 组件
  - lib/ - 工具和服务
  - storage/ - 数据库访问
- lib/ - 核心库
  - ai/ - AI 模型集成
  - auth/ - 认证工具
  - textbook/ - 教材相关
  - training/ - 实训相关
  - knowledge-graph/ - 知识图谱
  - modules/ - 功能模块
`;

  return overview;
}

/**
 * 获取相关代码（根据错误信息推荐）
 */
export function getRelatedCode(errorMessage: string, category: string): string {
  const sections: string[] = [];
  
  sections.push(getProjectOverview());
  
  // 根据错误类型加载相关代码
  const errorLC = errorMessage.toLowerCase();
  
  if (errorLC.includes('auth') || errorLC.includes('user') || errorLC.includes('login')) {
    sections.push('\n=== 相关代码：用户认证 ===');
    sections.push(getCodeContext('auth'));
    sections.push(getCodeContext('api-auth'));
  }
  
  if (errorLC.includes('error') || errorLC.includes('boundary')) {
    sections.push('\n=== 相关代码：错误处理 ===');
    sections.push(getCodeContext('error-handler'));
    sections.push(getCodeContext('api-errors'));
  }
  
  if (errorLC.includes('bookworm') || errorLC.includes('companion')) {
    sections.push('\n=== 相关代码：书虫助手 ===');
    sections.push(getCodeContext('bookworm'));
  }
  
  if (errorLC.includes('database') || errorLC.includes('supabase')) {
    sections.push('\n=== 相关代码：数据库 ===');
    sections.push(getCodeContext('database'));
  }
  
  if (errorLC.includes('ai') || errorLC.includes('model') || errorLC.includes('coze')) {
    sections.push('\n=== 相关代码：AI 集成 ===');
    sections.push(getCodeContext('ai'));
  }
  
  // 根据类别加载对应代码
  switch (category) {
    case 'frontend':
      sections.push('\n=== 相关代码：前端组件 ===');
      sections.push(getCodeContext('layout'));
      break;
    case 'auth':
      sections.push('\n=== 相关代码：认证 ===');
      sections.push(getCodeContext('auth'));
      sections.push(getCodeContext('api-auth'));
      break;
    case 'backend':
      sections.push('\n=== 相关代码：后端 API ===');
      sections.push(getCodeContext('api-errors'));
      break;
  }
  
  return sections.join('\n');
}

/**
 * 清除缓存
 */
export function clearCodeCache() {
  codeCache.clear();
  log.info('[CodeContext] Cache cleared');
}
