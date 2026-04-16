/**
 * 用户知识库搜索服务
 * 
 * 支持用户隔离的知识库搜索，每个用户的书籍都存储在独立的数据集中
 */

import { KnowledgeClient, Config } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';

/**
 * 生成用户专属的知识库数据集名称
 */
export function getUserDatasetName(userId: string): string {
  const safeUserId = userId.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
  return `bookshelf_${safeUserId.slice(0, 30)}`;
}

/**
 * 搜索用户知识库的参数
 */
interface SearchUserKnowledgeParams {
  userId: string;
  tenantId?: string;  // 租户ID，用于搜索同租户共享书籍
  userRole?: string;  // 用户角色，用于判断是否可以访问共享书籍
  query: string;
  topK?: number;
  minScore?: number;
  customHeaders?: Record<string, string>;
  bookIds?: string[];  // 可选：限制搜索的书籍ID列表
  includeShared?: boolean;  // 是否包含同租户共享的书籍（仅教师角色）
}

/**
 * 搜索用户知识库的结果
 */
interface SearchUserKnowledgeResult {
  success: boolean;
  context?: string;
  chunks?: Array<{
    content: string;
    score: number;
  }>;
  error?: string;
}

/**
 * 搜索用户专属的知识库
 * 
 * 会自动获取用户上传的书籍对应的数据集，只在这些数据集中搜索
 * 教师角色可以搜索同租户共享的书籍
 */
export async function searchUserKnowledge(
  params: SearchUserKnowledgeParams
): Promise<SearchUserKnowledgeResult> {
  const { 
    userId, 
    tenantId, 
    userRole, 
    query, 
    topK = 5, 
    minScore = 0.5, 
    customHeaders, 
    bookIds,
    includeShared = true  // 默认包含共享书籍
  } = params;

  try {
    // 1. 获取用户的书籍列表（包含知识库数据集信息）
    const client_db = getSupabaseClient();
    
    // 获取用户自己的书籍
    let queryBuilder = client_db
      .from('user_bookshelf')
      .select('id, knowledge_dataset, is_shared')
      .eq('user_id', userId)
      .eq('status', 'ready');

    // 如果指定了书籍ID列表，只查询这些书籍
    if (bookIds && bookIds.length > 0) {
      queryBuilder = queryBuilder.in('id', bookIds);
    }

    const { data: userBooks, error: dbError } = await queryBuilder;

    if (dbError) {
      console.error('[KnowledgeSearch] 数据库查询失败:', dbError);
      return { success: false, error: '数据库查询失败' };
    }

    // 2. 获取用户专属的知识库数据集列表（去重）
    const userDatasets = Array.from(new Set(
      userBooks
        ?.map((b: any) => b.knowledge_dataset)
        .filter((d: string | null) => d != null) || []
    )) as string[];

    // 3. 如果是教师角色且需要包含共享书籍，搜索同租户共享的书籍
    const isTeacher = ['teacher', 'major_admin', 'college_admin', 'tenant_admin'].includes(userRole || '');
    let sharedDatasets: string[] = [];
    
    if (includeShared && isTeacher && tenantId) {
      // 查询同租户其他教师共享的书籍
      const { data: sharedBooks, error: sharedError } = await client_db
        .from('user_bookshelf')
        .select('id, knowledge_dataset, user_id')
        .eq('tenant_id', tenantId)
        .eq('is_shared', true)
        .eq('status', 'ready')
        .neq('user_id', userId);  // 排除自己的

      if (!sharedError && sharedBooks) {
        sharedDatasets = Array.from(new Set(
          sharedBooks
            .map((b: any) => b.knowledge_dataset)
            .filter((d: string | null) => d != null)
        )) as string[];
        
        console.log(`[KnowledgeSearch] 发现 ${sharedDatasets.length} 个同租户共享数据集`);
      }
    }

    // 合并数据集
    const allDatasets = Array.from(new Set([...userDatasets, ...sharedDatasets]));

    if (allDatasets.length === 0) {
      // 用户没有上传任何书籍，也没有共享书籍，返回空结果
      return { success: true, context: '', chunks: [] };
    }

    // 4. 在数据集中搜索
    const config = new Config();
    const knowledgeClient = new KnowledgeClient(config, customHeaders);
    
    console.log(`[KnowledgeSearch] 搜索知识库: ${allDatasets.join(', ')}`);
    
    const searchResult = await knowledgeClient.search(
      query,
      allDatasets,
      topK,
      minScore
    );

    if (searchResult.code !== 0) {
      console.error('[KnowledgeSearch] 搜索失败:', searchResult.msg);
      return { success: false, error: searchResult.msg };
    }

    // 4. 格式化结果
    const chunks = searchResult.chunks || [];
    
    if (chunks.length === 0) {
      return { success: true, context: '', chunks: [] };
    }

    const context = '\n\n## 📚 知识库搜索结果\n' +
      chunks.map((c, i) => `[${i + 1}] ${c.content.slice(0, 500)}`).join('\n\n');

    return {
      success: true,
      context,
      chunks: chunks.map(c => ({
        content: c.content,
        score: c.score,
      })),
    };

  } catch (error) {
    console.error('[KnowledgeSearch] 搜索异常:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '搜索失败',
    };
  }
}

/**
 * 判断消息是否需要搜索知识库
 */
export function shouldSearchKnowledge(message: string, hasBooks: boolean): boolean {
  const bookKeywords = [
    '书', '讲', '内容', '意思', '理解', '解释', 
    '为什么', '怎么', '如何', '什么', '原因', '原理',
    '概念', '定义', '方法', '步骤', '分析', '总结',
    '帮我', '告诉我', '说说', '介绍一下', '讲讲',
    '章节', '段落', '作者', '观点', '思想', '主题',
    '主角', '人物', '故事', '情节', '结局', '开头'
  ];
  
  return hasBooks && bookKeywords.some(k => message.includes(k));
}
