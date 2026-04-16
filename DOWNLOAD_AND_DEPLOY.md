# 项目下载与部署指南

本文档提供从零开始部署「AI智能教学平台」的完整指南。

## 目录

1. [系统要求](#系统要求)
2. [下载项目](#下载项目)
3. [快速开始](#快速开始)
4. [详细部署步骤](#详细部署步骤)
5. [配置说明](#配置说明)
6. [数据迁移](#数据迁移)
7. [故障排查](#故障排查)
8. [生产环境部署](#生产环境部署)

## 系统要求

### 最低配置

| 组件 | 要求 |
|------|------|
| 操作系统 | Linux (Ubuntu 20.04+) / macOS / Windows 10+ |
| CPU | 4 核心 |
| 内存 | 16 GB |
| 磁盘 | 100 GB 可用空间 |
| 网络 | 稳定的互联网连接 |

### 推荐配置

| 组件 | 要求 |
|------|------|
| 操作系统 | Linux (Ubuntu 22.04+) |
| CPU | 8 核心 |
| 内存 | 32 GB |
| 磁盘 | 200 GB 可用空间（SSD） |
| GPU | NVIDIA GPU 16GB VRAM（用于本地 LLM） |
| 网络 | 1 Gbps |

### 软件依赖

| 软件 | 版本要求 |
|------|---------|
| Git | 2.0+ |
| Node.js | 20.x |
| pnpm | 8.x |
| Docker | 24.0+ |
| Docker Compose | 2.20+ |
| PostgreSQL | 15.x（或使用 Docker） |
| Nginx | 1.24+（生产环境） |

## 下载项目

### 从 GitHub 克隆

```bash
# 克隆项目仓库
git clone https://github.com/your-org/ai-teaching.git
cd ai-teaching

# 查看可用版本
git tag

# 切换到稳定版本
git checkout v1.0.0

# 或使用最新开发版本
git checkout main
```

### 下载 ZIP 文件

1. 访问 https://github.com/your-org/ai-teaching/releases
2. 下载最新版本的 ZIP 文件
3. 解压文件

```bash
unzip ai-teaching-v1.0.0.zip
cd ai-teaching-v1.0.0
```

## 快速开始

### 一键部署脚本（Linux/macOS）

```bash
#!/bin/bash

# 快速部署脚本
set -e

echo "🚀 开始部署 AI智能教学平台..."

# 1. 检查依赖
echo "📦 检查系统依赖..."
command -v git >/dev/null 2>&1 || { echo "❌ 未安装 Git"; exit 1; }
command -v node >/dev/null 2>&1 || { echo "❌ 未安装 Node.js"; exit 1; }
command -v pnpm >/dev/null 2>&1 || { echo "❌ 未安装 pnpm"; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "❌ 未安装 Docker"; exit 1; }

# 2. 启动 Docker 服务
echo "🐳 启动 Docker 服务..."
docker-compose up -d

# 3. 等待服务就绪
echo "⏳ 等待服务就绪..."
sleep 30

# 4. 执行数据库迁移
echo "🗄️  执行数据库迁移..."
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/20250701_complete_local_migration.sql

# 5. 安装项目依赖
echo "📥 安装项目依赖..."
pnpm install

# 6. 配置环境变量
echo "⚙️  配置环境变量..."
if [ ! -f .env.local ]; then
  cp .env.example .env.local
  echo "✅ 已创建 .env.local 文件，请手动配置"
else
  echo "✅ .env.local 文件已存在"
fi

# 7. 启动应用
echo "🎯 启动应用..."
pnpm dev &

# 8. 访问应用
echo ""
echo "✅ 部署完成！"
echo "📱 访问地址: http://localhost:5000"
echo "🔧 MinIO 控制台: http://localhost:9001 (minioadmin/minioadmin123)"
echo "🗄️  数据库: postgresql://postgres:postgres123@localhost:5432/ai_teaching"
echo ""
echo "📖 下一步："
echo "  1. 访问 http://localhost:5000/admin/init 初始化管理员账号"
echo "  2. 配置 AI 服务（参阅 LOCAL_MIGRATION_GUIDE.md）"
echo "  3. 开始使用系统"
```

保存为 `quick-deploy.sh` 并执行：

```bash
chmod +x quick-deploy.sh
./quick-deploy.sh
```

## 详细部署步骤

### 步骤 1: 安装系统依赖

#### Linux (Ubuntu/Debian)

```bash
# 更新系统
sudo apt update && sudo apt upgrade -y

# 安装 Git
sudo apt install -y git

# 安装 Node.js 20.x
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 安装 pnpm
npm install -g pnpm

# 安装 Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# 安装 Docker Compose
sudo apt install -y docker-compose-plugin

# 添加用户到 docker 组
sudo usermod -aG docker $USER
newgrp docker
```

#### macOS

```bash
# 安装 Homebrew（如果未安装）
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# 安装依赖
brew install git node pnpm docker docker-compose
```

#### Windows

1. 下载并安装 Git: https://git-scm.com/download/win
2. 下载并安装 Node.js: https://nodejs.org/
3. 安装 pnpm: `npm install -g pnpm`
4. 下载并安装 Docker Desktop: https://www.docker.com/products/docker-desktop/

### 步骤 2: 启动 Docker 服务

```bash
# 创建 docker-compose 配置
cat > docker-compose.yml << 'EOF'
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    container_name: ai-teaching-postgres
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres123
      POSTGRES_DB: ai_teaching
    ports:
      - "5432:5432"
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 10s
      timeout: 5s
      retries: 5

  minio:
    image: minio/minio:latest
    container_name: ai-teaching-minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: minioadmin
      MINIO_ROOT_PASSWORD: minioadmin123
    ports:
      - "9000:9000"
      - "9001:9001"
    volumes:
      - minio-data:/data
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:9000/minio/health/live"]
      interval: 30s
      timeout: 20s
      retries: 3

  qdrant:
    image: qdrant/qdrant:latest
    container_name: ai-teaching-qdrant
    ports:
      - "6333:6333"
    volumes:
      - qdrant-data:/qdrant/storage
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:6333/health"]
      interval: 30s
      timeout: 10s
      retries: 3

  redis:
    image: redis:7-alpine
    container_name: ai-teaching-redis
    ports:
      - "6379:6379"
    volumes:
      - redis-data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5

volumes:
  postgres-data:
  minio-data:
  qdrant-data:
  redis-data:
EOF

# 启动服务
docker-compose up -d

# 检查服务状态
docker-compose ps

# 查看日志
docker-compose logs -f
```

### 步骤 3: 配置环境变量

```bash
# 复制环境变量模板
cp .env.example .env.local

# 编辑配置
nano .env.local
```

**最小配置示例**：

```bash
# 数据库
DATABASE_URL=postgresql://postgres:postgres123@localhost:5432/ai_teaching
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=ai_teaching
DATABASE_USER=postgres
DATABASE_PASSWORD=postgres123

# 存储
STORAGE_TYPE=minio
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin123
MINIO_BUCKET=ai-teaching
MINIO_USE_SSL=false

# 知识库
QDRANT_URL=http://localhost:6333

# AI 模型（至少配置一个）
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxx
# 或
OPENAI_API_KEY=sk-xxxxxxxxxxxx

# TTS
EDGE_TTS_ENABLED=true

# 应用
NODE_ENV=development
PORT=5000
NEXT_PUBLIC_APP_URL=http://localhost:5000
```

### 步骤 4: 执行数据库迁移

```bash
# 检查数据库连接
docker exec -i postgres psql -U postgres -d ai_teaching -c "SELECT version();"

# 执行迁移脚本
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/20250701_complete_local_migration.sql

# 验证表结构
docker exec -i postgres psql -U postgres -d ai_teaching -c "\dt"
```

### 步骤 5: 配置 MinIO

```bash
# 访问 MinIO 控制台
open http://localhost:9001

# 登录（默认账号）
# 用户名: minioadmin
# 密码: minioadmin123

# 创建 bucket
# 1. 点击左侧 "Buckets"
# 2. 点击 "Create Bucket"
# 3. 输入 bucket 名称: ai-teaching
# 4. 点击 "Create Bucket"
```

### 步骤 6: 安装项目依赖

```bash
# 安装依赖
pnpm install

# 验证安装
pnpm list --depth=0
```

### 步骤 7: 初始化平台管理员

```bash
# 启动应用
pnpm dev

# 在另一个终端访问初始化页面
open http://localhost:5000/admin/init

# 填写表单创建管理员账号
# 用户名: admin
# 邮箱: admin@example.com
# 密码: your_secure_password
```

### 步骤 8: 配置 AI 服务

#### 方案 A: 使用 DeepSeek（推荐，性价比高）

```bash
# 在 .env.local 中添加
echo "DEEPSEEK_API_KEY=sk-xxxxxxxxxxxx" >> .env.local

# 重启应用
pnpm dev
```

#### 方案 B: 使用 OpenAI

```bash
# 在 .env.local 中添加
echo "OPENAI_API_KEY=sk-xxxxxxxxxxxx" >> .env.local

# 重启应用
pnpm dev
```

#### 方案 C: 使用本地 Ollama

```bash
# 安装 Ollama
curl -fsSL https://ollama.ai/install.sh | sh

# 下载模型
ollama pull qwen2:7b

# 配置环境变量
echo "OLLAMA_BASE_URL=http://localhost:11434" >> .env.local

# 重启应用
pnpm dev
```

详细配置请参阅 [LOCAL_MIGRATION_GUIDE.md](./LOCAL_MIGRATION_GUIDE.md)

### 步骤 9: 验证部署

```bash
# 检查所有服务
docker-compose ps

# 检查应用
curl http://localhost:5000

# 检查数据库
docker exec -i postgres psql -U postgres -d ai_teaching -c "SELECT COUNT(*) FROM users;"

# 检查 MinIO
curl http://localhost:9000/minio/health/live

# 检查 Qdrant
curl http://localhost:6333/health
```

## 配置说明

### 数据库配置

```bash
# PostgreSQL 连接
DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DATABASE

# 或单独配置
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=ai_teaching
DATABASE_USER=postgres
DATABASE_PASSWORD=your_password
```

### 存储配置

```bash
# 使用 MinIO（推荐）
STORAGE_TYPE=minio
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin123
MINIO_BUCKET=ai-teaching

# 或使用本地文件系统
STORAGE_TYPE=local
LOCAL_STORAGE_PATH=./uploads
```

### AI 模型配置

支持多种 AI 提供商，详见 [LOCAL_DEPLOYMENT_LIMITATIONS.md](./LOCAL_DEPLOYMENT_LIMITATIONS.md)

## 数据迁移

### 从旧版本迁移

```bash
# 1. 备份数据
docker exec postgres pg_dump -U postgres ai_teaching > backup.sql

# 2. 停止应用
pkill -f "pnpm dev"

# 3. 拉取最新代码
git pull origin main

# 4. 更新依赖
pnpm install

# 5. 执行新迁移
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/NEW_MIGRATION.sql

# 6. 重启应用
pnpm dev
```

### 导出/导入数据

使用数据导出/导入 API：

```bash
# 导出数据
curl -X POST http://localhost:5000/api/data/export \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"type":"all"}'

# 导入数据
curl -X POST http://localhost:5000/api/data/import \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "fileUrl": "/api/data/download/export_xxx.zip",
    "mode": "merge"
  }'
```

详细说明请参阅 [DATA_MIGRATION_API.md](./docs/DATA_MIGRATION_API.md)

## 故障排查

### 常见问题

#### 1. 数据库连接失败

**症状**: 应用启动时报错 "Error connecting to database"

**解决方案**:

```bash
# 检查 PostgreSQL 状态
docker-compose ps postgres

# 检查连接字符串
echo $DATABASE_URL

# 手动测试连接
docker exec -i postgres psql -U postgres -d ai_teaching -c "SELECT 1;"
```

#### 2. MinIO 上传失败

**症状**: 图片/文件上传报错

**解决方案**:

```bash
# 检查 MinIO 状态
docker-compose ps minio

# 检查配置
echo $MINIO_ENDPOINT
echo $MINIO_ACCESS_KEY

# 访问控制台创建 bucket
open http://localhost:9001
```

#### 3. LLM 调用失败

**症状**: 教材生成、对话等功能失败

**解决方案**:

```bash
# 检查 API Key 配置
grep API_KEY .env.local

# 测试 API 连接
curl -X POST https://api.deepseek.com/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -d '{"model":"deepseek-chat","messages":[{"role":"user","content":"Hello"}]}'
```

#### 4. 端口被占用

**症状**: 服务启动失败，提示端口已被占用

**解决方案**:

```bash
# 查找占用端口的进程
lsof -i :5000
lsof -i :5432
lsof -i :9000

# 终止进程
kill -9 PID

# 或修改端口配置
# 在 .env.local 中修改 PORT=5001
```

### 日志查看

```bash
# 应用日志
tail -f /app/work/logs/bypass/app.log

# Docker 日志
docker-compose logs -f postgres
docker-compose logs -f minio
docker-compose logs -f qdrant

# 查看错误日志
grep ERROR /app/work/logs/bypass/app.log
```

## 生产环境部署

### 使用 Nginx 反向代理

```nginx
# /etc/nginx/sites-available/ai-teaching
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    location /api/media {
        proxy_pass http://localhost:9000;
    }

    location /api/ws {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
    }
}
```

### 使用 PM2 管理进程

```bash
# 安装 PM2
npm install -g pm2

# 创建 ecosystem.config.js
cat > ecosystem.config.js << 'EOF'
module.exports = {
  apps: [{
    name: 'ai-teaching',
    script: 'pnpm',
    args: 'dev',
    instances: 2,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    env: {
      NODE_ENV: 'production',
      PORT: 5000
    }
  }]
};
EOF

# 启动应用
pm2 start ecosystem.config.js

# 查看状态
pm2 status

# 查看日志
pm2 logs

# 设置开机自启
pm2 startup
pm2 save
```

### 使用 Docker 部署

```bash
# 构建镜像
docker build -t ai-teaching:latest .

# 运行容器
docker run -d \
  --name ai-teaching \
  -p 5000:5000 \
  -e DATABASE_URL=postgresql://postgres:password@postgres:5432/ai_teaching \
  -e MINIO_ENDPOINT=minio \
  --network ai-teaching-network \
  ai-teaching:latest

# 使用 docker-compose
docker-compose -f docker-compose.prod.yml up -d
```

### SSL/TLS 配置

使用 Let's Encrypt 免费证书：

```bash
# 安装 Certbot
sudo apt install -y certbot python3-certbot-nginx

# 获取证书
sudo certbot --nginx -d your-domain.com

# 自动续期
sudo certbot renew --dry-run
```

### 监控和告警

```bash
# 安装监控工具
pnpm add -D @sentry/node

# 配置 Sentry
# lib/monitoring/sentry.ts
import * as Sentry from "@sentry/node";

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
});
```

## 下一步

部署完成后，请阅读以下文档：

- 📖 [AGENTS.md](./AGENTS.md) - 开发规范
- ✅ [DEPLOYMENT_CHECKLIST.md](./DEPLOYMENT_CHECKLIST.md) - 部署检查清单
- 🚀 [LOCAL_MIGRATION_GUIDE.md](./LOCAL_MIGRATION_GUIDE.md) - 功能迁移指南
- 🔧 [LOCAL_DEPLOYMENT_LIMITATIONS.md](./LOCAL_DEPLOYMENT_LIMITATIONS.md) - 本地部署限制

## 技术支持

- 📧 Email: support@ai-teaching.com
- 💬 Discord: https://discord.gg/ai-teaching
- 🐛 Issues: https://github.com/your-org/ai-teaching/issues
- 📖 Documentation: https://docs.ai-teaching.com
