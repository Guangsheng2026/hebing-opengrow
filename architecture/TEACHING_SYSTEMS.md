# 教学系统架构

## 教材创作系统

### 职责
- 教材创建与管理
- AI 生成大纲、内容
- 章节管理
- 版本控制
- 教材发布

### 目录结构
```
lib/textbook/
├── textbook-service.ts          # 教材服务
├── chapter-service.ts           # 章节服务
├── generation-service.ts        # 生成服务
├── types.ts                     # 类型定义
└── index.ts                     # 导出

app/api/textbooks/
├── route.ts                     # 教材列表
├── [id]/
│   ├── route.ts                 # 教材详情
│   ├── publish/route.ts         # 发布教材
│   └── chapters/               # 章节管理
│       ├── route.ts             # 章节列表
│       └── [id]/route.ts       # 章节详情
├── generate-outline/route.ts   # 生成大纲
├── generate-content/route.ts    # 生成内容
├── generate-cover/route.ts      # 生成封面
└── generate-graphs/route.ts     # 生成图谱
```

### 核心接口
```typescript
interface TextbookService {
  create(data: CreateTextbookRequest): Promise<Textbook>;
  update(id: string, data: UpdateTextbookRequest): Promise<Textbook>;
  delete(id: string): Promise<void>;
  publish(id: string): Promise<Textbook>;
  list(filters: TextbookFilters): Promise<PaginatedResult<Textbook>>;
}

interface ChapterService {
  create(textbookId: string, data: CreateChapterRequest): Promise<Chapter>;
  update(id: string, data: UpdateChapterRequest): Promise<Chapter>;
  delete(id: string): Promise<void>;
  reorder(chapterIds: string[]): Promise<void>;
}

interface GenerationService {
  generateOutline(topic: string, description: string): Promise<Outline>;
  generateContent(chapterId: string, style: string): Promise<Content>;
  generateCover(textbookId: string): Promise<string>;
  generateGraphs(chapterId: string): Promise<KnowledgeGraph>;
}
```

### 数据表
- `textbooks` - 教材表
- `chapters` - 章节表
- `student_textbooks` - 学生教材关联

### AI 依赖
- LLM API（大纲生成、内容生成）
- 图片生成 API（封面生成）
- 知识图谱服务（图谱生成）

---

## 作业考试系统

### 职责
- 作业/考试创建
- 题目管理
- 学生答题
- 自动评分
- 成绩统计

### 目录结构
```
lib/modules/assignment/
├── types.ts                     # 类型定义
├── service.ts                   # 服务层
├── grading-service.ts           # 评分服务
├── question-generator.ts        # 题目生成器
└── index.ts                     # 导出

app/api/assignments/
├── route.ts                     # 作业列表
├── [id]/
│   ├── route.ts                 # 作业详情
│   ├── submissions/             # 提交管理
│   │   ├── route.ts             # 提交列表
│   │   └── [id]/route.ts       # 提交详情
│   └── grade/route.ts           # 评分
└── generate-questions/route.ts  # 生成题目
```

### 核心接口
```typescript
interface AssignmentService {
  create(data: CreateAssignmentRequest): Promise<Assignment>;
  update(id: string, data: UpdateAssignmentRequest): Promise<Assignment>;
  delete(id: string): Promise<void>;
  publish(id: string): Promise<Assignment>;
  list(filters: AssignmentFilters): Promise<PaginatedResult<Assignment>>;
}

interface SubmissionService {
  submit(assignmentId: string, studentId: string, answers: Answers): Promise<Submission>;
  grade(submissionId: string, score?: number): Promise<Submission>;
  list(assignmentId: string): Promise<Submission[]>;
}

interface GradingService {
  autoGrade(answers: Answers, correctAnswers: Answers): Promise<GradingResult>;
  generateFeedback(studentAnswer: string, correctAnswer: string): Promise<string>;
}
```

### 数据表
- `assignments` - 作业表
- `submissions` - 提交表

### AI 依赖
- LLM API（题目生成、答案解析、智能评价）
- 知识库服务（基于书架出题）

---

## 互动学习系统

### 职责
- 智能助教对话
- 笔记管理
- 错题本
- 学习进度
- 学习分析

### 目录结构
```
lib/modules/interactive-learning/
├── types.ts                     # 类型定义
├── tutor-service.ts            # 助教服务
├── note-service.ts             # 笔记服务
├── progress-service.ts         # 进度服务
├── wrong-answer-service.ts     # 错题服务
└── index.ts                     # 导出

app/api/textbooks/
├── [id]/
│   ├── chat/route.ts           # 智能助教
│   ├── notes/route.ts          # 笔记管理
│   └── wrong-answers/route.ts  # 错题本
└── learning-progress/route.ts  # 学习进度
```

