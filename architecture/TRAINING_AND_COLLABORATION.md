# 实训与协作系统架构

## 实训广场系统

### 职责
- 实训场景广场
- 多级分类管理
- 封面管理
- 权限控制

### 目录结构
```
lib/training-square/
├── types.ts                     # 类型定义
├── square-service.ts           # 广场服务
├── category-service.ts         # 分类服务
├── cover-service.ts            # 封面服务
└── index.ts                     # 导出

app/api/training/square/
├── route.ts                     # 广场列表
├── [id]/
│   └── route.ts                 # 广场详情
└── categories/route.ts          # 分类管理
```

### 核心接口
```typescript
interface SquareService {
  list(filters: SquareFilters): Promise<SquareItem[]>;
  getById(id: string): Promise<SquareItem>;
  publish(scenarioId: string, category: string): Promise<void>;
  unpublish(scenarioId: string): Promise<void>;
}

interface CategoryService {
  getTree(): Promise<CategoryTree>;
  create(data: CreateCategoryRequest): Promise<Category>;
  update(id: string, data: UpdateCategoryRequest): Promise<Category>;
  delete(id: string): Promise<void>;
}

interface CoverService {
  generate(scenarioId: string, theme: string): Promise<string>;
  update(scenarioId: string, coverUrl: string): Promise<void>;
}
```

### 数据表
- `training_scenarios` - 实训场景表

### AI 依赖
- 图片生成服务（封面生成）

---

## 实训场景系统

### 职责
- 场景创建与管理
- 角色生成与管理
- 任务生成与管理
- 工具生成与管理
- 道具生成与管理
- 对话管理
- 评估服务

### 目录结构
```
lib/training/
├── types.ts                     # 类型定义
├── scenario-service.ts         # 场景服务
├── character-service.ts        # 角色服务
├── task-service.ts             # 任务服务
├── dialogue-service.ts         # 对话服务
├── evaluation-service.ts       # 评估服务
├── generation-service.ts       # 生成服务
└── index.ts                     # 导出

app/api/training/
├── scenarios/route.ts          # 场景列表
├── scenarios/[id]/route.ts     # 场景详情
├── jobs/
│   ├── route.ts                 # 创建任务
│   └── [jobId]/route.ts         # 任务状态
├── chat-stream/route.ts        # 流式对话
└── evaluation/route.ts          # 评估提交
```

### 核心接口
```typescript
interface ScenarioService {
  create(data: CreateScenarioRequest): Promise<Scenario>;
  update(id: string, data: UpdateScenarioRequest): Promise<Scenario>;
  delete(id: string): Promise<void>;
  getById(id: string): Promise<Scenario>;
}

interface CharacterService {
  create(scenarioId: string, data: CreateCharacterRequest): Promise<Character>;
  update(id: string, data: UpdateCharacterRequest): Promise<Character>;
  delete(id: string): Promise<void>;
  list(scenarioId: string): Promise<Character[]>;
}

interface TaskService {
  create(scenarioId: string, data: CreateTaskRequest): Promise<Task>;
  update(id: string, data: UpdateTaskRequest): Promise<Task>;
  complete(taskId: string): Promise<void>;
}

interface DialogueService {
  chat(scenarioId: string, message: string): Promise<DialogueResponse>;
  getHistory(scenarioId: string): Promise<DialogueMessage[]>;
}

interface EvaluationService {
  evaluate(taskId: string, studentAnswer: string, context: EvaluationContext): Promise<EvaluationResult>;
}
```

### 数据表
- `training_scenarios` - 实训场景表
- `training_characters` - 角色表
- `training_tasks` - 任务表
- `training_dialogues` - 对话表
- `training_evaluations` - 评估表

### AI 依赖
- LLM API（场景生成、角色生成、对话生成、评估）
- 图片生成服务（角色头像、场景背景）

---

## 班级管理系统

### 职责
- 班级创建与管理
- 教师管理
- 学生管理
- 公告发布
- 内容管理
- 数据分析

