# AI 服务与集成系统架构

## LLM 服务系统

### 职责
- 统一 LLM 调用接口
- 多模型支持
- 流式输出
- 模型切换
- 错误处理

### 目录结构
```
lib/ai/llm/
├── types.ts                     # 类型定义
├── llm-service.ts              # LLM 服务
├── providers/                  # 提供商实现
│   ├── coze-adapter.ts         # Coze 适配器
│   ├── openai-adapter.ts       # OpenAI 适配器
│   ├── claude-adapter.ts       # Claude 适配器
│   └── index.ts                # 导出
├── models/                     # 模型配置
│   ├── coze-models.ts          # Coze 模型
│   ├── openai-models.ts        # OpenAI 模型
│   └── index.ts                # 导出
└── index.ts                     # 导出

app/api/llm/
├── chat/route.ts               # 对话
├── chat-stream/route.ts        # 流式对话
└── models/route.ts             # 模型列表
```

### 核心接口
```typescript
interface LLMService {
  chat(request: ChatRequest): Promise<ChatResponse>;
  chatStream(request: ChatRequest, onChunk: (chunk: string) => void): Promise<void>;
  getModels(): Promise<ModelInfo[]>;
  setProvider(providerId: string): void;
  setModel(modelId: string): void;
}

interface LLMProvider {
  id: string;
  name: string;
  chat(request: ChatRequest): Promise<ChatResponse>;
  chatStream(request: ChatRequest): Promise<AsyncIterable<string>>;
  getModels(): Promise<ModelInfo[]>;
}
```

### 支持的提供商
- **Coze 内置模型**（默认）：doubao-seed-2-0-pro, deepseek-v3-2, kimi-k2-5 等
- **OpenAI**：GPT-4, GPT-3.5
- **Claude**：Claude 3.5, Claude 3
- **DeepSeek**：DeepSeek V3
- **Qwen**：通义千问
- **Kimi**：月之暗面

### 配置
```typescript
interface LLMConfig {
  defaultProvider: string;
  defaultModel: string;
  providers: {
    [providerId: string]: {
      apiKey?: string;
      baseUrl?: string;
      models: ModelConfig[];
    };
  };
}
```

---

## 图片生成服务

### 职责
- 统一图片生成接口
- 多模型支持
- 风格控制
- 图片上传

### 目录结构
```
lib/ai/image/
├── types.ts                     # 类型定义
├── image-service.ts            # 图片服务
├── providers/                  # 提供商实现
│   ├── coze-image.ts           # Coze 图片生成
│   ├── stable-diffusion.ts     # Stable Diffusion
│   ├── midjourney.ts           # Midjourney
│   └── index.ts                # 导出
├── styles/                     # 风格配置
│   ├── realistic.ts            # 写实风格
│   ├── artistic.ts             # 艺术风格
│   └── index.ts                # 导出
└── index.ts                     # 导出

app/api/image/
├── generate/route.ts           # 生成图片
└── styles/route.ts             # 风格列表
```

### 核心接口
```typescript
interface ImageService {
  generate(request: ImageGenerationRequest): Promise<ImageResult>;
  generateBatch(requests: ImageGenerationRequest[]): Promise<ImageResult[]>;
  getStyles(): Promise<ImageStyle[]>;
  setProvider(providerId: string): void;
}

interface ImageProvider {
  id: string;
  name: string;
  generate(request: ImageGenerationRequest): Promise<ImageResult>;
  getStyles(): Promise<ImageStyle[]>;
}
```

### 支持的提供商
- **Coze 内置图片**（默认）
- **Stable Diffusion**：SDXL, SD 3
- **Midjourney**：V6

### 配置
```typescript
interface ImageConfig {
  defaultProvider: string;
  defaultStyle: string;
  providers: {
    [providerId: string]: {
      apiKey?: string;
      baseUrl?: string;
      styles: StyleConfig[];
    };
  };
}
```

---

## TTS 语音合成服务

### 职责
- 统一 TTS 调用接口
- 多语音支持
- 音频质量控制
- 音频上传

