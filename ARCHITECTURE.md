# OpenGrow 系统架构改造方案

> 本文档描述当前系统的架构问题诊断、新架构设计、以及改造路线图。
> 供二次开发团队理解"为什么改造"和"怎么改造"。

---

## 一、当前系统架构诊断

### 1.1 系统来源

当前项目由 **4 个独立系统合并** 而成，合并时缺乏统一的集成层：

| 系统 | 核心模块 | 独立架构特征 |
|------|---------|------------|
| AI 教学平台核心 | 教材创建/阅读/章节管理 | Supabase 直连，最早的基础系统 |
| OpenMAIC | 互动课堂（Stage/Scene 播放器） | **IndexedDB 为主存储**，Supabase 异步同步 |
| 实训系统 | 沉浸式实训场景（PTC-Agent） | 独立数据模型（TrainingScenario/Task），与 OpenMAIC 完全不同 |
| 班级管理 + 作业考试 | 班级/作业/考试/权限 | v3.2 后加，独立迁移脚本 |

### 1.2 核心问题

#### 问题 1：存储双轨 — 最大 bug 源头

```
教材系统：API → Supabase → 完成
OpenMAIC：前端 → IndexedDB → 异步 fetch /api/classroom/save → Supabase

同一个"课堂"数据，两条完全独立的读写路径：
- 写入：先写 IndexedDB，异步同步到 Supabase（失败了只 warn，数据丢失）
- 读取：先读 IndexedDB，fallback 到 Supabase
- 换浏览器/清缓存 → 数据消失（学生以为被删了）
- authorId 覆盖 bug（IndexedDB 写入没传 author_id → 覆盖为 undefined → 查不到）
```

**已发生的生产事故**：
- 课堂历史"点一个少一个"：`saveToStorage()` 没传 `author_id`，IndexedDB 中 `authorId` 被覆盖为 `undefined`，`listStages()` 严格过滤后查不到
- 跨设备数据丢失：教师换电脑后历史课堂全消失
- 同步失败静默吞错：`/api/classroom/save` 失败只 `log.warn`，用户无感知

#### 问题 2：权限与业务耦合 — 改一个漏一个

```
数据库层：
  roles (6条) → permissions (34条) → role_permissions (128条) → user_roles (27条)
  完整的 RBAC 体系已建好

业务 API 层：
  if (user_type === 'teacher' || user_type === 'platform_admin')  // 硬编码
  if (user_type === 'student')                                    // 到处散落
  // 几乎没有 API 查 RBAC 表做权限判断

认证方式不统一：
  verifyToken()          → platform 管理类 API
  getCurrentUserIdFromRequest() → classroom、grades 等
  classService.checkPermission() → 班级管理 API
  searchParams 取 userId       → textbooks 等旧 API（无认证！）

前端守卫 vs 后端校验是两套独立逻辑：
  前端 RoleGuard 组件 → 检查 localStorage → 隐藏/显示 UI
  后端 if/else → 检查 user_type → 返回 403
  两边判断不一致 → 前端能看到按钮但后端拒绝，或前端藏了但后端没拦截
```

#### 问题 3：数据模型分裂 — "未知资源"的根因

```
class_contents 表：content_type 有 textbook/training/classroom/assignment/exam
但每种类型的详情查询散落在各个 API 里：

  教师端 API：只查 textbook + training（2种） → classroom 显示"未知内容"
  学生端 API：查 textbook + training + classroom（3种） → assignment 不显示
  平台端 API：自己又写了一套

  查不到关联记录时：
  教师端：content_detail = null → 显示"未知内容"
  学生端：返回 null → filter(Boolean) 过滤掉 → 学生看不到
```

#### 问题 4：API 风格各异 — 同一功能多处实现

