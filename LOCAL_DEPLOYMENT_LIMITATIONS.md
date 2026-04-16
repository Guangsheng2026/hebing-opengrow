# AI智能教学平台 - 本地部署能力限制与解决方案

## 概述

本系统使用了 **扣子（Coze）平台**的内置 SDK (`coze-coding-dev-sdk`) 提供多项 AI 能力。这些能力在云端环境中开箱即用，无需配置 API Key。但在本地部署时，这些能力将无法直接使用。

本文档详细列出了所有受影响的功能模块，并提供相应的替代方案。

## 核心依赖

| SDK 能力 | 说明 | 影响范围 |
|---------|------|---------|
| `LLMClient` | 大语言模型文本生成 | 教材生成、对话、评估等 |
| `ImageGenerationClient` | AI 图片生成 | 封面生成、场景配图 |
| `TTSClient` | 文字转语音 | 角色配音、讲解语音 |
| `KnowledgeClient` | 知识库检索 | RAG 搜索、书虫对话 |
| `SearchClient` | 网络搜索 | 学术诚信检测 |
| `S3Storage` | 对象存储 | 媒体文件上传 |

---

## 功能模块详细分析

### 1. 大语言模型 (LLM) 文本生成

#### 影响范围

以下功能依赖 LLM 文本生成能力：

| 功能模块 | API 路由 | 说明 |
|---------|---------|------|
| **教材系统** | `/api/textbooks/generate-outline` | 生成教材大纲 |
| | `/api/textbooks/generate-content` | 生成章节内容 |
| | `/api/textbooks/generate-content-stream` | 流式生成内容 |
| | `/api/textbooks/generate-course` | 生成课程 |
| | `/api/textbooks/generate-graphs` | 生成知识图谱 |
| | `/api/textbooks/generate-exercises` | 生成习题 |
| | `/api/textbooks/evaluate-answer` | AI 评价答案 |
| | `/api/textbooks/chat` | 智能助教对话 |
| | `/api/textbooks/notes` | 笔记生成 |
| | `/api/textbooks/wrong-answers` | 错题分析 |
| | `/api/textbooks/integrity-check` | 内容完整性检查 |
| **开放麦系统** | `/api/open-mic/sessions/[id]/generate-dialogues` | 生成多角色对话 |
| | `/api/open-mic/sessions/[id]/generate-summary` | 生成会议纪要 |
| | `/api/open-mic/sessions/[id]/generate-report` | 生成可视化报告 |
| **实训系统** | `/api/training/generate-scenario` | 生成实训场景 |
| | `/api/training/chat-stream` | NPC 对话生成 |
| | `/api/training/mentor-chat-stream` | 导师对话 |
| **能力评估** | `/api/training/choice` | 任务完成判断 |
| **书虫系统** | `/api/bookworm/chat` | 书虫对话 |
| | `/api/bookworm/chat-stream` | 流式对话 |
| | `/api/bookworm/schedule/execute` | 定时任务执行 |
| **运势系统** | `/api/fortune` | 每日运势计算 |
| **社交集成** | `/api/social/feishu` | 飞书机器人 |
| | `/api/social/dingtalk` | 钉钉机器人 |
| | `/api/social/qq` | QQ 机器人 |

#### 问题说明

本地部署时，所有依赖 `LLMClient` 的功能将无法使用，因为：
- 扣子 SDK 使用内置认证机制，需要扣子平台环境
- 无法在本地环境中直接访问扣子平台的 API

#### 解决方案

##### 方案一：配置第三方 LLM API（推荐）

在 `.env.local` 中配置第三方 LLM API：

```bash
# OpenAI
OPENAI_API_KEY=sk-xxxxxxxxxxxx
OPENAI_BASE_URL=https://api.openai.com/v1

# Anthropic Claude
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxx

# Google Gemini
GOOGLE_API_KEY=xxxxxxxxxxxx

# DeepSeek
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxx

# Kimi
KIMI_API_KEY=sk-xxxxxxxxxxxx
```

然后在代码中使用这些 API 替换扣子 SDK。

##### 方案二：部署本地 LLM

使用开源 LLM 模型：

