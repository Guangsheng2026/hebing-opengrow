# 本地部署快速迁移指南

## 一键配置脚本

### 1. 安装依赖服务

```bash
# 克隆配置仓库
git clone https://github.com/your-org/ai-teaching-deploy.git
cd ai-teaching-deploy

# 启动所有服务
docker-compose up -d

# 服务列表:
# - PostgreSQL: 5432
# - MinIO: 9000 (API) / 9001 (Console)
# - Qdrant: 6333
# - Redis: 6379
```

### 2. 配置环境变量

```bash
# 复制模板
cp .env.example .env.local

# 根据需要修改配置
nano .env.local
```

**最小配置**（使用免费服务）：

```bash
# 数据库
DATABASE_URL=postgresql://postgres:postgres123@localhost:5432/ai_teaching

# 存储
STORAGE_TYPE=minio
MINIO_ENDPOINT=localhost
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin123
MINIO_BUCKET=ai-teaching

# 知识库
QDRANT_URL=http://localhost:6333

# TTS (免费)
EDGE_TTS_ENABLED=true

# 搜索 (免费)
SERPAPI_KEY=your_free_key  # 从 https://serper.dev 获取免费 Key
```

### 3. 执行数据库迁移

```bash
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/20250701_complete_local_migration.sql
```

### 4. 启动应用

```bash
pnpm install
pnpm dev
```

## 功能模块迁移检查表

完成迁移后，请逐项验证以下功能：

### 核心功能（必须工作）

- [ ] 用户注册/登录
- [ ] 创建教材
- [ ] 生成教材大纲
- [ ] 生成章节内容
- [ ] AI 评价答案
- [ ] 智能助教对话

### 扩展功能（建议配置）

- [ ] 生成教材封面
- [ ] 生成习题
- [ ] 生成知识图谱
- [ ] 角色配音
- [ ] 知识库上传
- [ ] 知识库搜索
- [ ] 网络搜索

### 高级功能（可选）

- [ ] 开放麦对话生成
- [ ] 开放麦纪要生成
- [ ] 实训场景生成
- [ ] NPC 对话
- [ ] 书虫对话
- [ ] 每日运势
- [ ] 社交机器人

## 常见问题速查

### Q0: 系统初始化失败 - 无法创建平台管理员

**原因**: 数据库迁移脚本可能缺少必要字段或角色数据

**解决方案**:

```bash
# 1. 检查数据库表结构
psql $DATABASE_URL -f supabase/migrations/check_initialization.sql

# 2. 如果发现问题，执行修复脚本
psql $DATABASE_URL -f supabase/migrations/20250702_fix_initialization.sql

# 3. 验证修复结果
psql $DATABASE_URL -c "SELECT * FROM roles WHERE code = 'platform_admin';"
psql $DATABASE_URL -c "SELECT column_name FROM information_schema.columns WHERE table_name = 'user_accounts' AND column_name = 'user_type';"
```

**手动修复方法**:

```sql
-- 添加缺失的字段
ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS user_type VARCHAR(20) DEFAULT 'user';
ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS nickname VARCHAR(50);

-- 插入平台管理员角色
INSERT INTO roles (id, tenant_id, name, code, description, level)
VALUES ('role_platform_admin', NULL, '平台超级管理员', 'platform_admin', '平台最高权限管理员，可管理所有租户', 1)
ON CONFLICT (id) DO NOTHING;
```

### Q1: 教材大纲生成失败

**原因**: 未配置 LLM API

**解决**: 在 `.env.local` 中配置以下任一服务：

```bash
# 方案一：使用 DeepSeek（推荐）
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxx

# 方案二：使用 OpenAI
OPENAI_API_KEY=sk-xxxxxxxxxxxx

# 方案三：使用本地 Ollama
OLLAMA_BASE_URL=http://localhost:11434
# 然后启动 Ollama 并下载模型
ollama pull qwen2:7b
```

### Q2: 图片生成失败

**原因**: 未配置图片生成服务

**解决**: 选择以下任一方案：

```bash
# 方案一：使用 OpenAI DALL-E
OPENAI_API_KEY=sk-xxxxxxxxxxxx

# 方案二：使用 Stable Diffusion（本地部署）
STABLE_DIFFUSION_URL=http://localhost:7860
# 启动 Stable Diffusion
docker run -d -p 7860:7860 --gpus all stabilityai/stable-diffusion-webui

# 方案三：禁用图片生成
# 在代码中注释掉图片生成相关功能
```

### Q3: 知识库搜索无结果

**原因**: 未配置向量数据库或未上传文档

**解决**:

```bash
# 1. 确保向量数据库运行
docker ps | grep qdrant

# 2. 配置向量数据库
QDRANT_URL=http://localhost:6333

# 3. 上传文档到知识库
# 通过 UI 或 API 上传书籍
```

### Q4: 角色没有声音

**原因**: 未配置 TTS 服务

