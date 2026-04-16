# 系统架构总览

## 系统定位

**AI 智能教学平台** 是一个基于 AI 的数字教材开发与教学管理平台，支持教师创建教材、生成 AI 课程，学生通过教材码加入学习。平台提供教材创作、作业考试、互动学习、实训场景、班级管理、开放麦讨论等全方位的教学支持。

---

## 核心价值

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

---

## 技术栈

### 前端
- **框架**: Next.js 16 (App Router)
- **UI 库**: React 19, shadcn/ui
- **语言**: TypeScript 5
- **样式**: Tailwind CSS 4
- **图表**: ECharts
- **AI SDK**: coze-coding-dev-sdk

### 后端
- **运行时**: Node.js 24
- **API**: RESTful API + SSE
- **认证**: JWT + HttpOnly Cookies
- **数据库**: PostgreSQL 15
- **缓存**: Redis 7
- **向量存储**: Qdrant 1.7
- **对象存储**: MinIO / OSS

### AI 服务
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

**依赖关系**:
- 依赖于: 无（最底层）
- 被依赖: 所有业务系统

---

### 2. 教学系统
**职责**: 提供教材创作、作业考试、互动学习的教学能力

**包含模块**:
- 教材创作系统
- 作业考试系统
- 互动学习系统

**详细文档**: [教学系统架构](TEACHING_SYSTEMS.md)

**依赖关系**:
- 依赖于: 核心系统、AI 服务、知识库服务
- 被依赖: 班级系统、学生端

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

**依赖关系**:
- 依赖于: 核心系统、AI 服务、知识库服务、教学系统
- 被依赖: 学生端、教师端

---

### 4. 资源与存储系统
**职责**: 提供资源管理、知识库、媒体存储的存储能力

**包含模块**:
- 资源库系统
- 书架知识库系统
- 媒体存储系统

**详细文档**: [资源与存储系统架构](RESOURCE_AND_STORAGE.md)

**依赖关系**:
- 依赖于: 媒体存储服务、知识库服务
- 被依赖: 所有需要资源存储的系统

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

**依赖关系**:
- 依赖于: 第三方 AI 服务（Coze、OpenAI、Stable Diffusion 等）
- 被依赖: 所有需要 AI 能力的系统

---

### 6. 监控告警系统
**职责**: 提供系统监控、业务监控、告警通知的运维能力

**包含模块**:
- 系统监控
- 业务监控
- 告警系统

**详细文档**: [监控告警系统架构](MONITORING_AND_ALERTING.md)

