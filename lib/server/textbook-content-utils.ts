import type { ChapterPage, Exercise } from './textbook-generation-types';

/**
 * 内容分页配置
 */
const PAGE_CONFIG = {
  // 每页目标字数
  TARGET_WORDS_PER_PAGE: 800,
  // 每页最小字数
  MIN_WORDS_PER_PAGE: 400,
  // 每页最大字数
  MAX_WORDS_PER_PAGE: 1200,
};

/**
 * 检测段落边界（标题、列表项、代码块等）
 */
function isParagraphBoundary(text: string, position: number): boolean {
  if (position <= 0 || position >= text.length) return true;
  
  const before = text.slice(Math.max(0, position - 50), position);
  const after = text.slice(position, Math.min(text.length, position + 50));
  
  // 标题边界
  if (/^#{1,6}\s/.test(after)) return true;
  
  // 列表项边界
  if (/^[\s]*[-*+]\s/.test(after)) return true;
  if (/^[\s]*\d+\.\s/.test(after)) return true;
  
  // 空行边界
  if (before.endsWith('\n\n') || after.startsWith('\n\n')) return true;
  
  // 代码块边界
  if (before.includes('```') && after.includes('```')) return true;
  
  // 引用块边界
  if (/^>\s/.test(after)) return true;
  
  return false;
}

/**
 * 查找最佳分页位置
 */
function findBestSplitPosition(
  text: string, 
  targetPosition: number
): number {
  const searchRange = 200; // 向前后搜索范围
  const start = Math.max(0, targetPosition - searchRange);
  const end = Math.min(text.length, targetPosition + searchRange);
  
  let bestPosition = targetPosition;
  let bestScore = -1;
  
  // 在目标位置附近搜索最佳分割点
  for (let pos = start; pos < end; pos++) {
    if (isParagraphBoundary(text, pos)) {
      // 计算距离分数（越接近目标位置分数越高）
      const distance = Math.abs(pos - targetPosition);
      const score = searchRange - distance;
      
      if (score > bestScore) {
        bestScore = score;
        bestPosition = pos;
      }
    }
  }
  
  // 如果没找到合适的边界，尝试在句号、问号、感叹号后分割
  if (bestScore < 0) {
    const sentenceEndMatch = text.slice(start, end).match(/[。！？\n][\s]*/g);
    if (sentenceEndMatch) {
      // 找最后一个匹配的位置
      let lastMatchPos = start;
      let searchStr = text.slice(start, end);
      for (const match of sentenceEndMatch) {
        const idx = searchStr.indexOf(match);
        if (idx !== -1 && start + idx + match.length <= targetPosition + searchRange) {
          lastMatchPos = start + idx + match.length;
        }
      }
      if (lastMatchPos > start) {
        bestPosition = lastMatchPos;
      }
    }
  }
  
  return bestPosition;
}

/**
 * 将内容分页
 * @param content 原始内容
 * @param chapterId 章节ID
 * @returns 分页后的内容数组
 */
export function splitContentIntoPages(
  content: string,
  chapterId: string
): ChapterPage[] {
  if (!content || content.trim().length === 0) {
    return [];
  }
  
  const pages: ChapterPage[] = [];
  let remainingContent = content.trim();
  let pageIndex = 0;
  
  while (remainingContent.length > 0) {
    // 计算目标分割位置
    let targetPosition = PAGE_CONFIG.TARGET_WORDS_PER_PAGE;
    
    // 如果剩余内容不足一页，全部放入最后一页
    if (remainingContent.length <= PAGE_CONFIG.MAX_WORDS_PER_PAGE) {
      pages.push({
        id: `${chapterId}-page-${pageIndex}`,
        chapterId,
        pageIndex,
        content: remainingContent,
        wordCount: remainingContent.length,
      });
      break;
    }
    
    // 查找最佳分割位置
    const splitPosition = findBestSplitPosition(remainingContent, targetPosition);
    
    // 分割内容
    const pageContent = remainingContent.slice(0, splitPosition).trim();
    remainingContent = remainingContent.slice(splitPosition).trim();
    
    if (pageContent.length >= PAGE_CONFIG.MIN_WORDS_PER_PAGE) {
      pages.push({
        id: `${chapterId}-page-${pageIndex}`,
        chapterId,
        pageIndex,
        content: pageContent,
        wordCount: pageContent.length,
      });
    } else if (pages.length > 0) {
      // 内容太短，合并到上一页
      pages[pages.length - 1].content += '\n\n' + pageContent;
      pages[pages.length - 1].wordCount += pageContent.length;
    }
    
    pageIndex++;
    
    // 防止无限循环
    if (pageIndex > 100) {
      console.warn('分页超过100页，可能存在问题');
      break;
    }
  }
  
  return pages;
}

/**
 * 从内容中提取可能的习题
 */
export function extractExercisesFromContent(content: string): {
  exercises: Exercise[];
  contentWithoutExercises: string;
} {
  const exercises: Exercise[] = [];
  let contentWithoutExercises = content;
  
  // 匹配常见的习题格式
  // 格式1: 【习题】或 **习题**
  const exerciseBlockRegex = /(?:【习题】|\*\*习题\*\*|###?\s*习题|###?\s*练习)\s*([\s\S]*?)(?=(?:##|$))/g;
  
  let match;
  let exerciseIndex = 0;
  
  while ((match = exerciseBlockRegex.exec(content)) !== null) {
    const exerciseBlock = match[1];
    
    // 解析选择题
    const choiceRegex = /(\d+)[\.、]\s*(.+?)\s*\n\s*A[\.、]\s*(.+?)\s*\n\s*B[\.、]\s*(.+?)\s*\n\s*C[\.、]\s*(.+?)\s*\n\s*D[\.、]\s*([\s\S]+?)(?=\n\s*(?:\d+[\.、]|答案|$))/gi;
    
    let choiceMatch;
    while ((choiceMatch = choiceRegex.exec(exerciseBlock)) !== null) {
      exercises.push({
        id: `exercise-${exerciseIndex++}`,
        type: 'choice',
        question: choiceMatch[2].trim(),
        options: [
          choiceMatch[3].trim(),
          choiceMatch[4].trim(),
          choiceMatch[5].trim(),
          choiceMatch[6].trim(),
        ],
        answer: '', // 需要后续填充
        difficulty: 'medium',
      });
    }
    
    // 解析填空题
    const fillRegex = /(\d+)[\.、]\s*(.+?)\s*[（\(]\s*_{2,}\s*[）\)]/g;
    let fillMatch;
    while ((fillMatch = fillRegex.exec(exerciseBlock)) !== null) {
      exercises.push({
        id: `exercise-${exerciseIndex++}`,
        type: 'fill',
        question: fillMatch[2].trim(),
        answer: '',
        difficulty: 'medium',
      });
    }
  }
  
  return { exercises, contentWithoutExercises };
}

/**
 * 生成配图的提示词（增强版）
 * 支持根据内容类型生成不同风格的配图
 */
export function generateImagePrompt(
  chapterTitle: string,
  content: string,
  pageIndex: number
): string {
  // 提取关键概念
  const keywords = extractKeyConcepts(content);
  
  // 分析内容类型
  const contentType = analyzeContentType(content);
  
  // 根据内容类型选择配图风格
  const styleMap: Record<string, string> = {
    definition: 'Educational diagram with clean lines and labels, showing conceptual relationships',
    theorem: 'Mathematical illustration with formulas and geometric shapes, professional academic style',
    example: 'Step-by-step visual guide with numbered steps, clear process flow',
    concept: 'Mind map style illustration showing key concepts and their connections',
    process: 'Flow chart or process diagram with arrows and stages',
    default: 'Clean, professional educational illustration with minimalist design'
  };
  
  const style = styleMap[contentType] || styleMap.default;
  
  // 生成更具体的提示词
  const keywordStr = keywords.slice(0, 4).join(', ');
  
  const prompt = `Create an educational illustration for a textbook chapter titled "${chapterTitle}".
Key concepts to visualize: ${keywordStr}
Style: ${style}
Requirements:
- Clean, professional design suitable for educational materials
- Clear visual hierarchy with simple shapes
- No text overlay or labels (content will be added separately)
- White or light background
- Suitable for printing in a textbook
- Modern minimalist aesthetic
- ${pageIndex === 0 ? 'Include an eye-catching header illustration' : 'Support the surrounding text content'}`;

  return prompt;
}

/**
 * 分析内容类型
 */
function analyzeContentType(content: string): string {
  const lowerContent = content.toLowerCase();
  
  if (lowerContent.includes('定义') || lowerContent.includes('概念是') || lowerContent.includes('是指')) {
    return 'definition';
  }
  if (lowerContent.includes('定理') || lowerContent.includes('公式') || /\$\$/.test(content)) {
    return 'theorem';
  }
  if (lowerContent.includes('例题') || lowerContent.includes('例') || lowerContent.includes('例如')) {
    return 'example';
  }
  if (lowerContent.includes('过程') || lowerContent.includes('步骤') || lowerContent.includes('首先')) {
    return 'process';
  }
  if (lowerContent.includes('关系') || lowerContent.includes('分类') || lowerContent.includes('包括')) {
    return 'concept';
  }
  
  return 'default';
}

/**
 * 提取内容中的关键概念
 */
function extractKeyConcepts(content: string): string[] {
  const concepts: string[] = [];
  
  // 提取定义中的概念
  const defRegex = /(?:定义|概念|定理|公式)[：:]\s*([^\n]+)/g;
  let match;
  while ((match = defRegex.exec(content)) !== null) {
    concepts.push(match[1].trim());
  }
  
  // 提取加粗的关键词
  const boldRegex = /\*\*([^*]+)\*\*/g;
  while ((match = boldRegex.exec(content)) !== null) {
    const word = match[1].trim();
    if (word.length > 2 && word.length < 20) {
      concepts.push(word);
    }
  }
  
  return [...new Set(concepts)].slice(0, 10);
}

/**
 * 计算内容统计
 */
export function calculateContentStats(content: string): {
  wordCount: number;
  paragraphCount: number;
  headingCount: number;
  formulaCount: number;
  codeBlockCount: number;
} {
  return {
    wordCount: content.length,
    paragraphCount: (content.match(/\n\n/g) || []).length + 1,
    headingCount: (content.match(/^#{1,6}\s/gm) || []).length,
    formulaCount: (content.match(/\$\$?/g) || []).length / 2,
    codeBlockCount: (content.match(/```/g) || []).length / 2,
  };
}
