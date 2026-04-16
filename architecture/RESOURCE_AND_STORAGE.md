# 资源与存储系统架构

## 资源库系统

### 职责
- 资源上传与管理
- 资源分类与标签
- 资源搜索
- AI 生成资源

### 目录结构
```
lib/resources/
├── types.ts                     # 类型定义
├── resource-service.ts         # 资源服务
├── category-service.ts         # 分类服务
├── tag-service.ts              # 标签服务
├── search-service.ts           # 搜索服务
└── index.ts                     # 导出

app/api/resources/
├── route.ts                     # 资源列表
├── [id]/route.ts               # 资源详情
├── upload/route.ts             # 上传资源
├── ai-generate/route.ts        # AI 生成资源
└── search/route.ts             # 搜索资源
```

### 核心接口
```typescript
interface ResourceService {
  create(data: CreateResourceRequest): Promise<Resource>;
  update(id: string, data: UpdateResourceRequest): Promise<Resource>;
  delete(id: string): Promise<void>;
  getById(id: string): Promise<Resource>;
  list(filters: ResourceFilters): Promise<PaginatedResult<Resource>>;
}

interface CategoryService {
  create(data: CreateCategoryRequest): Promise<Category>;
  update(id: string, data: UpdateCategoryRequest): Promise<Category>;
  delete(id: string): Promise<void>;
  getTree(): Promise<CategoryTree>;
}

interface TagService {
  create(name: string): Promise<Tag>;
  delete(id: string): Promise<void>;
  list(): Promise<Tag[]>;
  assign(resourceId: string, tagIds: string[]): Promise<void>;
}

interface SearchService {
  search(query: string, filters?: SearchFilters): Promise<Resource[]>;
  advancedSearch(filters: AdvancedSearchFilters): Promise<Resource[]>;
}
```

### 数据表
- `resources` - 资源表

### AI 依赖
- 图片生成服务（AI 生成图片）
- 视频生成服务（AI 生成视频）

---

## 书架知识库系统

### 职责
- 电子书上传与管理
- 文档解析
- 知识库构建
- 用户隔离
- RAG 检索

### 目录结构
```
lib/bookshelf/
├── types.ts                     # 类型定义
├── bookshelf-service.ts        # 书架服务
├── parser-service.ts           # 解析服务
├── knowledge-service.ts        # 知识库服务
├── rag-service.ts              # RAG 检索服务
└── index.ts                     # 导出

app/api/bookshelf/
├── upload/route.ts             # 上传电子书
├── list/route.ts               # 书架列表
├── delete/route.ts             # 删除书籍
└── search/route.ts             # 知识库搜索
```

### 核心接口
```typescript
interface BookshelfService {
  upload(userId: string, file: File): Promise<Book>;
  delete(bookId: string, userId: string): Promise<void>;
  list(userId: string): Promise<Book[]>;
  getById(bookId: string): Promise<Book>;
}

interface ParserService {
  parse(file: File): Promise<ParsedDocument>;
  extractText(doc: ParsedDocument): Promise<string>;
  extractMetadata(doc: ParsedDocument): Promise<DocumentMetadata>;
}

interface KnowledgeService {
  createDataset(userId: string): Promise<string>;
  addDocuments(datasetId: string, documents: Document[]): Promise<void>;
  deleteDataset(datasetId: string): Promise<void>;
}

interface RAGService {
  search(userId: string, query: string, topK?: number): Promise<SearchResult[]>;
  getContext(userId: string, query: string): Promise<string>;
}
```

### 数据表
- `user_bookshelf` - 用户书架表

### AI 依赖
- 知识库服务（向量化、检索）

---

## 媒体存储系统

### 职责
- 文件上传与管理
- OSS 存储集成
- 本地文件系统存储
- MinIO 兼容存储
- 访问 URL 生成

### 目录结构
```
lib/storage/
├── types.ts                     # 类型定义
├── storage-service.ts          # 存储服务接口
├── oss-storage.ts              # OSS 存储实现
├── local-storage.ts            # 本地存储实现
├── minio-storage.ts            # MinIO 存储实现
├── media-service.ts            # 媒体服务
└── index.ts                     # 导出

app/api/media/
├── upload/route.ts             # 上传文件
├── download/route.ts           # 下载文件
└── delete/route.ts             # 删除文件
```

