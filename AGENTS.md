# AI智能教学平台 - 数字教材开发系统

## 项目概览
「AI智能教学平台」是一个 AI 驱动的数字教材开发平台，支持老师创建教材、生成 AI 课程，学生通过教材码加入学习。

**品牌标语**: AI赋能教学，智慧创造未来

## 设计系统 - 书房晨光

### 设计理念
清晨阳光透过米白色纱帘洒进书房，木质书架散发着温润光泽。这是一个温暖、亲切、有文化感的设计系统，拒绝冰冷的科技蓝。

### 核心配色

| 颜色名称 | CSS变量 | 色值 | 用途 |
|---------|---------|------|------|
| 暖木色 | `--warm-wood` | #8B6914 | 主要文字、边框 |
| 奶油白 | `--cream-white` | #FDF8F0 | 背景、卡片 |
| 晨光橙 | `--morning-orange` | #FF8C42 | 主按钮、强调 |
| 薄荷绿 | `--mint-green` | #3CB371 | 成功状态、书签 |
| 珊瑚红 | `--coral-red` | #FF6B6B | 错误状态、删除 |
| 天蓝 | `--sky-blue` | #87CEEB | 信息提示 |

### 字体规范
- **标题**: Noto Serif SC（文化感、优雅）
- **正文**: 霞鹜文楷（温暖亲切）
- **代码**: JetBrains Mono（等宽字体）

### 统一组件库
位置: `src/components/ui-library.tsx`

#### 按钮组件 (Button)
- `primary`: 晨光橙渐变，主要操作
- `secondary`: 暖木色，次要操作
- `outline`: 边框按钮，奶油白底
- `ghost`: 幽灵按钮，无背景
- `danger`: 珊瑚红，危险操作

#### 标签组件 (Tag)
- `default`: 暖木色
- `success`: 薄荷绿
- `warning`: 晨光橙
- `error`: 珊瑚红
- `info`: 天蓝

#### 卡片组件 (Card)
- `default`: 默认卡片
- `elevated`: 浮起效果
- `interactive`: 可交互，悬停动效

### IP形象 - 书虫导师
位置: `public/bookworm/default.jpeg`

特征：
- 薄荷绿色身体
- 暖橙色大眼睛
- 戴着圆框眼镜
- 圆润可爱的造型
- 手持书本

### 使用规范
1. **禁止使用蓝色/紫色科技风**
2. **统一使用书房晨光配色**
3. **每个按钮、标签都要风格统一**
4. **温暖、亲切、有文化感**

### 技术栈
- **框架**: Next.js 16 (App Router) + React 19 + TypeScript
- **数据库**: PostgreSQL (本地/Supabase)
- **存储**: MinIO / 本地文件系统 / OSS
- **AI**: coze-coding-dev-sdk (豆包大模型)
- **课堂**: OpenMAIC (多智能体课堂)
- **样式**: Tailwind CSS 4
- **图谱**: ECharts

### 本地部署模块
- **统一数据库入口**: `src/storage/database/index.ts` - 统一的数据库访问接口
  - 使用方式: `import { db, getSupabaseClient, findOne, findMany } from '@/storage/database'`
- **本地存储模块**: `lib/utils/local-storage.ts` - 本地文件系统存储
- **MinIO 存储客户端**: `lib/utils/minio-storage.ts` - S3 兼容的对象存储

### 数据库架构
```
src/storage/database/
├── index.ts              # 统一入口（导入从这里导入）
├── supabase-client.ts    # 核心 Supabase 客户端
└── supabase-pool.ts      # pg Pool 兼容适配器（旧代码迁移用）
```

**环境变量**: `COZE_SUPABASE_URL` + `COZE_SUPABASE_ANON_KEY`

## 用户入口

系统根据用户角色自动跳转到对应的入口页面：

| 角色 | 入口路径 | 说明 |
|------|---------|------|
| 平台管理员 | `/platform/portal` | 全量功能访问入口 |
| 学校管理员 | `/tenant/dashboard` | 学校管理仪表盘 |
| 学院/专业管理员 | `/major` | 专业建设列表 |
| 教师 | `/teacher` | 教材管理、实训管理 |
| 学生 | `/student` | 学习中心 |

### 平台管理员入口（全量访问）
平台管理员可通过 `/platform/portal` 访问所有功能模块：
- 平台管理：仪表盘、租户管理、用户管理、权限管理、系统设置
- 学校管理：学校仪表盘、用户管理、专业列表
- 专业建设：专业列表、课程管理
- 教师端：教材管理、实训管理、书架
- 学生端：学习中心、实训学习、学习仪表盘

### 角色权限守卫组件
```typescript
import { RoleGuard, PlatformAdminGuard, TeacherGuard } from '@/components/auth/role-guard';

// 只允许平台管理员访问
<PlatformAdminGuard>
  <AdminPage />
</PlatformAdminGuard>

// 教师端页面（教师和管理员都可访问）
<TeacherGuard>
  <TeacherPage />
</TeacherGuard>

// 自定义角色限制
<RoleGuard allowedRoles={['platform_admin', 'tenant_admin']}>
  <ManagePage />
</RoleGuard>
```

### 目录结构
```
.
├── app/                          # Next.js App Router
│   ├── api/                      # API 路由
│   │   ├── auth/                 # 认证相关 API
│   │   │   ├── login/            # 用户登录
│   │   │   ├── register/         # 用户注册
│   │   │   └── me/               # 当前用户信息
│   │   ├── admin/                # 管理员 API
│   │   │   └── init-platform-admin/  # 平台管理员初始化
│   │   ├── tenants/              # 租户管理 API
│   │   ├── organizations/        # 组织架构 API
│   │   ├── users/                # 用户管理 API
│   │   │   └── audit/            # 用户审核
│   │   ├── user/                 # 用户登录/注册（兼容旧版）
│   │   ├── textbooks/            # 教材 CRUD
│   │   ├── chapters/             # 章节 CRUD
│   │   ├── student-textbooks/    # 学生加入教材
│   │   ├── textbooks/chat/       # 智能助教
│   │   ├── textbooks/generate-course/   # 课程生成
│   │   ├── textbooks/generate-graphs/   # 图谱生成
│   │   ├── openmaic/             # OpenMAIC 集成
│   │   └── training/             # 实训模块 API
│   │       ├── session/[id]/     # 实训会话详情
│   │       ├── generate-agents/  # 角色生成（旧版，已弃用）
│   │       ├── create-stream/    # 流式创建（旧版，已弃用）
│   │       ├── jobs/             # 任务式创建（推荐）
│   │       └── jobs/[jobId]/     # 任务状态查询
│   ├── admin/                    # 管理后台
│   │   └── init/                 # 系统初始化页面
│   ├── login/                    # 登录页
│   ├── teacher/                  # 老师端
│   │   ├── page.tsx              # 教材列表
│   │   ├── editor/[id]/          # 教材编辑器
│   │   └── publish/[id]/         # 发布页面
│   └── student/                  # 学生端
│       ├── page.tsx              # 教材列表
│       ├── read/[id]/            # 阅读页面
│       └── training/[id]/stage/  # 实训学习容器（复用 OpenMAIC Stage）
├── src/
│   ├── components/               # React 组件
│   │   ├── graph-visualizer.tsx  # 图谱可视化
│   │   └── openmaic-player.tsx   # 课堂播放器
│   └── storage/database/         # 数据库
│       ├── supabase-client.ts    # Supabase 客户端
│       └── shared/schema.ts      # 数据模型
├── lib/textbook/
│   └── UserContext.tsx           # 用户上下文
├── lib/training/                 # 实训模块
│   ├── training-to-scene.ts      # 实训数据到 Scene 转换
│   ├── training-scene-enhancer.ts # 场景增强服务
│   ├── scene-background-service.ts # 场景背景图生成
│   ├── whiteboard-content-service.ts # 白板内容生成
│   └── ptc/                      # PTC-Agent 五层闭环实训生成
│       ├── ptc-types.ts          # 类型定义
│       ├── ptc-generator.ts      # 全域生成层
│       ├── ptc-validator.ts      # 实训校验层
│       ├── ptc-runtime-adapter.ts # 运行适配层
│       ├── ptc-adapter.ts        # PTC ↔ 旧类型转换
│       ├── ptc-material-unlock.ts # 材料解锁检测
│       └── index.ts              # 统一导出
└── docs/
    └── training-immersive-design.md # 实训沉浸式设计文档
```

## 构建和测试命令
```bash
# 安装依赖
pnpm install

# 开发模式
pnpm dev

# 类型检查
npx tsc --noEmit

# 构建生产版本
pnpm build
```

## 数据模型

### 多租户系统（v2.0）

#### 租户中心
- **tenants**: 租户表（每所学校为一个独立租户）
- **organizations**: 组织架构表（学校、学院、专业、班级多级结构）

#### 用户中心
- **user_accounts**: 用户账号表（支持邮箱/手机号登录，密码认证）
- **user_audit_logs**: 用户审核记录表
- **user_sessions**: 用户会话表（Token 管理）

#### 权限中心
- **roles**: 角色表（系统角色 + 自定义角色）
- **permissions**: 权限表（功能权限、数据权限）
- **user_roles**: 用户-角色关联表
- **role_permissions**: 角色-权限关联表
- **operation_logs**: 操作日志表

#### 系统默认角色
| 角色 | 编码 | 层级 | 数据范围 |
|------|------|------|----------|
| 平台超级管理员 | platform_admin | 平台级 | 全部数据 |
| 学校管理员 | tenant_admin | 租户级 | 本租户 |
| 学院管理员 | college_admin | 学院级 | 本学院 |
| 专业负责人 | major_admin | 专业级 | 本专业 |
| 教师 | teacher | 课程/班级级 | 自己的课程/班级 |
| 学生 | student | 个人级 | 自己的数据 |

### 业务数据表
- **users**: 用户表（兼容旧版，昵称登录）
- **textbooks**: 教材表（含 tenant_id）
- **chapters**: 章节表（含 tenant_id，含图谱数据）
- **student_textbooks**: 学生-教材关联
- **chat_messages**: 聊天记录
- **resources**: 资源库（图片、视频等）
- **exercises**: 练习题库
- **student_answers**: 学生答题记录
- **student_notes**: 学生笔记
- **classrooms**: 互动课堂

### 班级管理系统（v3.2）
- **teaching_classes**: 班级表（支持多教师、学生管理）
- **class_teachers**: 班级-教师关联表（班主任、助教角色）
- **class_students**: 班级-学生关联表（学生可加入多个班级）
- **class_announcements**: 班级公告表
- **announcement_read_records**: 公告阅读记录表
- **class_contents**: 班级内容关联表（教材、作业、考试）
- **student_learning_records**: 学生学习记录表（与班级关联）

### 数据隔离
所有业务表均添加 `tenant_id` 字段，实现多租户数据隔离。

## 核心功能
1. **老师端**: 创建教材 → AI生成大纲 → 流式生成内容 → 发布生成教材码
2. **学生端**: 输入教材码 → 加入学习 → 阅读/图谱/课堂/助教
3. **AI 能力**: 课程生成、图谱生成、智能助教、封面生成、流式内容生成
4. **OpenMAIC**: 多智能体互动课堂（保留完整页面嵌入）
5. **资源库**: 图片/视频管理、AI生图、标签分类
6. **互动学习**: 在线答题、智能评价、错题本、学习仪表盘、笔记功能
7. **用户书架**: 电子书上传、解析、用户隔离的知识库 RAG
8. **多租户系统**: 租户隔离、组织架构、角色权限、用户审核
9. **作业考试**: 创建作业/考试、在线答题、自动评分、人工评分
10. **班级管理**: 多教师协作、学生管理、公告发布、内容管理、数据分析
11. **PTC-Agent**: 教师一句话→全自动生成可运行实训场景（五层闭环：需求解析→全域生成→实训校验→运行适配→持久化输出）

## 班级管理系统 API