**依赖关系**:
- 依赖于: 所有系统（收集指标）
- 被依赖: 运维人员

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
│   │   ├── types/              # 类型定义
│   │   ├── utils/              # 工具函数
│   │   └── constants/          # 常量定义
│   ├── auth/                   # 认证模块
│   │   ├── auth-utils.ts       # 认证工具
│   │   ├── jwt.ts              # JWT 处理
│   │   └── types.ts            # 类型定义
│   ├── services/               # 业务服务
│   │   ├── tenant-service.ts   # 租户服务
│   │   ├── user-service.ts     # 用户服务
│   │   └── ...
│   ├── modules/                # 业务模块
│   │   ├── assignment/         # 作业模块
│   │   ├── interactive-learning/ # 互动学习模块
│   │   └── ...
│   ├── ai/                     # AI 服务
│   │   ├── llm/                # LLM 服务
│   │   ├── image/              # 图片生成服务
│   │   ├── tts/                # TTS 服务
│   │   └── ...
│   ├── knowledge/              # 知识库服务
│   │   ├── knowledge-service.ts
│   │   ├── vector-store/       # 向量存储
│   │   └── embeddings/         # 嵌入模型
│   ├── storage/                # 存储服务
│   │   ├── storage-service.ts
│   │   ├── oss-storage.ts
│   │   ├── local-storage.ts
│   │   └── minio-storage.ts
│   ├── monitoring/             # 监控服务
│   │   ├── metrics-collector.ts
│   │   ├── health-checker.ts
│   │   └── alert-manager.ts
│   └── utils/                  # 工具函数
├── public/                     # 静态资源
│   ├── images/                 # 图片资源
│   ├── fonts/                  # 字体资源
│   └── bookworm/               # 书虫 IP 形象
├── supabase/                   # Supabase 配置
│   └── migrations/             # 数据库迁移
│       ├── 20250701_complete_local_migration.sql
│       ├── 20250702_fix_initialization.sql
│       └── check_initialization.sql
├── docs/                       # 文档
│   ├── training-immersive-design.md
│   ├── training-system-architecture.md
│   └── ...
├── architecture/               # 架构文档
│   ├── SYSTEM_OVERVIEW.md      # 系统架构总览（本文档）
│   ├── README.md               # 架构总览
│   ├── CORE_SYSTEMS.md         # 核心系统架构
│   ├── TEACHING_SYSTEMS.md     # 教学系统架构
│   ├── TRAINING_AND_COLLABORATION.md # 实训与协作系统架构
│   ├── RESOURCE_AND_STORAGE.md # 资源与存储系统架构
│   ├── AI_AND_INTEGRATION.md   # AI 服务与集成系统架构
│   ├── MONITORING_AND_ALERTING.md # 监控告警系统架构
│   └── DEPLOYMENT.md           # 部署架构文档
├── .env.example                # 环境变量示例
├── docker-compose.dev.yml      # 开发环境 Docker Compose
├── docker-compose.prod.yml     # 生产环境 Docker Compose
├── Dockerfile                  # Docker 配置
├── quick-init.sh               # 快速初始化脚本
├── DOWNLOAD_AND_DEPLOY.md      # 项目下载与部署指南
├── DEPLOYMENT_CHECKLIST.md     # 部署检查清单
├── LOCAL_DEPLOYMENT_LIMITATIONS.md # 本地部署能力限制与解决方案
├── LOCAL_MIGRATION_GUIDE.md    # 快速迁移指南
├── INITIALIZATION_VERIFICATION.md # 初始化验证指南
└── CLEANUP_REPORT.md           # 项目清理报告
```

---

## 数据流

### 1. 教材生成流程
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

### 2. 实训场景生成流程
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

### 3. 知识库 RAG 检索流程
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

#### 用户事件
- `user.logged_in` - 用户登录
- `user.registered` - 用户注册
- `user.logout` - 用户登出

#### 业务事件
- `tenant.created` - 租户创建
- `textbook.published` - 教材发布
- `assignment.published` - 作业发布
- `scenario.published` - 场景发布
- `class.content.published` - 班级内容发布
- `assignment.submitted` - 作业提交

#### AI 事件
- `llm.called` - LLM 调用
- `image.generated` - 图片生成
- `tts.synthesized` - 语音合成
- `knowledge.searched` - 知识库搜索

#### 监控事件
- `alert.triggered` - 告警触发
- `system.error` - 系统错误
- `service.unhealthy` - 服务不健康

### 事件监听示例
```typescript
// 监听教材发布事件
eventBus.on('textbook.published', async (event) => {
  const { textbookId, tenantId } = event.payload;

  // 通知班级
  await notifyClasses(tenantId, textbookId);

  // 更新搜索索引
  await updateSearchIndex(textbookId);

  // 记录日志
  logger.info('Textbook published', { textbookId });
});
```

---

## 安全架构

### 认证机制
- **双重认证**: HttpOnly Cookies + Authorization Header
- **Token**: JWT (Access Token + Refresh Token)
- **密码**: bcrypt 哈希（salt rounds: 10）

### 授权机制
- **RBAC**: 基于角色的访问控制
- **权限**: 细粒度权限控制（功能权限 + 数据权限）
- **数据隔离**: 多租户数据隔离（tenant_id）

### 安全策略
- **HTTPS**: 强制 HTTPS
- **CORS**: 跨域资源共享控制
- **CSRF**: 跨站请求伪造防护
- **XSS**: 跨站脚本防护
- **Rate Limiting**: API 调用频率限制（15分钟1000次）

### 数据安全
- **加密**: 敏感数据加密存储
- **备份**: 每日自动备份
- **审计**: 操作日志审计

---

## 性能架构

### 缓存策略
- **内存缓存**: Redis 缓存热点数据（TTL: 1小时）
- **CDN 缓存**: 静态资源 CDN 加速
- **HTTP 缓存**: 浏览器缓存（Cache-Control: public, max-age=31536000）

### 优化策略
- **数据库优化**: 索引优化、查询优化、连接池（max: 20）
- **API 优化**: 批量查询、分页查询、流式响应
- **前端优化**: 代码分割、懒加载、图片优化

### 扩展策略
- **水平扩展**: 多实例负载均衡（Nginx）
- **垂直扩展**: 增加服务器资源（CPU、内存）
- **自动扩缩容**: Kubernetes HPA（CPU > 70% 扩容）

---

## 监控架构

### 监控指标

#### 系统指标
- **CPU 使用率**: 警告阈值 70%，严重阈值 90%
- **内存使用率**: 警告阈值 80%，严重阈值 95%
- **磁盘使用率**: 警告阈值 80%，严重阈值 90%
- **响应时间**: 警告阈值 1s，严重阈值 5s
- **错误率**: 警告阈值 5%，严重阈值 10%

#### 业务指标
- **总用户数**: 50,000
- **活跃用户数**: 45,000
- **总教材数**: 5,000
- **总作业数**: 20,000
- **总实训数**: 1,000

### 监控工具
- **应用监控**: PM2（进程管理、日志收集）
- **系统监控**: htop（系统资源监控）
- **日志监控**: tail -f（日志实时查看）

---

## 部署架构

### 部署方式
- **本地部署**: Docker Compose
- **生产部署**: Docker + Nginx
- **云服务部署**: 阿里云、腾讯云
- **集群部署**: Kubernetes

### 服务器配置
- **CPU**: 4 核心以上
- **内存**: 8GB 以上
- **磁盘**: 100GB 以上
- **网络**: 稳定网络连接

### 详细部署文档
- [部署架构文档](DEPLOYMENT.md)

---

## 扩展性

### 水平扩展
- **应用层**: 多实例负载均衡（Nginx）
- **数据库层**: 读写分离、分库分表
- **缓存层**: Redis 集群

### 垂直扩展
- **增加 CPU 核心数**: 4 → 8 核心
- **增加内存容量**: 16 → 32 GB
- **增加磁盘空间**: 500 → 1000 GB

### 功能扩展
- **自定义 AI 提供商**: 注册自定义 LLM、图片生成、TTS 提供商
- **自定义存储适配器**: 注册自定义存储适配器（S3、Azure Blob）
- **自定义搜索引擎**: 注册自定义搜索引擎（Elasticsearch、MeiliSearch）

---

## 最佳实践

### 1. 代码规范
- **编码规范**: Airbnb JavaScript Style Guide
- **类型检查**: TypeScript 严格模式
- **代码格式化**: Prettier
- **代码检查**: ESLint

### 2. 错误处理
- **错误分类**: ValidationError、NotFoundError、AuthorizationError
- **错误日志**: 记录错误堆栈、上下文信息
- **错误通知**: 关键错误发送告警通知

### 3. 日志记录
- **日志级别**: INFO、WARN、ERROR
- **日志格式**: JSON 格式（结构化日志）
- **日志存储**: 本地文件 + 远程日志服务

### 4. 测试策略
- **单元测试**: Jest
- **集成测试**: Supertest
- **E2E 测试**: Playwright

---

## 版本信息

- **版本**: v4.0
- **发布日期**: 2025-01-20
- **维护者**: AI 智能教学平台团队

---

## 相关文档

- [架构总览](README.md)
- [核心系统架构](CORE_SYSTEMS.md)
- [教学系统架构](TEACHING_SYSTEMS.md)
- [实训与协作系统架构](TRAINING_AND_COLLABORATION.md)
- [资源与存储系统架构](RESOURCE_AND_STORAGE.md)
- [AI 服务与集成系统架构](AI_AND_INTEGRATION.md)
- [监控告警系统架构](MONITORING_AND_ALERTING.md)
- [部署架构文档](DEPLOYMENT.md)
- [项目下载与部署指南](DOWNLOAD_AND_DEPLOY.md)
- [部署检查清单](DEPLOYMENT_CHECKLIST.md)
- [本地部署能力限制与解决方案](LOCAL_DEPLOYMENT_LIMITATIONS.md)
- [快速迁移指南](LOCAL_MIGRATION_GUIDE.md)
- [初始化验证指南](INITIALIZATION_VERIFICATION.md)
- [项目清理报告](CLEANUP_REPORT.md)

---

## 联系方式

如有问题或建议，请联系：
- 邮箱: support@ai-teaching.com
- 文档: https://docs.ai-teaching.com
- GitHub: https://github.com/ai-teaching/platform