### 目录结构
```
lib/classroom/
├── types.ts                     # 类型定义
├── class-service.ts            # 班级服务
├── teacher-service.ts          # 教师服务
├── student-service.ts          # 学生服务
├── announcement-service.ts     # 公告服务
├── content-service.ts          # 内容服务
├── analytics-service.ts        # 分析服务
└── index.ts                     # 导出

app/api/teacher/classes/
├── route.ts                     # 班级列表
├── [id]/
│   ├── route.ts                 # 班级详情
│   ├── teachers/route.ts        # 教师管理
│   ├── students/route.ts        # 学生管理
│   ├── announcements/route.ts   # 公告管理
│   ├── contents/route.ts        # 内容管理
│   └── analytics/route.ts       # 数据分析
└── join/route.ts                # 加入班级
```

### 核心接口
```typescript
interface ClassService {
  create(data: CreateClassRequest): Promise<Class>;
  update(id: string, data: UpdateClassRequest): Promise<Class>;
  delete(id: string): Promise<void>;
  getById(id: string): Promise<Class>;
  list(filters: ClassFilters): Promise<Class[]>;
}

interface TeacherService {
  add(classId: string, teacherId: string, role: TeacherRole): Promise<void>;
  remove(classId: string, teacherId: string): Promise<void>;
  list(classId: string): Promise<ClassTeacher[]>;
}

interface StudentService {
  add(classId: string, studentId: string): Promise<void>;
  remove(classId: string, studentId: string): Promise<void>;
  list(classId: string): Promise<ClassStudent[]>;
}

interface AnnouncementService {
  create(classId: string, data: CreateAnnouncementRequest): Promise<Announcement>;
  update(id: string, data: UpdateAnnouncementRequest): Promise<Announcement>;
  delete(id: string): Promise<void>;
  list(classId: string): Promise<Announcement[]>;
  markAsRead(announcementId: string, userId: string): Promise<void>;
}

interface ContentService {
  publish(classId: string, contentType: string, contentId: string): Promise<void>;
  unpublish(classId: string, contentId: string): Promise<void>;
  list(classId: string): Promise<ClassContent[]>;
}

interface AnalyticsService {
  getClassOverview(classId: string): Promise<ClassOverview>;
  getStudentProgress(classId: string, studentId: string): Promise<StudentProgress>;
}
```

### 数据表
- `teaching_classes` - 班级表
- `class_teachers` - 班级教师关联表
- `class_students` - 班级学生关联表
- `class_announcements` - 班级公告表
- `announcement_read_records` - 公告阅读记录表
- `class_contents` - 班级内容关联表
- `student_learning_records` - 学生学习记录表

---

## 线下授课系统

### 职责
- 授课会话管理
- 签到管理
- 投票互动
- 问卷调查
- 习题作答
- 活跃度统计

### 目录结构
```
lib/session/
├── types.ts                     # 类型定义
├── session-service.ts          # 会话服务
├── attendance-service.ts       # 签到服务
├── interaction-service.ts      # 互动服务
└── index.ts                     # 导出

app/api/teacher/sessions/
├── route.ts                     # 授课历史
├── [id]/
│   ├── route.ts                 # 会话详情
│   ├── start/route.ts           # 开始授课
│   ├── end/route.ts             # 结束授课
│   ├── attendance/route.ts      # 签到管理
│   ├── polls/route.ts           # 投票管理
│   ├── quizzes/route.ts         # 习题管理
│   └── analytics/route.ts       # 活跃度统计
```

### 核心接口
```typescript
interface SessionService {
  create(data: CreateSessionRequest): Promise<Session>;
  update(id: string, data: UpdateSessionRequest): Promise<Session>;
  getById(id: string): Promise<Session>;
  list(filters: SessionFilters): Promise<Session[]>;
}

interface AttendanceService {
  checkIn(sessionId: string, studentId: string, method: CheckInMethod): Promise<void>;
  getStats(sessionId: string): Promise<AttendanceStats>;
}

interface InteractionService {
  createPoll(sessionId: string, data: CreatePollRequest): Promise<Poll>;
  vote(pollId: string, studentId: string, option: string): Promise<void>;
  getResults(pollId: string): Promise<PollResults>;
  createQuiz(sessionId: string, data: CreateQuizRequest): Promise<Quiz>;
  submitAnswer(quizId: string, studentId: string, answers: Answers): Promise<void>;
}
```

