# 系统架构总览

## 文档导航

### 核心文档
- [系统架构总览](#系统架构总览) (本文档)
- [核心系统架构](CORE_SYSTEMS.md) - 认证授权、多租户、用户管理
- [教学系统架构](TEACHING_SYSTEMS.md) - 教材、作业、互动学习
- [实训与协作系统架构](TRAINING_AND_COLLABORATION.md) - 实训广场、实训场景、班级管理、线下授课、开放麦
- [资源与存储系统架构](RESOURCE_AND_STORAGE.md) - 资源库、书架知识库、媒体存储
- [AI 服务与集成系统架构](AI_AND_INTEGRATION.md) - LLM、图片生成、TTS、知识库、搜索
- [监控告警系统架构](MONITORING_AND_ALERTING.md) - 系统监控、业务监控、告警系统
- [部署架构文档](DEPLOYMENT.md) - 本地部署、Docker 部署、生产环境部署

---

## 系统概览

### 项目简介
**AI 智能教学平台** 是一个基于 AI 的数字教材开发与教学管理平台，支持教师创建教材、生成 AI 课程，学生通过教材码加入学习。平台提供教材创作、作业考试、互动学习、实训场景、班级管理、开放麦讨论等全方位的教学支持。

### 核心价值
1. **AI 赋能教学**：利用 LLM 自动生成教材大纲、内容、题目，降低教师备课成本
2. **沉浸式学习**：通过实训场景和多角色互动，提供沉浸式学习体验
3. **协作教学**：支持多教师协作、班级管理、线下授课，提升教学效率
4. **知识沉淀**：通过书架知识库实现用户知识沉淀和 RAG 检索

---

## 整体架构

### 架构分层

```
┌─────────────────────────────────────────────────────────────┐
│                        前端层                                │
│  Next.js 16 + React 19 + TypeScript 5 + Tailwind CSS 4      │
│  shadcn/ui + ECharts + coze-coding-dev-sdk                   │
└─────────────────────────────────────────────────────────────┘
                           │
                           ↓ HTTP/WebSocket
┌─────────────────────────────────────────────────────────────┐
│                        API 层                                │
│  RESTful API + SSE (Server-Sent Events)                      │
│  认证授权 API + 业务 API + 管理 API                          │
└─────────────────────────────────────────────────────────────┘
                           │
                           ↓
┌─────────────────────────────────────────────────────────────┐
│                      业务服务层                               │
│  核心系统   │  教学系统  │  实训系统  │  资源系统            │
└─────────────────────────────────────────────────────────────┘
                           │
                           ↓
┌─────────────────────────────────────────────────────────────┐
│                      基础服务层                               │
│  AI 服务   │  存储服务  │  搜索服务  │  监控服务             │
└─────────────────────────────────────────────────────────────┘
                           │
                           ↓
┌─────────────────────────────────────────────────────────────┐
│                      数据存储层                               │
│  PostgreSQL  │  Redis  │  Qdrant  │  MinIO                   │
└─────────────────────────────────────────────────────────────┘
```

### 技术栈

#### 前端
- **框架**: Next.js 16 (App Router)
- **UI 库**: React 19, shadcn/ui
- **语言**: TypeScript 5
- **样式**: Tailwind CSS 4
- **图表**: ECharts
- **AI SDK**: coze-coding-dev-sdk

#### 后端
- **运行时**: Node.js 24
- **API**: RESTful API + SSE
- **认证**: JWT + HttpOnly Cookies
- **数据库**: PostgreSQL 15
- **缓存**: Redis 7
- **向量存储**: Qdrant 1.7
- **对象存储**: MinIO / OSS

#### AI 服务
- **LLM**: Coze 内置模型 / OpenAI / Claude / DeepSeek / Qwen / Kimi
- **图片生成**: Coze / Stable Diffusion / Midjourney
- **TTS**: Coze / Azure / Edge
- **知识库**: Coze / Qdrant
- **搜索**: Elasticsearch / MeiliSearch

---

## 子系统

### 1. 核心系统
**职责**: 提供认证授权、多租户、用户管理的基础能力

**包含模块**:
- 认证授权系统
- 多租户系统
- 用户管理系统

**详细文档**: [核心系统架构](CORE_SYSTEMS.md)

---

### 2. 教学系统
**职责**: 提供教材创作、作业考试、互动学习的教学能力

**包含模块**:
- 教材创作系统
- 作业考试系统
- 互动学习系统

**详细文档**: [教学系统架构](TEACHING_SYSTEMS.md)

---

### 3. 实训与协作系统
**职责**: 提供实训场景、班级管理、线下授课、开放麦讨论的协作能力

**包含模块**:
- 实训广场系统
- 实训场景系统
- 班级管理系统
- 线下授课系统
- 开放麦系统

**详细文档**: [实训与协作系统架构](TRAINING_AND_COLLABORATION.md)

---

### 4. 资源与存储系统
**职责**: 提供资源管理、知识库、媒体存储的存储能力

**包含模块**:
- 资源库系统
- 书架知识库系统
- 媒体存储系统

**详细文档**: [资源与存储系统架构](RESOURCE_AND_STORAGE.md)

---

### 5. AI 服务与集成系统
**职责**: 提供统一的 AI 能力接口（LLM、图片生成、TTS、知识库、搜索）

**包含模块**:
- LLM 服务系统
- 图片生成服务
- TTS 语音合成服务
- 知识库服务
- 搜索服务

**详细文档**: [AI 服务与集成系统架构](AI_AND_INTEGRATION.md)

---

### 6. 监控告警系统
**职责**: 提供系统监控、业务监控、告警通知的运维能力

**包含模块**:
- 系统监控
- 业务监控
- 告警系统

**详细文档**: [监控告警系统架构](MONITORING_AND_ALERTING.md)

---

## 目录结构

### 项目根目录
```
ai-teaching-platform/
├── app/                        # Next.js App Router
│   ├── api/                    # API 路由
│   │   ├── auth/               # 认证相关 API
│   │   ├── admin/              # 管理员 API
│   │   ├── users/              # 用户管理 API
│   │   ├── textbooks/          # 教材 API
│   │   ├── assignments/        # 作业 API
│   │   ├── training/           # 实训 API
│   │   ├── classroom/          # 班级 API
│   │   ├── resources/          # 资源 API
│   │   ├── bookshelf/          # 书架 API
│   │   ├── knowledge/          # 知识库 API
│   │   ├── monitoring/         # 监控 API
│   │   └── data/               # 数据导出/导入 API
│   ├── admin/                  # 管理后台
│   ├── login/                  # 登录页
│   ├── teacher/                # 教师端
│   ├── student/                # 学生端
│   └── platform/               # 平台管理
├── lib/                        # 核心库
│   ├── core/                   # 核心工具
│   ├── auth/                   # 认证模块
│   ├── services/               # 业务服务
│   ├── modules/                # 业务模块
│   ├── ai/                     # AI 服务
│   ├── knowledge/              # 知识库服务
│   ├── storage/                # 存储服务
│   ├── monitoring/             # 监控服务
│   └── utils/                  # 工具函数
├── public/                     # 静态资源
├── supabase/                   # Supabase 配置
│   └── migrations/             # 数据库迁移
├── docs/                       # 文档
├── architecture/               # 架构文档
├── .env.example                # 环境变量示例
├── docker-compose.dev.yml      # 开发环境 Docker Compose
├── docker-compose.prod.yml     # 生产环境 Docker Compose
└── Dockerfile                  # Docker 配置
```

---

## 数据流

### 教材生成流程
```
用户创建教材
    ↓
调用 LLM 生成大纲
    ↓
创建章节数据
    ↓
逐章生成内容（流式）
    ↓
生成封面
    ↓
生成知识图谱
    ↓
保存到数据库
    ↓
发布教材
```

### 实训场景生成流程
```
用户创建实训
    ↓
创建任务
    ↓
加入队列
    ↓
分析需求
    ↓
生成场景大纲
    ↓
生成角色（LLM + 图片）
    ↓
生成任务
    ↓
生成工具和道具
    ↓
保存场景
    ↓
触发完成事件
```

### 知识库 RAG 检索流程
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
调用 LLM
    ↓
返回答案
```

---

## 事件系统

### 事件类型
- `user.logged_in` - 用户登录
- `user.registered` - 用户注册
- `tenant.created` - 租户创建
- `textbook.published` - 教材发布
- `assignment.published` - 作业发布
- `scenario.published` - 场景发布
- `class.content.published` - 班级内容发布
- `llm.called` - LLM 调用
- `image.generated` - 图片生成
- `alert.triggered` - 告警触发

### 事件监听
```typescript
// 监听事件
eventBus.on('textbook.published', async (event) => {
  // 通知班级
  await notifyClasses(event.payload.textbookId);
  // 更新搜索索引
  await updateSearchIndex(event.payload.textbookId);
});
```

---

## 安全架构

### 认证机制
- **双重认证**: HttpOnly Cookies + Authorization Header
- **Token**: JWT (Access Token + Refresh Token)
- **密码**: bcrypt 哈希

### 授权机制
- **RBAC**: 基于角色的访问控制
- **权限**: 细粒度权限控制
- **数据隔离**: 多租户数据隔离

### 安全策略
- **HTTPS**: 强制 HTTPS
- **CORS**: 跨域资源共享控制
- **CSRF**: 跨站请求伪造防护
- **XSS**: 跨站脚本防护
- **Rate Limiting**: API 调用频率限制

---

## 性能架构

### 缓存策略
- **内存缓存**: Redis 缓存热点数据
- **CDN 缓存**: 静态资源 CDN 加速
- **HTTP 缓存**: 浏览器缓存

### 优化策略
- **数据库优化**: 索引优化、查询优化
- **API 优化**: 批量查询、分页查询
- **前端优化**: 代码分割、懒加载

### 扩展策略
- **水平扩展**: 多实例负载均衡
- **垂直扩展**: 增加服务器资源
- **自动扩缩容**: Kubernetes HPA

---

## 监控架构

### 监控指标
- **系统指标**: CPU、内存、磁盘、网络
- **应用指标**: 请求、响应时间、错误率
- **业务指标**: 用户、内容、转化

### 监控工具
- **应用监控**: PM2
- **系统监控**: htop
- **日志监控**: tail -f

---

## 部署架构

### 部署方式
- **本地部署**: Docker Compose
- **生产部署**: Docker + Nginx
- **云服务部署**: 阿里云、腾讯云
- **集群部署**: Kubernetes

### 部署文档
- [部署架构文档](DEPLOYMENT.md) - 详细的部署指南

---

## 扩展性

### 水平扩展
- **应用层**: 多实例负载均衡
- **数据库层**: 读写分离、分库分表
- **缓存层**: Redis 集群

### 垂直扩展
- **增加 CPU 核心数**
- **增加内存容量**
- **增加磁盘空间**

### 功能扩展
- **自定义 AI 提供商**: 注册自定义 LLM、图片生成、TTS 提供商
- **自定义存储适配器**: 注册自定义存储适配器
- **自定义搜索引擎**: 注册自定义搜索引擎

---

## 总结

本系统架构文档提供了完整的系统架构说明，包括核心系统、教学系统、实训与协作系统、资源与存储系统、AI 服务与集成系统、监控告警系统和部署架构。通过模块化的设计和清晰的依赖关系，实现了系统的可维护性、可扩展性和可扩展性。

如需了解更多详情，请参考各子系统的详细架构文档。