```
班级内容详情：
  /api/teacher/classes/[id]/contents → 教师 API（查2种类型）
  /api/student/classes/[id]         → 学生 API（查3种类型）
  同一个 class_contents 表，两个 API 各写各的详情查询逻辑

教材列表：
  /api/textbooks?role=teacher → 返回 textbook（单数）
  前端访问 item.textbooks（复数）→ TypeError: Cannot read properties of undefined

课堂权限：
  /api/classroom/access → 我新写的，手写 user_type 判断
  /api/classroom?id=xxx → 后来加的，又写了一遍同样的判断
  两处逻辑复制粘贴，加一种角色要改 N 处
```

#### 问题 5：无自动化测试 — 改 bug 变成造 bug

```
0 个单元测试
0 个集成测试
0 个 E2E 测试

每次改动验证方式：手动 curl + 肉眼看页面
回归全靠运气 → 改 A 坏 B 成为常态
```

### 1.3 问题总结

| 问题类别 | 根因 | 后果 |
|---------|------|------|
| 存储 | IndexedDB + Supabase 双写无主从 | 数据丢失、同步失败、字段覆盖 |
| 权限 | RBAC 表有但不用，硬编码 user_type | 改权限逻辑永远改不全 |
| 数据模型 | 同一实体多处定义 | 字段名不一致、类型对不上 |
| API | 同功能多处实现 | 查询类型对不齐、遗漏类型 |
| 测试 | 零测试覆盖 | 无法回归验证、改 bug 造 bug |

**核心结论**：不是某个模块的问题，是架构层面缺乏统一的集成层。4 套系统"物理合并"但"逻辑未合并"。

---

## 二、新系统架构设计

### 2.1 设计原则

1. **数据库为唯一真相源** — 废弃 IndexedDB 作为主存储，降级为只读缓存
2. **BFF 网关为唯一入口** — 认证/授权/限流统一在网关完成
3. **服务间松耦合** — 通过事件总线通信，不直接调用内部实现
4. **统一内容模型** — 所有内容类型有统一抽象，不再各查各的表
5. **AI 能力基础设施化** — 业务只说"我要什么"，不关心底层模型

### 2.2 整体架构图

```
┌──────────────────────────────────────────────────────────────┐
│                            前端                               │
│              Next.js（SSR + 静态页面 + 客户端路由）              │
└──────────────────────────┬───────────────────────────────────┘
                           │
                    ┌──────▼──────┐
                    │  API 网关    │  ← 唯一入口
                    │  认证/授权/   │     BFF 模式
                    │  限流/日志   │
                    └──────┬──────┘
                           │
       ┌───────────┬───────┼───────────┬───────────┐
       │           │       │           │           │
┌──────▼─────┐┌────▼────┐┌─▼──────┐┌───▼────┐┌────▼─────┐
│  身份服务   ││ 内容服务 ││ 教学服务 ││评估服务 ││ AI Gateway │
│ identity   ││ content ││teaching││assess  ││  (独立进程) │
└──────┬─────┘└────┬────┘└──┬─────┘└───┬────┘└────┬─────┘
       │           │        │          │          │
       └───────────┴────────┴──────────┴──────────┘
                           │
                    ┌──────▼──────┐
                    │  基础设施层   │
                    │  PG/Redis/   │
                    │  OSS/MQ     │
                    └─────────────┘
```

### 2.3 BFF 网关 — 唯一入口

**职责**：认证 → 授权 → 路由 → 限流 → 日志

```typescript
// 网关中间件
export async function gateway(request: Request) {
  // 1. 认证（唯一认证点）
  const user = await verifyToken(request);
  if (!user) return Response.json({ error: '未登录' }, { status: 401 });

  // 2. 授权（查 RBAC 表，非硬编码）
  const permission = routePermissionMap[request.path];
  const allowed = await checkPermission(user.roles, permission);
  if (!allowed) return Response.json({ error: '无权限' }, { status: 403 });

  // 3. 注入上下文，转发到业务服务
  return forward(request, {
    headers: {
      'X-User-Id': user.id,
      'X-Tenant-Id': user.tenantId,
      'X-Roles': user.roles.join(','),
    },
  });
}
```

**关键原则**：
- 业务服务收到的请求**一定已认证已授权**
- 业务服务**零认证代码**
- 加新角色只需改 RBAC 表，不改业务代码