```bash
# 安装 Ollama
curl -fsSL https://ollama.ai/install.sh | sh

# 下载模型
ollama pull qwen2:7b
ollama pull llama3:8b

# 启动服务
ollama serve
```

在代码中调用本地 LLM API：

```typescript
const response = await fetch('http://localhost:11434/api/chat', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    model: 'qwen2:7b',
    messages: [{ role: 'user', content: prompt }],
  }),
});
```

##### 方案三：使用扣子 API

如果已有扣子 API Key，可以直接使用：

```typescript
import { createOpenAI } from '@ai-sdk/openai';

const openai = createOpenAI({
  apiKey: process.env.COZE_API_KEY,
  baseURL: 'https://api.coze.com/open_api/v2/chat',
});

const result = await openai.chat.completions.create({
  model: 'coze:doubao-pro-256k',
  messages: [{ role: 'user', content: prompt }],
});
```

---

### 2. AI 图片生成

#### 影响范围

| 功能模块 | API 路由 | 说明 |
|---------|---------|------|
| **教材系统** | `/api/textbooks/generate-cover` | 生成教材封面 |
| **资源库** | `/api/resources/ai-generate` | AI 生成图片 |
| **实训系统** | `/api/training/create-v2` | 生成角色头像、场景背景 |
| **OpenMAIC** | `/api/generate/image` | 生成幻灯片图片 |

#### 问题说明

本地部署时无法使用扣子内置的图片生成能力，需要替代方案。

#### 解决方案

##### 方案一：使用第三方图片生成 API

**DALL-E (OpenAI)**

```bash
# 环境变量
OPENAI_API_KEY=sk-xxxxxxxxxxxx
```

```typescript
import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const response = await openai.images.generate({
  model: 'dall-e-3',
  prompt: 'A beautiful book cover about AI',
  size: '1024x1024',
  quality: 'standard',
});
```

**Stable Diffusion (本地部署)**

```bash
# 使用 Docker 部署 Stable Diffusion
docker run -d -p 7860:7860 \
  --gpus all \
  -v /path/to/models:/models \
  stabilityai/stable-diffusion-webui
```

```typescript
const response = await fetch('http://localhost:7860/sdapi/v1/txt2img', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    prompt: 'A beautiful book cover',
    negative_prompt: 'ugly, blurry',
    width: 1024,
    height: 1024,
    steps: 20,
  }),
});
```

##### 方案二：使用 Midjourney API

需要通过第三方服务代理（如 GoAPI）：

```bash
# 环境变量
MIDJOURNEY_API_KEY=xxxxxxxxxxxx
MIDJOURNEY_API_URL=https://api.midjourney-proxy.com
```

##### 方案三：使用免费图片 API

**Unsplash API**

```typescript
const response = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(prompt)}&per_page=1`);
const data = await response.json();
return data.results[0].urls.regular;
```

**Pexels API**

```typescript
const response = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(prompt)}&per_page=1`, {
  headers: { Authorization: process.env.PEXELS_API_KEY },
});
const data = await response.json();
return data.photos[0].src.large;
```

---

### 3. 语音合成 (TTS)

#### 影响范围

| 功能模块 | 说明 |
|---------|------|
| **实训系统** | 角色配音、场景讲解 |
| **OpenMAIC** | 幻灯片讲解、角色对话 |

#### 问题说明

本地部署无法使用扣子内置的 TTS 能力。

#### 解决方案

##### 方案一：使用第三方 TTS API

**Azure TTS (推荐)**

```bash
# 环境变量
AZURE_TTS_KEY=xxxxxxxxxxxx
AZURE_TTS_REGION=eastasia
```

```typescript
import * as sdk from 'microsoft-cognitiveservices-speech-sdk';

const speechConfig = sdk.SpeechConfig.fromSubscription(
  process.env.AZURE_TTS_KEY,
  process.env.AZURE_TTS_REGION
);
speechConfig.speechSynthesisVoiceName = 'zh-CN-XiaoxiaoNeural';

const synthesizer = new sdk.SpeechSynthesizer(speechConfig);

synthesizer.speakTextAsync(text, (result) => {
  if (result.reason === sdk.ResultReason.SynthesizingAudioCompleted) {
    const audioData = result.audioData;
    // 处理音频数据
  }
});
```

**Google TTS**