### 核心接口
```typescript
interface TutorService {
  chat(textbookId: string, question: string): Promise<TutorResponse>;
  getHistory(textbookId: string): Promise<Message[]>;
  clearHistory(textbookId: string): Promise<void>;
}

interface NoteService {
  create(textbookId: string, chapterId: string, content: string): Promise<Note>;
  update(id: string, content: string): Promise<Note>;
  delete(id: string): Promise<void>;
  list(textbookId: string): Promise<Note[]>;
}

interface ProgressService {
  updateProgress(textbookId: string, chapterId: string): Promise<void>;
  getProgress(userId: string): Promise<LearningProgress>;
}

interface WrongAnswerService {
  add(questionId: string, answer: string, correctAnswer: string): Promise<WrongAnswer>;
  list(userId: string): Promise<WrongAnswer[]>;
  review(id: string): Promise<void>;
}
```

### 数据表
- `chat_messages` - 聊天记录
- `student_notes` - 学生笔记
- `student_wrong_answers` - 错题记录
- `student_learning_records` - 学习记录

### AI 依赖
- LLM API（助教对话、智能评价）
- 知识库服务（RAG 检索）

---

## 依赖关系

```
教材创作系统
    ↓
    ├──→ AI 服务（LLM、图片生成）
    ├──→ 知识图谱系统（图谱生成）
    └──→ 章节管理系统（内容管理）

章节管理系统
    ↓
    └──→ 教材创作系统（反向依赖）

作业考试系统
    ↓
    ├──→ AI 服务（题目生成、智能评价）
    ├──→ 知识库服务（基于书架出题）
    └──→ 互动学习系统（错题本）

互动学习系统
    ↓
    ├──→ AI 服务（助教对话、智能评价）
    ├──→ 知识库服务（RAG 检索）
    └──→ 作业考试系统（错题本关联）
```

## 核心服务实现

### 教材服务
```typescript
// lib/textbook/textbook-service.ts
export class TextbookService {
  async create(data: CreateTextbookRequest): Promise<Textbook> {
    // 1. 验证权限
    // 2. 创建教材
    // 3. 生成访问码
    // 4. 返回结果
  }

  async publish(id: string): Promise<Textbook> {
    // 1. 验证权限
    // 2. 检查完整性
    // 3. 更新状态
    // 4. 触发事件: textbook.published
  }

  async generateOutline(topic: string, description: string): Promise<Outline> {
    // 1. 调用 LLM 服务
    // 2. 解析结果
    // 3. 返回大纲
  }

  async generateCover(textbookId: string): Promise<string> {
    // 1. 获取教材信息
    // 2. 调用图片生成服务
    // 3. 上传到 OSS
    // 4. 更新封面 URL
  }
}
```

### 章节服务
```typescript
// lib/textbook/chapter-service.ts
export class ChapterService {
  async generateContent(chapterId: string, style: string): Promise<Content> {
    // 1. 获取章节信息
    // 2. 调用 LLM 服务流式生成
    // 3. 保存内容
    // 4. 返回结果
  }

  async generateGraphs(chapterId: string): Promise<KnowledgeGraph> {
    // 1. 获取章节内容
    // 2. 调用知识图谱服务
    // 3. 解析图谱
    // 4. 返回图谱
  }

  async reorder(chapterIds: string[]): Promise<void> {
    // 1. 验证权限
    // 2. 批量更新顺序
    // 3. 返回结果
  }
}
```

### 作业服务
```typescript
// lib/modules/assignment/service.ts
export class AssignmentService {
  async create(data: CreateAssignmentRequest): Promise<Assignment> {
    // 1. 验证权限
    // 2. 创建作业
    // 3. 生成题目（如有需要）
    // 4. 返回结果
  }

  async generateQuestions(topic: string, difficulty: string): Promise<Question[]> {
    // 1. 调用 LLM 服务
    // 2. 解析题目
    // 3. 生成答案
    // 4. 返回题目
  }
}
```

### 评分服务
```typescript
// lib/modules/assignment/grading-service.ts
export class GradingService {
  async autoGrade(answers: Answers, correctAnswers: Answers): Promise<GradingResult> {
    // 1. 比较答案
    // 2. 计算分数
    // 3. 生成反馈
    // 4. 返回结果
  }

  async generateFeedback(studentAnswer: string, correctAnswer: string): Promise<string> {
    // 1. 调用 LLM 服务
    // 2. 生成评价
    // 3. 返回反馈
  }
}
```