### 2.4 五个业务服务

#### 服务划分

| 服务 | 域 | 核心实体 | 技术选型 |
|------|---|---------|---------|
| **identity** | 身份域 | User, Role, Permission, Org | Hono + DrizzleORM |
| **content** | 内容域 | Textbook, Chapter, Classroom, Resource | Hono + DrizzleORM |
| **teaching** | 教学域 | Class, TrainingScenario, LearningRecord | Hono + DrizzleORM |
| **assessment** | 评估域 | Assignment, Submission, CapabilityProfile | Hono + DrizzleORM |
| **ai-gateway** | AI域 | Model, Quota, TokenLog | Go 或 Hono |

#### 目录结构

```
teaching-platform/
├── apps/
│   ├── web/                    # Next.js 前端
│   ├── gateway/                # API 网关（Hono）
│   ├── identity/               # 身份服务
│   ├── content/                # 内容服务
│   ├── teaching/               # 教学服务
│   ├── assessment/             # 评估服务
│   └── ai-gateway/             # AI 网关
│
├── packages/
│   ├── shared-types/           # 共享类型定义（唯一真相源）
│   ├── shared-utils/           # 共享工具函数
│   └── database/               # 数据库 Schema + 迁移
│
├── docker-compose.yml          # 一键启动
├── turbo.json                  # Turborepo 构建
└── pnpm-workspace.yaml         # Monorepo
```

### 2.5 服务间通信 — 事件总线

**核心原则**：服务间不直接调用内部实现，通过事件通信

```
┌──────────┐  textbook.published  ┌──────────┐
│  内容服务  │ ──────────────────→ │  教学服务  │
│          │                      │          │
│          │ ←──────────────────  │          │
└──────────┘  class.student_joined └──────────┘

事件列表：
├── user.registered           → 身份服务发布
├── textbook.published        → 内容服务发布 → 教学服务订阅
├── classroom.published       → 内容服务发布 → 教学服务订阅
├── class.student_joined      → 教学服务发布 → 内容服务订阅（授权访问）
├── training.completed        → 教学服务发布 → 评估服务订阅
├── assignment.submitted      → 评估服务发布 → 教学服务订阅
└── model.token_consumed      → AI Gateway 发布 → 运营服务订阅
```

**实现方式**：
- 单机：Redis Pub/Sub
- 多机：RabbitMQ / Kafka
- 关键：比内存事件总线可靠，跨进程、跨实例

### 2.6 数据存储 — Schema 隔离

```
PostgreSQL（同一实例，Schema 隔离）

identity schema:
  ├── users, user_accounts, user_sessions
  ├── roles, permissions, user_roles, role_permissions
  └── organizations

content schema:
  ├── textbooks, chapters, resources
  └── classrooms, classroom_scenes
    （课堂的 Stage/Scene JSON 直接存 DB，IndexedDB 降级为只读缓存）

teaching schema:
  ├── teaching_classes, class_students, class_teachers
  ├── class_contents（只存引用 ID + 标题，详情走 ContentRef API）
  ├── training_scenarios
  └── learning_records

assessment schema:
  ├── assignments, submissions
  └── capability_profiles, evaluation_records

operation schema:
  ├── tenants
  ├── token_usage_logs, tenant_quotas
  ├── ai_model_configs
  └── error_reports
```

**跨服务数据访问规则**：
- ❌ 内容服务直接 `SELECT * FROM teaching.classes`
- ✅ 内容服务调教学服务 API `GET /internal/classes?userId=xxx`
- ✅ 或订阅 `class.student_joined` 事件

### 2.7 统一内容模型 — 根治"未知资源"

```typescript
// packages/shared-types/content.ts

/** 所有内容类型的统一抽象 */
interface ContentRef {
  id: string;
  type: 'textbook' | 'classroom' | 'training' | 'assignment';
  title: string;           // 必填！发布时强制填写
  summary: string;
  coverUrl: string | null;
  authorId: string;
  tenantId: string;
  createdAt: string;
}

// 内容服务提供统一查询
// GET /internal/content/resolve?ids=id1,id2,id3
// 返回 ContentRef[] — 不管底层是教材还是课堂

// 教学服务不再需要知道每种类型怎么查详情
// 一个 API 搞定所有内容的标题和封面
```

