import { NextRequest, NextResponse } from 'next/server';
import { SearchClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database';

export const maxDuration = 60;

interface CheckSegment {
  id: string;
  content: string;
  startIndex: number;
  endIndex: number;
}

interface SearchResult {
  segmentId: string;
  segmentContent: string;
  matches: {
    title: string;
    url: string;
    snippet: string;
    similarity: number; // 0-1 相似度评分
    source: string; // 来源网站
  }[];
  maxSimilarity: number;
}

interface PlagiarismReport {
  textbookId: string;
  chapterId?: string;
  totalSegments: number;
  checkedSegments: number;
  suspiciousSegments: number; // 相似度超过阈值的段落数
  overallSimilarity: number; // 整体相似度 0-100
  results: SearchResult[];
  summary: string;
  recommendations: string[];
}

/**
 * 将内容分段（按段落或句子）
 */
function segmentContent(content: string, minLength: number = 50, maxLength: number = 200): CheckSegment[] {
  const segments: CheckSegment[] = [];
  
  // 首先按段落分割
  const paragraphs = content.split(/\n\n+/);
  let globalIndex = 0;
  
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (trimmed.length < minLength) {
      globalIndex += para.length + 2; // +2 for \n\n
      continue;
    }
    
    // 如果段落太长，按句子分割
    if (trimmed.length > maxLength) {
      const sentences = trimmed.split(/(?<=[。！？.!?])\s*/);
      let sentenceBuffer = '';
      let bufferStartIndex = globalIndex;
      
      for (const sentence of sentences) {
        if (sentenceBuffer.length + sentence.length <= maxLength) {
          if (sentenceBuffer.length === 0) {
            bufferStartIndex = globalIndex + trimmed.indexOf(sentence);
          }
          sentenceBuffer += sentence;
        } else {
          // 保存当前缓冲区
          if (sentenceBuffer.length >= minLength) {
            segments.push({
              id: `seg_${segments.length}`,
              content: sentenceBuffer.trim(),
              startIndex: bufferStartIndex,
              endIndex: bufferStartIndex + sentenceBuffer.length,
            });
          }
          sentenceBuffer = sentence;
          bufferStartIndex = globalIndex + trimmed.indexOf(sentence);
        }
      }
      
      // 保存剩余内容
      if (sentenceBuffer.length >= minLength) {
        segments.push({
          id: `seg_${segments.length}`,
          content: sentenceBuffer.trim(),
          startIndex: bufferStartIndex,
          endIndex: bufferStartIndex + sentenceBuffer.length,
        });
      }
    } else {
      segments.push({
        id: `seg_${segments.length}`,
        content: trimmed,
        startIndex: globalIndex,
        endIndex: globalIndex + trimmed.length,
      });
    }
    
    globalIndex += para.length + 2;
  }
  
  return segments;
}

/**
 * 提取关键词用于搜索（避免搜索过长内容）
 */
function extractSearchQuery(content: string, maxLength: number = 100): string {
  // 移除标点符号，保留核心内容
  const cleaned = content.replace(/[，。！？、；：""''（）【】《》\s]+/g, ' ').trim();
  
  // 如果内容过长，提取关键部分
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  
  // 提取前半部分（通常包含主题句）
  return cleaned.substring(0, maxLength) + '...';
}

/**
 * 计算两个文本的相似度（简单的 Jaccard 相似度）
 */
function calculateSimilarity(text1: string, text2: string): number {
  // 分词（简单按字符分割，实际应用中可使用专业分词器）
  const words1 = new Set(text1.replace(/\s+/g, '').split(''));
  const words2 = new Set(text2.replace(/\s+/g, '').split(''));
  
  const intersection = new Set([...words1].filter(x => words2.has(x)));
  const union = new Set([...words1, ...words2]);
  
  return intersection.size / union.size;
}