### 班级基础
- `GET /api/teacher/classes`: 获取教师班级列表
- `POST /api/teacher/classes`: 创建班级
- `GET /api/teacher/classes/[id]`: 获取班级详情
- `PUT /api/teacher/classes/[id]`: 更新班级信息
- `DELETE /api/teacher/classes/[id]`: 删除班级
- `POST /api/teacher/classes/join`: 通过加入码加入班级

### 教师管理
- `GET /api/teacher/classes/[id]/teachers`: 获取班级教师列表
- `POST /api/teacher/classes/[id]/teachers`: 添加教师
- `DELETE /api/teacher/classes/[id]/teachers`: 移除教师

### 学生管理
- `GET /api/teacher/classes/[id]/students`: 获取班级学生列表（分页）
- `POST /api/teacher/classes/[id]/students`: 添加学生
- `DELETE /api/teacher/classes/[id]/students`: 移除学生

### 公告管理
- `GET /api/teacher/classes/[id]/announcements`: 获取公告列表
- `POST /api/teacher/classes/[id]/announcements`: 创建公告
- `DELETE /api/teacher/classes/[id]/announcements/[annId]`: 删除公告
- `POST /api/teacher/classes/[id]/announcements/[annId]/read`: 标记公告已读

### 内容管理
- `GET /api/teacher/classes/[id]/contents`: 获取班级内容列表
- `POST /api/teacher/classes/[id]/contents`: 发布内容到班级
- `DELETE /api/teacher/classes/[id]/contents/[contentId]`: 移除班级内容

### 数据分析
- `GET /api/teacher/classes/[id]/analytics`: 获取班级学习统计
- `GET /api/teacher/classes/[id]/analytics/students/[studentId]`: 获取学生学习概览

### 班级教师角色权限
| 权限 | 班主任 | 助教 |
|------|--------|------|
| 查看班级 | ✅ | ✅ |
| 管理成员 | ✅ | ❌ |
| 管理内容 | ✅ | ✅ |
| 查看分析 | ✅ | ✅ |
| 邀请教师 | ✅ | ❌ |
| 移除教师 | ✅ | ❌ |

## 线下授课系统 API

### 授课会话
- `GET /api/teacher/sessions`: 获取授课历史
- `POST /api/teacher/sessions`: 创建授课会话（开始授课）
- `GET /api/teacher/sessions/[id]`: 获取授课详情
- `PUT /api/teacher/sessions/[id]`: 更新授课（结束授课等）

### 授课页面功能（预留）
访问路径：`/teacher/classroom/[sessionId]`

| 功能模块 | 状态 | 描述 |
|---------|------|------|
| 签到管理 | 开发中 | 扫码签到、定位签到、手动签到 |
| 投票互动 | 开发中 | 单选/多选投票、实时统计 |
| 问卷调查 | 开发中 | 快速调研、反馈收集 |
| 习题作答 | 开发中 | 课堂练习、限时测验、自动批改 |
| 分组任务 | 开发中 | 随机/手动分组、协作学习 |
| 课堂讨论 | 开发中 | 弹幕、讨论区、敏感词过滤 |
| 活跃度统计 | 开发中 | 参与度分析、课堂报告 |
| 课堂设置 | 已完成 | 授课主题、地点、功能开关 |

## 新架构规范（v2.1）

### 模块化架构
新功能开发请遵循以下目录结构：

```
lib/
├── core/                        # 核心层（类型、工具、常量）
│   ├── types/                   # 类型定义
│   │   ├── events.ts            # 事件类型
│   │   └── errors.ts            # 错误类型
│   ├── utils/                   # 工具函数
│   └── constants/               # 常量定义
├── infrastructure/              # 基础设施层
│   ├── event-bus/               # 事件总线
│   └── database/                # 数据库
└── modules/                     # 业务模块层
    ├── notification/            # 通知模块（示例）
    │   ├── types.ts             # 类型定义
    │   ├── service.ts           # 服务层
    │   └── index.ts             # 统一导出
    └── assignment/              # 作业模块（示例）
        ├── types.ts             # 类型定义
        ├── service.ts           # 服务层
        └── index.ts             # 统一导出
```

### 核心工具函数
```typescript
import { 
  generateUUID,           // 生成 UUID
  createLogger,           // 创建日志记录器
  NotFoundError,          // 404 错误
  ValidationError,        // 验证错误
  PaginatedResult,        // 分页结果类型
} from '@/lib/core';
```

### 事件驱动通信
模块间通过事件总线解耦通信：

```typescript
import { emitEvent } from '@/lib/infrastructure';

// 发布事件
emitEvent({
  type: 'assignment.created',
  payload: {
    assignmentId: 'xxx',
    title: '测试作业',
    type: 'homework',
    creatorId: 'user-123',
  },
  timestamp: new Date().toISOString(),
});

// 订阅事件
import { eventBus } from '@/lib/infrastructure';
eventBus.on('assignment.created', (event) => {
  console.log('新作业创建:', event.payload.title);
});
```

### 数据库优先策略
服务层优先使用数据库存储，数据库不可用时自动回退到内存存储：

```typescript
// 服务层示例
export class AssignmentService {
  private useDatabase = false;

  async checkDatabaseAvailable(): Promise<boolean> {
    // 检测数据库可用性
    // 可用时设置 this.useDatabase = true
  }

  async createAssignment(data: CreateAssignmentRequest): Promise<Assignment> {
    if (await this.checkDatabaseAvailable()) {
      // 数据库存储
    } else {
      // 内存存储
    }
  }
}
```

### 新增模块开发指南
1. **创建目录**: 在 `lib/modules/` 下创建模块目录
2. **定义类型**: 创建 `types.ts` 定义接口和类型
3. **实现服务**: 创建 `service.ts` 实现业务逻辑
4. **统一导出**: 创建 `index.ts` 统一导出
5. **创建 API**: 在 `app/api/` 下创建对应的路由
6. **数据库迁移**: 在 `supabase/migrations/` 下创建迁移脚本

## 多租户用户系统 API

### 认证相关
- `POST /api/auth/register`: 用户注册（支持邮箱/手机号）
- `POST /api/auth/login`: 用户登录
- `GET /api/auth/me`: 获取当前用户信息

### 租户管理
- `GET /api/tenants`: 获取租户列表（平台管理员）
- `POST /api/tenants`: 创建租户（平台管理员）
- `PUT /api/tenants`: 更新租户信息

### 组织架构
- `GET /api/organizations?tenantId=xxx`: 获取组织架构树
- `POST /api/organizations`: 创建组织单元

### 用户审核
- `POST /api/users/audit`: 审核用户注册申请

### 系统初始化
- `GET /api/admin/init-platform-admin`: 检查系统是否已初始化
- `POST /api/admin/init-platform-admin`: 创建平台管理员

### 初始化页面
访问 `/admin/init` 创建平台超级管理员账号（仅首次部署时可用）

## 作业考试系统 API

### 作业管理
- `GET /api/assignments`: 获取作业列表（支持分页、筛选）
- `POST /api/assignments`: 创建作业（教师或管理员）
- `GET /api/assignments/[id]`: 获取作业详情
- `PUT /api/assignments/[id]`: 更新作业（仅创建者或管理员）
- `DELETE /api/assignments/[id]`: 删除作业（仅创建者或管理员）

### 提交管理
- `GET /api/assignments/[id]/submissions`: 获取提交列表
- `POST /api/assignments/[id]/submissions`: 提交作业（学生）

### 数据库表
- **assignments**: 作业表（标题、题目、时间设置等）
- **submissions**: 提交表（答案、分数、状态等）

### 核心文件
```
lib/modules/assignment/
├── types.ts              # 类型定义（Assignment, Submission, Question 等）
├── service.ts            # 服务层（CRUD、自动评分）
└── index.ts              # 统一导出

app/api/assignments/
├── route.ts              # 作业列表 API
├── [id]/route.ts         # 单条作业 API
└── [id]/submissions/route.ts  # 提交 API

supabase/migrations/
└── 011_assignments.sql   # 数据库迁移脚本
```

## 新增功能 (2025)
### 用户书架知识库（用户隔离 RAG）
每个用户的书架都是一个独立的知识库，上传的文档只有该用户可以搜索：
- `POST /api/bookshelf/upload`: 上传电子书（PDF/EPUB/MOBI/TXT/DOC）
- `GET /api/bookshelf/list?userId=xxx`: 获取用户书架列表
- `DELETE /api/bookshelf/book?bookId=xxx&userId=xxx`: 删除书籍
- 数据库表：`user_bookshelf`（包含 `knowledge_dataset` 字段）
- 核心服务：`lib/knowledge/user-knowledge-service.ts`

**知识库数据集命名规则**：`bookshelf_{userId}`（每个用户独立）

### 社交平台集成
书虫支持通过飞书、钉钉、QQ与学生聊天：
- `POST /api/social/feishu`: 飞书机器人 Webhook
- `POST /api/social/dingtalk`: 钉钉机器人 Webhook
- `POST /api/social/qq`: QQ机器人 Webhook（支持频道和群）
- `POST /api/social/bind`: 绑定/解绑社交账号
- `GET /api/social/bind`: 查询绑定状态

### 真·每日运势
书虫用真本事推算运势（使用 lunar-javascript 真实黄历库）：
- `GET /api/fortune?userId=xxx`: 获取个性化运势
- 使用 lunar-javascript 库获取真实黄历数据
- 宜忌来自真正的黄历（祭祀、会亲友、出行等，不是硬编码）
- 根据用户生日计算八字、生肖
- 结合今日黄历、吉神凶煞、用户学习数据
- 调用 LLM 口语化呈现，给出个性化建议

依赖：`lunar-javascript` - 中国农历/黄历库

数据库表：
- `user_social_bindings`: 社交账号绑定
- `social_messages`: 消息记录
- `bookworm_memory`: 书虫记忆（含用户生日、性格等）

学生设置页面：`/student/settings/[id]`

### 流式输出 (SSE)
- `POST /api/textbooks/generate-content-stream`: 流式生成章节内容
- 支持 Markdown 编辑框实时同步显示
- 内容字数策略：章（300-500字）、节（3000-5000字）、知识点（800-1500字）
- **自动续写机制**：检测内容截断，自动续写最多3次

### 任务式生成（状态机模式）
- `POST /api/textbooks/generate-job`: 创建教材生成任务
- `GET /api/textbooks/generate-job/[jobId]`: 查询任务状态
- 状态机步骤：`initializing` → `generating_content` → `generating_images` → `generating_exercises` → `persisting` → `completed`
- 支持配图生成、习题生成（集成 OpenMAIC）
- 相关文件：
  - `lib/server/textbook-generation-types.ts`: 类型定义
  - `lib/server/textbook-job-store.ts`: 任务存储
  - `lib/server/textbook-job-runner.ts`: 任务执行器
  - `lib/server/textbook-generation.ts`: 核心生成逻辑

### 内容分页
- `lib/server/textbook-content-utils.ts`: 内容分页工具
- 自动将长内容拆分为多个页面
- 每页目标 800 字，智能识别段落边界
- 支持从内容中提取习题

### 习题生成
- `POST /api/textbooks/generate-exercises`: 为章节生成习题
- 支持 OpenMAIC 和本地 LLM 两种模式
- 支持选择题、填空题、简答题、计算题
- 自动生成答案和解析

### 资源库
- `GET/POST /api/resources`: 资源 CRUD
- `POST /api/resources/ai-generate`: AI 生成图片
- 支持分类、标签、中文搜索

### 互动课堂
- 点击编辑器工具栏"互动课堂"按钮
- 将章节内容传递给 OpenMAIC 生成页面
- 用户可看到完整生成过程（分析→大纲→场景→完成）
- **嵌入模式**: 通过 iframe 嵌入完整的 OpenMAIC 课堂页面
  - 访问地址: `/classroom/[id]?embed=true`
  - 嵌入模式下隐藏侧边栏和顶部导航
  - 保留完整的 AI Agent 交互、场景动画、白板功能
  - 支持全屏切换和新窗口打开