### 目录结构
```
lib/ai/tts/
├── types.ts                     # 类型定义
├── tts-service.ts              # TTS 服务
├── providers/                  # 提供商实现
│   ├── coze-tts.ts             # Coze TTS
│   ├── azure-tts.ts            # Azure TTS
│   ├── edge-tts.ts             # Edge TTS
│   └── index.ts                # 导出
├── voices/                     # 语音配置
│   ├── chinese.ts              # 中文语音
│   ├── english.ts              # 英文语音
│   └── index.ts                # 导出
└── index.ts                     # 导出

app/api/tts/
├── synthesize/route.ts         # 合成语音
└── voices/route.ts             # 语音列表
```

### 核心接口
```typescript
interface TTSService {
  synthesize(request: TTSRequest): Promise<TTSResult>;
  synthesizeBatch(requests: TTSRequest[]): Promise<TTSResult[]>;
  getVoices(language?: string): Promise<VoiceInfo[]>;
  setProvider(providerId: string): void;
}

interface TTSProvider {
  id: string;
  name: string;
  synthesize(request: TTSRequest): Promise<TTSResult>;
  getVoices(): Promise<VoiceInfo[]>;
}
```

### 支持的提供商
- **Coze 内置 TTS**（默认）
- **Azure TTS**：标准语音、神经语音
- **Edge TTS**：免费语音

### 配置
```typescript
interface TTSConfig {
  defaultProvider: string;
  defaultVoice: string;
  providers: {
    [providerId: string]: {
      apiKey?: string;
      baseUrl?: string;
      voices: VoiceConfig[];
    };
  };
}
```

---

## 知识库服务

### 职责
- 向量化文档
- 语义搜索
- 相似度计算
- 知识库管理

### 目录结构
```
lib/knowledge/
├── types.ts                     # 类型定义
├── knowledge-service.ts        # 知识库服务
├── vector-store/               # 向量存储
│   ├── qdrant.ts               # Qdrant 存储
│   ├── pinecone.ts             # Pinecone 存储
│   ├── chroma.ts               # Chroma 存储
│   └── index.ts                # 导出
├── embeddings/                 # 嵌入模型
│   ├── coze-embeddings.ts      # Coze 嵌入
│   ├── openai-embeddings.ts    # OpenAI 嵌入
│   └── index.ts                # 导出
└── index.ts                     # 导出

app/api/knowledge/
├── datasets/route.ts           # 数据集管理
├── documents/route.ts          # 文档管理
├── search/route.ts             # 搜索
└── chat/route.ts               # 知识库对话
```

### 核心接口
```typescript
interface KnowledgeService {
  createDataset(name: string): Promise<string>;
  deleteDataset(datasetId: string): Promise<void>;
  addDocuments(datasetId: string, documents: Document[]): Promise<void>;
  search(datasetId: string, query: string, topK?: number): Promise<SearchResult[]>;
  chat(datasetId: string, question: string): Promise<ChatResponse>;
}

interface VectorStore {
  createCollection(datasetId: string): Promise<void>;
  deleteCollection(datasetId: string): Promise<void>;
  insert(datasetId: string, vectors: Vector[]): Promise<void>;
  search(datasetId: string, vector: number[], topK: number): Promise<SearchResult[]>;
}

interface EmbeddingModel {
  embed(text: string): Promise<number[]>;
  embedBatch(texts: string[]): Promise<number[][]>;
}
```

### 支持的向量存储
- **Qdrant**：本地部署、高性能
- **Pinecone**：云服务
- **Chroma**：开源、轻量级

### 支持的嵌入模型
- **Coze 嵌入**（默认）
- **OpenAI 嵌入**：text-embedding-3-small, text-embedding-3-large

### 配置
```typescript
interface KnowledgeConfig {
  defaultVectorStore: string;
  defaultEmbeddingModel: string;
  vectorStore: {
    type: 'qdrant' | 'pinecone' | 'chroma';
    url?: string;
    apiKey?: string;
  };
  embedding: {
    provider: string;
    model: string;
    apiKey?: string;
  };
}
```

---

## 搜索服务