### 2.8 AI Gateway — 独立进程

```
为什么单独拆出 AI Gateway：

1. 性能隔离
   AI 流式生成单次持续 30秒-5分钟，占住 HTTP 连接
   Node.js 单线程，10 个并发流式请求就可能阻塞事件循环
   拆出后普通 CRUD 请求不受 AI 请求影响

2. 独立扩容
   课堂高峰期只需扩 AI Gateway，不扩其他服务
   AI 进程挂了，平台其他功能正常

3. 统一计量
   所有 AI 调用走 Gateway，Token 计量天然统一
   业务代码不需要自己管 prompt、配额、重试
```

```typescript
// 业务代码调用示例
const content = await ai.generateText({
  task: 'textbook.chapter',    // 任务类型（自动匹配 prompt 模板）
  input: { title, subject },   // 业务入参
  stream: true,                // 流式输出
  tenantId,                    // 租户（自动配额检查）
  userId,                      // 用户（自动记录 token）
});
```

### 2.9 前端架构

```
src/
├── app/                       # 页面路由（纯 UI）
├── services/                  # 前端 Service 层（唯一调 API 的地方）
│   ├── identity.ts            # login(), getCurrentUser()
│   ├── content.ts             # getTextbooks(), getClassroom()
│   ├── teaching.ts            # getClasses(), joinClass()
│   └── assessment.ts          # getAssignments(), submitAnswer()
├── components/
│   ├── ui/                    # 基础组件
│   └── business/              # 业务组件
└── hooks/
    ├── useAuth.ts             # 认证状态
    ├── usePermission.ts       # 权限检查
    └── useContent.ts          # 内容加载
```

### 2.10 权限体系统一

```
旧系统（硬编码）：
  if (user_type === 'teacher' || user_type === 'platform_admin')
  // 加一种角色要改 N 处

新系统（RBAC 驱动）：

  ┌─────────┐     ┌──────────────┐     ┌───────────┐
  │  路由表   │────→│  权限检查中间件 │────→│  RBAC 表   │
  │  路径→权限 │     │  checkPermission│     │ roles →   │
  └─────────┘     └──────────────┘     │ permissions│
                                        └───────────┘

  加新角色：改 RBAC 表
  加新权限：改路由表 + RBAC 表
  改业务代码：0 处
```

---

## 三、新旧架构对比

| 维度 | 旧系统 | 新架构 |
|------|--------|--------|
| **认证** | 4 种方式散落各 API | BFF 网关统一认证 |
| **授权** | `if (user_type === 'teacher')` | RBAC 权限表 + 网关统一校验 |
| **存储** | IndexedDB + Supabase 双写 | 统一 PostgreSQL，IndexedDB 只做读缓存 |
| **服务间** | 直接 import / 直接查别人表 | 事件总线 + 内部 API |
| **内容模型** | 每种类型各查各的表 | 统一 ContentRef 接口 |
| **AI 调用** | 散落各处，各自管 prompt | AI Gateway 统一 |
| **前端** | 直接 fetch API | Service 层隔离 |
| **测试** | 0 覆盖 | 每个服务独立可测 |
| **扩容** | 整体扩容，浪费资源 | 按服务独立扩容 |
| **部署** | 全量部署，全量风险 | 独立部署，影响隔离 |
| **改 A 坏 B** | 频繁发生 | 服务边界隔离，改一个不影响其他 |

---

## 四、部署方案

### 阶段一：单机多进程（推荐起步）

```
一台服务器，多个进程，pm2 管理：

Next.js     → port 5000（前端 + SSR）
API 网关    → port 5001（Hono，认证/路由）
身份服务    → port 5010
内容服务    → port 5020
教学服务    → port 5030
评估服务    → port 5040
AI Gateway  → port 5050
Redis       → port 6379
PostgreSQL  → port 5432

规模：500-2000 并发用户
成本：1 台 4C8G 服务器
```