```bash
# 环境变量
GOOGLE_CLOUD_KEY_PATH=/path/to/key.json
```

```typescript
import textToSpeech from '@google-cloud/text-to-speech';

const client = new textToSpeech.TextToSpeechClient();

const [response] = await client.synthesizeSpeech({
  input: { text },
  voice: { languageCode: 'zh-CN', ssmlGender: 'NEUTRAL' },
  audioConfig: { audioEncoding: 'MP3' },
});
```

##### 方案二：使用开源 TTS 引擎

**Edge-TTS (免费)**

```bash
pip install edge-tts
```

```typescript
// 通过 Python 脚本调用
const { spawn } = require('child_process');

function generateTTS(text: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const python = spawn('python3', ['-c', `
import edge_tts
import io

communicate = edge_tts.Communicate(text, 'zh-CN-XiaoxiaoNeural')
audio = communicate.stream()

with io.BytesIO() as f:
    for chunk in audio:
        f.write(chunk)
    print(f.getvalue().hex())
`], { env: { ...process.env, text } });

    let output = '';
    python.stdout.on('data', (data) => output += data);
    python.on('close', () => resolve(Buffer.from(output, 'hex')));
    python.on('error', reject);
  });
}
```

**VITS (本地部署)**

```bash
# 克隆并启动 VITS 服务
git clone https://github.com/PlayVoice/vits_chinese
cd vits_chinese
python server.py --port 8888
```

```typescript
const response = await fetch('http://localhost:8888/tts', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ text }),
});
const audioBuffer = await response.arrayBuffer();
```

---

### 4. 知识库检索 (RAG)

#### 影响范围

| 功能模块 | API 路由 | 说明 |
|---------|---------|------|
| **书虫系统** | `/api/bookworm/chat` | 基于知识库的对话 |
| | `/api/bookshelf/upload` | 上传书籍到知识库 |
| | `/api/knowledge/search` | 知识库搜索 |
| **教材系统** | `/api/majors/[id]/export-to-knowledge` | 导出专业到知识库 |

#### 问题说明

本地部署无法使用扣子内置的知识库检索能力。

#### 解决方案

##### 方案一：使用本地向量数据库 + 嵌入模型

**技术栈**：
- 向量数据库：Qdrant / Weaviate / Chroma
- 嵌入模型：Sentence-Transformers / OpenAI Embeddings

```bash
# 安装依赖
pip install qdrant-client sentence-transformers

# 启动 Qdrant
docker run -p 6333:6333 qdrant/qdrant
```

```typescript
import { QdrantClient } from '@qdrant/js-client-rest';
import { pipeline } from '@xenova/transformers';

const qdrant = new QdrantClient({ url: 'http://localhost:6333' });

// 生成嵌入
const encoder = await pipeline('feature-extraction', 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2');

async function embedText(text: string) {
  const output = await encoder(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}

// 创建知识库
async function createKnowledgeDataset(datasetName: string) {
  await qdrant.createCollection(datasetName, {
    vectors: { size: 384, distance: 'Cosine' },
  });
}

// 上传文档
async function uploadDocument(datasetName: string, chunks: string[]) {
  const points = chunks.map((chunk, idx) => ({
    id: idx,
    vector: await embedText(chunk),
    payload: { content: chunk },
  }));

  await qdrant.upsert(datasetName, { points });
}

// 搜索
async function searchKnowledge(datasetName: string, query: string, topK: number = 5) {
  const results = await qdrant.search(datasetName, {
    vector: await embedText(query),
    limit: topK,
  });

  return results.map(r => ({
    content: r.payload.content,
    score: r.score,
  }));
}
```

##### 方案二：使用开源 RAG 框架

**LangChain**

```bash
pnpm add langchain @langchain/community @langchain/qdrant
```

```typescript
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { QdrantVectorStore } from '@langchain/qdrant';
import { CohereEmbeddings, OpenAIEmbeddings } from '@langchain/community/embeddings';

// 创建向量存储
const vectorStore = await QdrantVectorStore.fromTexts(
  ['Document 1', 'Document 2', 'Document 3'],
  new CohereEmbeddings(),
  { url: 'http://localhost:6333', collectionName: 'knowledge' }
);

// 搜索
const results = await vectorStore.similaritySearch('query', 2);
```