### 核心接口
```typescript
interface StorageService {
  upload(file: File, path: string): Promise<UploadResult>;
  download(key: string): Promise<Blob>;
  delete(key: string): Promise<void>;
  getUrl(key: string, expiresIn?: number): Promise<string>;
  exists(key: string): Promise<boolean>;
}

interface MediaService {
  uploadImage(file: File, category: string): Promise<string>;
  uploadVideo(file: File, category: string): Promise<string>;
  uploadAudio(file: File, category: string): Promise<string>;
  uploadDocument(file: File, category: string): Promise<string>;
  deleteMedia(url: string): Promise<void>;
}
```

### 存储类型
- **OSS 存储**：阿里云 OSS、腾讯云 COS
- **MinIO 存储**：自建对象存储
- **本地存储**：文件系统存储

### 配置
```typescript
interface StorageConfig {
  type: 'oss' | 'minio' | 'local';
  oss?: {
    region: string;
    bucket: string;
    accessKeyId: string;
    accessKeySecret: string;
  };
  minio?: {
    endpoint: string;
    port: number;
    bucket: string;
    accessKey: string;
    secretKey: string;
    useSSL: boolean;
  };
  local?: {
    basePath: string;
  };
}
```

---

## 依赖关系

```
资源库系统
    ↓
    ├──→ 媒体存储系统（文件存储）
    ├──→ AI 服务（AI 生成资源）
    └──→ 搜索服务（资源搜索）

书架知识库系统
    ↓
    ├──→ 媒体存储系统（电子书存储）
    ├──→ 知识库服务（向量化、检索）
    └──→ 解析服务（文档解析）

媒体存储系统
    ↓
    └──→ 所有系统（提供统一的存储接口）
```

## 核心服务实现

### 资源服务
```typescript
// lib/resources/resource-service.ts
export class ResourceService {
  async create(data: CreateResourceRequest): Promise<Resource> {
    // 1. 验证权限
    // 2. 上传文件到存储
    // 3. 创建资源记录
    // 4. 返回结果
  }

  async aiGenerate(prompt: string, type: string): Promise<Resource> {
    // 1. 调用 AI 生成服务
    // 2. 上传到存储
    // 3. 创建资源记录
    // 4. 返回结果
  }

  async search(query: string, filters?: SearchFilters): Promise<Resource[]> {
    // 1. 构建查询
    // 2. 搜索资源
    // 3. 返回结果
  }
}
```

### 书架服务
```typescript
// lib/bookshelf/bookshelf-service.ts
export class BookshelfService {
  async upload(userId: string, file: File): Promise<Book> {
    // 1. 验证文件格式
    // 2. 上传到存储
    // 3. 解析文档
    // 4. 创建知识库数据集
    // 5. 向量化文档
    // 6. 返回结果
  }

  async delete(bookId: string, userId: string): Promise<void> {
    // 1. 验证权限
    // 2. 删除知识库数据集
    // 3. 删除存储文件
    // 4. 删除书架记录
  }
}
```

### 存储服务
```typescript
// lib/storage/storage-service.ts
export class StorageService {
  async upload(file: File, path: string): Promise<UploadResult> {
    // 1. 根据配置选择存储类型
    // 2. 上传文件
    // 3. 返回结果
  }

  async download(key: string): Promise<Blob> {
    // 1. 根据配置选择存储类型
    // 2. 下载文件
    // 3. 返回结果
  }

  async getUrl(key: string, expiresIn?: number): Promise<string> {
    // 1. 根据配置选择存储类型
    // 2. 生成访问 URL
    // 3. 返回 URL
  }
}
```

### RAG 检索服务
```typescript
// lib/bookshelf/rag-service.ts
export class RAGService {
  async search(userId: string, query: string, topK?: number): Promise<SearchResult[]> {
    // 1. 获取用户知识库数据集
    // 2. 向量化查询
    // 3. 检索最相关文档
    // 4. 返回结果
  }

  async getContext(userId: string, query: string): Promise<string> {
    // 1. 检索相关文档
    // 2. 组装上下文
    // 3. 返回结果
  }
}
```

## 事件流

### 资源上传事件
```
资源上传
    ↓
ResourceService.create()
    ↓
上传文件到存储
    ↓
创建资源记录
    ↓
触发事件: resource.uploaded
    ↓
搜索服务监听 → 建立索引
通知系统监听 → 发送通知
```