### 阶段二：多机水平扩展

```
Nginx 负载均衡
Next.js 集群（2台）
API 网关（2台，无状态，随意扩）
各服务按需独立扩容
PostgreSQL 主从 + Redis 集群

规模：5000-20000 并发用户
```

### 阶段三：K8s 容器化

```
50 所以上学校同时使用时再考虑
```

---

## 五、改造路线图

### 第一阶段：基础设施 + 身份服务（1 周）

1. 初始化 Monorepo 项目结构（Turborepo + pnpm workspace）
2. 搭建 BFF 网关（Hono）+ 认证/授权中间件
3. 实现身份服务（User/Role/Permission CRUD）
4. 数据库 Schema 设计 + 迁移脚本
5. 前端登录/注册页面

**验收标准**：用户能注册、登录、根据角色看到不同功能

### 第二阶段：内容服务（1-2 周）

1. 实现统一内容模型（ContentRef）
2. 教材 CRUD + AI 流式生成
3. 课堂 CRUD（**废弃 IndexedDB 主存储，统一 PostgreSQL**）
4. 课堂播放器（IndexedDB 降级为只读缓存）
5. 资源库

**验收标准**：教师创建教材/课堂 → 学生加入学习，数据不丢失

### 第三阶段：教学服务 + 评估服务（1-2 周）

1. 班级管理（CRUD + 成员管理）
2. 班级内容发布（调内容服务的 ContentRef API）
3. 实训场景（对接 PTC-Agent）
4. 作业考试（CRUD + 自动评分）
5. 能力评估（10 维能力模型）

**验收标准**：教师发布内容到班级 → 学生看到所有类型内容 → 完成评估

### 第四阶段：AI Gateway + 运营服务（1 周）

1. AI Gateway 独立进程
2. 模型配置管理
3. 租户配额管理
4. Token 计量
5. 系统监控

**验收标准**：AI 调用走 Gateway → Token 自动计量 → 配额生效

### 第五阶段：前端优化 + 自动化测试（1 周）

1. 前端 Service 层重构
2. E2E 测试（3 条核心链路）
3. API 集成测试
4. 性能优化

**验收标准**：改代码后跑测试 → 10 秒出结果 → 回归有保障

---

## 六、技术选型

| 层 | 技术 | 理由 |
|---|------|------|
| 前端 | Next.js 16 + React 19 | SSR 首屏快，生态成熟 |
| API 网关 | Hono | 超轻量，TypeScript 原生，冷启动 < 10ms |
| 业务服务 | Hono + DrizzleORM | 类型安全，洋葱中间件模型 |
| AI Gateway | Go (Fiber) 或 Hono | 高并发流式输出 |
| 数据库 | PostgreSQL | Schema 隔离，JSONB 支持好 |
| 缓存 | Redis | 会话 + 事件总线 + 热点缓存 |
| 文件存储 | OSS | 跨设备持久化 |
| 事件总线 | Redis Pub/Sub | 跨进程，比内存总线可靠 |
| 构建工具 | Turborepo | Monorepo 增量构建 |
| 包管理 | pnpm | 严格依赖管理 |
| 进程管理 | pm2 / docker-compose | 单机多进程编排 |

---

## 七、风险与对策

| 风险 | 对策 |
|------|------|
| 改造周期长，旧系统仍需维护 | 新旧并行，新系统逐链路替代，非一刀切 |
| OpenMAIC 播放器依赖 IndexedDB | 保留 IndexedDB 作为只读缓存，写入全走 DB |
| 团队不熟悉 Hono | Hono API 与 Express 类似，学习成本低 |
| 服务间通信延迟 | 单机 localhost 通信，延迟 < 1ms |
| 数据迁移 | 旧库 Schema 映射到新库，写迁移脚本 |

---

*文档版本：v1.0*
*创建日期：2025-07*
*基于当前系统（hebing-opengrow）架构诊断编写*