- `GET/POST /api/classroom`: 课堂 CRUD（可选，用于保存课堂数据）

### 练习系统
- `POST /api/textbooks/exercises`: 生成练习题
- `POST /api/textbooks/evaluate-answer`: AI 智能评价
- `GET/POST /api/textbooks/wrong-answers`: 错题本管理

### 学习辅助
- `GET/POST /api/textbooks/learning-progress`: 学习进度跟踪
- `GET/POST /api/textbooks/notes`: 笔记管理
- 学习仪表盘可视化（ECharts）

## 错误上报与 AI 修复系统

### 智能错误上报系统
自动捕获系统报错并发送给平台管理员，支持 AI 智能分类汇总与根因分析。

#### 核心组件
- `src/lib/error-reporter/index.tsx`: 全局错误捕获 Provider
- `src/lib/error-reporter/error-boundary.tsx`: React Error Boundary 组件
- `src/components/error-reporter-init.tsx`: 初始化组件

#### API 端点
- `POST /api/errors/report`: 上报错误
- `GET /api/errors`: 获取错误列表
- `POST /api/errors/[id]/analyze`: AI 分析单个错误
- `POST /api/errors/batch-analyze`: 批量 AI 分析

#### 数据库表
- `error_reports`: 错误报告表
  - message, name, stack (错误信息)
  - category, severity (自动分类)
  - user_id, page_url, user_agent (上下文)
  - ai_analysis (JSONB, AI 分析结果)
  - status (new, analyzing, resolved, ignored)

### AI 修复助手
基于系统真实代码库的 AI 对话系统，帮助平台管理员分析错误并讨论修复方案。

#### 核心文件
- `lib/server/code-context.ts`: 代码上下文服务（读取项目源代码）
- `app/api/fix-assistant/chat/route.ts`: AI 对话 API
- `src/components/fix-assistant-chat.tsx`: AI 对话组件

#### 功能特性
- 查看项目全部源代码上下文
- 结合错误堆栈进行根因分析
- 流式输出，实时显示回复
- 支持 Markdown 渲染（代码块、标题、列表）
- 可最小化/全屏/关闭

#### 使用方式
1. 在错误监控页面点击"AI 修复助手"按钮打开对话窗口
2. 在错误详情弹窗中点击"与 AI 讨论此错误的修复方案"
3. 输入问题并发送，AI 将基于代码上下文给出修复建议

#### 代码上下文
根据错误类型自动加载相关代码：
- `auth`: 用户认证相关代码
- `error-handler`: 错误处理相关代码
- `database`: 数据库相关代码
- `ai`: AI 集成相关代码
- `layout`: 布局和入口相关代码

## 图片生成服务
统一使用 `lib/services/image-service.ts`，复用 OpenMAIC 的图片生成能力。

### API 端点
- `POST /api/textbooks/generate-cover`: 生成教材封面
- `POST /api/generate/image`: 通用图片生成（OpenMAIC 原生）
- `POST /api/training/create-stream`: 流式创建实训，支持角色头像生成

### 实训模块图片生成
实训创建过程中会自动为角色生成头像：
- `lib/training/training-media-service.ts`: 媒体生成服务
- 支持场景环境图和角色头像生成
- 使用 SSE 流式返回生成进度

### 使用示例
```typescript
import { generateAndUploadImage } from '@/lib/services/image-service';

const result = await generateAndUploadImage({
  prompt: '专业教材封面设计...',
  aspectRatio: '4:3',
}, 'textbook-covers/');

if (result.success) {
  console.log('封面 URL:', result.url);
  console.log('存储 Key:', result.key);
}
```

## 环境变量

### 本地部署配置（推荐）
```bash
# 数据库 (PostgreSQL)
DATABASE_URL=postgresql://postgres:password@localhost:5432/ai_teaching
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=ai_teaching
DATABASE_USER=postgres
DATABASE_PASSWORD=password

# 对象存储 (MinIO 或本地文件系统)
STORAGE_TYPE=minio  # 或 local
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin123
MINIO_BUCKET=ai-teaching
MINIO_USE_SSL=false

# OpenMAIC (可选)
OPENMAIC_URL=https://open.maic.chat
OPENMAIC_ACCESS_CODE=sk-xxx
```

### 云端部署配置 (Supabase)
```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=xxx
NEXT_PUBLIC_SUPABASE_ANON_KEY=xxx
SUPABASE_SERVICE_ROLE_KEY=xxx

# OpenMAIC (可选)
OPENMAIC_URL=https://open.maic.chat
OPENMAIC_ACCESS_CODE=sk-xxx
```

详细配置请参阅: `docs/local-deployment-guide.md`

## AI 模型配置
系统默认使用 **Coze 内置模型**，无需配置 API Key，开箱即用。

### 默认配置
- **提供商**: Coze 内置模型 (providerId: 'coze')
- **默认模型**: doubao-seed-2-0-pro-260215
- **特点**: 
  - 无需 API Key
  - 使用 coze-coding-dev-sdk
  - 支持流式输出
  - 支持视觉能力

### 支持的提供商
- **Coze 内置模型** (默认): 豆包系列，无需配置 API Key
- **OpenAI**: GPT 系列
- **Claude**: Anthropic 系列
- **Gemini**: Google 系列
- **DeepSeek**: 国产推理模型
- **Qwen**: 阿里通义
- **Kimi**: 月之暗面
- **GLM**: 智谱清言
- **其他**: SiliconFlow、Doubao、Grok 等

### Coze 内置模型集成
Coze 内置模型通过 OpenMAIC 的设置面板配置：
- `lib/ai/providers.ts`: 添加了 'coze' 提供商
- `lib/ai/coze-adapter.ts`: OpenAI 兼容的适配器，包装 coze-coding-dev-sdk
- `lib/server/resolve-model.ts`: 服务端模型解析逻辑

### 可用模型 (Coze 内置)
| 模型 ID | 名称 | 特点 |
|---------|------|------|
| doubao-seed-2-0-pro-260215 | Doubao Seed 2.0 Pro | 旗舰模型，多模态 |
| doubao-seed-2-0-lite-260215 | Doubao Seed 2.0 Lite | 均衡性能 |
| doubao-seed-1-8-251228 | Doubao Seed 1.8 (默认) | 多模态 Agent |
| deepseek-v3-2-251201 | DeepSeek V3.2 | 推理能力强 |
| glm-4-7-251222 | GLM-4-7 | 通用模型 |
| kimi-k2-5-260127 | Kimi K2.5 | 长上下文，多模态 |

### 图片生成服务
图片生成服务已与 OpenMAIC 统一管理，优先级：
1. 如果用户在 OpenMAIC 设置中配置了图片提供商，使用该配置
2. 否则自动使用 Coze 内置的图片生成 SDK（无需 API Key）

相关文件：
- `lib/services/image-service.ts`: 统一图片生成服务入口
- `lib/server/classroom-media-generation.ts`: 课堂媒体生成
- `app/api/textbooks/generate-cover/route.ts`: 教材封面生成

## AI 模型统一管理系统（v3.3）

### 功能概述
平台管理员可以通过统一的管理界面配置和监控所有 AI 模型：
1. **模型配置管理**: 添加、编辑、删除、启用/禁用模型
2. **租户配额管理**: 按租户设置年度 Token 配额上限
3. **Token 使用监控**: 实时监控各租户的 Token 消耗情况
4. **成本统计**: 自动计算 AI 调用成本

### 数据库表
- `ai_model_configs`: AI 模型配置表
- `tenant_token_quotas`: 租户 Token 配额表
- `token_usage_logs`: Token 使用日志表
- `global_model_settings`: 全局模型设置表

### 核心服务
```
lib/ai-management/
├── types.ts                    # 类型定义
├── model-management-service.ts # 服务层（ModelConfigService、TenantQuotaService、TokenUsageService）
├── model-config-resolver.ts    # 模型配置解析器（从数据库获取模型配置）
├── token-usage-middleware.ts   # Token 使用记录中间件
└── index.ts                    # 统一导出
```

### API 端点
- `GET/POST /api/platform/models`: 模型配置 CRUD
- `PUT/DELETE /api/platform/models/[id]`: 单个模型操作
- `GET/POST /api/platform/token-quotas`: 租户配额管理
- `GET /api/platform/token-usage`: Token 使用统计
- `GET/POST /api/platform/settings`: 全局设置

### 管理页面
- `/platform/models`: 模型配置管理页面
- `/platform/token-management`: Token 管理页面

### 使用示例

#### 获取默认 LLM 模型
```typescript
import { getDefaultLLMModel } from '@/lib/ai-management';

const resolved = await getDefaultLLMModel();
if (resolved) {
  const { model, config } = resolved;
  // 使用 model 进行 AI 调用
}
```

#### 检查租户配额
```typescript
import { checkTokenQuota } from '@/lib/ai-management';

const result = await checkTokenQuota('tenant-123');
if (!result.allowed) {
  throw new Error(`Token quota exceeded: ${result.message}`);
}
```

#### 记录 Token 使用
```typescript
import { recordTokenUsage } from '@/lib/ai-management';

await recordTokenUsage(
  {
    tenantId: 'tenant-123',
    userId: 'user-456',
    modelType: 'llm',
    modelId: 'doubao-seed-2-0-pro-260215',
  },
  {
    inputTokens: 100,
    outputTokens: 50,
    totalTokens: 150,
    latencyMs: 1200,
  }
);
```

#### 托管 LLM 调用（自动记录 Token）
```typescript
import { managedGenerateText } from '@/lib/ai/managed-llm';

const result = await managedGenerateText(
  'doubao-seed-2-0-pro-260215',  // 模型 ID
  {
    system: 'You are a helpful assistant.',
    prompt: 'Hello!',
  },
  {
    tenantId: 'tenant-123',
    userId: 'user-456',
    source: 'chat',
  }
);
// Token 使用自动记录到数据库
```

### 数据库迁移
首次使用需要执行迁移脚本：
```bash
psql -d ai_teaching -f supabase/migrations/20250820_ai_model_management.sql
```

## 注意事项
- Supabase RLS 已配置为公开读写（简化版）
- OpenMAIC 课堂播放器通过 iframe 嵌入
- 图谱可视化使用 ECharts 力导向图
- Coze 内置模型无需 API Key，开箱即用
- **多租户系统**: 所有业务表已添加 `tenant_id` 字段，需执行数据库迁移

## 多租户系统核心文件

### 数据库 Schema
- `src/storage/database/shared/tenant-schema.ts`: 多租户表定义
- `src/storage/database/shared/schema.ts`: 业务表定义（已添加 tenant_id）
- `supabase/migrations/20250120_add_multi_tenant_system.sql`: 数据库迁移脚本

### 服务层
- `lib/auth/auth-utils.ts`: 认证工具（密码哈希、Token 生成）
- `lib/services/tenant-service.ts`: 租户服务（租户管理、组织架构）
- `lib/services/user-service.ts`: 用户服务（注册、登录、审核）

### 数据库迁移
首次部署时需要执行数据库迁移：
```bash
# 使用 psql 执行迁移
psql -d ai_teaching -f supabase/migrations/20250120_add_multi_tenant_system.sql

# 执行班级关系系统和权限配置系统迁移
psql -d ai_teaching -f supabase/migrations/20250408_complete_class_permission_system.sql
```

#### 可用迁移脚本

| 迁移脚本 | 说明 | 执行顺序 |
|---------|------|---------|
| `20250120_add_multi_tenant_system.sql` | 多租户系统（租户、组织架构、用户、权限） | 1 |
| `20250408_complete_class_permission_system.sql` | 班级关系系统、权限配置系统、字段修复 | 2 |

#### 迁移脚本内容

**20250408_complete_class_permission_system.sql** 包含：
- 学生-班级关系表（student_class_relations）
- 老师-班级关系表（teacher_class_relations）
- 老师-组织关系表（teacher_organization_relations）
- 专业管理表（major_managers）
- 用户审核日志表（user_audit_logs）
- 用户会话表（user_sessions）
- 修复 user_accounts、majors、organizations 表结构
- 数据完整性验证