### 职责
- 统一搜索接口
- 多数据源搜索
- 搜索结果排序
- 搜索历史

### 目录结构
```
lib/search/
├── types.ts                     # 类型定义
├── search-service.ts           # 搜索服务
├── engines/                    # 搜索引擎
│   ├── elasticsearch.ts        # Elasticsearch
│   ├── meilisearch.ts          # MeiliSearch
│   ├── typesense.ts            # Typesense
│   └── index.ts                # 导出
└── index.ts                     # 导出

app/api/search/
├── route.ts                     # 统一搜索
├── resources/route.ts          # 资源搜索
├── textbooks/route.ts          # 教材搜索
└── history/route.ts            # 搜索历史
```

### 核心接口
```typescript
interface SearchService {
  search(query: string, filters?: SearchFilters): Promise<SearchResult[]>;
  searchMultiple(queries: MultipleSearchQuery[]): Promise<SearchResult[][]>;
  getHistory(userId: string): Promise<SearchHistory[]>;
  addToHistory(userId: string, query: string): Promise<void>;
}

interface SearchEngine {
  index(data: IndexData): Promise<void>;
  search(query: string, filters?: SearchFilters): Promise<SearchResult[]>;
  delete(id: string): Promise<void>;
  update(id: string, data: IndexData): Promise<void>;
}
```

### 支持的搜索引擎
- **Elasticsearch**：功能强大、生态成熟
- **MeiliSearch**：轻量级、易于使用
- **Typesense**：快速、容错性好

### 配置
```typescript
interface SearchConfig {
  defaultEngine: string;
  engines: {
    [engineId: string]: {
      url?: string;
      apiKey?: string;
      indexes: string[];
    };
  };
}
```

---

## 依赖关系

```
LLM 服务
    ↓
    ├──→ 图片生成服务（提示词优化）
    ├──→ TTS 服务（语音合成）
    ├──→ 知识库服务（对话）
    └──→ 搜索服务（语义理解）

图片生成服务
    ↓
    └──→ 媒体存储系统（图片存储）

TTS 服务
    ↓
    └──→ 媒体存储系统（音频存储）

知识库服务
    ↓
    ├──→ 媒体存储系统（文档存储）
    ├──→ LLM 服务（对话）
    └──→ 搜索服务（向量搜索）

搜索服务
    ↓
    └──→ 所有系统（提供搜索能力）
```

## 核心服务实现

### LLM 服务
```typescript
// lib/ai/llm/llm-service.ts
export class LLMService {
  constructor(private config: LLMConfig) {}

  async chat(request: ChatRequest): Promise<ChatResponse> {
    // 1. 选择提供商
    const provider = this.selectProvider(request.providerId);
    // 2. 调用提供商
    const response = await provider.chat(request);
    // 3. 返回结果
    return response;
  }

  async chatStream(request: ChatRequest, onChunk: (chunk: string) => void): Promise<void> {
    // 1. 选择提供商
    const provider = this.selectProvider(request.providerId);
    // 2. 流式调用
    const stream = await provider.chatStream(request);
    // 3. 逐块返回
    for await (const chunk of stream) {
      onChunk(chunk);
    }
  }

  private selectProvider(providerId?: string): LLMProvider {
    // 选择提供商逻辑
  }
}
```

### 图片生成服务
```typescript
// lib/ai/image/image-service.ts
export class ImageService {
  constructor(private config: ImageConfig) {}

  async generate(request: ImageGenerationRequest): Promise<ImageResult> {
    // 1. 选择提供商
    const provider = this.selectProvider(request.providerId);
    // 2. 调用提供商
    const result = await provider.generate(request);
    // 3. 上传到存储
    const url = await this.uploadToStorage(result.image);
    // 4. 返回结果
    return { ...result, url };
  }

  private async uploadToStorage(image: Blob): Promise<string> {
    // 上传到存储系统
  }

  private selectProvider(providerId?: string): ImageProvider {
    // 选择提供商逻辑
  }
}
```