### 数据表
- `teaching_sessions` - 授课会话表

---

## 开放麦系统

### 职责
- 开放麦会话管理
- 多角色讨论
- 对话生成
- 纪要生成
- 可视化报告

### 目录结构
```
lib/openmic/
├── types.ts                     # 类型定义
├── session-service.ts          # 会话服务
├── participant-service.ts      # 参与者服务
├── dialogue-service.ts         # 对话服务
├── summary-service.ts          # 纪要服务
├── report-service.ts           # 报告服务
└── index.ts                     # 导出

app/api/open-mic/
├── sessions/
│   ├── route.ts                 # 会话列表
│   └── [id]/
│       ├── route.ts             # 会话详情
│       ├── generate-dialogues/route.ts  # 生成对话
│       ├── generate-summary/route.ts    # 生成纪要
│       └── generate-report/route.ts     # 生成报告
├── participants/
│   └── [id]/route.ts           # 参与者管理
└── dialogues/
    └── [id]/route.ts           # 对话管理
```

### 核心接口
```typescript
interface OpenMicSessionService {
  create(data: CreateSessionRequest): Promise<OpenMicSession>;
  update(id: string, data: UpdateSessionRequest): Promise<OpenMicSession>;
  delete(id: string): Promise<void>;
  getById(id: string): Promise<OpenMicSession>;
}

interface ParticipantService {
  add(sessionId: string, data: CreateParticipantRequest): Promise<Participant>;
  remove(participantId: string): Promise<void>;
  list(sessionId: string): Promise<Participant[]>;
}

interface DialogueService {
  generate(sessionId: string): Promise<void>;
  getById(dialogueId: string): Promise<Dialogue>;
  list(sessionId: string): Promise<Dialogue[]>;
}

interface SummaryService {
  generate(sessionId: string): Promise<void>;
  getById(sessionId: string): Promise<Summary>;
}

interface ReportService {
  generate(sessionId: string, chartType: string): Promise<void>;
  getById(reportId: string): Promise<Report>;
}
```

### 数据表
- `open_mic_sessions` - 开放麦会话表
- `open_mic_participants` - 参与者表
- `open_mic_dialogues` - 对话表
- `open_mic_summaries` - 纪要表
- `open_mic_reports` - 报告表

### AI 依赖
- LLM API（对话生成、纪要生成、报告生成）

---

## 依赖关系

```
实训广场系统
    ↓
    └──→ 实训场景系统（管理场景发布）

实训场景系统
    ↓
    ├──→ AI 服务（LLM、图片生成）
    ├──→ 知识图谱系统（任务生成）
    ├──→ 对话管理系统（NPC 对话）
    └──→ 评估服务（任务评估）

班级管理系统
    ↓
    ├──→ 教材系统（发布教材）
    ├──→ 作业系统（发布作业）
    └──→ 授课系统（授课会话）

线下授课系统
    ↓
    └──→ 班级管理系统（关联班级）

开放麦系统
    ↓
    └──→ AI 服务（对话、纪要、报告生成）
```

## 核心服务实现

### 场景服务
```typescript
// lib/training/scenario-service.ts
export class ScenarioService {
  async create(data: CreateScenarioRequest): Promise<Scenario> {
    // 1. 验证权限
    // 2. 创建场景
    // 3. 返回结果
  }

  async generateJob(data: GenerateScenarioRequest): Promise<Job> {
    // 1. 创建任务
    // 2. 加入队列
    // 3. 返回任务 ID
  }
}
```

### 对话服务
```typescript
// lib/training/dialogue-service.ts
export class DialogueService {
  async chat(scenarioId: string, message: string): Promise<DialogueResponse> {
    // 1. 获取场景信息
    // 2. 获取角色配置
    // 3. 调度角色回复
    // 4. 返回结果
  }

  async generateDialogues(sessionId: string): Promise<void> {
    // 1. 获取会话信息
    // 2. 调用 LLM 生成对话
    // 3. 保存对话
    // 4. 返回结果
  }
}
```