### 助教服务
```typescript
// lib/modules/interactive-learning/tutor-service.ts
export class TutorService {
  async chat(textbookId: string, question: string): Promise<TutorResponse> {
    // 1. 获取教材上下文
    // 2. RAG 检索相关内容
    // 3. 调用 LLM 服务
    // 4. 流式返回
  }

  async getHistory(textbookId: string): Promise<Message[]> {
    // 1. 查询聊天记录
    // 2. 返回历史
  }
}
```

## 事件流

### 教材发布事件
```
教材发布
    ↓
TextbookService.publish()
    ↓
验证完整性
    ↓
更新状态
    ↓
触发事件: textbook.published
    ↓
班级系统监听 → 通知班级
学生系统监听 → 推送通知
```

### 作业发布事件
```
作业发布
    ↓
AssignmentService.publish()
    ↓
通知学生
    ↓
触发事件: assignment.published
    ↓
学生系统监听 → 更新任务列表
通知系统监听 → 发送推送通知
```

### 提交作业事件
```
提交作业
    ↓
SubmissionService.submit()
    ↓
保存答案
    ↓
触发事件: assignment.submitted
    ↓
评分服务监听 → 自动评分
进度系统监听 → 更新进度
```

## AI 服务集成

### LLM 服务
```typescript
// lib/ai/llm-service.ts
export class LLMService {
  async generate(prompt: string, options?: GenerationOptions): Promise<string> {
    // 1. 选择模型
    // 2. 调用 API
    // 3. 返回结果
  }

  async generateStream(prompt: string, onChunk: (chunk: string) => void): Promise<void> {
    // 1. 流式调用
    // 2. 逐块返回
    // 3. 完成
  }
}
```

### 图片生成服务
```typescript
// lib/ai/image-service.ts
export class ImageService {
  async generate(prompt: string, options?: ImageOptions): Promise<ImageResult> {
    // 1. 调用图片生成 API
    // 2. 上传到 OSS
    // 3. 返回 URL
  }
}
```

### 知识图谱服务
```typescript
// lib/ai/graph-service.ts
export class GraphService {
  async generate(content: string): Promise<KnowledgeGraph> {
    // 1. 解析内容
    // 2. 提取知识点
    // 3. 构建图谱
    // 4. 返回图谱
  }
}
```

## 数据流

### 教材生成流程
```
用户输入主题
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

### 作业生成流程
```
教师创建作业
    ↓
选择知识点（可选）
    ↓
调用 LLM 生成题目
    ↓
生成答案和解析
    ↓
保存到数据库
    ↓
发布作业
    ↓
学生收到通知
```

### 助教对话流程
```
学生提问
    ↓
获取教材上下文
    ↓
RAG 检索相关内容
    ↓
构建 Prompt
    ↓
调用 LLM 服务
    ↓
流式返回答案
    ↓
保存对话记录
```

## 监控指标

```typescript
// 关键指标
{
  "textbook": {
    "total_textbooks": 5000,
    "published_textbooks": 4500,
    "avg_chapters_per_textbook": "12",
    "avg_generation_time": "300s"
  },
  "assignment": {
    "total_assignments": 20000,
    "active_assignments": 15000,
    "avg_questions_per_assignment": "10",
    "auto_grade_rate": "95%"
  },
  "tutor": {
    "total_questions": 500000,
    "avg_response_time": "2s",
    "satisfaction_rate": "92%"
  }
}
```

## 扩展点

### 1. 自定义生成器
```typescript
interface ContentGenerator {
  generate(input: any): Promise<Content>;
}

// 注册自定义生成器
contentGenerators.register(new MarkdownGenerator());
contentGenerators.register(new HTMLGenerator());
```

### 2. 自定义评分规则
```typescript
interface GradingRule {
  evaluate(answer: string, correctAnswer: string): Promise<GradingResult>;
}

// 注册自定义规则
gradingRules.register(new ExactMatchRule());
gradingRules.register(new SemanticMatchRule());
```

### 3. 自定义助教人设
```typescript
interface TutorPersona {
  name: string;
  style: string;
  systemPrompt: string;
}

// 注册自定义人设
tutorPersonas.register(new StrictTutor());
tutorPersonas.register(new FriendlyTutor());
```

## 总结

教学系统（教材、作业、互动学习）是平台的核心业务系统，提供了完整的教学管理能力。通过与 AI 服务和知识库服务的集成，实现了智能化的教学内容生成和个性化学习支持。