##### 方案三：使用第三方 RAG 服务

**Pinecone**

```bash
# 环境变量
PINECONE_API_KEY=xxxxxxxxxxxx
PINECONE_ENVIRONMENT=us-east1-aws
```

**Weaviate Cloud**

```bash
# 环境变量
WEAVIATE_API_KEY=xxxxxxxxxxxx
WEAVIATE_URL=https://your-cluster.weaviate.cloud
```

---

### 5. 网络搜索

#### 影响范围

| 功能模块 | API 路由 | 说明 |
|---------|---------|------|
| **教材系统** | `/api/textbooks/integrity-check` | 学术诚信检测 - 网络查重 |
| | `/api/textbooks/plagiarism-check` | 内容抄袭检测 |

#### 问题说明

本地部署无法使用扣子内置的网络搜索能力。

#### 解决方案

##### 方案一：使用搜索引擎 API

**Google Custom Search API**

```bash
# 环境变量
GOOGLE_SEARCH_API_KEY=xxxxxxxxxxxx
GOOGLE_SEARCH_CX=xxxxxxxxxxxx
```

```typescript
import { google } from 'googleapis';

const customsearch = google.customsearch('v1');

const result = await customsearch.cse.list({
  auth: process.env.GOOGLE_SEARCH_API_KEY,
  cx: process.env.GOOGLE_SEARCH_CX,
  q: query,
  num: 10,
});
```

**Bing Search API**

```bash
# 环境变量
BING_SEARCH_API_KEY=xxxxxxxxxxxx
```

```typescript
const response = await fetch(`https://api.bing.microsoft.com/v7.0/search?q=${encodeURIComponent(query)}&count=10`, {
  headers: { 'Ocp-Apim-Subscription-Key': process.env.BING_SEARCH_API_KEY },
});
```

##### 方案二：使用开源搜索工具

**SerpAPI**

```bash
# 环境变量
SERPAPI_KEY=xxxxxxxxxxxx
```

```typescript
import { GoogleSearch } from '@langchain/tools';

const search = new GoogleSearch({
  apiKey: process.env.SERPAPI_KEY,
  googleCSEId: process.env.GOOGLE_CSE,
});

const result = await search.invoke(query);
```

**DuckDuckGo (免费)**

```bash
pnpm add duckduckgo-search
```

```typescript
import { DDGSearch } from 'duckduckgo-search';

const search = new DDGSearch();
const results = await search.search(query, { max_results: 5 });
```

---

### 6. 对象存储 (OSS)

#### 影响范围

| 功能模块 | API 路由 | 说明 |
|---------|---------|------|
| **媒体上传** | `/api/media/upload` | 上传图片/视频/音频 |
| | `/api/resources/upload` | 上传资源文件 |
| | `/api/bookshelf/upload` | 上传电子书 |
| **图片服务** | `lib/services/image-service.ts` | 图片生成后上传 |

#### 问题说明

代码中使用了扣子 SDK 的 `S3Storage`，但实际存储需要配置自己的对象存储服务。

#### 解决方案

##### 方案一：使用 MinIO (推荐，自托管)

MinIO 是一个开源的对象存储服务，兼容 S3 API。

```bash
# Docker 部署
docker run -d \
  --name minio \
  -p 9000:9000 \
  -p 9001:9001 \
  -v /data/minio:/data \
  -e "MINIO_ROOT_USER=minioadmin" \
  -e "MINIO_ROOT_PASSWORD=minioadmin123" \
  minio/minio server /data --console-address ":9001"
```

```typescript
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const s3Client = new S3Client({
  endpoint: 'http://localhost:9000',
  region: 'us-east-1',
  credentials: {
    accessKeyId: 'minioadmin',
    secretAccessKey: 'minioadmin123',
  },
});

async function uploadFile(key: string, buffer: Buffer) {
  await s3Client.send(new PutObjectCommand({
    Bucket: 'ai-teaching',
    Key: key,
    Body: buffer,
  }));
}
```

##### 方案二：使用阿里云 OSS

```bash
# 环境变量
OSS_REGION=oss-cn-hangzhou
OSS_BUCKET=ai-teaching
OSS_ACCESS_KEY_ID=xxxxxxxxxxxx
OSS_ACCESS_KEY_SECRET=xxxxxxxxxxxx
```

```typescript
import * as OSS from 'ali-oss';