/**
 * POST /api/textbooks/plagiarism-check
 * 查重检测接口
 * 
 * 参数：
 * - textbook_id: 教材ID（必填）
 * - chapter_id: 章节ID（可选，不填则检查整本教材）
 * - threshold: 相似度阈值（默认 0.3，即30%）
 * - max_segments: 最大检查段落数（默认 20，避免过长请求）
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { textbook_id, chapter_id, threshold = 0.3, max_segments = 20 } = body;
    
    if (!textbook_id) {
      return NextResponse.json({ error: '缺少教材ID' }, { status: 400 });
    }
    
    const client_db = getSupabaseClient();
    
    // 获取章节内容
    let chaptersQuery = client_db
      .from('chapters')
      .select('id, title, raw_text')
      .eq('textbook_id', textbook_id)
      .eq('type', 'content');
    
    if (chapter_id) {
      chaptersQuery = chaptersQuery.eq('id', chapter_id);
    }
    
    const { data: chapters, error: chaptersError } = await chaptersQuery;
    
    if (chaptersError) {
      return NextResponse.json({ error: '获取章节失败' }, { status: 500 });
    }
    
    if (!chapters || chapters.length === 0) {
      return NextResponse.json({ error: '未找到章节内容' }, { status: 404 });
    }
    
    // 合并所有章节内容
    const allContent = chapters
      .filter(ch => ch.raw_text && ch.raw_text.length > 0)
      .map(ch => `【${ch.title}】\n${ch.raw_text}`)
      .join('\n\n---\n\n');
    
    if (!allContent || allContent.length < 100) {
      return NextResponse.json({ error: '教材内容不足，无法进行查重' }, { status: 400 });
    }
    
    // 分段
    const allSegments = segmentContent(allContent);
    
    // 随机采样段落（避免检查过多）
    const segments = allSegments.length > max_segments
      ? allSegments.sort(() => Math.random() - 0.5).slice(0, max_segments)
      : allSegments;
    
    console.log(`[plagiarism-check] 总段落: ${allSegments.length}, 检查段落: ${segments.length}`);
    
    // 初始化搜索客户端
    const config = new Config();
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const searchClient = new SearchClient(config, customHeaders);
    
    // 对每个段落进行搜索
    const results: SearchResult[] = [];
    let totalSimilarity = 0;
    let suspiciousCount = 0;
    
    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      const searchQuery = extractSearchQuery(segment.content);
      
      console.log(`[plagiarism-check] 检查段落 ${i + 1}/${segments.length}: ${searchQuery.substring(0, 50)}...`);
      
      try {
        const searchResponse = await searchClient.webSearch(searchQuery, 5, false);
        
        const matches: SearchResult['matches'] = [];
        let maxSegSimilarity = 0;
        
        if (searchResponse.web_items && searchResponse.web_items.length > 0) {
          for (const item of searchResponse.web_items) {
            // 计算相似度
            const similarity = calculateSimilarity(segment.content, item.snippet || '');
            
            if (similarity >= threshold) {
              matches.push({
                title: item.title || '',
                url: item.url || '',
                snippet: item.snippet || '',
                similarity: Math.round(similarity * 100) / 100,
                source: item.site_name || '未知来源',
              });
              
              if (similarity > maxSegSimilarity) {
                maxSegSimilarity = similarity;
              }
            }
          }
        }
        
        results.push({
          segmentId: segment.id,
          segmentContent: segment.content.substring(0, 200) + (segment.content.length > 200 ? '...' : ''),
          matches,
          maxSimilarity: maxSegSimilarity,
        });
        
        totalSimilarity += maxSegSimilarity;
        if (maxSegSimilarity >= threshold) {
          suspiciousCount++;
        }
        
        // 添加延迟，避免请求过快
        if (i < segments.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
        
      } catch (searchError) {
        console.error(`[plagiarism-check] 搜索失败:`, searchError);
        results.push({
          segmentId: segment.id,
          segmentContent: segment.content.substring(0, 200),
          matches: [],
          maxSimilarity: 0,
        });
      }
    }
    
    // 计算整体相似度
    const overallSimilarity = segments.length > 0 
      ? Math.round((totalSimilarity / segments.length) * 100) 
      : 0;
    
    // 生成摘要和建议
    const summary = generateSummary(overallSimilarity, suspiciousCount, segments.length);
    const recommendations = generateRecommendations(overallSimilarity, results);
    
    const report: PlagiarismReport = {
      textbookId: textbook_id,
      chapterId: chapter_id,
      totalSegments: allSegments.length,
      checkedSegments: segments.length,
      suspiciousSegments: suspiciousCount,
      overallSimilarity,
      results,
      summary,
      recommendations,
    };
    
    return NextResponse.json({
      success: true,
      report,
    });
    
  } catch (error) {
    console.error('[plagiarism-check] 查重失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '查重失败' },
      { status: 500 }
    );
  }
}

/**
 * 生成查重摘要
 */
function generateSummary(overallSimilarity: number, suspiciousCount: number, totalChecked: number): string {
  if (overallSimilarity < 10) {
    return `查重完成，整体相似度 ${overallSimilarity}%，未发现明显重复内容。教材内容原创性良好。`;
  } else if (overallSimilarity < 30) {
    return `查重完成，整体相似度 ${overallSimilarity}%，发现 ${suspiciousCount}/${totalChecked} 个段落存在相似内容。建议对标记段落进行适当修改。`;
  } else if (overallSimilarity < 50) {
    return `查重完成，整体相似度 ${overallSimilarity}%，发现 ${suspiciousCount}/${totalChecked} 个段落存在较高相似度。建议重点修改标记内容，确保原创性。`;
  } else {
    return `查重完成，整体相似度 ${overallSimilarity}%，发现 ${suspiciousCount}/${totalChecked} 个段落高度相似。强烈建议重新编写相关内容，以确保符合出版标准。`;
  }
}

/**
 * 生成修改建议
 */
function generateRecommendations(overallSimilarity: number, results: SearchResult[]): string[] {
  const recommendations: string[] = [];
  
  if (overallSimilarity >= 30) {
    recommendations.push('建议对相似度超过30%的段落进行改写，保留核心观点但使用不同的表达方式');
  }
  
  // 找出高相似度的来源
  const highSimilaritySources = new Map<string, number>();
  for (const result of results) {
    for (const match of result.matches) {
      if (match.similarity >= 0.5) {
        const count = highSimilaritySources.get(match.source) || 0;
        highSimilaritySources.set(match.source, count + 1);
      }
    }
  }
  
  if (highSimilaritySources.size > 0) {
    const topSources = [...highSimilaritySources.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([source]) => source);
    recommendations.push(`重点关注来源：${topSources.join('、')}，这些来源的内容相似度较高`);
  }
  
  if (overallSimilarity >= 50) {
    recommendations.push('考虑重新组织内容结构，避免与现有文献过于相似');
    recommendations.push('如需引用他人观点，请使用正确的引用格式并注明出处');
  }
  
  if (overallSimilarity < 30 && overallSimilarity >= 10) {
    recommendations.push('当前相似度处于可接受范围，可对个别段落进行微调');
  }
  
  if (overallSimilarity < 10) {
    recommendations.push('内容原创性良好，符合出版标准');
  }
  
  return recommendations;
}