### 初始化流程
1. 部署后访问 `/admin/init` 创建平台管理员
2. 使用平台管理员登录，创建租户（学校）
3. 学校管理员创建组织架构（学院、专业、班级）
4. 用户注册后由管理员审核

## 媒体文件持久化
系统支持将媒体文件（图片、视频、音频）持久化到对象存储（OSS），确保数据跨设备、跨会话可用。

### 存储架构
1. **优先 OSS**: 生成媒体后优先上传到 OSS，存储 `ossKey`
2. **IndexedDB 备份**: 本地 IndexedDB 同时保存一份副本，支持离线访问
3. **恢复策略**: 优先从 OSS 获取 URL，失败时回退到 IndexedDB

### 相关文件
- `app/api/media/upload/route.ts`: OSS 上传 API
- `lib/utils/oss-media.ts`: OSS 工具函数（uploadMediaToOSS, getOSSMediaUrl）
- `lib/media/media-orchestrator.ts`: 媒体生成 + OSS 上传
- `lib/store/media-generation.ts`: 媒体状态管理 + OSS 恢复
- `lib/hooks/use-scene-generator.ts`: TTS 生成 + OSS 上传
- `lib/utils/audio-player.ts`: 音频播放 + OSS URL 获取

### 使用示例
```typescript
// 上传媒体到 OSS
import { uploadMediaToOSS, uploadAudioToOSS } from '@/lib/utils/oss-media';

// 图片/视频上传
const result = await uploadMediaToOSS({
  blob: imageBlob,
  stageId: 'stage-123',
  elementId: 'gen_img_1',
  type: 'image',
});

// 音频上传
const audioResult = await uploadAudioToOSS({
  blob: audioBlob,
  stageId: 'stage-123',
  audioId: 'tts_action-1',
  format: 'mp3',
});

// 获取 OSS URL
import { getOSSMediaUrl } from '@/lib/utils/oss-media';
const url = await getOSSMediaUrl('media/stage-123/image/gen_img_1.png');
```

### 数据库字段
- `mediaFiles.ossKey`: OSS 对象键
- `mediaFiles.posterOssKey`: 视频封面 OSS 键
- `audioFiles.ossKey`: 音频 OSS 对象键

## 沉浸式实训系统（v2.0）

### 核心设计理念

**实训 = 沉浸式角色扮演场景**

与传统课堂系统（Stage/Scene）完全独立：
- **课堂/演讲模式**: 16:9 白板卡片、老师讲解为主、内容驱动
- **实训场景模式**: 全屏沉浸式、多角色互动、任务驱动

### 组件架构

```
TrainingScene/                # 主容器（独立于 Stage）
├── BackgroundLayer          # 全屏背景图
├── CharacterLayer           # 角色立绘（支持位置配置）
├── DialogueLayer            # 对话框 + 选项
├── TaskPanel                # 任务目标面板
└── Controls                 # 播放/暂停/设置
```

### 数据模型

```typescript
// 实训场景（独立类型，不继承 Scene）
interface TrainingScenario {
  id: string;
  title: string;
  background: SceneBackground;     // 场景背景
  characters: TrainingCharacter[]; // 角色
  tasks: TrainingTask[];           // 任务
  dialogues: DialogueMessage[];    // 对话历史
  status: ScenarioStatus;          // 场景状态
  currentTaskIndex: number;        // 当前任务索引
}

// 角色
interface TrainingCharacter {
  id: string;
  name: string;
  role: CharacterRole;             // evaluator | collaborator | stakeholder | expert | mentor
  portrait: CharacterPortrait;     // 立绘
  voice: VoiceConfig;              // 语音配置
  position: { x: number; y: number }; // 屏幕位置（百分比）
}

// 任务
interface TrainingTask {
  id: string;
  type: TaskType;                  // choice | input | operation | analysis | design | discussion
  status: TaskStatus;              // locked | available | in_progress | completed | failed
  config: TaskConfig;              // 任务配置
  completionCriteria: CompletionCriteria;
  scoringDimensions: ScoringDimension[];
}
```

### API 端点

- `GET /api/training/scenario/[id]`: 获取实训场景
- `POST /api/training/choice`: 提交选择
- `POST /api/training/chat`: 学生发言

### 相关文件

```
lib/training/
├── types.ts                    # 类型定义
└── mock-data.ts                # 模拟数据（MVP）

components/training/
├── training-scene.tsx          # 主组件
├── background-layer.tsx        # 背景层
├── character-layer.tsx         # 角色层
├── dialogue-layer.tsx          # 对话层
├── task-panel.tsx              # 任务面板
├── controls.tsx                # 控制栏
└── index.ts                    # 导出

app/api/training/
├── scenario/[id]/route.ts      # 获取场景
├── choice/route.ts             # 提交选择
└── chat/route.ts               # 学生发言

app/student/training/[id]/
└── page.tsx                    # 实训页面
```

### 核心交互流程

1. **加载场景** → 显示背景图
2. **显示角色** → 角色立绘出现
3. **自动播放** → 角色自动说话（逐字显示）
4. **等待输入** → 显示选项或输入框
5. **学生交互** → 选择或输入
6. **角色响应** → AI 角色回复
7. **任务推进** → 进入下一个任务

### MVP 功能

✅ 场景背景渲染
✅ 角色立绘显示
✅ 对话逐字显示
✅ 选择题交互
✅ 文本输入交互
✅ 任务面板显示
✅ 播放/暂停控制

### 待实现

- [ ] TTS 语音播放
- [ ] AI 流式对话生成
- [ ] 任务状态持久化
- [ ] 场景生成 API
- [ ] 评估报告生成

## 专业评估系统（v3.0）

### 设计理念

**像真正的导师一样评估，而不是机械地匹配关键词**

传统评估系统的问题：
- 用枚举关键词检测负面行为（如"滚"、"笨蛋"）
- 无法判断知识准确性
- 无法理解学生行为意图
- 缺乏教育性反馈

专业评估系统的特点：
1. **多维度评估**：专业知识、沟通能力、职业素养、问题解决
2. **知识验证**：基于场景知识判断学生回答是否正确
3. **行为理解**：AI 理解学生行为意图，而非枚举关键词
4. **教育性反馈**：给出具体改进建议，帮助成长

### 评估维度

```typescript
interface EvaluationDimensions {
  knowledge: {
    isAccurate: boolean;       // 知识是否准确
    accuracyScore: number;     // 准确度分数
    misconceptions: string[];  // 知识误区
    correctPoints: string[];   // 正确的知识点
  };
  communication: {
    clarity: number;           // 清晰度
    structure: number;         // 结构性
    appropriateness: number;   // 得体性
    responsiveness: number;    // 响应度
  };
  professionalism: {
    score: number;             // 职业素养分数
    feedback: string;          // 反馈
  };
  problemSolving: {
    score: number;             // 问题解决分数
    approach: string;          // 解决方法
    effectiveness: string;     // 有效性
  };
  taskCompletion: {
    score: number;             // 任务完成分数
    progress: string;          // 进度描述
    remainingWork: string[];   // 剩余工作
  };
}
```

### 行为分类

系统自动识别学生行为类型：

| 行为类型 | 描述 | 影响 |
|---------|------|------|
| professional | 专业：认真回答，知识正确 | 正面 |
| learning | 学习中：尝试回答，有错误但态度端正 | 中性 |
| casual | 闲聊：偏离主题，聊无关内容 | 轻微负面 |
| passive | 消极：敷衍、不认真参与 | 负面 |
| disruptive | 破坏性：挑衅、攻击、不礼貌 | 严重负面 |
| avoidant | 回避：拒绝参与、逃避问题 | 负面 |

### 相关文件

```
lib/training/
├── task-completion-service.ts     # 任务完成判断入口
├── evaluation/
│   ├── index.ts                   # 模块导出
│   └── professional-evaluator.ts  # 专业评估器
├── full-evaluation-service.ts     # 完整报告生成
└── prompts/
    ├── templates.ts               # 提示词模板
    └── prompt-builder.ts          # 提示词构建器
```

### 使用示例

```typescript
import { createTaskCompletionJudge } from '@/lib/training/task-completion-service';

const judge = createTaskCompletionJudge(customHeaders);

const result = await judge.judge({
  task,
  dialogues,
  scenario,  // 传递场景数据，让评估器使用场景知识
  studentAnswer,
  speakCount,
  taskProgress: 0,
});

// 结果包含专业评估详情
console.log(result.professionalEvaluation?.dimensions.knowledge);
console.log(result.professionalEvaluation?.behavior.type);
```

## 实训生成系统（v3.1 - 对齐 OpenMAIC 机制）

### 设计理念

**严格按照 OpenMAIC 机制执行，确保系统健壮运行**

### 对比 OpenMAIC 差异修复

| 特性 | OpenMAIC | 实训系统 (v3.0) | 实训系统 (v3.1) |
|------|----------|----------------|----------------|
| 初始化验证 | ✅ API Key 检查 | ❌ 无 | ✅ 已修复 |
| AI 调用抽象 | ✅ AICallFn | ❌ 直接调用 | ✅ 已修复 |
| 语言标准化 | ✅ normalizeLanguage | ❌ 无 | ✅ 已修复 |
| TTS 集成 | ✅ generateTTS | ❌ 无 | ✅ 已修复 |
| 任务取消 | ✅ AbortSignal | ❌ 无 | ✅ 已修复 |
| TTS 实时生成 | ✅ 预生成所有音频 | ❌ 无 | ✅ 边生成边播放 |

### TTS 实时生成机制

**核心差异**：
- **OpenMAIC（课堂模式）**：老师讲课，对话内容固定，可**预生成所有音频**
- **实训系统（讨论模式）**：多角色讨论，对话动态生成，必须**实时生成 TTS**

**实现方案**：

```
[后端 SSE 流]
1. LLM 流式输出文字 → 打字机显示
2. 句子分割检测 → 检测到完整句子（以 。！？ 结尾）
3. 异步调用 TTS → 生成该句子的音频
4. SSE 返回 audio 事件 → { type: 'audio', sentenceIndex, audioUrl, duration }

[前端音频队列]
1. 收到 audio 事件 → 添加到播放队列
2. 按句子索引顺序播放 → 确保正确顺序
3. 音频自动衔接播放 → 流畅体验
```

**相关文件**：
- `lib/training/sentence-splitter.ts`: 句子分割工具（检测完整句子）
- `app/api/training/chat-stream/route.ts`: SSE 流 + TTS 并行生成
- `app/student/training/[id]/page.tsx`: 音频队列播放

### 生成流程

```
[初始化阶段] (新增)
├── initializing         # 验证配置、创建 AI 调用函数
└── language_setup       # 语言标准化

[规划阶段]
├── analyzing           # 分析需求（主题、领域、学习目标）
├── planning            # 生成大纲规划（角色数、任务数、工具数）
└── planning_knowledge  # 创建知识图谱实体

[生成阶段]
├── generating_outline     # LLM 生成场景大纲
├── generating_knowledge   # 生成详细知识图谱
├── generating_characters  # 生成角色（基于知识图谱边界）
├── generating_agents      # 派生智能体
├── generating_tools       # 生成工具内容（基于知识图谱）
├── generating_props       # 生成道具内容（基于知识图谱）
├── generating_images      # 生成图片（背景 + 立绘）
├── generating_tts         # 生成 TTS 语音（新增）
├── validating             # 验证所有成果物
└── persisting             # 保存到数据库
```

### 任务评估闭环

**评估流程**：
```
学生发言 → NPC 回复 → AI 专业评估 → 显示反馈 → 更新任务状态 → 持久化
    ↓          ↓         ↓          ↓          ↓         ↓
  dialogues  SSE流   专业评估器   弹窗组件   任务索引   数据库
```

**任务结束判断**：
1. **AI 判断**：AI 评估器根据任务的 `completionCriteria` 和 `successConditions` 判断
2. **完成条件**：明确传给 AI（如"需要达到 60 分"、"需要提交内容"）
3. **成功条件**：具体的成功标准列表
4. **AI 自主决策**：根据场景、任务、对话全面评估，输出 `isCompleted`

