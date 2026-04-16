/**
 * 句子分割工具
 * 
 * 用于在流式生成时检测完整句子，触发 TTS 生成
 */

/**
 * 句子结束标记（中英文）
 */
const SENTENCE_ENDINGS = /[。！？.!?]/;

/**
 * 最小句子长度（避免太短的句子单独 TTS）
 */
const MIN_SENTENCE_LENGTH = 5;

/**
 * 句子分割状态
 */
export interface SentenceSplitterState {
  /** 累积的文本 */
  buffer: string;
  /** 已处理的索引 */
  processedIndex: number;
  /** 待处理的完整句子 */
  pendingSentences: string[];
}

/**
 * 创建句子分割器
 */
export function createSentenceSplitter(): SentenceSplitterState {
  return {
    buffer: '',
    processedIndex: 0,
    pendingSentences: [],
  };
}

/**
 * 添加新文本并提取完整句子
 * 
 * @param state 分割器状态
 * @param newChunk 新增的文本片段
 * @returns 新检测到的完整句子列表
 */
export function addChunkAndExtractSentences(
  state: SentenceSplitterState,
  newChunk: string
): string[] {
  // 追加新文本
  state.buffer += newChunk;
  
  const newSentences: string[] = [];
  
  // 从已处理位置开始扫描
  let i = state.processedIndex;
  let sentenceStart = state.processedIndex;
  
  while (i < state.buffer.length) {
    const char = state.buffer[i];
    
    // 检测句子结束标记
    if (SENTENCE_ENDINGS.test(char)) {
      // 提取句子（包含结束标点）
      const sentence = state.buffer.slice(sentenceStart, i + 1).trim();
      
      // 检查句子长度
      if (sentence.length >= MIN_SENTENCE_LENGTH) {
        newSentences.push(sentence);
        state.pendingSentences.push(sentence);
      }
      
      // 更新开始位置（跳过结束标点后的空格）
      sentenceStart = i + 1;
      // 跳过可能的空格
      while (sentenceStart < state.buffer.length && /\s/.test(state.buffer[sentenceStart])) {
        sentenceStart++;
      }
    }
    
    i++;
  }
  
  // 更新已处理索引
  state.processedIndex = sentenceStart;
  
  return newSentences;
}

/**
 * 获取剩余未处理的文本（可能在最后不完整的句子）
 */
export function getRemainingText(state: SentenceSplitterState): string {
  return state.buffer.slice(state.processedIndex).trim();
}

/**
 * 重置分割器状态
 */
export function resetSplitter(state: SentenceSplitterState): void {
  state.buffer = '';
  state.processedIndex = 0;
  state.pendingSentences = [];
}

/**
 * 检查是否有待处理的句子
 */
export function hasPendingSentences(state: SentenceSplitterState): boolean {
  return state.pendingSentences.length > 0;
}

/**
 * 获取所有已检测的句子
 */
export function getAllSentences(state: SentenceSplitterState): string[] {
  return [...state.pendingSentences];
}

/**
 * 过滤文本，移除动作描写等内容
 * 
 * 例如：(微笑) *点头* 【思考】等
 */
export function filterTextForTTS(text: string): string {
  // 移除括号内的动作描写
  let filtered = text.replace(/[（(【\[][^)）】\]]*[)）】\]]/g, '');
  
  // 移除星号包裹的动作
  filtered = filtered.replace(/\*[^*]+\*/g, '');
  
  // 移除多余的空格
  filtered = filtered.replace(/\s+/g, ' ').trim();
  
  return filtered;
}