const client = new OSS({
  region: process.env.OSS_REGION,
  bucket: process.env.OSS_BUCKET,
  accessKeyId: process.env.OSS_ACCESS_KEY_ID,
  accessKeySecret: process.env.OSS_ACCESS_KEY_SECRET,
});

async function uploadFile(key: string, buffer: Buffer) {
  await client.put(key, buffer);
}
```

##### 方案三：使用本地文件系统

```typescript
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';

async function uploadFile(key: string, buffer: Buffer) {
  const dir = path.join(process.cwd(), 'uploads', path.dirname(key));
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(process.cwd(), 'uploads', key), buffer);
}
```

---

## 迁移方案总结

### 完整配置文件

创建 `LOCAL_ALTERNATIVES.md` 文件，记录所有替代方案的配置：

```markdown
# 本地替代方案配置

## LLM 配置
OPENAI_API_KEY=sk-xxxxxxxxxxxx
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxx
GOOGLE_API_KEY=xxxxxxxxxxxx

## 图片生成配置
OPENAI_API_KEY=sk-xxxxxxxxxxxx
STABLE_DIFFUSION_URL=http://localhost:7860

## TTS 配置
AZURE_TTS_KEY=xxxxxxxxxxxx
AZURE_TTS_REGION=eastasia

## 向量数据库配置
QDRANT_URL=http://localhost:6333

## 搜索配置
GOOGLE_SEARCH_API_KEY=xxxxxxxxxxxx
GOOGLE_SEARCH_CX=xxxxxxxxxxxx

## 对象存储配置
MINIO_ENDPOINT=http://localhost:9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin123
MINIO_BUCKET=ai-teaching
```

### 迁移优先级

| 优先级 | 功能 | 替代方案 | 推荐度 |
|--------|------|---------|--------|
| ⭐⭐⭐ | LLM 文本生成 | OpenAI / Anthropic / DeepSeek API | 高 |
| ⭐⭐⭐ | 对象存储 | MinIO (自托管) | 高 |
| ⭐⭐ | 图片生成 | DALL-E / Stable Diffusion | 中 |
| ⭐⭐ | 知识库检索 | Qdrant + 本地嵌入模型 | 中 |
| ⭐ | TTS 语音合成 | Azure TTS / Edge-TTS | 低 |
| ⭐ | 网络搜索 | Google Custom Search / DuckDuckGo | 低 |

### 代码改造示例

#### 替换 LLM 调用

**原代码（扣子 SDK）**：
```typescript
import { LLMClient, Config } from 'coze-coding-dev-sdk';

const config = new Config();
const client = new LLMClient(config);

const response = await client.invoke([
  { role: 'user', content: prompt }
], { model: 'doubao-pro-256k' });
```

**替代代码（OpenAI）**：
```typescript
import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const response = await openai.chat.completions.create({
  model: 'gpt-4',
  messages: [{ role: 'user', content: prompt }],
});
```

#### 替换图片生成

**原代码（扣子 SDK）**：
```typescript
import { ImageGenerationClient, Config } from 'coze-coding-dev-sdk';

const config = new Config();
const client = new ImageGenerationClient(config);

const response = await client.generate({
  prompt,
  size: '1024x1024',
});
```

**替代代码（DALL-E）**：
```typescript
import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const response = await openai.images.generate({
  model: 'dall-e-3',
  prompt,
  size: '1024x1024',
});
```

#### 替换知识库检索

**原代码（扣子 SDK）**：
```typescript
import { KnowledgeClient, Config } from 'coze-coding-dev-sdk';

const config = new Config();
const client = new KnowledgeClient(config);

const results = await client.search(datasetName, query, { topK: 5 });
```

**替代代码（Qdrant）**：
```typescript
import { QdrantClient } from '@qdrant/js-client-rest';
import { pipeline } from '@xenova/transformers';