**任务结束后的处置**：
1. **中间任务完成** → 显示反馈弹窗 → 点击"进入下一阶段" → 更新任务索引
2. **最后一个任务完成** → 显示实训完成页面 → 显示总分和各阶段成绩 → 可退出或重新开始
3. **任务未完成** → 显示反馈 → 学生继续当前任务

**核心文件**：
- `lib/training/task-completion-service.ts`: 任务完成判断服务
- `lib/training/evaluation/professional-evaluator.ts`: AI 专业评估器
- `components/training/evaluation-feedback.tsx`: 评估反馈组件
- `components/training/scenario-complete.tsx`: 实训完成页面
- `app/api/training/evaluation/route.ts`: 评估结果持久化 API

**评估维度**：
1. **知识准确性**（0-100）：回答是否正确，有无误区
2. **沟通能力**（0-100）：表达清晰度、得体性、响应度
3. **职业素养**（0-100）：态度、专业性、责任感
4. **问题解决**（0-100）：方法和效果
5. **任务完成度**（0-100）：完成质量和进度

**行为识别**（AI 自主判断，非硬编码）：
- `professional`: 专业、认真、积极解决问题
- `learning`: 尝试中、有错误但态度端正
- `casual`: 偏离主题、闲聊
- `passive`: 敷衍、不认真
- `disruptive`: 挑衅、攻击
- `avoidant`: 拒绝参与、放弃

**前端处理**：
```typescript
// app/student/training/[id]/page.tsx
if (data.taskCompletion) {
  if (evaluation.isCompleted) {
    const nextTaskIndex = scenario.currentTaskIndex + 1;
    const isLastTask = nextTaskIndex >= scenario.tasks.length;
    
    if (isLastTask) {
      // 所有任务完成 → 显示完成页面
      setIsScenarioCompleted(true);
      setFinalScore(totalScore);
    } else {
      // 还有下一任务 → 显示反馈弹窗
      setScenario(prev => ({
        ...prev,
        currentTaskIndex: nextTaskIndex
      }));
      setShowEvaluation(true);
    }
  } else {
    // 任务未完成 → 显示反馈让学生继续
    setShowEvaluation(true);
  }
}
```

**数据库表**：
- `training_evaluations`: 存储任务评估结果
  - session_id, scenario_id, task_id
  - is_completed, score, feedback
  - strengths[], improvements[]
  - dimension_scores (JSONB)

### 新增组件

#### AI 调用抽象层

**文件**: `lib/training/ai-call-wrapper.ts`

```typescript
// 统一的 AI 调用函数（与 OpenMAIC 一致）
export type AICallFn = (
  systemPrompt: string,
  userPrompt: string,
  images?: string[]
) => Promise<string>;

// 创建 AI 调用包装器
const aiCall = createAICallWrapper(customHeaders);

// 使用示例
const response = await aiCall(
  '你是一个教学设计专家。',
  '请分析这个需求...'
);

// 安全解析 JSON
const data = safeParseJSON<MyType>(response);
```

#### TTS 服务

**文件**: `lib/training/tts-service.ts`

```typescript
// 为角色分配语音
const voiceMapping = assignVoiceToCharacter({
  id: 'npc-1',
  name: '导师',
  role: 'mentor',
  gender: 'male',
}, 'coze');

// 生成单条语音
const result = await generateTTS(
  '你好，欢迎来到实训课程！',
  voiceMapping.voiceConfig
);

// 批量生成对话语音
const results = await generateDialogueTTS(
  dialogues,
  voiceMappings,
  { customHeaders }
);
```

### 初始化验证

```typescript
// 验证初始化
const validation = await validateInitialization(customHeaders);
if (!validation.valid) {
  return {
    success: false,
    error: {
      code: GenerationErrorCode.VALIDATION_ERROR,
      message: validation.error,
      retryable: false,
    },
  };
}
```

### 任务取消支持

```typescript
// 检查取消信号
if (signal?.aborted) {
  throw new Error('任务已取消');
}
```

### 成果物验证

每个阶段生成的成果物必须通过验证：

**规划阶段**:
- 必须有主题分析
- 必须有学习目标
- 必须有场景标题
- 角色数量必须 ≥ 1

**生成阶段**:
- 必须有场景大纲
- 必须有角色定义
- 必须有任务定义
- 角色必须有立绘
- 工具必须有实际内容（content.data）
- 道具必须有内容

### 知识图谱集成

1. **规划阶段创建实体**：分析需求后创建知识图谱实体
2. **生成阶段填充关系**：生成详细的知识点和关系
3. **角色知识边界**：角色只能在其知识边界内发言
4. **工具内容生成**：工具内容基于知识图谱生成

### 失败重试机制

- 复用 `generation-job-scheduler` 管理任务状态
- 可重试错误自动重试（最多 3 次）
- 不可重试错误直接失败并记录原因
- 超时自动失败

### 相关文件

```
lib/server/
├── training-generation-executor.ts    # 实训场景生成执行器（已更新）
├── generation-job-types.ts            # 任务类型定义
├── generation-job-store.ts            # 任务存储
└── generation-job-scheduler.ts        # 任务调度器

lib/training/
├── ai-call-wrapper.ts                 # AI 调用抽象层（新增）
├── tts-service.ts                     # TTS 服务（新增）
├── training-image-service.ts          # 图片生成服务
├── scenario-generator.ts              # 场景生成器
├── templates/
│   ├── agent-derivation.ts            # 智能体派生
│   └── prop-components.ts             # 道具组件模板
└── prompts/
    └── templates.ts                   # 提示词模板

lib/knowledge-graph/
├── training-integration.ts            # 实训知识图谱集成
└── knowledge-graph-service.ts         # 知识图谱服务

docs/
└── training-system-architecture.md    # 实训系统架构文档
```

### 使用示例

```typescript
import { executeTrainingScenarioGeneration } from '@/lib/server/training-generation-executor';

// 执行生成
const result = await executeTrainingScenarioGeneration(job, {
  baseUrl: process.env.COZE_PROJECT_DOMAIN_DEFAULT!,
  onProgress: async (progress) => {
    console.log(`[${progress.step}] ${progress.progress}% - ${progress.message}`);
  },
  signal: abortController.signal, // 支持取消
});

if (result.success) {
  console.log('场景 ID:', result.data.scenarioId);
  console.log('角色数:', result.data.charactersCount);
  console.log('知识实体数:', result.data.knowledgeEntityCount);
}
```

### 任务类型

| 任务类型 | 说明 | 优先级 | 超时时间 |
|---------|------|--------|----------|
| training_scenario | 完整生成（规划+生成） | 10 | 30分钟 |
| training_scenario_planning | 规划阶段 | 9 | 5分钟 |
| training_scenario_generation | 生成阶段 | 8 | 25分钟 |
| training_knowledge_graph | 知识图谱生成 | 7 | 5分钟 |
| training_characters | 角色生成 | 7 | 10分钟 |
| training_tasks | 任务生成 | 6 | 5分钟 |
| training_tools | 工具生成 | 6 | 5分钟 |
| training_props | 道具生成 | 5 | 5分钟 |
| training_images | 图片生成 | 6 | 15分钟 |
| training_agents | 智能体派生 | 5 | 5分钟 |

### 版本更新

#### v3.1 (2025-01-XX)

**修复**:
- ✅ 添加初始化验证（API Key 检查）
- ✅ 添加 AI 调用抽象层（AICallFn）
- ✅ 添加语言标准化（normalizeLanguage）
- ✅ 添加 TTS 集成
- ✅ 添加任务取消支持（AbortSignal）
- ✅ 修复导入路径错误

**增强**:
- ✅ 统一生成流程与 OpenMAIC 一致
- ✅ 成果物验证更严格
- ✅ 错误处理更友好
- ✅ 新增实训系统架构文档

## 知识图谱引擎

### 设计理念

知识图谱是实训世界的"操作系统内核"，定义了：
1. **领域知识体系** - 场景涉及的专业知识
2. **能力工具边界** - 可用的技能和工具，以及它们能做什么/不能做什么
3. **角色能力边界** - 每个角色能做什么、能要求什么
4. **评价标准体系** - 如何从学生行为推断能力水平

### 三层架构

```
第一层：领域知识层
├── KnowledgeEntity（知识实体）
│   ├── 概念：设计模式、架构风格
│   ├── 原理：缓存原理、并发控制
│   ├── 方法：代码审查方法、测试策略
│   └── 规则：编码规范、安全规则
│
├── KnowledgeDomain（知识领域）
│   ├── 前端开发
│   ├── 后端开发
│   └── 数据库设计
│
└── KnowledgeRelation（知识关系）
    ├── prerequisite（前置关系）
    ├── contains（包含关系）
    └── applies（应用关系）

第二层：能力工具层（核心！）
├── SkillDefinition（技能定义）
│   ├── 可观察行为：如何判断学生具备这个技能
│   └── 关联知识：需要掌握哪些知识点
│
├── ToolDefinition（工具定义）
│   ├── 能力边界：能做什么 / 不能做什么
│   ├── 使用前提：需要什么权限/知识
│   └── 输出：工具能产生什么
│
└── ToolCapabilityBoundary（能力边界）
    ├── canDo: ["查询用户信息", "修改订单状态"]
    └── cannotDo: ["删除用户", "修改系统配置"]

第三层：角色能力边界层
├── CharacterCapabilityBoundary（角色能力边界）
│   ├── 知识专长：能讨论什么话题
│   ├── 可用工具：能操作什么系统
│   ├── 可提请求：能要求学生做什么（学生必须有对应工具！）
│   └── 能给予帮助：能提供什么指导
│
├── CharacterRequest（角色请求）
│   ├── requiresStudentTool: 学生需要的工具 ID
│   └── isValid: 学生是否有对应工具
│
└── TaskRequirement（任务要求）
    ├── 需要的知识
    ├── 需要的技能
    └── 需要的工具
```

### 相关文件

```
lib/knowledge-graph/              # 知识图谱引擎（V1）
├── types.ts
├── schema.ts
├── knowledge-graph-service.ts
├── capability-service.ts         # 能力边界服务
├── capability-generator.ts
├── capability-types.ts
└── training-integration.ts       # 实训集成

lib/knowledge-graph-v2/           # 知识图谱引擎（V2 - 重构版）
├── types.ts                      # 类型定义（三层架构）
├── knowledge-graph-service.ts    # 图谱服务
├── scenario-generator.ts         # 场景生成器
├── evaluation-engine.ts          # 评估引擎
└── index.ts
```

### 知识图谱如何干预 NPC 对话

```typescript
// NPC 提示词包含能力边界
const npcPrompt = `
你是 ${name}，一个 ${role}。

【知识专长】
你精通以下知识：${expertiseAreas.join('、')}
你无法回答超出你专长的问题。

【可用工具】
你可以使用：${availableTools.join('、')}
你不能操作学生没有的工具。

【可提请求】
你可以要求学生：${canRequest.join('、')}
但只有学生有对应工具时，你的请求才有效。

【知识边界】
你知道：${knows.join('、')}
你不知道：${doesNotKnow.join('、')}
`;
```

## 状态机工作干预

### 设计理念

状态机负责快速判断简单条件，复杂语义理解交给 AI 专业评估器。

### 状态机规则

```typescript
// lib/training/task-completion-service.ts

class StateMachineJudge {
  judge(context: JudgmentContext): {
    canEvaluate: boolean;      // 是否可以评估
    needsAI: boolean;          // 是否需要 AI 进一步评估
    reason: string;
  } {
    // 1. 学生尚未发言 → 不评估
    if (speakCount === 0 && !studentAnswer) {
      return {
        canEvaluate: false,
        needsAI: false,
        reason: '学生尚未参与互动',
      };
    }
    
    // 2. 选择题任务 → 有答案就可以评估
    if (task.type === 'choice' && studentAnswer) {
      return {
        canEvaluate: true,
        needsAI: true,  // 仍需 AI 判断答案正确性
        reason: '选择题已作答，需要 AI 评估答案正确性',
      };
    }
    
    // 3. 学生已发言 → 需要 AI 全面评估
    if (speakCount >= 1) {
      return {
        canEvaluate: true,
        needsAI: true,
        reason: '需要 AI 全面评估学生的知识、沟通和行为',
      };
    }
  }
}
```

