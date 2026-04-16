<div align="center">

  <h1>🎓 AI智能教学平台</h1>

  **AI赋能教学，智慧创造未来**

  <p>
    <a href="https://github.com/your-org/ai-teaching/stargazers">
      <img src="https://img.shields.io/github/stars/your-org/ai-teaching?style=for-the-badge" alt="GitHub Stars">
    </a>
    <a href="https://github.com/your-org/ai-teaching/issues">
      <img src="https://img.shields.io/github/issues/your-org/ai-teaching?style=for-the-badge" alt="GitHub Issues">
    </a>
    <a href="./LICENSE">
      <img src="https://img.shields.io/github/license/your-org/ai-teaching?style=for-the-badge" alt="License">
    </a>
  </p>

  <p>
    <a href="#-功能特性">功能特性</a> •
    <a href="#-快速开始">快速开始</a> •
    <a href="#-技术栈">技术栈</a> •
    <a href="#-部署指南">部署指南</a> •
    <a href="#-文档">文档</a>
  </p>

</div>

---

## 📋 项目简介

**AI智能教学平台**是一个完整的 AI 驱动的教育管理系统，支持教材创作、实训教学、班级管理、在线考试等全流程教学活动。

### 核心能力

- 📚 **智能教材创作** - AI 自动生成大纲、内容、习题、封面
- 🎮 **沉浸式实训** - 多角色互动场景，任务驱动学习
- 👥 **班级管理** - 多教师协作，学生管理，内容发布
- 📝 **作业考试** - AI 出题，自动评分，智能评价
- 🎓 **能力评估** - 10 维能力模型，专业画像
- 🤖 **智能助教** - 基于 RAG 的知识库问答
- 📊 **学习分析** - 学习仪表盘，进度追踪
- 🔐 **多租户系统** - 学校、学院、专业多级管理

---

## ✨ 功能特性

### 教师端

| 功能 | 描述 |
|------|------|
| 教材创作 | AI 生成大纲、内容、图谱、封面 |
| 班级管理 | 创建班级、添加学生、发布内容 |
| 作业考试 | AI 出题、自动评分、人工评分 |
| 线下授课 | 课堂互动、签到、投票、测验 |
| 资源库 | 上传资源、AI 生图、标签分类 |
| 用户书架 | 知识库管理、RAG 检索 |
| 开放麦 | 多角色讨论、自动纪要、可视化报告 |

### 学生端

| 功能 | 描述 |
|------|------|
| 教材学习 | 阅读教材、智能助教、答题练习 |
| 实训学习 | 沉浸式场景、角色互动、任务完成 |
| 作业考试 | 在线答题、查看成绩、错题本 |
| 学习分析 | 学习仪表盘、能力画像、进度追踪 |
| 笔记管理 | 记录笔记、整理复习 |

### 管理端

| 功能 | 描述 |
|------|------|
| 平台管理 | 租户管理、用户管理、权限管理 |
| 学校管理 | 组织架构、专业建设、课程管理 |
| 数据分析 | 使用统计、学习分析、教学评估 |

---

## 🚀 快速开始

### 系统要求

- **Node.js** >= 20
- **pnpm** >= 8
- **Docker** >= 24.0
- **Docker Compose** >= 2.20

### 一键部署

```bash
# 1. 克隆项目
git clone https://github.com/your-org/ai-teaching.git
cd ai-teaching

# 2. 配置环境变量
cp .env.example .env.local
# 编辑 .env.local 配置数据库、存储、AI 服务等

# 3. 启动依赖服务
docker-compose up -d

# 4. 执行数据库迁移
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/20250701_complete_local_migration.sql

# 5. 安装依赖并启动
pnpm install
pnpm dev

# 6. 访问应用
open http://localhost:5000
```

### 快速配置（最小配置）

在 `.env.local` 中配置：

```bash
# 数据库
DATABASE_URL=postgresql://postgres:postgres123@localhost:5432/ai_teaching

# 存储
STORAGE_TYPE=minio
MINIO_ENDPOINT=localhost
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin123

# AI 模型（至少配置一个）
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxx
# 或
OPENAI_API_KEY=sk-xxxxxxxxxxxx

# TTS
EDGE_TTS_ENABLED=true

# 知识库
QDRANT_URL=http://localhost:6333
```

### 初始化系统

1. 访问 http://localhost:5000/admin/init
2. 创建平台管理员账号
3. 登录系统开始使用

---

## 📁 项目结构

```
ai-teaching/
├── app/                          # Next.js App Router
│   ├── api/                      # API 路由
│   │   ├── admin/                # 管理员 API
│   │   ├── auth/                 # 认证 API
│   │   ├── data/                 # 数据导出/导入 API
│   │   └── ...
│   ├── admin/                    # 管理后台页面
│   ├── teacher/                  # 教师端页面
│   └── student/                  # 学生端页面
├── src/                          # 源代码
│   ├── components/               # React 组件
│   ├── lib/                      # 工具库
│   └── storage/                  # 数据存储
├── supabase/migrations/          # 数据库迁移脚本
│   ├── 20250701_complete_local_migration.sql  # 完整迁移脚本
│   ├── 20250702_fix_initialization.sql        # 修复脚本
│   └── check_initialization.sql              # 检查脚本
├── docs/                         # 文档
│   ├── DATA_MIGRATION_API.md     # 数据迁移 API 文档
│   ├── architecture/             # 架构文档
│   └── sql/                      # SQL 脚本
├── AGENTS.md                     # 开发规范
├── README.md                     # 项目说明
├── DEPLOYMENT_CHECKLIST.md       # 部署检查清单
├── DOWNLOAD_AND_DEPLOY.md        # 下载与部署指南
├── INITIALIZATION_VERIFICATION.md # 初始化验证指南
├── LOCAL_DEPLOYMENT_LIMITATIONS.md # 本地部署限制
├── LOCAL_MIGRATION_GUIDE.md      # 快速迁移指南
├── quick-init.sh                 # 快速初始化脚本
├── docker-compose.yml            # Docker Compose 配置
└── .env.example                  # 环境变量模板
```