**解决**:

```bash
# 方案一：使用免费 Edge-TTS
EDGE_TTS_ENABLED=true

# 方案二：使用 Azure TTS
AZURE_TTS_KEY=xxxxxxxxxxxx
AZURE_TTS_REGION=eastasia

# 方案三：禁用语音
# 在设置中关闭语音功能
```

### Q5: 对象存储上传失败

**原因**: MinIO 未启动或配置错误

**解决**:

```bash
# 1. 检查 MinIO 服务
docker ps | grep minio

# 2. 检查配置
echo $MINIO_ENDPOINT
echo $MINIO_ACCESS_KEY
echo $MINIO_SECRET_KEY

# 3. 访问 MinIO Console
# http://localhost:9001
# 用户名: minioadmin
# 密码: minioadmin123

# 4. 创建 Bucket
# 在 Console 中创建 "ai-teaching" bucket
```

## 成本优化建议

### 免费方案（0 成本）

| 功能 | 方案 | 配置 |
|------|------|------|
| LLM | Ollama 本地 | `OLLAMA_BASE_URL=http://localhost:11434` |
| 图片 | 禁用或使用免费图库 | 无需配置 |
| TTS | Edge-TTS | `EDGE_TTS_ENABLED=true` |
| 知识库 | Qdrant 本地 | `QDRANT_URL=http://localhost:6333` |
| 搜索 | SerpAPI 免费版 | `SERPAPI_KEY=your_free_key` |
| 存储 | MinIO 本地 | 已默认配置 |

**硬件要求**:
- CPU: 4 核心以上
- 内存: 16GB 以上
- GPU: 8GB VRAM 以上（用于 LLM 和图片生成）

### 低成本方案（~$10-50/月）

| 功能 | 方案 | 成本 |
|------|------|------|
| LLM | DeepSeek API | ¥1/1M tokens |
| 图片 | Stable Diffusion 本地 | 硬件成本 |
| TTS | Edge-TTS | 免费 |
| 知识库 | Qdrant 本地 | 免费 |
| 搜索 | DuckDuckGo | 免费 |
| 存储 | MinIO 本地 | 免费 |

### 推荐方案（~$50-200/月）

| 功能 | 方案 | 成本 |
|------|------|------|
| LLM | OpenAI GPT-4 | $0.03/1K tokens |
| 图片 | DALL-E 3 | $0.04/图 |
| TTS | Azure TTS | $15/1M 字符 |
| 知识库 | Qdrant Cloud | $0.25/GB |
| 搜索 | Google Search API | $5/100 次查询 |
| 存储 | MinIO 本地 | 免费 |

## 性能优化技巧

### 1. LLM 调用优化

```typescript
// 使用流式输出减少等待时间
const stream = await openai.chat.completions.create({
  model: 'gpt-4',
  messages,
  stream: true,
});

for await (const chunk of stream) {
  process.stdout.write(chunk.choices[0]?.delta?.content || '');
}
```

### 2. 缓存常见查询

```typescript
import { LRUCache } from 'lru-cache';

const cache = new LRUCache<string, any>({ max: 100 });

async function getCachedResponse(prompt: string) {
  if (cache.has(prompt)) {
    return cache.get(prompt);
  }

  const response = await callLLM(prompt);
  cache.set(prompt, response);
  return response;
}
```

### 3. 异步处理耗时任务

```typescript
// 使用消息队列
import Bull from 'bull';

const queue = new Bull('generation-queue');

async function generateTextbookBackground(textbookId: string) {
  await queue.add({ textbookId });
}

queue.process(async (job) => {
  const { textbookId } = job.data;
  await generateTextbookContent(textbookId);
});
```

## 回滚方案

如果迁移后遇到问题，可以快速回滚：

### 回滚到扣子 SDK

```bash
# 1. 恢复原始环境变量
git checkout .env.local

# 2. 恢复原始代码
git checkout main

# 3. 重启应用
pnpm dev
```

### 混合部署

部分功能使用扣子 SDK，部分使用本地方案：

```typescript
// 在代码中根据配置选择实现
const useCozeSDK = process.env.USE_COZE_SDK === 'true';

if (useCozeSDK) {
  // 使用扣子 SDK
  const { LLMClient, Config } = await import('coze-coding-dev-sdk');
  // ...
} else {
  // 使用替代方案
  const response = await openai.chat.completions.create({ ... });
  // ...
}
```

## 技术支持

如果遇到迁移问题：

1. 查看详细文档：`LOCAL_DEPLOYMENT_LIMITATIONS.md`
2. 查看部署检查清单：`DEPLOYMENT_CHECKLIST.md`
3. 查看应用日志：`tail -f /app/work/logs/bypass/app.log`
4. 提交 Issue：GitHub Issues

## 社区资源

- 官方文档：`docs/`
- 讨论区：GitHub Discussions
- FAQ：`docs/FAQ.md`