### 混合判断策略

```
状态机判断（快速）
    ↓
    ├── 不需要评估 → 直接返回
    ├── 可以评估 + 不需要 AI → 返回状态机结果
    └── 可以评估 + 需要 AI → 调用 AI 专业评估器
                                    ↓
                              返回综合结果
```

### 规则优先级

| 规则 | 条件 | 结果 |
|------|------|------|
| 未参与 | speakCount === 0 | 不评估 |
| 选择题作答 | task.type === 'choice' && studentAnswer | 触发 AI 评估 |
| 已发言 | speakCount >= 1 | 触发 AI 评估 |
| 负面行为检测 | 关键词匹配（挑衅、攻击） | 任务失败 |

## NPC 长期记忆

### 为什么需要它？
- 让 NPC 能够记住学生的行为模式
- 避免学生重复行为时 NPC 没有记忆
- 让 NPC 的回复更加连贯和智能

### 记忆结构

```typescript
interface NPCMemory {
  scenarioId: string;
  sessionId: string;
  
  // 学员行为历史
  studentBehaviors: StudentBehaviorRecord[];
  
  // 知识掌握情况
  knowledgeRecords: KnowledgeRecord[];
  
  // 对话历史摘要
  dialogueSummary?: string;
  
  // 关键事件
  keyEvents: string[];
}
```

### 相关文件

- `lib/training/npc-memory-service.ts`: NPC 长期记忆服务
- 数据库表：`training_npc_memories`

## 导师反馈机制

### 为什么需要它？
- 评估 AI 需要有自己的发言渠道
- 导师角色独立于场景角色
- 形成闭环：评估 → 导师发言 → 学生看到反馈

### 触发条件

```typescript
function shouldShowMentorFeedback(evaluation): boolean {
  return (
    evaluation.behavior.type === 'disruptive' ||  // 破坏性行为
    evaluation.behavior.type === 'avoidant' ||    // 回避行为
    evaluation.dimensions.knowledge.misconceptions.length > 0 ||  // 知识误区
    evaluation.overallScore < 60                  // 分数较低
  );
}
```

### 反馈类型

| 类型 | 场景 | 示例 |
|------|------|------|
| warning | 破坏性行为 | "在职场中，即使遇到困难，也要保持专业态度。" |
| encouragement | 回避行为 | "没关系，我们可以一步步来，我会给你帮助。" |
| correction | 知识误区 | "你提到的...是对的，不过关于...需要再想想。" |
| guidance | 分数较低 | "再思考一下，我会给你一些提示。" |

### 相关文件

- `lib/training/mentor-feedback-service.ts`: 导师反馈服务
- 导师角色 ID: `mentor-evaluator`
- 导师角色名: `导师`

## 多角色对话调度

### 调度规则

```
优先级 = 
  @提及(10分) + 
  任务相关(7分) + 
  角色职责(5分) + 
  动机触发(4分) + 
  性格加成(2分) - 
  防垄断惩罚(-3分)
```

### 相关文件

- `lib/training/dialogue-scheduler.ts`: 多角色对话调度器

## 能力模型系统（v4.0）

### 设计理念

**基于工程教育认证标准的10维能力体系，不锁定具体岗位，评估通用能力**

### 10维能力模型

| 维度 | 名称 | 实训权重 | 说明 |
|------|------|---------|------|
| practical_operation | 实践操作能力 | 35% | 实验操作、工具使用、数据采集分析 |
| innovation_design | 创新设计能力 | 25% | 创新思维、方案设计、问题定义 |
| teamwork | 团队协作能力 | 15% | 沟通协调、任务分工、冲突解决 |
| project_management | 项目管理能力 | 12% | 计划制定、进度控制、风险管理 |
| communication | 沟通表达能力 | 8% | 口头表达、文档撰写、成果展示 |
| self_learning | 自主学习能力 | 5% | 学习规划、知识获取、反思改进 |
| problem_solving | 问题解决能力 | 5% | 问题分析、方案制定、执行验证 |
| critical_thinking | 批判性思维能力 | 5% | 逻辑分析、论证评估、多角度思考 |
| information_literacy | 信息素养能力 | 3% | 信息检索、信息评估、信息利用 |
| engineering_ethics | 工程伦理意识 | 2% | 职业道德、社会责任、可持续发展 |

### 能力等级

| 等级 | 名称 | 分数范围 | 描述 |
|------|------|---------|------|
| 1 | 入门 | 0-30 | 初步了解，需要大量指导 |
| 2 | 基础 | 31-50 | 掌握基本方法，需要适度指导 |
| 3 | 熟练 | 51-70 | 能够独立完成，偶尔需要指导 |
| 4 | 精通 | 71-85 | 能解决复杂问题，指导他人 |
| 5 | 专家 | 86-100 | 能建立新方法，推动领域发展 |

### 核心服务

```typescript
// 能力画像服务
import { getCapabilityProfileService } from '@/lib/capability-model/server';

const profileService = getCapabilityProfileService();
const profile = await profileService.getProfile(studentId);

// 评估引擎
import { createEvaluationEngine } from '@/lib/capability-model/server';

const engine = createEvaluationEngine(customHeaders);
const result = await engine.evaluate({
  scenario,
  taskId: 'task-1',
  dialogues,
  studentId,
  sessionId,
  evaluationType: 'task',
});

// 导师服务
import { createMentorService } from '@/lib/capability-model/server';

const mentor = createMentorService(customHeaders);
const feedback = await mentor.generateEvaluationFeedback({
  studentId,
  evaluationReport: result.report,
});
```

### API 端点

- `POST /api/training/capability-evaluation`: 执行能力评估
- `GET /api/training/capability-evaluation`: 获取评估历史
- `GET /api/training/capability-profile`: 获取学生能力画像
- `POST /api/training/mentor-chat`: 导师对话（非流式）
- `POST /api/training/mentor-chat-stream`: 导师对话（流式）

### 前端页面

- `/student/evaluation/[id]`: 评估报告页面
- `/student/capabilities/[studentId]`: 学生能力画像页面

### 数据库表

- `student_capability_profiles`: 学生能力画像表
- `capability_evaluation_records`: 评估记录表
- `mentor_session_history`: 导师会话历史表

### 相关文件

```
lib/capability-model/
├── types.ts                    # 类型定义
├── dimensions.ts               # 10维能力常量
├── index.ts                    # 客户端安全导出（类型和常量）
├── server.ts                   # 服务端导出（服务和引擎）
├── capability-profile-service.ts   # 能力画像服务
├── capability-evaluation-engine.ts # 评估引擎
└── mentor-service.ts           # 导师服务

app/api/training/
├── capability-evaluation/route.ts  # 能力评估 API
├── capability-profile/route.ts     # 能力画像 API
├── mentor-chat/route.ts            # 导师对话 API
└── mentor-chat-stream/route.ts     # 导师流式对话 API

app/student/
├── evaluation/[id]/page.tsx    # 评估报告页面
└── capabilities/[studentId]/page.tsx  # 能力画像页面

src/components/
├── capability-evaluation-report-view.tsx  # 评估报告组件
└── mentor-chat.tsx            # 导师对话组件
```

## 完整架构文档

详细的系统架构、数据流向、API 文档请参阅：
- `docs/实训系统架构文档.md`

## RGC 驱动的实训场景生成系统

### 设计理念

**基于 R/G/C 三元维度体系的实训场景智能生成**

- **R (Relation)**: 立场关系 - 角色之间的互动模式
- **G (Goal)**: 核心目标 - 场景要达成的教学目标
- **C (Constraint)**: 规则约束 - 场景的规则强度

### 核心文件

```
lib/training/
├── demand-analyzer.ts       # 需求解析器（从用户对话提取意图）
├── rgc-types.ts             # R/G/C 类型定义和配置
├── rgc-constraint-builder.ts # RGC 约束文本构建器
├── worldbook-generator.ts    # 世界书生成器
├── task-generator.ts        # 任务生成器 + OBE 能力映射
├── rgc-scenario-generator.ts # RGC 场景生成器（入口）
└── index.ts                 # 统一导出

app/api/training/rgc/
└── route.ts                 # RGC 场景生成 API
```

### API 端点

- `POST /api/training/rgc`: 生成 RGC 驱动的实训场景

### 请求示例

```json
{
  "userInput": "模拟一个销售员向客户推销产品的场景",
  "userRole": "销售员",
  "majorTag": "市场营销",
  "taskCount": 4,
  "includeChallengeTask": true
}
```

### 响应结构

```typescript
interface RGCScenarioGenerateResult {
  demandAnalysis: DemandAnalysisResult;    // R/G/C 分析结果
  rgcConstraints: RGCCConstraintResult;   // NPC 约束文本
  worldbook: Worldbook;                   // 世界书
  tasks: TrainingTask[];                  // 任务列表
  taskOBEMapping: TaskOBEMapping[];       // OBE 能力映射
  characterRelations: CharacterRelation[]; // 角色关系
  npcPrompts: Record<string, string>;     // NPC 提示词
  studentPrompt: string;                  // 学生提示词
  meta: {
    generationTime: number;                // 生成耗时
    intentConfidence: number;             // 意图置信度
    sceneType: string;                    // 场景类型
    difficulty: 'easy' | 'medium' | 'hard';
  };
}
```

### 8 种固定范式组合

| 范式ID | R | G | C | 场景示例 |
|--------|---|---|---|----------|
| 1 | R1 | G1 | C1 | 手术配合 |
| 2 | R1 | G4 | C1 | 设备维修 |
| 3 | R2 | G2 | C2 | 法庭辩论 |
| 4 | R2 | G3+G5 | C3 | 商务谈判 |
| 5 | R3 | G2 | C2 | 面试评估 |
| 6 | R3 | G1 | C1 | 问诊诊断 |
| 7 | R4 | G4 | C2 | 模拟法庭 |
| 8 | R4 | G1+G3 | C3 | 危机处理 |

### 能力评估映射

每个任务都会映射到 OBE 10 维能力体系：

| 能力维度 | 权重 | 任务类型 |
|---------|------|----------|
| 实践操作能力 | 35% | 操作类任务 |
| 创新设计能力 | 25% | 设计类任务 |
| 团队协作能力 | 15% | 协作类任务 |
| 项目管理能力 | 12% | 规划类任务 |
| 沟通表达能力 | 8% | 沟通类任务 |
| 问题解决能力 | 5% | 分析类任务 |

---

## PTC-Agent 实训场景生成智能体（v5.0）

### 设计理念

**专用任务型智能体：教师一句话 → 全自动生成可运行实训场景**

PTC-Agent (Practical Training Creator Agent) 是实训系统的核心生成引擎，遵循五层闭环架构，不限任何实训领域。

### 五层闭环架构

```
教师输入 → ① 需求解析层 → ② 全域生成层 → ③ 实训校验层 → ④ 运行适配层 → ⑤ 持久化输出层 → 可运行实训场景
```

| 层 | 模块 | 核心职责 |
|----|------|---------|
| ① 需求解析 | `demand-analyzer` | 规则引擎解析 R/G/C + 意图推断 |
| ② 全域生成 | `ptc-generator` | AI 生成完整场景 + 规则引擎兜底 |
| ③ 实训校验 | `ptc-validator` | 6 大硬规则 + 自动修正（最多2轮） |
| ④ 运行适配 | `ptc-runtime-adapter` | 材料解锁规则 + 任务监听 + 判分引擎 |
| ⑤ 持久化输出 | `ptc-job-runner` | 半同步图片 + Supabase 存储 |

### 核心特性