### 知识库服务
```typescript
// lib/knowledge/knowledge-service.ts
export class KnowledgeService {
  constructor(
    private vectorStore: VectorStore,
    private embeddingModel: EmbeddingModel
  ) {}

  async addDocuments(datasetId: string, documents: Document[]): Promise<void> {
    // 1. 向量化文档
    const embeddings = await this.embeddingModel.embedBatch(
      documents.map(doc => doc.content)
    );
    // 2. 插入向量
    const vectors = documents.map((doc, index) => ({
      id: doc.id,
      vector: embeddings[index],
      payload: doc.metadata
    }));
    await this.vectorStore.insert(datasetId, vectors);
  }

  async search(datasetId: string, query: string, topK: number): Promise<SearchResult[]> {
    // 1. 向量化查询
    const queryVector = await this.embeddingModel.embed(query);
    // 2. 搜索向量
    const results = await this.vectorStore.search(datasetId, queryVector, topK);
    // 3. 返回结果
    return results;
  }
}
```

## 事件流

### LLM 调用事件
```
LLM 调用
    ↓
LLMService.chat()
    ↓
选择提供商
    ↓
调用 API
    ↓
返回结果
    ↓
触发事件: llm.called
    ↓
监控系统监听 → 记录指标
计费系统监听 → 统计用量
```

### 图片生成事件
```
图片生成
    ↓
ImageService.generate()
    ↓
选择提供商
    ↓
调用 API
    ↓
上传到存储
    ↓
返回 URL
    ↓
触发事件: image.generated
    ↓
资源系统监听 → 创建资源记录
监控系统监听 → 记录指标
```

## 数据流

### LLM 调用流程
```
用户提问
    ↓
构建请求
    ↓
选择提供商
    ↓
调用 API
    ↓
流式返回
    ↓
显示结果
```

### 图片生成流程
```
用户输入提示词
    ↓
构建请求
    ↓
选择提供商
    ↓
调用 API
    ↓
接收图片
    ↓
上传到存储
    ↓
返回 URL
```

### 知识库检索流程
```
用户提问
    ↓
获取上下文
    ↓
向量化查询
    ↓
搜索向量
    ↓
返回相关文档
    ↓
构建 Prompt
    ↓
调用 LLM
    ↓
返回答案
```

## 监控指标

```typescript
// 关键指标
{
  "llm": {
    "total_calls": 1000000,
    "avg_response_time": "2s",
    "token_usage": "500M",
    "success_rate": "99.9%"
  },
  "image": {
    "total_generations": 100000,
    "avg_generation_time": "10s",
    "success_rate": "98%"
  },
  "tts": {
    "total_syntheses": 50000,
    "avg_synthesis_time": "5s",
    "avg_audio_duration": "60s"
  },
  "knowledge": {
    "total_documents": 1000000,
    "total_vectors": 10000000,
    "avg_search_time": "100ms",
    "hit_rate": "95%"
  },
  "search": {
    "total_queries": 500000,
    "avg_search_time": "50ms",
    "result_relevance": "90%"
  }
}
```

## 扩展点

### 1. 自定义 LLM 提供商
```typescript
interface LLMProvider {
  id: string;
  name: string;
  chat(request: ChatRequest): Promise<ChatResponse>;
  chatStream(request: ChatRequest): Promise<AsyncIterable<string>>;
  getModels(): Promise<ModelInfo[]>;
}

// 注册自定义提供商
llmProviders.register(new CustomLLMProvider());
```

### 2. 自定义图片风格
```typescript
interface ImageStyle {
  name: string;
  prompt: string;
  negativePrompt?: string;
}

// 注册自定义风格
imageStyles.register(new CustomStyle());
```

### 3. 自定义嵌入模型
```typescript
interface EmbeddingModel {
  embed(text: string): Promise<number[]>;
  embedBatch(texts: string[]): Promise<number[][]>;
}

// 注册自定义模型
embeddingModels.register(new CustomEmbeddingModel());
```

## 总结

AI 服务与集成系统（LLM、图片生成、TTS、知识库、搜索）为整个平台提供了统一的 AI 能力接口。通过支持多种提供商和灵活的配置，实现了 AI 能力的快速切换和扩展，为业务系统提供了强大的 AI 支持。