### 班级服务
```typescript
// lib/classroom/class-service.ts
export class ClassService {
  async create(data: CreateClassRequest): Promise<Class> {
    // 1. 验证权限
    // 2. 创建班级
    // 3. 生成加入码
    // 4. 创建者为班主任
    // 5. 返回结果
  }

  async publishContent(classId: string, contentType: string, contentId: string): Promise<void> {
    // 1. 验证权限
    // 2. 发布内容
    // 3. 通知学生
    // 4. 返回结果
  }
}
```

### 开放麦服务
```typescript
// lib/openmic/session-service.ts
export class OpenMicSessionService {
  async create(data: CreateSessionRequest): Promise<OpenMicSession> {
    // 1. 验证权限
    // 2. 创建会话
    // 3. 创建参与者
    // 4. 返回结果
  }

  async generateReport(sessionId: string, chartType: string): Promise<void> {
    // 1. 获取会话信息
    // 2. 获取纪要
    // 3. 调用 LLM 生成报告
    // 4. 解析可视化数据
    // 5. 返回结果
  }
}
```

## 事件流

### 实训场景发布事件
```
场景发布
    ↓
ScenarioService.publish()
    ↓
更新状态
    ↓
触发事件: scenario.published
    ↓
广场系统监听 → 更新广场
班级系统监听 → 可发布到班级
```

### 班级内容发布事件
```
内容发布
    ↓
ClassService.publishContent()
    ↓
关联内容
    ↓
触发事件: class.content.published
    ↓
学生系统监听 → 更新任务列表
通知系统监听 → 发送推送通知
```

### 开放麦纪要生成事件
```
纪要生成
    ↓
SummaryService.generate()
    ↓
调用 LLM 服务
    ↓
保存纪要
    ↓
触发事件: openmic.summary.generated
    ↓
报告服务监听 → 生成可视化报告
```

## 数据流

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

### 班级协作流程
```
教师创建班级
    ↓
生成加入码
    ↓
添加教师（可选）
    ↓
学生输入加入码
    ↓
验证加入码
    ↓
加入班级
    ↓
教师发布内容
    ↓
学生收到通知
```

### 开放麦生成流程
```
用户创建开放麦
    ↓
添加参与者
    ↓
生成对话（LLM）
    ↓
生成纪要（LLM）
    ↓
生成报告（LLM + 可视化）
    ↓
完成
```

## 监控指标

```typescript
// 关键指标
{
  "training": {
    "total_scenarios": 1000,
    "published_scenarios": 800,
    "avg_generation_time": "600s",
    "completion_rate": "95%"
  },
  "classroom": {
    "total_classes": 500,
    "active_classes": 450,
    "avg_students_per_class": "50",
    "total_contents": 20000"
  },
  "openmic": {
    "total_sessions": 200,
    "avg_participants": "5",
    "avg_dialogue_length": "20",
    "report_generation_rate": "90%"
  }
}
```

## 扩展点

### 1. 自定义任务类型
```typescript
interface TaskType {
  name: string;
  config: TaskConfig;
  evaluate: (context: any) => Promise<EvaluationResult>;
}

// 注册自定义任务类型
taskTypes.register(new DiscussionTask());
taskTypes.register(new CodingTask());
```

### 2. 自定义角色模板
```typescript
interface CharacterTemplate {
  name: string;
  personality: string;
  avatar: string;
  systemPrompt: string;
}

// 注册自定义角色模板
characterTemplates.register(new MentorTemplate());
characterTemplates.register(new StudentTemplate());
```

### 3. 自定义互动模式
```typescript
interface InteractionMode {
  name: string;
  setup: (sessionId: string) => Promise<void>;
  handle: (input: any) => Promise<any>;
  cleanup: (sessionId: string) => Promise<void>;
}

// 注册自定义互动模式
interactionModes.register(new PollMode());
interactionModes.register(new QuizMode());
```

## 总结

实训与协作系统（实训广场、实训场景、班级管理、线下授课、开放麦）提供了丰富的协作和学习场景。通过与 AI 服务的深度集成，实现了智能化的场景生成、角色互动和内容创作，为师生提供了沉浸式的学习体验。