1. **材料分层**：basic（开场自动发放）+ key（NPC 持有，需获取话术/条件解锁）
2. **三图强制**：封面、场地、NPC 立绘缺一不可，半同步生成策略
3. **量化过关**：任务必关联材料 + 过关分数 + 量化判定条件，系统可自动判分
4. **校验6大硬规则**：基础材料开场发放、关键材料绑定 NPC、材料有获取条件、任务关联材料、过关规则量化、三图提示词齐全
5. **规则引擎兜底**：LLM 失败时自动回退到 demand-analyzer 规则解析

### 核心文件

```
lib/training/ptc/                  # PTC 独立目录（不碰旧代码）
├── ptc-types.ts                   # 五层严格分层类型定义
├── ptc-generator.ts               # 全域生成层（AI + 规则引擎兜底）
├── ptc-validator.ts               # 实训校验层（6大硬规则 + 自动修正）
├── ptc-runtime-adapter.ts         # 运行适配层（材料解锁 + 任务监听 + 判分）
├── ptc-adapter.ts                 # PTC ↔ 旧类型双向转换器
├── ptc-material-unlock.ts         # 材料解锁检测（NPC 对话关键词 → 解锁事件）
└── index.ts                       # 统一导出

lib/server/
├── ptc-job-runner.ts              # PTC 专用 job-runner（五层编排）
└── generation-job-types.ts        # 已添加 training_scenario_ptc 类型

app/api/training/ptc/
└── route.ts                       # PTC API 端点（POST 创建任务）

components/training/
├── ptc-materials-container.tsx    # 材料分层展示（基础材料 + 关键材料区）
├── ptc-task-panel.tsx             # 量化任务面板（材料进度 + 分数 + 过关条件）
└── ptc-scoring-display.tsx        # 评分展示（各维度 + 总分 + 等级）
```

### API 端点

- `POST /api/training/ptc`: 创建 PTC 生成任务（教师一句话输入）

### 请求示例

```json
{
  "userInput": "模拟一个销售员向客户推销产品的场景",
  "userRole": "销售员",
  "majorTag": "市场营销",
  "taskCount": 4
}
```

### 运行时材料解锁

NPC 对话中检测关键词 → 触发 `material_unlocked` SSE 事件 → 前端实时更新材料状态：

```
[NPC 对话] → ptc-material-unlock 检测获取话术 → SSE: { type: "material_unlocked", material } → 前端更新 UI
```

### 教师创建页

`/teacher/training/create` 页面已添加 PTC 模式切换开关，PTC 模式下调用 `/api/training/ptc` 而非旧版 `/api/training/jobs`。

---

## 沉浸式实训系统 (v4.0)

### 设计理念

**核心原则：评估专业能力，而非角色扮演质量**

沉浸式实训的核心价值：
1. **专业能力提升**：通过模拟真实专业场景，让学生在实践中提升专业能力
2. **知识弱点发现**：AI 分析学生的对话，识别知识掌握情况
3. **学习指导**：基于评估结果给出针对性的学习建议

### 数据架构

**复用现有训练场景，不单独创建表**

沉浸式实训直接复用 `training_scenarios` 表：
- 场景创建：使用 `/teacher/training/create` 或 `/teacher/training/create-ai`（AI 智能生成）
- 场景发布：复用现有的发布流程，生成 6 位访问码
- 学生入口：`/student/immersive-training/access` 输入访问码
- 会话管理：使用独立的 `immersive_sessions` 表存储学生会话

### 用户流程

```
老师端：
1. 访问 /teacher/training/create
2. 输入一句话描述需求（如：创建一个电商客服处理投诉的实训场景）
3. AI 自动生成完整场景（角色、任务、对话等）
4. 发布场景，获取访问码

学生端：
1. 访问 /student/immersive-training/access
2. 输入访问码
3. 进入沉浸式实训，与 AI 角色对话
4. 完成挑战，查看评估报告
```

### PBL 机制增强（v4.1）

深度集成 OpenMAIC 的 PBL 教学机制，增强任务规划和任务达成评估。

#### OpenMAIC PBL Judge Agent 机制

| PBL 概念 | 沉浸式实训实现 |
|---------|--------------|
| Issue | SceneChallenge（挑战） |
| Question Agent | ChallengeQuestionGenerator（问题生成器） |
| Judge Agent | ChallengeJudge（评判器） |
| COMPLETE | 挑战成功完成 |
| NEEDS_REVISION | 需要继续努力 |

#### 核心组件

```
lib/immersive-training/
├── types.ts                           # 类型定义
├── evaluation-service.ts               # 专业能力评估服务
├── session-persistence-service.ts      # 会话持久化服务
├── database.ts                        # 数据库访问层
├── challenge-question-generator.ts     # ⭐ 挑战问题生成器（Question Agent）
├── challenge-judge.ts                 # ⭐ 挑战评判器（Judge Agent）
└── scene-judge.ts                    # ⭐ 场景评判器（整合 Q+J）
```

#### 问题生成器 (ChallengeQuestionGenerator)

**职责**：为每个挑战自动生成引导问题，类似 OpenMAIC 的 Question Agent

```typescript
import { createChallengeQuestionGenerator } from '@/lib/immersive-training/challenge-question-generator';

const generator = createChallengeQuestionGenerator();

// 生成开场问题（挑战开始时）
const openingQuestions = await generator.generateOpeningQuestions({
  challenge,
  characters,
  dialogues: [],
  studentId: 'student-123',
  turnCount: 0,
  speakCount: { student: 0, npcs: {} },
});

// 生成跟进问题（对话过程中）
const followUp = await generator.generateFollowUpQuestion(context, previousQuestions);
```

**问题类型**：
- `clarifying`: 澄清性问题（理解任务要求）
- `probing`: 探究性问题（深入了解情况）
- `evaluative`: 评估性问题（评估方案或决策）
- `actionable`: 行动性问题（推动下一步）

#### 评判器 (ChallengeJudge)

**职责**：评估学生是否完成了挑战，类似 OpenMAIC 的 Judge Agent

```typescript
import { createChallengeJudge } from '@/lib/immersive-training/challenge-judge';

const judge = createChallengeJudge();

// 评判挑战完成情况
const result = await judge.judge({
  challenge,
  dialogues,
  studentId: 'student-123',
  characterStates,
  turnCount: 10,
  speakCount: { student: 5, npcs: { 'npc-1': 5 } },
  previousQuestions: ['问题1', '问题2'],
});

// 判定结果
console.log(result.verdict); // 'COMPLETE' | 'NEEDS_REVISION' | 'CONTINUE'
console.log(result.overallScore); // 0-100
console.log(result.feedback); // 评估反馈
console.log(result.strengths); // 优点列表
console.log(result.improvements); // 改进建议
```

**判定逻辑**：
1. 快速检查：互动轮次、内容长度
2. 条件检查：成功条件匹配度
3. 满意度计算：角色满意度得分
4. 互动评估：发言轮次、内容深度
5. AI 评估：深度专业能力评估

#### 场景评判器 (SceneJudge)

**职责**：整合 Question Agent 和 Judge Agent，管理挑战状态和场景进度

```typescript
import { createSceneJudge } from '@/lib/immersive-training/scene-judge';

const sceneJudge = createSceneJudge();

// 初始化挑战（生成开场问题）
const { challengeState, openingQuestions } = await sceneJudge.initializeChallenge({
  session,
  challenge,
  characters,
});

// 评判学生发言（自动生成问题、自动判定）
const result = await sceneJudge.judge({
  session,
  currentChallenge,
  dialogues,
  characters,
  studentMessage,
});

// 主动触发判定（学生请求评审）
const judgment = await sceneJudge.forceJudge({
  session,
  currentChallenge,
  dialogues,
  characters,
});

// 获取当前问题
const questions = sceneJudge.getCurrentQuestions(challengeId);

// 获取最后判定结果
const lastJudgment = sceneJudge.getLastJudgment(challengeId);
```

#### API 端点

```
# 会话管理
POST   /api/immersive-training/sessions              # 创建会话
GET    /api/immersive-training/sessions/[id]         # 获取会话
PUT    /api/immersive-training/sessions/[id]         # 更新会话

# 完成会话
POST   /api/immersive-training/sessions/[id]/complete # 完成并生成报告

# 评估报告
GET    /api/immersive-training/reports/[sessionId]   # 获取报告
POST   /api/immersive-training/reports/generate      # 生成报告

# ⭐ 挑战评判
POST   /api/immersive-training/challenge/judge        # 评判挑战完成情况
POST   /api/immersive-training/challenge/questions  # 生成引导问题
```

### 评估维度（非角色扮演）

| 维度 | 权重 | 说明 |
|------|------|------|
| 专业知识掌握 | 30% | 场景涉及的核心知识点是否掌握 |
| 问题分析能力 | 25% | 能否准确识别问题本质 |
| 解决方案质量 | 25% | 提出的方案是否有效可行 |
| 沟通表达能力 | 20% | 专业术语使用、表达清晰度 |

### 核心文件

```
lib/immersive-training/
├── types.ts                           # 类型定义 ✅
├── challenge-judge.ts                 # 挑战评判器 ✅ (v2.0 重构)
├── challenge-question-generator.ts     # 引导问题生成器 ✅
├── scene-judge.ts                    # 场景评判器（集成 Q+J）✅
├── evaluation-service.ts              # 专业能力评估服务 ✅ (v2.0 重构)
├── session-persistence-service.ts      # 会话持久化服务 ⚠️ 待集成
├── database.ts                        # 数据库访问层 ⚠️ 待集成
└── immersive-runtime.ts               # ⚠️ 简化版，需替换

components/charts/
└── radar-chart.tsx                   # 雷达图组件

app/student/immersive-training/
├── page.tsx                          # 沉浸式实训主页面
├── report/[sessionId]/page.tsx       # 评估报告展示页面
└── access/page.tsx                   # 访问码入口 ❌ 未实现

app/api/immersive-training/
├── sessions/route.ts                 # 会话管理
├── sessions/[id]/route.ts            # 获取/更新会话
├── sessions/[id]/complete/route.ts   # 完成会话并生成报告
├── reports/[sessionId]/route.ts       # 获取评估报告
├── reports/generate/route.ts          # 生成评估报告
├── challenge/judge/route.ts          # 挑战评判 ✅
└── challenge/questions/route.ts      # 引导问题 ✅
```

### 状态说明

| 状态 | 说明 |
|------|------|
| ✅ | 已实现，可直接使用 |
| ⚠️ | 已实现但需要完善或集成 |
| ❌ | 未实现 |

### 实现状态详解

#### ✅ 已完成

| 模块 | 文件 | 说明 |
|------|------|------|
| 类型定义 | `types.ts` | 完整类型定义 |
| 专业评估服务 | `evaluation-service.ts` | v2.0 重构版 |
| 挑战评判器 | `challenge-judge.ts` | v2.0 重构版 |
| 问题生成器 | `challenge-question-generator.ts` | 引导问题生成 |
| 场景评判器 | `scene-judge.ts` | 集成 Q+J |

#### ⚠️ 待完善/集成

| 模块 | 当前状态 | 说明 |
|------|---------|------|
| `immersive-runtime.ts` | 简化版 | 硬编码 NPC 回复，需集成 AI |
| 会话持久化 | 存在，待集成 | 需要与前端页面集成 |
| 数据库访问 | 存在，待集成 | 需要配置数据库连接 |
| 前端页面 | 部分实现 | 需要完善沉浸式 UI |

#### ❌ 未实现

| 模块 | 说明 | 复用方案 |
|------|------|---------|
| 访问码机制 | 学生通过访问码进入实训 | 复用教材 `access_code` 字段 |
| 班级关联 | 实训与班级的关联管理 | 需新建 |
| 流式对话 | SSE 流式返回 NPC 回复 | **已实现** - `chat-stream/route.ts` |
| 图片生成集成 | 角色立绘、场景背景生成 | **已实现** - `training-image-service.ts` |

### 可复用模块