---

## 🛠 技术栈

### 前端

- **框架**: Next.js 16 (App Router)
- **语言**: React 19 + TypeScript 5
- **UI 组件**: shadcn/ui (Radix UI)
- **样式**: Tailwind CSS 4
- **图表**: echarts-for-react
- **状态管理**: React Context + Zustand

### 后端

- **API**: Next.js API Routes
- **数据库**: PostgreSQL
- **ORM**: Prisma
- **认证**: JWT + HttpOnly Cookies
- **缓存**: Redis

### AI 服务

- **LLM**: OpenAI / Anthropic / DeepSeek / Kimi / Ollama
- **图片生成**: DALL-E / Stable Diffusion
- **语音合成**: Azure TTS / Edge-TTS
- **知识库**: Qdrant + Sentence-Transformers
- **搜索**: Google / Bing / DuckDuckGo

### 基础设施

- **对象存储**: MinIO (S3 兼容)
- **容器**: Docker + Docker Compose
- **反向代理**: Nginx
- **进程管理**: PM2

---

## 📚 部署指南

### 开发环境

```bash
# 使用 Docker Compose 启动所有依赖服务
docker-compose up -d

# 启动开发服务器
pnpm dev
```

访问 http://localhost:5000

### 生产环境

#### 使用 Docker Compose

```bash
# 使用生产环境配置
docker-compose -f docker-compose.prod.yml up -d
```

#### 使用 PM2

```bash
# 构建
pnpm build

# 启动
pm2 start ecosystem.config.js
```

#### 使用 Nginx

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
    }
}
```

### 详细文档

- 🚀 [下载与部署指南](./DOWNLOAD_AND_DEPLOY.md) - 完整部署流程
- ✅ [部署检查清单](./DEPLOYMENT_CHECKLIST.md) - 部署验证清单
- 🔧 [快速迁移指南](./LOCAL_MIGRATION_GUIDE.md) - 功能迁移指南
- ⚠️ [本地部署限制](./LOCAL_DEPLOYMENT_LIMITATIONS.md) - 能力与限制
- 📖 [数据迁移 API](./docs/DATA_MIGRATION_API.md) - 数据导出/导入

---

## 📖 文档

### 开发文档

- [AGENTS.md](./AGENTS.md) - 开发规范和架构说明
- [API 文档](./docs/API.md) - API 接口文档
- [数据库 Schema](./src/storage/database/shared/schema.ts) - 数据模型

### 功能文档

- [多租户系统](./docs/MULTI_TENANT.md) - 租户管理
- [班级管理](./docs/CLASS_MANAGEMENT.md) - 班级功能
- [作业考试](./docs/ASSIGNMENT_SYSTEM.md) - 作业考试
- [开放麦系统](./docs/OPENMIC_SYSTEM.md) - 开放麦功能
- [实训系统](./docs/TRAINING_SYSTEM.md) - 实训场景
- [能力评估](./docs/CAPABILITY_MODEL.md) - 能力模型

### 设计文档

- [设计系统](./docs/DESIGN_SYSTEM.md) - UI 设计规范
- [数据库迁移](./supabase/migrations/) - 数据库迁移脚本
- [部署架构](./docs/DEPLOYMENT_ARCHITECTURE.md) - 部署架构

---

## 🤝 贡献指南

欢迎贡献！请遵循以下步骤：

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 创建 Pull Request

### 代码规范

- 遵循 [Airbnb JavaScript Style Guide](https://github.com/airbnb/javascript)
- 使用 TypeScript 严格模式
- 编写单元测试
- 更新相关文档

---

## 📄 许可证

本项目采用 [AGPL-3.0 许可证](./LICENSE)。

---

## 💬 社区与支持

- 🐛 [问题反馈](https://github.com/your-org/ai-teaching/issues)
- 💡 [功能建议](https://github.com/your-org/ai-teaching/discussions)
- 📖 [Wiki](https://github.com/your-org/ai-teaching/wiki)
- 📧 Email: support@ai-teaching.com

---

## 🙏 致谢

感谢所有为本项目做出贡献的开发者！

特别感谢：

- [OpenMAIC](https://github.com/THU-MAIC/OpenMAIC) - 提供多智能体课堂系统
- [Next.js](https://nextjs.org/) - 强大的 React 框架
- [shadcn/ui](https://ui.shadcn.com/) - 优美的 UI 组件库
- [Prisma](https://www.prisma.io/) - 现代化的 ORM

---

## 🌟 Star History

[![Star History Chart](https://api.star-history.com/svg?repos=your-org/ai-teaching&type=Date)](https://star-history.com/#your-org/ai-teaching&Date)

---

<div align="center">

  **如果觉得这个项目对你有帮助，请给我们一个 ⭐️**

  Made with ❤️ by AI Teaching Team

</div>