const qdrant = new QdrantClient({ url: process.env.QDRANT_URL });
const encoder = await pipeline('feature-extraction', 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2');

const vector = await encoder(query, { pooling: 'mean', normalize: true });

const results = await qdrant.search(datasetName, {
  vector: Array.from(vector.data),
  limit: 5,
});
```

---

## 测试验证

### 功能测试清单

迁移后需要逐项测试以下功能：

- [ ] 教材大纲生成
- [ ] 教材内容生成
- [ ] 教材封面生成
- [ ] 习题生成
- [ ] AI 评价答案
- [ ] 智能助教对话
- [ ] 开放麦对话生成
- [ ] 开放麦纪要生成
- [ ] 实训场景生成
- [ ] NPC 对话
- [ ] 角色配音
- [ ] 知识库上传
- [ ] 知识库搜索
- [ ] 网络搜索
- [ ] 媒体文件上传

### 性能对比

| 能力 | 扣子 SDK | 本地替代方案 | 备注 |
|------|---------|-------------|------|
| LLM 响应时间 | ~2-3s | ~3-5s | 取决于 API |
| 图片生成 | ~10-15s | ~20-30s | 取决于模型 |
| TTS 生成 | ~1-2s | ~1-2s | Azure TTS 较快 |
| 知识库检索 | ~0.5s | ~1-2s | 本地向量库 |
| 对象存储 | ~1s | ~0.5s | MinIO 本地更快 |

---

## 成本估算

### 第三方 API 成本（月度）

| 服务 | 免费额度 | 付费方案 | 估算成本 |
|------|---------|---------|---------|
| OpenAI GPT-4 | - | $0.03/1K tokens | $50-200 |
| DeepSeek | - | ¥1/1M tokens | $10-50 |
| Azure TTS | 5M 字符/月 | $15/1M 字符 | $20-100 |
| DALL-E 3 | - | $0.04/图 | $30-150 |
| Qdrant Cloud | 1GB | $0.25/GB | $5-20 |
| **总计** | - | - | **$115-520/月** |

### 本地部署成本（一次性）

| 服务 | 硬件要求 | 成本估算 |
|------|---------|---------|
| LLM 本地部署 | GPU 16GB+ | $2000-5000 |
| Stable Diffusion | GPU 8GB+ | $1000-3000 |
| Qdrant 本地 | 内存 8GB+ | 集成在应用服务器 |
| MinIO 本地 | 磁盘 1TB+ | $200-500 |
| **总计** | - | **$3200-8500（一次性）** |

---

## 推荐方案

### 方案一：混合云方案（推荐）

- **LLM**: 使用 DeepSeek API（性价比高）
- **图片生成**: 使用 Stable Diffusion 本地部署
- **TTS**: 使用 Edge-TTS（免费）
- **知识库**: Qdrant 本地部署
- **对象存储**: MinIO 本地部署
- **网络搜索**: DuckDuckGo（免费）

**预估成本**: $10-50/月

### 方案二：完全本地方案

所有服务本地部署，适合对数据隐私要求极高的场景。

**预估成本**: $3200-8500（一次性）

### 方案三：完全云方案

使用扣子 SDK 保持不变，但需要申请扣子平台的企业授权。

**预估成本**: 按使用量计费

---

## 注意事项

1. **API Key 安全**：
   - 所有 API Key 存储在环境变量中
   - 不要提交到版本控制
   - 定期轮换密钥

2. **数据隐私**：
   - 本地部署可确保数据不离开服务器
   - 云端 API 可能会将数据发送到第三方

3. **性能优化**：
   - 本地 LLM 需要强大的 GPU
   - 建议使用缓存减少 API 调用
   - 异步处理耗时任务

4. **兼容性测试**：
   - 迁移后需全面测试
   - 关注返回格式的一致性
   - 准备回滚方案

---

## 参考资源

### 第三方服务文档

- **OpenAI**: https://platform.openai.com/docs
- **Anthropic Claude**: https://docs.anthropic.com/
- **DeepSeek**: https://platform.deepseek.com/
- **Azure TTS**: https://docs.microsoft.com/azure/cognitive-services/speech-service/
- **Stable Diffusion**: https://stability.ai/
- **Qdrant**: https://qdrant.tech/documentation/
- **MinIO**: https://min.io/docs/

### 开源项目

- **Ollama**: https://ollama.ai/
- **vits_chinese**: https://github.com/PlayVoice/vits_chinese
- **LangChain**: https://js.langchain.com/

---

## 更新日志

| 日期 | 版本 | 更新内容 |
|------|------|---------|
| 2026-04-07 | 1.0.0 | 初始版本，完整列出所有依赖及替代方案 |
| 2026-04-08 | 1.1.0 | 添加数据迁移支持、Docker 配置、详细部署指南 |

## 快速开始

### 1. 查看完整部署流程
请参阅：
- 📄 [数据导出/导入 API](./docs/DATA_MIGRATION_API.md)
- 🚀 [下载与部署指南](./DOWNLOAD_AND_DEPLOY.md)
- ✅ [部署检查清单](./DEPLOYMENT_CHECKLIST.md)
- 🔧 [快速迁移指南](./LOCAL_MIGRATION_GUIDE.md)

### 2. 一键部署（推荐）

```bash
# 1. 克隆项目
git clone https://github.com/your-org/ai-teaching.git
cd ai-teaching

# 2. 配置环境变量
cp .env.example .env.local
nano .env.local

# 3. 启动所有依赖服务
docker-compose up -d

# 4. 执行数据库迁移
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/20250701_complete_local_migration.sql

# 5. 安装依赖并启动
pnpm install
pnpm dev

# 6. 访问应用
open http://localhost:5000
```

### 3. 配置 AI 服务（至少配置一个）

```bash
# 选项 A：使用 DeepSeek（推荐，性价比高）
echo "DEEPSEEK_API_KEY=sk-xxxxxxxxxxxx" >> .env.local

# 选项 B：使用 OpenAI
echo "OPENAI_API_KEY=sk-xxxxxxxxxxxx" >> .env.local

# 选项 C：使用本地 Ollama
echo "OLLAMA_BASE_URL=http://localhost:11434" >> .env.local
ollama pull qwen2:7b
```

### 4. 最小配置示例（免费方案）

```bash
# .env.local 最小配置
DATABASE_URL=postgresql://postgres:postgres123@localhost:5432/ai_teaching
STORAGE_TYPE=minio
MINIO_ENDPOINT=localhost
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin123
MINIO_BUCKET=ai-teaching
QDRANT_URL=http://localhost:6333
EDGE_TTS_ENABLED=true
SERPAPI_KEY=your_free_key
```

## 常见问题快速解答

### Q1: 如何快速测试系统是否正常工作？

```bash
# 1. 检查所有服务运行状态
docker-compose ps

# 2. 检查数据库连接
psql $DATABASE_URL -c "SELECT 1"

# 3. 测试 LLM API（如果已配置）
curl -X POST http://localhost:11434/api/generate \
  -H "Content-Type: application/json" \
  -d '{"model":"qwen2:7b","prompt":"Hello"}'

# 4. 访问应用
curl http://localhost:5000
```

### Q2: 如何查看详细的系统日志？

```bash
# 应用日志
tail -f /app/work/logs/bypass/app.log

# Docker 服务日志
docker-compose logs -f postgres
docker-compose logs -f minio
docker-compose logs -f qdrant

# 实时日志（包含错误）
tail -f /app/work/logs/bypass/app.log | grep -E "ERROR|WARN"
```

### Q3: 如何备份和恢复数据？

```bash
# 备份数据库
docker exec postgres pg_dump -U postgres ai_teaching > backup.sql

# 恢复数据库
docker exec -i postgres psql -U postgres ai_teaching < backup.sql

# 备份 MinIO 数据
docker cp minio:/data ./minio-backup

# 使用 API 导出全量数据
curl -X POST http://localhost:5000/api/data/export \
  -H "Content-Type: application/json" \
  -d '{"type":"all"}' \
  -o export.zip
```

### Q4: 如何更新系统？

```bash
# 1. 备份数据
docker exec postgres pg_dump -U postgres ai_teaching > backup.sql

# 2. 拉取最新代码
git pull origin main

# 3. 更新依赖
pnpm install

# 4. 执行数据库迁移（如有）
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/NEW_MIGRATION.sql

# 5. 重启服务
docker-compose restart
pnpm dev
```

## 技术支持

- 📖 完整文档：`docs/`
- 💬 讨论区：GitHub Discussions
- 🐛 问题反馈：GitHub Issues
- 📧 邮件支持：support@ai-teaching.com