| 模块 | 文件 | 说明 |
|------|------|------|
| 流式对话 | `app/api/training/chat-stream/route.ts` | 完整流式对话实现 |
| 访问码验证 | `app/api/textbooks/route.ts` | 已有访问码验证逻辑 |
| 访问码生成 | `app/api/training/scenario/[id]/route.ts` | 已有 `generateAccessCode()` |
| NPC 记忆 | `lib/training/npc-memory-service.ts` | 直接 import |
| 角色调度 | `lib/training/character-scheduler.ts` | 直接 import |
| 任务状态机 | `lib/training/task-state-machine.ts` | 直接 import |
| 能力评估 | `lib/capability-model/server.ts` | 直接 import |
| TTS 服务 | `lib/training/tts-service.ts` | 直接 import |

### 开发优先级

| Phase | 优先级 | 任务 |
|-------|--------|------|
| Phase 1 | **P0** | 核心 API 层（会话管理） |
| Phase 2 | **P1** | 访问码机制 |
| Phase 3 | **P1** | 前端沉浸式 UI |
| Phase 4 | **P1** | 评估与报告 |
| Phase 5 | **P2** | 教师端功能 |
| Phase 6 | **P3** | 优化完善 |

### API 端点

```
# 会话管理
POST   /api/immersive-training/sessions              # 创建会话
GET    /api/immersive-training/sessions/[id]         # 获取会话
PUT    /api/immersive-training/sessions/[id]         # 更新会话

# 完成会话
POST   /api/immersive-training/sessions/[id]/complete # 完成并生成报告

# 评估报告
GET    /api/immersive-training/reports/[sessionId]   # 获取报告
POST   /api/immersive-training/reports/generate      # 生成报告
```

### 报告数据结构

```typescript
interface ProfessionalEvaluationReport {
  // 基础信息
  sessionId: string;
  scenarioId: string;
  scenarioTitle: string;
  generatedAt: string;

  // 总分
  overallScore: number;           // 0-100
  grade: 'A' | 'B' | 'C' | 'D';   // A: 85+, B: 70-84, C: 60-69, D: <60

  // 维度评分
  dimensionScores: {
    knowledgeMastery: { score: number; weight: number; description: string };
    problemAnalysis: { score: number; weight: number; description: string };
    solutionQuality: { score: number; weight: number; description: string };
    communication: { score: number; weight: number; description: string };
  };

  // 知识点分析
  knowledgeAnalysis: {
    mastered: KnowledgePoint[];      // 已掌握
    weakPoints: KnowledgePoint[];     // 薄弱点
    missedPoints: KnowledgePoint[];  // 未涉及
  };

  // 学习指导
  learningGuidance: {
    strengths: string[];             // 优势
    weaknesses: string[];            // 劣势
    suggestions: LearningSuggestion[]; // 建议
    followUpTopics: string[];        // 后续学习主题
  };
}
```

### 用户流程

```
1. 输入访问码 → 进入实训场景
2. 与 AI 角色对话 → 模拟专业场景
3. 点击"完成实训" → 生成评估报告
4. 查看报告 → 了解知识弱点 → 学习建议
5. 薄弱知识点 → 针对性学习 → 再次练习
```

### 数据库表

- **immersive_scenes**: 沉浸式场景表
- **immersive_sessions**: 实训会话表（含对话历史、评估报告）
- **immersive_access_codes**: 访问码表
- **immersive_class_relations**: 班级关联表

详见：`supabase/migrations/20250710_immersive_training.sql`

---

## OBE 工程教育认证成绩管理系统

### 设计理念

**三层绑定架构**：毕业要求（10维度）→ 课程目标 → 考核模块

所有教学活动（教材学习、互动课堂、实训、作业、测验、考试）成绩统一存储，数据闭环。

### 成绩权重方案（OBE 标准）

| 考核模块 | 权重 | OBE 维度 |
|---------|------|----------|
| 课堂互动 | 25% | 职业规范、沟通表达、团队协作 |
| 作业 | 15% | 工程知识、问题分析 |
| 测验 | 20% | 知识掌握、案例分析、现代工具 |
| 期末考试 | 25% | 工程知识、问题分析、设计解决方案 |
| 实训 | 15% | 现代工具、设计方案、研究能力 |

### OBE 10 维毕业要求

| 编号 | 名称 | 权重 |
|------|------|------|
| GR-1 | 工程知识 | 10% |
| GR-2 | 问题分析 | 10% |
| GR-3 | 设计/开发解决方案 | 10% |
| GR-4 | 研究能力 | 8% |
| GR-5 | 使用现代工具 | 8% |
| GR-6 | 工程与社会 | 6% |
| GR-7 | 环境与可持续发展 | 6% |
| GR-8 | 职业规范 | 10% |
| GR-9 | 个人与团队 | 8% |
| GR-10 | 沟通与终身学习 | 8% |

### 数据库表

```sql
-- 成绩表
student_assessment_scores (
  id, tenant_id, student_id, course_id,
  module_type, module_name, score, max_score,
  grade_level, score_detail, semester, status
)

-- 课程目标达成度
course_objective_achievement (
  student_id, course_id, objective_id,
  achievement_rate, grade_level, semester
)

-- 毕业要求达成度（OBE 核心）
graduate_requirement_achievement (
  student_id, major_id, gr_code, gr_name,
  achievement_rate, dimension_scores, semester
)

-- 考核模块配置
course_assessment_modules (
  course_id, module_type, module_name, weight, objective_ids
)
```

### API 端点

```
# 学生端
GET  /api/grades                              # 获取成绩列表
POST /api/grades                              # 录入成绩
GET  /api/grades/achievement                  # 获取达成度

# 教师端
GET  /api/teacher/grades                      # 获取学生成绩
POST /api/teacher/grades                      # 录入成绩
GET  /api/teacher/courses                     # 获取教师课程列表
```

### 前端页面

| 页面 | 路径 | 说明 |
|------|------|------|
| 学生成绩 | `/student/grades` | OBE 雷达图展示 |
| 教师成绩管理 | `/teacher/grades` | 成绩录入和达成度分析 |

### RLS 权限配置

```sql
-- 学生只能查看自己的成绩
CREATE POLICY "scores_student_select" ON student_assessment_scores
    FOR SELECT USING (student_id = current_setting('app.user_id', true)::VARCHAR);

-- 教师可以录入成绩
CREATE POLICY "scores_teacher_insert" ON student_assessment_scores
    FOR INSERT WITH CHECK (
        current_setting('app.user_role', true) IN ('teacher', 'platform_admin', 'tenant_admin')
    );
```

### 核心文件

```
app/api/grades/
├── route.ts                    # 学生成绩API
└── achievement/route.ts        # OBE达成度API

app/api/teacher/
├── grades/route.ts            # 教师成绩管理API
└── courses/route.ts           # 教师课程列表API

app/student/grades/
└── page.tsx                   # 学生成绩页面（OBE雷达图）

app/teacher/grades/
└── page.tsx                   # 教师成绩录入页面

src/storage/database/
├── supabase-client.ts         # 包含 supabaseAdmin 导出
└── index.ts                   # 统一数据库入口
```

### 迁移脚本

数据库迁移脚本位于：`supabase/migrations/` 目录下

| 文件 | 说明 |
|------|------|
| `20250101_obe_grading_system.sql` | OBE成绩管理系统核心表 |

### 数据闭环原则

1. **统一存储**：所有教学活动的成绩都存储在 `student_assessment_scores` 表
2. **统一字段**：前后端使用相同的字段定义
3. **RLS 隔离**：学生只能查看自己的成绩，教师只能操作所教班级
4. **达成度计算**：基于考核模块权重，自动计算课程目标和毕业要求达成度

---

## 能力追踪与过程记录系统

### 设计理念

**数据闭环**：每次学习活动（实训、作业、课堂、测验）完成后，自动记录详细的分析数据，形成学生的能力画像。

**过程节点分析**：每个活动都有详细的过程记录，包含评估依据、丢分原因、改进建议。

### 核心功能

1. **能力雷达图**：展示学生在10个维度的能力分布
2. **能力趋势图**：追踪学生能力变化趋势
3. **过程节点记录**：记录每次学习活动的详细分析
4. **预警管理**：自动识别需要关注的学生

### 数据库表

```sql
-- 能力追踪主记录
student_capability_tracking (
  student_id, semester, capability_scores,
  overall_score, grade_level, capability_levels,
  capability_trends, strengths, weaknesses
)

-- 过程节点分析记录
learning_process_records (
  student_id, course_id, activity_type, activity_name,
  analysis_data, raw_score, evaluation_details,
  evaluation_tags, activity_date
)

-- 能力维度详细记录
capability_dimension_records (
  tracking_id, process_record_id, dimension_id,
  score, level, trend, evidence, deductions, improvements
)
```

### API 端点

```
# 成绩写入
POST /api/grades/record           # 统一成绩写入（各模块调用）
POST /api/grades/record/batch     # 批量成绩写入

# 能力追踪查询
GET /api/grades/tracking?type=radar     # 能力雷达图数据
GET /api/grades/tracking?type=trend     # 能力趋势数据
GET /api/grades/tracking?type=process   # 学习过程记录

# 教师统计分析
GET /api/teacher/analytics/class       # 班级统计数据
```

### 前端页面

| 页面 | 路径 | 说明 |
|------|------|------|
| 学生能力追踪 | `/student/capability` | 能力雷达图、趋势、过程记录 |
| 教师统计分析 | `/teacher/analytics` | 班级概览、维度分析、预警管理 |

### 数据流设计

```
┌─────────────────────────────────────────────────────────────┐
│                      各教学活动                              │
├──────────┬──────────┬──────────┬──────────┬──────────┬──────┤
│ 互动课堂 │   教材   │   实训   │   作业   │   考试   │ 测验 │
└────┬─────┴────┬─────┴────┬─────┴────┬─────┴────┬─────┴──────┘
     │          │          │          │          │
     ▼          ▼          ▼          ▼          ▼
┌─────────────────────────────────────────────────────────────┐
│           /api/grades/record（统一成绩写入）                 │
│           实训完成时自动调用，其他模块需接入                  │
└────────────────────────────┬────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────┐
│                    成绩记录服务                             │
│  GradeRecorder.record()                                      │
│  1. 写入 student_assessment_scores                          │
│  2. 写入 learning_process_records                           │
│  3. 写入 capability_dimension_records                       │
│  4. 更新 student_capability_tracking                         │
└─────────────────────────────────────────────────────────────┘
```

### 能力维度映射（实训评估→OBE维度）

| 实训评估维度 | OBE能力维度 | 计算方式 |
|------------|-------------|---------|
| 分析能力 | 实践操作 | 分析得分×0.6 + 方案质量×0.4 |
| 方案质量 | 创新设计 | 根据quality字段映射 |
| 沟通结构 | 团队协作 | 沟通结构×0.6 + 协作得分×0.4 |
| 分析方法 | 项目管理 | 系统性90分/逻辑性80分/其他70分 |
| 沟通清晰度 | 沟通表达 | 直接使用沟通得分 |
| 知识准确性 | 工程认知 | 准确85分/不准确60分 |
| 分析+方案 | 问题解决 | 分析×0.5 + 有效性×0.5 |

### 核心文件

```
lib/services/
├── grade-recorder.ts           # 统一成绩记录服务

app/api/grades/
├── record/route.ts            # 统一成绩写入API
├── tracking/route.ts          # 能力追踪查询API

app/api/teacher/analytics/
└── class/route.ts            # 教师班级统计API

app/student/capability/
└── page.tsx                  # 学生能力追踪页面

app/teacher/analytics/
└── page.tsx                  # 教师统计分析页面

supabase/migrations/
├── 20250101_obe_grading_system.sql      # OBE核心表
└── 20250102_capability_tracking_system.sql  # 能力追踪表
```

### 已接入模块

- ✅ 实训（immersion-training complete）
- ⏳ 作业（待接入）
- ⏳ 互动课堂（待接入）
- ⏳ 教材学习（待接入）
- ⏳ 考试/测验（待接入）