### 电子书上传事件
```
电子书上传
    ↓
BookshelfService.upload()
    ↓
上传文件到存储
    ↓
解析文档
    ↓
创建知识库数据集
    ↓
向量化文档
    ↓
触发事件: bookshelf.book.added
    ↓
RAG 服务监听 → 更新索引
```

## 数据流

### 资源上传流程
```
用户上传文件
    ↓
验证文件格式
    ↓
上传到存储系统
    ↓
创建资源记录
    ↓
分配分类和标签
    ↓
建立搜索索引
    ↓
完成
```

### 书架知识库构建流程
```
用户上传电子书
    ↓
验证文件格式
    ↓
上传到存储系统
    ↓
解析文档内容
    ↓
提取文本和元数据
    ↓
创建知识库数据集
    ↓
向量化文档
    ↓
完成
```

### RAG 检索流程
```
用户提问
    ↓
获取用户知识库数据集
    ↓
向量化查询
    ↓
检索最相关文档
    ↓
组装上下文
    ↓
返回结果
```

## 监控指标

```typescript
// 关键指标
{
  "resources": {
    "total_resources": 50000,
    "total_size": "10TB",
    "avg_upload_time": "2s",
    "search_accuracy": "95%"
  },
  "bookshelf": {
    "total_books": 10000,
    "total_pages": 1000000,
    "avg_parse_time": "5s",
    "rag_hit_rate": "90%"
  },
  "storage": {
    "total_uploads": 100000,
    "total_downloads": 500000,
    "avg_upload_speed": "50MB/s",
    "avg_download_speed": "100MB/s"
  }
}
```

## 扩展点

### 1. 自定义存储适配器
```typescript
interface StorageAdapter {
  upload(file: File, path: string): Promise<UploadResult>;
  download(key: string): Promise<Blob>;
  delete(key: string): Promise<void>;
  getUrl(key: string, expiresIn?: number): Promise<string>;
}

// 注册自定义存储适配器
storageAdapters.register(new S3Adapter());
storageAdapters.register(new AzureBlobAdapter());
```

### 2. 自定义解析器
```typescript
interface DocumentParser {
  supportedFormats: string[];
  parse(file: File): Promise<ParsedDocument>;
  extractText(doc: ParsedDocument): Promise<string>;
  extractMetadata(doc: ParsedDocument): Promise<DocumentMetadata>;
}

// 注册自定义解析器
documentParsers.register(new PDFParser());
documentParsers.register(new EPUBParser());
documentParsers.register(new MOBIParser());
```

### 3. 自定义搜索引擎
```typescript
interface SearchEngine {
  index(resource: Resource): Promise<void>;
  search(query: string, filters?: SearchFilters): Promise<Resource[]>;
  delete(id: string): Promise<void>;
}

// 注册自定义搜索引擎
searchEngines.register(new ElasticsearchEngine());
searchEngines.register(new MeiliSearchEngine());
```

## 存储策略

### 1. 分层存储
```
热数据 → SSD 存储
温数据 → HDD 存储
冷数据 → 归档存储
```

### 2. 缓存策略
```
热门资源 → CDN 缓存
最近访问 → 内存缓存
元数据 → Redis 缓存
```

### 3. 备份策略
```
实时备份 → 主从复制
定期备份 → 每日快照
异地备份 → 跨区域复制
```

## 安全机制

### 1. 访问控制
```typescript
// 生成带签名的 URL
const url = await storageService.getUrl(key, 3600); // 1 小时有效期

// 验证签名
const isValid = await verifyUrl(url);
```

### 2. 文件验证
```typescript
// 验证文件类型
const isValidType = validateFileType(file, ['pdf', 'epub', 'mobi']);

// 验证文件大小
const isValidSize = validateFileSize(file, 100 * 1024 * 1024); // 100MB

// 扫描病毒（可选）
const isClean = await scanVirus(file);
```

### 3. 数据加密
```typescript
// 上传时加密
const encrypted = await encryptData(file);

// 存储加密数据
await storageService.upload(encrypted, path);

// 下载时解密
const decrypted = await decryptData(blob);
```

## 总结

资源与存储系统（资源库、书架知识库、媒体存储）为整个平台提供了统一的资源管理和存储能力。通过支持多种存储类型和 AI 集成，实现了智能化的资源管理和高效的知识检索，为用户提供了便捷的资源获取和知识服务。
