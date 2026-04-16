# 沉浸式实训系统架构设计文档

> 版本: v2.0
> 日期: 2026-01-15
> 状态: 开发中（v2.0 评估逻辑已重构）

---

## 一、设计目标

将 OpenMAIC 的 PBL 教学能力与现有实训系统的沉浸式体验融合，实现：

**「评估专业能力，而非角色扮演质量」**

### 核心定位

| 模式 | 学生身份 | Agent 类型 | Question 来源 | Judge 逻辑 |
|------|---------|-----------|--------------|-----------|
| **PBL 课堂** | 学习者 | teacher/assistant | 导师提问 | 判断答案正确性 |
| **沉浸实训** | 职业角色 | client/colleague/evaluator | 客户质疑 | **评估专业能力** |

### 评估核心原则

1. **评估基于对话内容，而非角色反馈**
   - 即使角色"刁难"学生，学生仍能展现专业能力，那就是好的
   - 角色满意度与学习能力无关，不纳入评估

2. **关注学生展现了哪些知识、分析能力如何**
   - 帮助学生发现知识短板，而非追求"通过"
   - 评估是为了指导学习，不是为了给分数

3. **评估即反馈**
   - 评估结果直接面向学生
   - 提供具体可操作的学习建议

### 评估维度（v2.0）

| 维度 | 权重 | 说明 |
|------|------|------|
| 专业知识掌握 | 30% | 场景涉及的核心知识点是否掌握 |
| 问题分析能力 | 25% | 能否准确识别问题本质 |
| 解决方案质量 | 25% | 提出的方案是否有效可行 |
| 沟通表达能力 | 20% | 专业术语使用、表达清晰度 |

> ⚠️ **重要更新**：v2.0 移除了角色满意度、场景表现等与学习无关的评估维度，聚焦于学生真实的专业能力成长。

---

## 二、现有系统能力分析

### 2.1 OpenMAIC 能力

| 能力模块 | 核心文件 | 是否复用 |
|---------|---------|---------|
| Agent Profile 生成 | `app/api/generate/agent-profiles/route.ts` | ❌ 实训独立 |
| Scene 生成 | `lib/generation/scene-generator.ts` | ❌ 实训独立 |
| PBL Issueboard | `lib/pbl/mcp/issueboard-mcp.ts` | ❌ 不复用 |
| PBL 运行时 | `app/api/pbl/chat/route.ts` | ❌ 不复用 |
| 图片生成 | `OpenMAICService` | ✅ 复用 |
| TTS 生成 | `OpenMAICService` | ✅ 复用 |
| ComponentRegistry | `lib/training/component-registry.ts` | ✅ 直接复用 |
| RoundTable | `lib/types/roundtable.ts` | ✅ 扩展复用 |

### 2.2 实训系统现有能力

| 能力模块 | 核心文件 | 状态 |
|---------|---------|------|
| TrainingScenario 数据模型 | `lib/training/types.ts` | 已有 |
| AIDialogueService | `lib/training/ai-dialogue-service.ts` | 已有 |
| task-state-machine | `lib/training/task-state-machine.ts` | 已有 |
| roundtable-state-machine | `lib/training/roundtable-state-machine.ts` | 已有 |
| component-registry | `lib/training/component-registry.ts` | 已有 |
| demand-analyzer | `lib/training/demand-analyzer.ts` | 已有 |
| rgc-scenario-generator | `lib/training/rgc-scenario-generator.ts` | 已有 |
| 实训页面 | `app/student/training/[id]/page.tsx` | 已有 |

### 2.3 图片生成服务（复用）

沉浸式实训的**场景背景图**和**角色立绘**完全复用现有实训系统的图片生成服务，禁止重复造轮子。

#### 2.3.1 角色立绘生成流程

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        角色立绘生成完整流程                               │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  1. AI 生成竖版白色背景图片                                              │
│     ┌───────────────────────────────────────────────────────────────┐   │
│     │ 调用: generateCharacterPortrait()                             │   │
│     │ 文件: lib/training/training-image-service.ts                 │   │
│     │ API: /api/generate/image                                     │   │
│     │ 提示词: "商务人士，竖版 9:16，白色背景..."                     │   │
│     │ 输出: JPEG 图片                                               │   │
│     └───────────────────────────────────────────────────────────────┘   │
│                              │                                          │
│                              ▼                                          │
│  2. 抠像处理（白色背景 → 透明）                                          │
│     ┌───────────────────────────────────────────────────────────────┐   │
│     │ 调用: removeWhiteBackground()                                 │   │
│     │ 文件: lib/training/image-background-remover.ts                │   │
│     │ 脚本: scripts/remove-white-bg.py (Python Pillow)            │   │
│     │ 原理: RGB >= 240 的像素设为完全透明                            │   │
│     │       对 alpha 通道应用高斯模糊（半径2px）实现边缘柔化         │   │
│     │ 输出: PNG 透明通道图片                                         │   │
│     └───────────────────────────────────────────────────────────────┘   │
│                              │                                          │
│                              ▼                                          │
│  3. 上传到 OSS                                                              │
│     ┌───────────────────────────────────────────────────────────────┐   │
│     │ 调用: uploadImageBuffer()                                       │   │
│     │ 存储路径: training/portraits/{uuid}.png                       │   │
│     │ 输出: OSS URL                                                   │   │
│     └───────────────────────────────────────────────────────────────┘   │
│                              │                                          │
│                              ▼                                          │
│  4. 保存到数据库                                                          │
│     ┌───────────────────────────────────────────────────────────────┐   │
│     │ 字段: SceneCharacter.portrait.url                             │   │
│     │ 字段: SceneCharacter.portrait.ossKey                          │   │
│     └───────────────────────────────────────────────────────────────┘   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

#### 2.3.2 场景背景图生成流程

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        场景背景图生成流程                                 │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  1. AI 生成场景背景图                                                    │
│     ┌───────────────────────────────────────────────────────────────┐   │
│     │ 调用: generateBackgroundImage()                                │   │
│     │ 文件: lib/training/training-image-service.ts                 │   │
│     │ 提示词: 根据场景 setting.description 生成                      │   │
│     │ 输出: JPEG 图片                                               │   │
│     └───────────────────────────────────────────────────────────────┘   │
│                              │                                          │
│                              ▼                                          │
│  2. 直接上传到 OSS（背景图不需要透明化）                                  │
│     ┌───────────────────────────────────────────────────────────────┐   │
│     │ 调用: uploadImageBuffer()                                       │   │
│     │ 存储路径: training/backgrounds/{uuid}.jpg                    │   │
│     └───────────────────────────────────────────────────────────────┘   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

#### 2.3.3 核心代码复用清单

| 功能 | 复用文件 | 说明 |
|------|---------|------|
| 角色立绘生成 | `lib/training/training-image-service.ts` | `generateCharacterPortrait()` |
| 背景图生成 | `lib/training/training-image-service.ts` | `generateBackgroundImage()` |
| 批量图片生成 | `lib/training/training-image-service.ts` | `generateAllImages()` |
| 白色背景移除 | `lib/training/image-background-remover.ts` | `removeWhiteBackground()` |
| Python 抠图脚本 | `scripts/remove-white-bg.py` | Pillow 实现，边缘柔化 |
| 图片生成 API | `app/api/generate/image/route.ts` | 统一入口 |
| 图片提供商适配 | `lib/media/image-providers.ts` | OpenMAIC/Qwen/Grok 等 |

#### 2.3.4 前端渲染方式

```typescript
// app/student/immersive-training/page.tsx

// 场景背景 - 全屏背景层
<div 
  className="absolute inset-0 bg-cover bg-center"
  style={{ 
    backgroundImage: `url(${session.sceneSnapshot.setting.backgroundImage})` 
  }}
/>

// 角色立绘层 - PNG 透明通道
{session.sceneSnapshot.characters.map((char) => (
  <div key={char.id} className="absolute">
    <Image
      src={char.portrait?.url || '/images/default-portrait.png'}
      alt={char.name}
      width={200}  // 可根据角色位置调整
      height={300}
      className="object-contain"  // 保持透明通道
    />
    {/* 情绪表情叠加 */}
    <EmotionBadge emotion={char.emotionState.current} />
  </div>
))}
```

---

## 三、数据模型设计

### 3.1 核心类型定义

```typescript
// lib/immersive-training/types.ts

import type { TrainingCharacter, DialogueMessage, TrainingTask, SceneBackground, VoiceConfig } from '../training/types';

/**
 * 场景角色类型
 * 替代 PBL Agent 的课堂角色
 */
export type SceneRoleType = 
  | 'protagonist'    // 学生扮演的职业角色（销售员、医生）
  | 'client'         // 客户/患者（质疑方，推动剧情）
  | 'colleague'      // 同事/队友（协作或竞争）
  | 'evaluator'      // 评委/主管（评判方）
  | 'passerby';      // 路人/背景角色

/**
 * 场景角色（基于 TrainingCharacter）
 */
export interface SceneCharacter extends TrainingCharacter {
  /** 场景角色类型 */
  sceneRoleType: SceneRoleType;
  
  /** 是否由学生扮演 */
  isPlayedByStudent: boolean;
  
  /** 核心诉求 */
  demand: {
    description: string;
    weight: number;
    isSatisfied: boolean;
  };
  
  /** 底线 */
  bottomLine?: {
    description: string;
    canNegotiate: boolean;
  };
  
  /** 满意度追踪 (0-100) */
  satisfaction: number;
  
  /** 情绪状态 */
  emotionState: {
    current: 'neutral' | 'happy' | 'satisfied' | 'dissatisfied' | 'angry' | 'anxious' | 'curious';
    history: Array<{ emotion: string; trigger: string; timestamp: number }>;
  };
  
  /** 对学生的印象 */
  impression: {
    summary: string;
    score: number;
  };
}

/**
 * 场景挑战
 * 替代 PBL Issue，不是"任务"而是"剧情事件"
 */
export interface SceneChallenge {
  id: string;
  title: string;
  description: string;
  
  /** 发起挑战的角色 */
  challengerId: string;
  
  /** 挑战目标 */
  goal: {
    description: string;
    conditions: string[];
  };
  
  /** 挑战约束 */
  constraints: string[];
  
  /** 成功标准 */
  successCriteria: Array<{
    description: string;
    weight: number;
    checkMethod: 'satisfaction' | 'dialogue' | 'prop_use' | 'time';
  }>;
  
  /** 状态 */
  status: 'locked' | 'active' | 'resolved' | 'failed';
  
  /** 进度 */
  progress: {
    current: number;
    checkpoints: string[];
  };
  
  /** 相关道具 */
  relatedProps: string[];
}

/**
 * 沉浸式场景
 */
export interface ImmersiveScene {
  id: string;
  title: string;
  description: string;
  
  /** 场景设置 */
  setting: {
    background: string;
    time: string;
    atmosphere: 'tense' | 'relaxed' | 'neutral';
    dressCode?: string;
  };
  
  /** 场景角色 */
  characters: SceneCharacter[];
  
  /** 场景挑战 */
  challenges: SceneChallenge[];
  
  /** 当前挑战 */
  currentChallengeId: string | null;
  
  /** 对话历史 */
  dialogues: DialogueMessage[];
  
  /** 世界状态 */
  worldState: Record<string, {
    fact: string;
    source: string;
    reliability: number;
  }>;
  
  /** 道具 */
  props: Array<{
    id: string;
    componentType: string;
    params: Record<string, unknown>;
    ownerId?: string;
    isActive: boolean;
  }>;
  
  /** 元数据 */
  meta: {
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    estimatedDuration: number;
    mode: 'single' | 'roundtable';
    /** 关联的教材/课程 ID（如果有） */
    textbookId?: string;
    /** 关联的班级 ID（如果有） */
    classId?: string;
  };
  
  /** 创建信息 */
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

/**
 * 场景判定结果
 */
export interface SceneJudgmentResult {
  satisfactionDelta: Array<{
    characterId: string;
    delta: number;
    reasons: string[];
  }>;
  
  emotionChanges: Array<{
    characterId: string;
    from: string;
    to: string;
    trigger: string;
  }>;
  
  progressUpdate: {
    challengeId: string;
    newProgress: number;
    achievedCheckpoints: string[];
  } | null;
  
  challengeStatus: 'active' | 'resolved' | 'failed';
  
  characterResponse?: {
    characterId: string;
    content: string;
    emotion: string;
  };
  
  hints: string[];
}

/**
 * 实训会话（学生参与记录）
 */
export interface TrainingSession {
  id: string;
  
  /** 关联场景 */
  sceneId: string;
  sceneSnapshot: ImmersiveScene;  // 快照，保存创建时的状态
  
  /** 学生信息 */
  studentId: string;
  studentName: string;
  
  /** 会话状态 */
  status: 'not_started' | 'in_progress' | 'paused' | 'completed' | 'abandoned';
  
  /** 当前进度 */
  currentChallengeId: string | null;
  completedChallengeIds: string[];
  
  /** 对话历史 */
  dialogues: DialogueMessage[];
  
  /** 角色状态快照 */
  characterStates: Array<{
    characterId: string;
    satisfaction: number;
    emotion: string;
  }>;
  
  /** 评估报告 */
  evaluationReport?: EvaluationReport;
  
  /** 时间记录 */
  startedAt: string;
  pausedAt?: string;
  completedAt?: string;
  totalDuration?: number;  // 分钟
  
  /** 学习记录（关联班级学习进度） */
  classId?: string;
  learningRecordId?: string;
}

/**
 * 评估报告 (v2.0 - 专业能力评估)
 */
export interface EvaluationReport {
  /** 总体评分 */
  overallScore: number;
  
  /** 等级 */
  grade: 'A' | 'B' | 'C' | 'D';  // A: 85+, B: 70-84, C: 60-69, D: <60
  
  /** 通过状态 */
  passed: boolean;
  
  /** 各维度评分 (v2.0) */
  dimensionScores: {
    knowledgeMastery: { score: number; weight: number; description: string };      // 专业知识掌握 (30%)
    problemAnalysis: { score: number; weight: number; description: string };         // 问题分析能力 (25%)
    solutionQuality: { score: number; weight: number; description: string };        // 解决方案质量 (25%)
    communication: { score: number; weight: number; description: string };          // 沟通表达能力 (20%)
  };
  
  /** 知识点分析 (v2.0) */
  knowledgeAnalysis: {
    mastered: Array<{ name: string; evidence: string[] }>;     // 已掌握的知识点
    weakPoints: Array<{ name: string; evidence: string[]; improvement: string }>;  // 薄弱知识点
    missedPoints: Array<{ name: string; reason: string }>;     // 未涉及的知识点
  };
  
  /** 学习指导 (v2.0) */
  learningGuidance: {
    strengths: string[];                   // 优势
    weaknesses: string[];                 // 劣势
    suggestions: Array<{                  // 学习建议
      topic: string;
      priority: 'high' | 'medium' | 'low';
      reason: string;
      resources: string[];                // 推荐学习资源关键词
    }>;
    followUpTopics: string[];             // 后续学习主题
  };
  
  /** 挑战完成情况 */
  challengeResults: Array<{
    challengeId: string;
    title: string;
    status: 'resolved' | 'failed';
    score: number;
    feedback: string;
  }>;
  
  /** 优点 */
  strengths: string[];
  
  /** 改进建议 */
  improvements: string[];
  
  /** 生成时间 */
  generatedAt: string;
}
```

### 3.2 数据库表设计

```sql
-- 沉浸式场景表
CREATE TABLE immersive_scenes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  
  -- 场景设置
  setting JSONB NOT NULL DEFAULT '{}',
  
  -- 场景角色 JSON
  characters JSONB NOT NULL DEFAULT '[]',
  
  -- 场景挑战 JSON
  challenges JSONB NOT NULL DEFAULT '[]',
  
  -- 道具 JSON
  props JSONB NOT NULL DEFAULT '[]',
  
  -- 元数据
  meta JSONB NOT NULL DEFAULT '{}',
  
  -- 所属租户
  tenant_id UUID REFERENCES tenants(id),
  
  -- 创建者
  created_by UUID REFERENCES user_accounts(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  
  -- 状态
  status VARCHAR(50) DEFAULT 'draft',  -- draft, published, archived
  published_at TIMESTAMP,
  
  -- 关联
  textbook_id UUID REFERENCES textbooks(id),
  class_id UUID REFERENCES teaching_classes(id)
);

-- 索引
CREATE INDEX idx_immersive_scenes_tenant ON immersive_scenes(tenant_id);
CREATE INDEX idx_immersive_scenes_status ON immersive_scenes(status);
CREATE INDEX idx_immersive_scenes_created_by ON immersive_scenes(created_by);

-- 实训会话表
CREATE TABLE training_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- 关联场景
  scene_id UUID REFERENCES immersive_scenes(id) NOT NULL,
  scene_snapshot JSONB NOT NULL,  -- 快照
  
  -- 学生信息
  student_id UUID REFERENCES user_accounts(id) NOT NULL,
  student_name VARCHAR(255) NOT NULL,
  
  -- 状态
  status VARCHAR(50) DEFAULT 'not_started',
  
  -- 进度
  current_challenge_id VARCHAR(255),
  completed_challenge_ids TEXT[] DEFAULT '{}',
  
  -- 对话历史
  dialogues JSONB DEFAULT '[]',
  
  -- 角色状态
  character_states JSONB DEFAULT '[]',
  
  -- 评估报告
  evaluation_report JSONB,
  
  -- 时间
  started_at TIMESTAMP,
  paused_at TIMESTAMP,
  completed_at TIMESTAMP,
  total_duration INTEGER,  -- 分钟
  
  -- 班级关联
  class_id UUID REFERENCES teaching_classes(id),
  learning_record_id UUID REFERENCES student_learning_records(id),
  
  -- 创建时间
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 索引
CREATE INDEX idx_training_sessions_student ON training_sessions(student_id);
CREATE INDEX idx_training_sessions_scene ON training_sessions(scene_id);
CREATE INDEX idx_training_sessions_status ON training_sessions(status);
CREATE INDEX idx_training_sessions_class ON training_sessions(class_id);
```

---

## 四、API 设计

### 4.1 场景管理 API

```
POST   /api/immersive-training/scenes        # 创建场景
GET    /api/immersive-training/scenes         # 列表（分页、筛选）
GET    /api/immersive-training/scenes/[id]    # 详情
PUT    /api/immersive-training/scenes/[id]    # 更新
DELETE /api/immersive-training/scenes/[id]   # 删除
POST   /api/immersive-training/scenes/[id]/publish   # 发布
POST   /api/immersive-training/scenes/[id]/duplicate  # 复制
```

### 4.2 场景生成 API

```
POST   /api/immersive-training/generate        # 从需求生成场景
POST   /api/immersive-training/generate/stream # 流式生成
```

**请求示例**:
```json
{
  "userDemand": "模拟一个销售员向客户推销产品的场景",
  "language": "zh-CN",
  "difficulty": "intermediate",
  "mode": "single"
}
```

### 4.3 对话轮次 API

```
POST   /api/immersive-training/sessions/[sessionId]/turn  # 对话轮次
GET    /api/immersive-training/sessions/[sessionId]/state # 获取状态
POST   /api/immersive-training/sessions/[sessionId]/pause # 暂停
POST   /api/immersive-training/sessions/[sessionId]/resume # 继续
```

### 4.4 评估报告 API

```
GET    /api/immersive-training/reports/[sessionId]  # 获取报告
POST   /api/immersive-training/reports/[sessionId]/regenerate  # 重新生成
```

---

## 五、功能流程

### 5.1 教师创建实训流程

```
┌─────────────────────────────────────────────────────────────────┐
│                        教师端流程                                  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1. 选择创建方式                                                 │
│     ┌──────────────┬──────────────┬──────────────┐             │
│     │ 从模板创建    │ AI 生成场景  │ 手动创建     │             │
│     └──────────────┴──────────────┴──────────────┘             │
│                                                                 │
│  2a. AI 生成场景                                                 │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ 输入需求                                               │  │
│      │ "模拟一个销售员向客户推销产品的场景"                    │  │
│      └─────────────────────────────────────────────────────┘  │
│                          │                                      │
│                          ▼                                      │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ 调用 generateImmersiveScene()                         │  │
│      │ 1. demand-analyzer 解析需求                          │  │
│      │ 2. RGC 分析确定立场关系                               │  │
│      │ 3. 生成场景角色（学生角色 + 场景角色）                 │  │
│      │ 4. 生成场景挑战                                       │  │
│      │ 5. 生成场景设置和道具                                 │  │
│      └─────────────────────────────────────────────────────┘  │
│                          │                                      │
│                          ▼                                      │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ 预览与编辑                                           │  │
│      │ - 调整角色设定                                       │  │
│      │ - 调整挑战内容                                       │  │
│      │ - 添加/删除道具                                     │  │
│      │ - 设置难度和时长                                    │  │
│      └─────────────────────────────────────────────────────┘  │
│                          │                                      │
│                          ▼                                      │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ 保存 → 发布                                           │  │
│      │ - 保存到 immersive_scenes 表                         │  │
│      │ - 生成访问码/链接                                   │  │
│      └─────────────────────────────────────────────────────┘  │
│                                                                 │
│  2b. 关联班级（可选）                                           │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ 选择班级 → 发布到班级                                │  │
│      │ 学生可在班级内访问实训                               │  │
│      └─────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 学生访问流程

```
┌─────────────────────────────────────────────────────────────────┐
│                        学生端流程                                  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  访问方式                                                       │
│  ┌──────────────┬──────────────┬──────────────┐                 │
│  │ 输入访问码   │ 班级内访问   │ 书架访问     │                 │
│  └──────────────┴──────────────┴──────────────┘                 │
│                                                                 │
│  ┌─────────────────────────────────────────────────────┐        │
│  │ 输入访问码: _________ [进入]                        │        │
│  └─────────────────────────────────────────────────────┘        │
│                          │                                      │
│                          ▼                                      │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ 创建会话 TrainingSession                             │  │
│      │ - 快照当前场景                                     │  │
│      │ - 初始化角色状态                                   │  │
│      │ - 记录学生信息                                     │  │
│      └─────────────────────────────────────────────────────┘  │
│                          │                                      │
│                          ▼                                      │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ 场景介绍                                             │  │
│      │ - 显示场景背景                                       │  │
│      │ - 介绍角色                                          │  │
│      │ - 说明当前挑战                                      │  │
│      │ [开始实训]                                          │  │
│      └─────────────────────────────────────────────────────┘  │
│                          │                                      │
│                          ▼                                      │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ 沉浸式对话                                           │  │
│      │                                                      │  │
│      │  ┌─────────────────────────────────────────────┐   │  │
│      │  │ [客户张总]                                    │   │  │
│      │  │ "这个价格我还是觉得有点高啊..."                │   │  │
│      │  └─────────────────────────────────────────────┘   │  │
│      │                                                      │  │
│      │  ┌─────────────────────────────────────────────┐   │  │
│      │  │ [我(销售员)]  ________________________________ │   │  │
│      │  │                          [发送]               │   │  │
│      │  └─────────────────────────────────────────────┘   │  │
│      │                                                      │  │
│      │  ┌──────────────┐  ┌──────────────┐                │  │
│      │  │ 挑战进度 60% │  │ 客户满意度   │                │  │
│      │  │ ████████░░░░ │  │ ██████░░░░  │                │  │
│      │  └──────────────┘  └──────────────┘                │  │
│      │                                                      │  │
│      └─────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 5.3 评估报告生成流程（v2.0）

```
┌─────────────────────────────────────────────────────────────────┐
│                        评估报告生成 (v2.0)                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  核心原则：评估专业能力，而非角色扮演质量                            │
│                                                                 │
│  触发条件                                                       │
│  ┌──────────────────────────────────────────────────────┐      │
│  │ 1. 学生主动结束实训                                    │      │
│  │ 2. 所有挑战完成                                        │      │
│  │ 3. 超时（设定时长耗尽）                               │      │
│  │ 4. 学生主动请求评审                                    │      │
│  └──────────────────────────────────────────────────────┘      │
│                          │                                      │
│                          ▼                                      │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ 收集评估数据                                         │  │
│      │ - 所有对话历史 (dialogues)                           │  │
│      │ - 挑战完成情况 (challengeResults)                    │  │
│      │ - 场景预设的关键知识点 (keyKnowledgePoints)          │  │
│      └─────────────────────────────────────────────────────┘  │
│                          │                                      │
│                          ▼                                      │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ 调用专业评估服务 (ChallengeJudge)                     │  │
│      │                                                      │  │
│      │ 评估维度 (v2.0):                                    │  │
│      │ - 专业知识掌握 (30%)                                │  │
│      │ - 问题分析能力 (25%)                                │  │
│      │ - 解决方案质量 (25%)                                │  │
│      │ - 沟通表达能力 (20%)                                │  │
│      │                                                      │  │
│      │ ⚠️ 不评估：                                         │  │
│      │ - 角色满意度（与学习能力无关）                        │  │
│      │ - 场景表现分（追求完美答案）                         │  │
│      │ - 互动轮次（多不等于学会了）                         │  │
│      └─────────────────────────────────────────────────────┘  │
│                          │                                      │
│                          ▼                                      │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ AI 分析对话内容 (analyzeDialogue)                    │  │
│      │                                                      │  │
│      │ 分析内容:                                            │  │
│      │ - 识别已掌握的知识点 (mastered)                      │  │
│      │ - 识别有欠缺的知识点 (weak)                          │  │
│      │ - 识别未涉及的知识点 (missed)                       │  │
│      │ - 评估能力优势 (strengths)                           │  │
│      │ - 评估需要改进的方面 (improvements)                  │  │
│      │ - 生成学习建议 (suggestions)                        │  │
│      └─────────────────────────────────────────────────────┘  │
│                          │                                      │
│                          ▼                                      │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ 生成评估报告 (EvaluationReport)                      │  │
│      │ - overallScore                                      │  │
│      │ - grade: A/B/C/D                                    │  │
│      │ - dimensionScores                                   │  │
│      │ - knowledgeAnalysis                                │  │
│      │ - learningGuidance                                  │  │
│      │ - challengeResults                                 │  │
│      │                                                      │  │
│      │ 保存到 training_sessions.evaluation_report           │  │
│      └─────────────────────────────────────────────────────┘  │
│                          │                                      │
│                          ▼                                      │
│      ┌─────────────────────────────────────────────────────┐  │
│      │ 报告展示（面向学生）                                  │  │
│      │ - 雷达图（各维度得分）                              │  │
│      │ - 知识掌握情况（已懂/需加强/未涉及）                 │  │
│      │ - 优势与改进建议                                    │  │
│      │ - 后续学习主题推荐                                  │  │
│      └─────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 六、现有代码库分析

### 6.1 已有能力清单

| 模块 | 文件 | 说明 |
|------|------|------|
| 教师端列表 | `app/teacher/training/page.tsx` | 已有，实训场景管理 |
| 学生端列表 | `app/student/training/page.tsx` | 已有，场景列表 |
| 场景创建 | `app/teacher/training/create/page.tsx` | 已有 |
| AI 创建 | `app/teacher/training/create-ai/page.tsx` | 已有，AI 生成 |
| 实训学习 | `app/student/training/[id]/page.tsx` | 已有，MVP 版本 |
| 创建 API | `app/api/training/create-scenario/route.ts` | 已有，流式生成 |
| 对话 API | `app/api/training/chat/route.ts` | **MVP 模拟**，需改造 |
| 评估 API | `app/api/training/evaluation/route.ts` | 已有 |
| 列表 API | `app/api/training/list/route.ts` | 已有 |
| 广场 API | `app/api/training/square/route.ts` | 已有 |

### 6.2 缺失环节详细检查

#### 缺失 1：沉浸式对话运行时（核心）

**现状**：`app/api/training/chat/route.ts` 返回 MVP 模拟响应

**问题**：
- ❌ 没有真正的 AI 对话生成
- ❌ 没有场景判定器
- ❌ 没有角色满意度追踪
- ❌ 没有挑战状态管理

**解决方案**：需要实现 `lib/immersive-training/immersive-runtime.ts`

```typescript
// lib/immersive-training/immersive-runtime.ts

/**
 * 沉浸式对话运行时
 * 
 * 替代现有 chat API，实现真正的沉浸式对话
 */
export class ImmersiveRuntime {
  
  /**
   * 处理学生发言
   * 
   * 1. 追加学生消息到对话历史
   * 2. 决定下一个说话的角色
   * 3. 生成角色回复（AI）
   * 4. 执行场景判定（满意度、情绪、进度）
   * 5. 更新状态
   * 6. 流式返回
   */
  async processTurn(params: {
    sessionId: string;
    message: string;
    targetCharacterId?: string;
    propUsage?: PropUsage[];
  }): Promise<AsyncGenerator<RuntimeEvent>> {
    // 实现...
  }
}

export type RuntimeEvent = 
  | { type: 'student_message'; data: DialogueMessage }
  | { type: 'character_typing'; characterId: string }
  | { type: 'character_message'; data: DialogueMessage }
  | { type: 'satisfaction_update'; data: SatisfactionUpdate }
  | { type: 'emotion_update'; data: EmotionUpdate }
  | { type: 'challenge_progress'; data: ChallengeProgress }
  | { type: 'hint'; message: string }
  | { type: 'challenge_complete'; challengeId: string }
  | { type: 'session_complete' };
```

#### 缺失 2：会话状态管理

**现状**：没有会话持久化，学生退出后无法恢复

**问题**：
- ❌ 刷新页面会丢失进度
- ❌ 无法中途暂停
- ❌ 无法查看历史对话

**解决方案**：实现会话持久化 API

```typescript
// app/api/immersive-training/sessions/route.ts

/**
 * 创建会话
 * POST /api/immersive-training/sessions
 */
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { sceneId, studentId, studentName } = body;
  
  // 1. 获取场景
  const scene = await getScene(sceneId);
  
  // 2. 创建会话快照
  const session: TrainingSession = {
    id: generateUUID(),
    sceneId,
    sceneSnapshot: deepClone(scene),  // 快照
    studentId,
    studentName,
    status: 'not_started',
    dialogues: [],
    characterStates: scene.characters.map(c => ({
      characterId: c.id,
      satisfaction: 50,
      emotion: 'neutral',
    })),
    createdAt: new Date().toISOString(),
  };
  
  // 3. 保存到数据库
  await db.training_sessions.create(session);
  
  return Response.json({ success: true, data: session });
}

/**
 * 获取会话
 * GET /api/immersive-training/sessions/[id]
 */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await db.training_sessions.findUnique({
    where: { id: params.id }
  });
  
  if (!session) {
    return Response.json({ error: '会话不存在' }, { status: 404 });
  }
  
  return Response.json({ success: true, data: session });
}

/**
 * 更新会话
 * PUT /api/immersive-training/sessions/[id]
 */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json();
  
  // 更新对话历史、角色状态等
  const session = await db.training_sessions.update({
    where: { id: params.id },
    data: body,
  });
  
  return Response.json({ success: true, data: session });
}
```

#### 缺失 3：访问码机制

**现状**：没有访问码生成和验证

**问题**：
- ❌ 教师无法生成访问码
- ❌ 学生无法通过访问码进入
- ❌ 无法控制访问权限

**解决方案**：实现访问码 API

```typescript
// app/api/immersive-training/access/route.ts

/**
 * 生成访问码
 * POST /api/immersive-training/access/generate
 */
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { sceneId, expiresIn, maxUses } = body;
  
  // 1. 生成 6 位访问码
  const accessCode = generateAccessCode(6);
  
  // 2. 保存到数据库
  await db.training_access_codes.create({
    sceneId,
    accessCode,
    createdBy: getCurrentUserId(req),
    expiresAt: expiresIn ? addDays(new Date(), expiresIn) : null,
    maxUses: maxUses || null,
  });
  
  return Response.json({
    success: true,
    data: {
      accessCode,
      shareUrl: `/student/training/access?code=${accessCode}`,
    }
  });
}

/**
 * 验证访问码
 * POST /api/immersive-training/access/verify
 */
export async function verifyAccessCode(code: string) {
  const record = await db.training_access_codes.findUnique({
    where: { accessCode: code }
  });
  
  if (!record) {
    return { valid: false, error: '访问码不存在' };
  }
  
  if (record.expiresAt && new Date() > record.expiresAt) {
    return { valid: false, error: '访问码已过期' };
  }
  
  if (record.maxUses && record.usedCount >= record.maxUses) {
    return { valid: false, error: '访问码已用尽' };
  }
  
  return { valid: true, sceneId: record.sceneId };
}
```

#### 缺失 4：班级关联

**现状**：没有班级和实训的关联

**问题**：
- ❌ 无法将实训发布到班级
- ❌ 无法追踪班级学习进度
- ❌ 无法批量管理学生访问

**解决方案**：实现班级关联 API

```typescript
// app/api/immersive-training/class/route.ts

/**
 * 发布到班级
 * POST /api/immersive-training/class/publish
 */
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { sceneId, classId, options } = body;
  
  // 1. 验证班级权限
  const class_ = await getClass(classId);
  if (!canManageClass(getCurrentUserId(req), classId)) {
    return Response.json({ error: '无权操作' }, { status: 403 });
  }
  
  // 2. 创建班级-实训关联
  await db.training_class_relations.create({
    sceneId,
    classId,
    assignedBy: getCurrentUserId(req),
    deadline: options?.deadline,
    allowRetake: options?.allowRetake ?? true,
    visibleToStudents: options?.visibleToStudents ?? true,
  });
  
  // 3. 创建班级学习记录（为每个学生预创建）
  const students = await getClassStudents(classId);
  await Promise.all(students.map(student => {
    return db.student_learning_records.create({
      studentId: student.id,
      classId,
      trainingSceneId: sceneId,
      status: 'not_started',
    });
  }));
  
  return Response.json({ success: true });
}

/**
 * 获取班级实训列表
 * GET /api/immersive-training/class/[classId]/trainings
 */
export async function GET(req: NextRequest, { params }: { params: { classId: string } }) {
  const relations = await db.training_class_relations.findMany({
    where: { classId: params.classId },
    include: { scene: true },
  });
  
  return Response.json({ success: true, data: relations });
}
```

#### 缺失 5：评估报告生成

**现状**：✅ **已重构为专业能力评估服务 (v2.0)**

**实现状态**：
- ✅ ChallengeJudge 已重构，评估专业知识、分析能力、方案质量、沟通表达
- ✅ EvaluationService 已重构，生成面向学生的学习报告
- ✅ 移除了角色满意度、场景表现等无关指标
- ⚠️ immersive-runtime 仍为简化版，需要集成真实 AI

**当前核心文件**：
```
lib/immersive-training/
├── challenge-judge.ts              # 挑战评判器（已重构 v2.0）
├── evaluation-service.ts           # 评估服务（已重构 v2.0）
├── scene-judge.ts                 # 场景评判器（集成 Q+J）
├── challenge-question-generator.ts # 问题生成器
└── immersive-runtime.ts           # ⚠️ 简化版，需替换
```

**v2.0 评估服务示例**：

```typescript
// lib/immersive-training/challenge-judge.ts

export class ChallengeJudge {
  
  /**
   * 评判学生表现
   * 
   * 核心：从对话中分析学生的知识掌握和能力表现
   */
  async judge(context: JudgmentContext): Promise<JudgmentResult> {
    const { challenge, dialogues, keyKnowledgePoints = [] } = context;
    
    // 提取学生对话
    const studentMessages = dialogues
      .filter(d => d.speakerId === 'student')
      .map(d => d.content);
    
    if (studentMessages.length === 0) {
      return {
        verdict: 'CONTINUE',
        overallScore: 0,
        passed: false,
        feedback: '请开始与角色互动，让我看到你的思考和判断',
        knowledgeAnalysis: { mastered: [], weak: [], missed: keyKnowledgePoints },
        capabilityAnalysis: { strengths: [], improvements: ['还没有开始表达'] },
        suggestions: ['大胆说出你的想法，不需要完美'],
      };
    }

    // 使用 AI 分析对话
    const analysis = await this.analyzeDialogue(
      challenge, 
      studentMessages, 
      successConditions,
      keyKnowledgePoints
    );
    
    // 判定结果
    const passed = analysis.score >= 60;
    
    return {
      verdict: passed ? 'COMPLETE' : 'NEEDS_REVISION',
      overallScore: analysis.score,
      passed,
      feedback: analysis.feedback,
      knowledgeAnalysis: analysis.knowledge,
      capabilityAnalysis: analysis.capabilities,
      suggestions: analysis.suggestions,
    };
  }
}
```

### 6.3 缺失环节汇总

| 缺失项 | 优先级 | 工作量 | 依赖 | 状态 |
|--------|--------|--------|------|------|
| 沉浸式对话运行时 | **P0** | 高 | 类型定义 | ⚠️ **简化版，需替换** |
| 会话状态持久化 | **P0** | 中 | 数据库迁移 | ⚠️ **已实现，待集成** |
| 访问码机制 | **P1** | 中 | 无 | ❌ 未实现 |
| 班级关联 | **P1** | 中 | 班级系统 | ❌ 未实现 |
| 评估报告完善 | **P1** | 中 | 对话分析 | ✅ **已重构为专业能力评估** |
| 前端改造 | **P2** | 高 | API 实现 | ⚠️ 部分实现 |

### 6.4 当前实现状态详解

#### ✅ 已完成模块

| 模块 | 文件 | 说明 |
|------|------|------|
| 类型定义 | `lib/immersive-training/types.ts` | 完整类型定义 |
| 专业评估服务 | `lib/immersive-training/evaluation-service.ts` | **v2.0 重构版**，评估专业能力 |
| 挑战评判器 | `lib/immersive-training/challenge-judge.ts` | **v2.0 重构版**，评估对话内容 |
| 问题生成器 | `lib/immersive-training/challenge-question-generator.ts` | 引导问题生成 |
| 场景评判器 | `lib/immersive-training/scene-judge.ts` | 集成 Q+J，管理挑战状态 |
| 会话持久化服务 | `lib/immersive-training/session-persistence-service.ts` | 存在，待集成 |
| 数据库访问层 | `lib/immersive-training/database.ts` | 存在，待集成 |

#### ⚠️ 简化版需替换

| 模块 | 当前状态 | 替换方案 |
|------|---------|---------|
| `immersive-runtime.ts` | 硬编码 NPC 回复，无 AI 对话生成 | 集成 OpenMAIC 或 Coze SDK 实现真实 AI 对话 |
| 前端页面 | 部分实现 | 完善沉浸式 UI 组件 |

#### ❌ 未实现模块

| 模块 | 说明 |
|------|------|
| 访问码机制 | 学生通过访问码进入实训 |
| 班级关联 | 实训与班级的关联管理 |
| 流式对话 | SSE 流式返回 NPC 回复 |
| 图片生成集成 | 角色立绘、场景背景生成 |

### 6.5 评估逻辑（v2.0）

#### 评估流程

```
学生发言 → NPC 回复 → AI 专业评估 → 显示反馈 → 更新任务状态 → 持久化
    ↓          ↓         ↓          ↓          ↓         ↓
  dialogues  SSE流   专业评估器   弹窗组件   任务索引   数据库
```

#### ChallengeJudge 评判逻辑

```typescript
// lib/immersive-training/challenge-judge.ts

interface JudgmentResult {
  verdict: 'COMPLETE' | 'NEEDS_REVISION' | 'CONTINUE';
  overallScore: number;
  passed: boolean;
  
  // 评估反馈（面向学生）
  feedback: string;
  
  // 知识掌握分析
  knowledgeAnalysis: {
    mastered: string[];      // 已掌握的知识点
    weak: string[];          // 有欠缺的知识点
    missed: string[];        // 未涉及的知识点
  };
  
  // 能力表现分析
  capabilityAnalysis: {
    strengths: string[];     // 做得好的方面
    improvements: string[];  // 需要改进的方面
  };
  
  // 学习建议
  suggestions: string[];
}
```

#### 评判触发条件

| 条件 | 触发评估 | 说明 |
|------|---------|------|
| 学生尚未发言 | ❌ | 等待学生参与 |
| 学生发言 < 3 条 | ❌ | 收集更多对话 |
| 学生发言 >= 3 条 | ✅ | 每 3 轮生成新问题 |
| 学生发言 % 6 == 0 | ✅ | 自动触发评估 |
| 学生主动请求评审 | ✅ | 手动触发 |

#### 评判结果处理

| verdict | 后续动作 |
|---------|---------|
| `CONTINUE` | 学生继续当前任务，显示引导问题 |
| `NEEDS_REVISION` | 显示评估反馈，学生继续当前任务 |
| `COMPLETE` | 显示成功反馈，进入下一挑战或完成实训 |

---

## 七、可复用模块（重要）

### 7.1 访问码机制

**已有实现**：教材系统的 `access_code` 机制

| 文件 | 功能 |
|------|------|
| `app/api/textbooks/route.ts` | 访问码验证（`access_code` 字段查询） |
| `app/api/training/scenario/[id]/route.ts` | 访问码生成（`generateAccessCode()`） |

**复用方案**：
1. 沉浸式实训场景复用 `training_scenarios` 表的 `access_code` 字段
2. 创建 `app/api/immersive-training/access/route.ts` 验证访问码
3. 返回场景基本信息，跳转至沉浸式页面

```typescript
// app/api/immersive-training/access/route.ts
export async function POST(req: NextRequest) {
  const { accessCode } = await req.json();
  
  // 复用教材的访问码验证逻辑
  const { data } = await client
    .from('training_scenarios')
    .select('id, title, description, config')
    .eq('access_code', accessCode)
    .eq('status', 'published')
    .single();
  
  if (!data) {
    return Response.json({ error: '访问码无效' }, { status: 404 });
  }
  
  return Response.json({ 
    scenarioId: data.id,
    title: data.title,
    description: data.description 
  });
}
```

### 7.2 流式对话

**已有实现**：`app/api/training/chat-stream/route.ts`

**功能特性**：
- ✅ 从数据库加载真实场景
- ✅ 角色调度器选择发言 NPC
- ✅ 模板系统生成 NPC 提示词
- ✅ 流式生成回复（SSE）
- ✅ TTS 语音生成
- ✅ NPC 长期记忆
- ✅ 情绪状态管理
- ✅ 任务状态机集成

**复用方案**：
1. 复用 `chat-stream/route.ts` 作为流式对话后端
2. 创建桥接服务 `lib/immersive-training/chat-stream-bridge.ts`
3. 前端调用统一封装

```typescript
// lib/immersive-training/chat-stream-bridge.ts
export async function* streamDialogue(params: {
  sessionId: string;
  scenarioId: string;
  message: string;
  characterId?: string;
}): AsyncGenerator<StreamEvent> {
  const response = await fetch('/api/training/chat-stream', {
    method: 'POST',
    body: JSON.stringify(params),
    headers: { 'Content-Type': 'application/json' },
  });
  
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  
  while (true) {
    const { done, value } = await reader?.read()!;
    if (done) break;
    
    const text = decoder.decode(value);
    const lines = text.split('\n');
    
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        yield JSON.parse(line.slice(6));
      }
    }
  }
}
```

### 7.3 其他可复用模块

| 模块 | 文件 | 复用方式 |
|------|------|---------|
| NPC 长期记忆 | `lib/training/npc-memory-service.ts` | 直接 import |
| 角色调度器 | `lib/training/character-scheduler.ts` | 直接 import |
| 任务状态机 | `lib/training/task-state-machine.ts` | 直接 import |
| 情绪状态 | `lib/training/npc-emotion-state.ts` | 直接 import |
| 能力评估引擎 | `lib/capability-model/server.ts` | 直接 import |
| 图片生成服务 | `lib/training/training-image-service.ts` | 直接 import |
| TTS 服务 | `lib/training/tts-service.ts` | 直接 import |

---

## 八、详细开发计划

### Phase 1: 核心 API 层（P0）

| 任务 | 文件 | 工作内容 |
|------|------|---------|
| 1.1 创建会话 API | `app/api/immersive-training/sessions/route.ts` | 验证访问码，创建会话快照 |
| 1.2 获取会话 API | `app/api/immersive-training/sessions/[id]/route.ts` | 返回会话状态 |
| 1.3 更新会话 API | 同上 | 保存对话、状态、进度 |
| 1.4 完成会话 API | `app/api/immersive-training/sessions/[id]/complete/route.ts` | 生成评估报告 |

### Phase 2: 访问码机制（P1）

| 任务 | 文件 | 工作内容 |
|------|------|---------|
| 2.1 访问码验证 | `app/api/immersive-training/access/route.ts` | 复用教材逻辑 |
| 2.2 访问码入口页 | `app/student/immersive-training/access/page.tsx` | 输入码 → 预览场景 |

### Phase 3: 前端沉浸式 UI（P1）

| 任务 | 文件 | 工作内容 |
|------|------|---------|
| 3.1 沉浸式场景组件 | `components/immersive-training/scene.tsx` | 背景、角色、对话框 |
| 3.2 流式对话集成 | `app/student/immersive-training/[sessionId]/page.tsx` | 集成 chat-stream-bridge |
| 3.3 评估反馈组件 | `components/immersive-training/evaluation-feedback.tsx` | 显示评估结果 |

### Phase 4: 评估与报告（P1）

| 任务 | 文件 | 工作内容 |
|------|------|---------|
| 4.1 评估触发 | `app/api/immersive-training/challenge/judge/route.ts` | 复用 challenge-judge |
| 4.2 报告生成 | `app/api/immersive-training/reports/route.ts` | 复用 evaluation-service |
| 4.3 报告展示页 | `app/student/immersive-training/report/[id]/page.tsx` | 雷达图 + 建议 |

### Phase 5: 教师端功能（P2）

| 任务 | 文件 | 工作内容 |
|------|------|---------|
| 5.1 场景管理 | `app/teacher/immersive-training/page.tsx` | 列表、编辑 |
| 5.2 发布场景 | 同上 | 生成访问码 |
| 5.3 学习统计 | `app/teacher/immersive-training/analytics` | 查看学生学习情况 |

### Phase 6: 优化完善（P3）

| 任务 | 说明 |
|------|------|
| 6.1 NPC 情绪表情 | 角色立绘叠加情绪状态 |
| 6.2 TTS 语音 | 句子级语音播放 |
| 6.3 班级关联 | 批量管理学生 |
| 6.4 道具交互 | 白板、文档等道具 |

---

## 九、目录结构（更新后）

```
app/
├── api/
│   └── immersive-training/
│       ├── sessions/
│       │   ├── route.ts              # 创建/列表会话
│       │   └── [id]/
│       │       ├── route.ts         # 获取/更新会话
│       │       └── complete/route.ts # 完成会话
│       ├── access/
│       │   └── route.ts             # 访问码验证 ✅ 新建
│       └── reports/
│           └── [sessionId]/route.ts  # 评估报告
│
├── student/
│   └── immersive-training/
│       ├── page.tsx                 # 实训广场
│       ├── access/
│       │   └── page.tsx            # 访问码入口 ✅ 新建
│       ├── [sessionId]/
│       │   └── page.tsx            # 沉浸式实训核心页面 ✅ 新建
│       └── report/
│           └── [id]/page.tsx       # 评估报告展示 ✅ 新建
│
└── teacher/
    └── immersive-training/
        ├── page.tsx                 # 场景管理
        └── create/page.tsx         # 创建场景

lib/
└── immersive-training/
    ├── index.ts                    # 统一导出 ✅
    ├── types.ts                    # 类型定义 ✅
    ├── challenge-judge.ts          # ✅
    ├── challenge-question-generator.ts # ✅
    ├── scene-judge.ts             # ✅
    ├── evaluation-service.ts      # ✅
    ├── session-persistence-service.ts # ✅
    ├── chat-stream-bridge.ts      # ✅ 流式对话桥接
    ├── immersive-runtime.ts       # ⚠️ 待重构
    └── components/                 # 前端组件
        ├── scene.tsx              # 沉浸式场景
        ├── character-layer.tsx    # 角色层
        ├── dialogue-layer.tsx     # 对话层
        └── evaluation-panel.tsx   # 评估面板

components/charts/
└── radar-chart.tsx               # 雷达图组件
```

---

## 十、实现状态总结
```

---

## 七、目录结构

```
lib/
├── immersive-training/
│   ├── types.ts                          # 类型定义 ✅
│   ├── challenge-judge.ts               # 挑战评判器 ✅ (v2.0 重构)
│   ├── challenge-question-generator.ts   # 引导问题生成器 ✅
│   ├── scene-judge.ts                   # 场景评判器（集成 Q+J）✅
│   ├── evaluation-service.ts             # 专业能力评估服务 ✅ (v2.0 重构)
│   ├── session-persistence-service.ts   # 会话持久化服务 ⚠️ 待集成
│   ├── immersive-runtime.ts             # ⚠️ 简化版，需替换
│   ├── state-updater.ts                 # 状态更新器 ✅
│   ├── database.ts                      # 数据库访问层 ⚠️ 待集成
│   ├── media-service.ts                 # 媒体服务 ✅
│   └── index.ts                         # 统一导出 ✅

app/
├── api/
│   └── immersive-training/
│       ├── scenes/
│       │   ├── route.ts               # 场景 CRUD
│       │   └── [id]/
│       │       ├── route.ts           # 场景详情/更新/删除
│       │       ├── publish/route.ts   # 发布
│       │       └── duplicate/route.ts # 复制
│       ├── generate/
│       │   ├── route.ts               # 生成场景
│       │   └── stream/route.ts        # 流式生成
│       ├── sessions/
│       │   └── [sessionId]/
│       │       ├── route.ts           # 会话管理
│       │       ├── turn/route.ts      # 对话轮次
│       │       ├── state/route.ts     # 获取状态
│       │       └── pause/route.ts     # 暂停/继续
│       ├── access/                     # ❌ 未实现
│       │   └── route.ts               # 访问码验证
│       ├── challenge/
│       │   ├── judge/route.ts         # 挑战评判 ✅
│       │   └── questions/route.ts     # 引导问题 ✅
│       └── reports/
│           └── [sessionId]/
│               └── route.ts           # 评估报告
│
├── teacher/
│   └── training/
│       ├── page.tsx                   # 实训列表
│       └── create/
│           └── page.tsx               # 创建沉浸式实训
│
└── student/
    └── training/
        ├── page.tsx                   # 实训列表
        ├── access/                    # ❌ 未实现
        │   └── page.tsx               # 访问码入口
        └── [sessionId]/
            └── page.tsx               # 沉浸式实训页面 ⚠️ 部分实现
```

### 状态说明

| 状态 | 说明 |
|------|------|
| ✅ | 已实现，可直接使用 |
| ⚠️ | 已实现但需要完善或集成 |
| ❌ | 未实现 |

---

## 七、用户旅程（完整链路）

### 7.1 教师创建链路

```
┌─────────────────────────────────────────────────────────────────┐
│  教师操作链路                                                    │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1. 进入实训管理                                                 │
│     /teacher/training                                           │
│           │                                                     │
│           ▼                                                     │
│  2. 点击「创建实训」                                             │
│     /teacher/training/create                                    │
│           │                                                     │
│           ▼                                                     │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  选择创建方式                                             │  │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐      │  │
│  │  │ AI 智能生成 │  │   模板创建  │  │   手动创建  │      │  │
│  │  │  (推荐)     │  │             │  │             │      │  │
│  │  └─────────────┘  └─────────────┘  └─────────────┘      │  │
│  └──────────────────────────────────────────────────────────┘  │
│           │                                                     │
│           ▼ (AI 生成)                                            │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  输入需求                                                 │  │
│  │  ┌────────────────────────────────────────────────────┐ │  │
│  │  │ 请描述你的实训场景需求...                           │ │  │
│  │  │ 例如：模拟销售员向客户推销产品的场景                  │ │  │
│  │  └────────────────────────────────────────────────────┘ │  │
│  │                                                           │  │
│  │  难度：○ 入门  ● 进阶  ○ 挑战                           │  │
│  │  模式：● 单角色  ○ 多角色                               │  │
│  │                                                           │  │
│  │  [生成场景]                                               │  │
│  └──────────────────────────────────────────────────────────┘  │
│           │                                                     │
│           ▼                                                     │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  预览与编辑 (流式)                                        │  │
│  │                                                           │  │
│  │  ┌─────────────────────────────────────────────────────┐ │  │
│  │  │  场景预览                                            │ │  │
│  │  │  ─────────────────────────────────────────────────  │ │  │
│  │  │  标题：销售谈判实训                                  │ │  │
│  │  │  背景：某企业会议室                                  │ │  │
│  │  │  角色：张总（客户）、李经理（销售主管）               │ │  │
│  │  │  挑战：初次接触 → 需求挖掘 → 方案呈现 → 促成交易      │ │  │
│  │  └─────────────────────────────────────────────────────┘ │  │
│  │                                                           │  │
│  │  [保存草稿]  [发布]                                        │  │
│  └──────────────────────────────────────────────────────────┘  │
│           │                                                     │
│           ▼                                                     │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  发布选项                                                 │  │
│  │                                                           │  │
│  │  ┌─────────────────────────────────────────────────────┐ │  │
│  │  │  访问码                                             │ │  │
│  │  │  [生成访问码]  →  ABC123  [复制]                    │ │  │
│  │  └─────────────────────────────────────────────────────┘ │  │
│  │                                                           │  │
│  │  ┌─────────────────────────────────────────────────────┐ │  │
│  │  │  发布到班级                                         │ │  │
│  │  │  [选择班级...]  截止时间: [____]  [发布]            │ │  │
│  │  └─────────────────────────────────────────────────────┘ │  │
│  │                                                           │  │
│  │  ✓ 发布成功！分享链接：/student/training/access?code=ABC123 │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 7.2 学生学习链路

```
┌─────────────────────────────────────────────────────────────────┐
│  学生学习链路                                                    │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  入口方式                                                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ 访问码入口   │  │  班级内入口  │  │   书架入口   │          │
│  │ /access      │  │  /student    │  │  /bookshelf  │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
│                                                                 │
│  ─────────────────────────────────────────────────────────────  │
│                                                                 │
│  方式一：访问码                                                 │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  输入访问码                                                │  │
│  │  ┌────────────────────────────────────────────────────┐ │  │
│  │  │  请输入 6 位访问码: [_][_][_][_][_][_]              │ │  │
│  │  └────────────────────────────────────────────────────┘ │  │
│  │  [进入实训]                                              │  │
│  └──────────────────────────────────────────────────────────┘  │
│           │                                                     │
│           ▼                                                     │
│  ─────────────────────────────────────────────────────────────  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  实训开始                                                │  │
│  │                                                           │  │
│  │  ┌─────────────────────────────────────────────────────┐ │  │
│  │  │  📍 销售谈判实训                                      │ │  │
│  │  │  ─────────────────────────────────────────────────  │ │  │
│  │  │  你将扮演一名销售员，向企业客户推销产品。              │ │  │
│  │  │                                                      │ │  │
│  │  │  你的目标：                                          │ │  │
│  │  │  • 了解客户需求                                      │ │  │
│  │  │  • 展示产品价值                                      │ │  │
│  │  │  • 达成交易                                          │ │  │
│  │  │                                                      │ │  │
│  │  │  预计时长：30 分钟                                   │ │  │
│  │  └─────────────────────────────────────────────────────┘ │  │
│  │                                                           │  │
│  │  [开始实训]                                               │  │
│  └──────────────────────────────────────────────────────────┘  │
│           │                                                     │
│           ▼                                                     │
│  ─────────────────────────────────────────────────────────────  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  沉浸式对话界面                                          │  │
│  │                                                           │  │
│  │  ┌─────────────────────────────────────────────────────┐ │  │
│  │  │  [场景背景图 - 全屏]                                  │ │  │
│  │  │                                                      │ │  │
│  │  │     ┌──────────┐         ┌──────────┐                │ │  │
│  │  │     │ 客户立绘 │         │ 学生立绘 │                │ │  │
│  │  │     │ 张总 😊  │         │ (你) 🧑 │                │ │  │
│  │  │     └──────────┘         └──────────┘                │ │  │
│  │  │                                                      │ │  │
│  │  │  ┌───────────────────────────────────────────────┐  │ │  │
│  │  │  │ [客户张总]                                    │  │ │  │
│  │  │  │ "这个价格我还是觉得有点高啊..."               │  │ │  │
│  │  │  └───────────────────────────────────────────────┘  │ │  │
│  │  │                                                      │ │  │
│  │  │  ┌───────────────────────────────────────────────┐  │ │  │
│  │  │  │ [我]                                           │  │ │  │
│  │  │  │ "张总，我理解您的顾虑..."                       │  │ │  │
│  │  │  └───────────────────────────────────────────────┘  │ │  │
│  │  │                                                      │ │  │
│  │  └─────────────────────────────────────────────────────┘ │  │
│  │                                                           │  │
│  │  ┌─────────────────────┐  ┌─────────────────────┐        │  │
│  │  │ [道具面板]          │  │ [挑战进度]          │        │  │
│  │  │ 📄 产品手册         │  │ ████████░░ 80%      │        │  │
│  │  │ 📊 案例集           │  │ 客户满意度: 75     │        │  │
│  │  │ 📋 报价单           │  │                      │        │  │
│  │  └─────────────────────┘  └─────────────────────┘        │  │
│  │                                                           │  │
│  │  ┌─────────────────────────────────────────────────────┐ │  │
│  │  │ [请输入回复...]                              [发送] │ │  │
│  │  └─────────────────────────────────────────────────────┘ │  │
│  │                                                           │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 7.3 查看报告链路

```
┌─────────────────────────────────────────────────────────────────┐
│  查看报告链路                                                    │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  完成后自动进入                                                 │
│           │                                                     │
│           ▼                                                     │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  实训完成                                                │  │
│  │                                                           │  │
│  │  ┌─────────────────────────────────────────────────────┐ │  │
│  │  │                    🎉                                 │ │  │
│  │  │                                                      │ │  │
│  │  │            销售谈判实训 - 已完成                      │ │  │
│  │  │                                                      │ │  │
│  │  │            综合得分：78 分                            │ │  │
│  │  │            ✓ 通过                                    │ │  │
│  │  │                                                      │ │  │
│  │  │  ┌─────────────────────────────────────────────────┐│ │  │
│  │  │  │  雷达图展示各维度得分                            ││ │  │
│  │  │  │              沟通能力                            ││ │  │
│  │  │  │               82                                 ││ │  │
│  │  │  │          ╱        ╲                             ││ │  │
│  │  │  │    专业素养 70 ─┼─ 75 场景表现                 ││ │  │
│  │  │  │          ╲        ╱                             ││ │  │
│  │  │  │               68                              ││ │  │
│  │  │  │             知识准确                           ││ │  │
│  │  │  └─────────────────────────────────────────────────┘│ │  │
│  │  │                                                      │ │  │
│  │  │  [查看详情]  [重新开始]  [返回列表]                  │ │  │
│  │  └─────────────────────────────────────────────────────┘ │  │
│  └──────────────────────────────────────────────────────────┘  │
│           │                                                     │
│           ▼                                                     │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  报告详情                                                │  │
│  │                                                           │  │
│  │  ┌─ 1. 满意度变化 ────────────────────────────────────┐  │  │
│  │  │                                                       │  │  │
│  │  │  客户张总                                               │  │  │
│  │  │  ████████████████████░░░░ 78%                       │  │  │
│  │  │  关键时刻：                                            │  │  │
│  │  │  • 成功展示产品价值                                    │  │  │
│  │  │  • 有效处理价格异议                                    │  │  │
│  │  │  • 达成初步合作意向                                    │  │  │
│  │  │                                                       │  │  │
│  │  └──────────────────────────────────────────────────────│  │  │
│  │                                                           │  │
│  │  ┌─ 2. 挑战完成 ───────────────────────────────────────┐  │  │
│  │  │  ✓ 初次接触 (80分)                                  │  │  │
│  │  │  ✓ 需求挖掘 (75分)                                  │  │  │
│  │  │  ✓ 方案呈现 (82分)                                  │  │  │
│  │  │  ✗ 促成交易 (60分) - 需要加强谈判技巧                 │  │  │
│  │  └──────────────────────────────────────────────────────│  │  │
│  │                                                           │  │
│  │  ┌─ 3. 改进建议 ───────────────────────────────────────┐  │  │
│  │  │  • 建议增加更多真实案例展示                           │  │  │
│  │  │  • 处理价格异议时可以更灵活                           │  │  │
│  │  │  • 注意观察客户的微表情                               │  │  │
│  │  └──────────────────────────────────────────────────────│  │  │
│  │                                                           │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 八、权限控制设计

### 8.1 权限矩阵

| 权限 | 操作者 | 条件 |
|------|--------|------|
| `training:create` | 教师/租户管理员/平台管理员 | 登录 |
| `training:edit` | 创建者 | 仅自己创建的场景 |
| `training:publish` | 创建者/租户管理员 | 租户内场景 |
| `training:delete` | 创建者/租户管理员 | 租户内场景 |
| `training:access` | 学生 | 有访问码或有班级关联 |
| `training:view_report` | 创建者/学生本人 | 仅自己/自己创建 |
| `training:view_class_report` | 班级教师/管理员 | 班级内学生 |

### 8.2 访问控制实现

```typescript
// lib/immersive-training/access-control.ts

export class AccessControl {
  
  /**
   * 检查用户是否可以创建实训
   */
  canCreate(user: User): boolean {
    return ['teacher', 'tenant_admin', 'platform_admin'].includes(user.role);
  }
  
  /**
   * 检查用户是否可以编辑实训
   */
  canEdit(user: User, scene: ImmersiveScene): boolean {
    // 创建者可以编辑
    if (scene.createdBy === user.id) return true;
    
    // 租户管理员可以编辑租户内场景
    if (user.role === 'tenant_admin' && scene.tenantId === user.tenantId) return true;
    
    // 平台管理员可以编辑所有场景
    if (user.role === 'platform_admin') return true;
    
    return false;
  }
  
  /**
   * 检查用户是否可以访问实训（学生）
   */
  async canAccess(user: User, sceneId: string): Promise<boolean> {
    if (user.role !== 'student') return false;
    
    // 1. 检查访问码
    const hasAccessCode = await db.training_access_codes.findFirst({
      where: {
        sceneId,
        expiresAt: { gt: new Date() },
        OR: [
          { maxUses: null },
          { usedCount: { lt: db.raw('max_uses') } }
        ]
      }
    });
    if (hasAccessCode) return true;
    
    // 2. 检查班级关联
    const hasClassRelation = await db.training_class_relations.findFirst({
      where: {
        sceneId,
        classId: { in: await getUserClassIds(user.id) },
        visibleToStudents: true,
      }
    });
    if (hasClassRelation) return true;
    
    // 3. 检查是否是自己创建的（教师角色混合）
    const scene = await getScene(sceneId);
    if (scene && scene.createdBy === user.id) return true;
    
    return false;
  }
  
  /**
   * 检查用户是否可以查看报告
   */
  canViewReport(user: User, session: TrainingSession): boolean {
    // 学生只能看自己的
    if (user.role === 'student') {
      return session.studentId === user.id;
    }
    
    // 教师可以看自己创建的场景的报告
    if (['teacher', 'tenant_admin', 'platform_admin'].includes(user.role)) {
      return this.canEdit(user, session.sceneSnapshot);
    }
    
    return false;
  }
}
```

---

## 九、与其他系统的集成

### 9.1 与班级系统集成

```typescript
// 集成点：班级实训关联

interface ClassTrainingRelation {
  id: string;
  classId: string;
  trainingSceneId: string;
  assignedBy: string;
  assignedAt: string;
  deadline?: string;
  allowRetake: boolean;
  visibleToStudents: boolean;
}

// 班级实训关联表
// training_class_relations

/**
 * 发布到班级的效果：
 * 1. 班级学生可以在班级内看到该实训
 * 2. 自动为班级学生创建学习记录
 * 3. 教师的班级视图可以看到学生完成情况
 */
```

### 9.2 与学习记录系统集成

```typescript
// 集成点：学习进度追踪

interface LearningRecord {
  id: string;
  studentId: string;
  classId?: string;
  trainingSceneId: string;
  trainingSessionId?: string;
  status: 'not_started' | 'in_progress' | 'completed';
  score?: number;
  completedAt?: string;
  timeSpent?: number;  // 分钟
}

// 创建会话时，自动更新学习记录
async function onSessionCreate(session: TrainingSession) {
  if (session.classId) {
    await db.student_learning_records.updateMany({
      where: {
        studentId: session.studentId,
        trainingSceneId: session.sceneId,
        classId: session.classId,
      },
      data: {
        trainingSessionId: session.id,
        status: 'in_progress',
      }
    });
  }
}

// 完成会话时，更新学习记录
async function onSessionComplete(session: TrainingSession, report: EvaluationReport) {
  await db.student_learning_records.updateMany({
    where: { trainingSessionId: session.id },
    data: {
      status: 'completed',
      score: report.overallScore,
      completedAt: new Date(),
      timeSpent: session.totalDuration,
    }
  });
}
```

### 9.3 与教材系统集成

```typescript
// 集成点：实训与教材关联

interface TrainingTextbookRelation {
  trainingSceneId: string;
  textbookId: string;
  chapterId?: string;
  purpose: 'preview' | 'practice' | 'assessment';
}

// 可选：在教材页面显示关联的实训
// app/textbook/[id]/page.tsx

const relatedTrainings = await db.immersive_scenes.findMany({
  where: {
    textbookId: textbook.id,
    status: 'published',
  }
});
```

---

## 十、里程碑与交付物

### 阶段 1：类型和基础设施（3 天）

| 任务 | 说明 | 依赖 |
|------|------|------|
| 创建 `lib/immersive-training/types.ts` | 类型定义 | 无 |
| 创建数据库迁移脚本 | `immersive_scenes` 和 `training_sessions` 表 | 类型定义 |
| 实现 `SceneJudge` | 场景判定器 | 类型定义 |
| 实现 `StateUpdater` | 状态更新器 | SceneJudge |

### 阶段 2：场景生成（3 天）

| 任务 | 说明 | 依赖 |
|------|------|------|
| 扩展 `scene-generator.ts` | 基于 demand-analyzer 生成场景 | 阶段1 |
| 实现角色生成 | 从需求生成场景角色 | RGC 分析 |
| 实现挑战生成 | 从 RGC 结果生成场景挑战 | 角色生成 |

### 阶段 3：API 运行时（4 天）

| 任务 | 说明 | 依赖 |
|------|------|------|
| 场景管理 API | CRUD + 发布 | 阶段1 |
| 会话管理 API | 创建/获取/更新会话 | 场景管理 API |
| 对话轮次 API | 核心对话逻辑 | 会话管理 API |
| 评估报告 API | 生成和获取报告 | 会话管理 API |

### 阶段 4：前端 - 教师端（3 天）

| 任务 | 说明 | 依赖 |
|------|------|------|
| 创建入口页面 | `/teacher/training/create` | 阶段3 |
| 场景编辑器 | 预览、编辑、发布 | 阶段3 |
| 列表页面改造 | 支持沉浸式实训筛选 | 阶段3 |

### 阶段 5：前端 - 学生端（3 天）

| 任务 | 说明 | 依赖 |
|------|------|------|
| 访问入口 | `/student/training/access` | 阶段3 |
| 沉浸式页面改造 | 支持 ImmersiveScene | 阶段3 |
| 评估报告展示 | 雷达图、曲线等 | 评估报告 API |

### 阶段 6：集成测试（2 天）

| 任务 | 说明 | 依赖 |
|------|------|------|
| 端到端测试 | 创建 → 生成 → 访问 → 评估 | 阶段1-5 |
| 性能测试 | 并发会话、响应时间 | 阶段1-5 |
| 权限测试 | 各种角色访问控制 | 权限设计 |

---

## 九、风险与注意事项

### 9.1 技术风险

| 风险 | 缓解措施 |
|------|---------|
| LLM 判定不一致 | 提供判定 prompt 模板，迭代优化 |
| 场景生成质量 | 先用模板+少量 AI，逐步增加 AI 比例 |
| 会话状态丢失 | 定期保存快照到数据库 |

### 9.2 产品风险

| 风险 | 缓解措施 |
|------|---------|
| 用户不知道如何创建 | 提供模板市场 |
| 学生体验不佳 | 简化初始版本，聚焦核心流程 |
| 评估结果不准确 | 提供教师手动调整功能 |

### 9.3 数据风险

| 风险 | 缓解措施 |
|------|---------|
| 对话历史过大 | 限制历史长度，定期归档 |
| 评估报告存储 | 使用 JSONB，定期压缩 |

---

## 十、里程碑与交付物

### 里程碑定义

| 里程碑 | 目标日期 | 交付内容 | 验收标准 |
|--------|---------|---------|---------|
| **M1: MVP 运行时** | 第 3 天 | 沉浸式对话运行时 + 会话持久化 | 学生可以完成一个完整实训对话 |
| **M2: 核心功能** | 第 6 天 | 访问码 + 班级关联 + 评估报告 | 完整链路可用 |
| **M3: 前端改造** | 第 9 天 | 教师/学生 UI 改造 | UI 符合设计稿 |
| **M4: 集成测试** | 第 11 天 | 端到端测试 + 权限测试 | 无阻塞性 bug |
| **M5: 上线** | 第 12 天 | 部署文档 + 运维手册 | 正式环境可用 |

### 阶段 1：核心运行时（MVP）

**时间**：第 1-3 天

**交付物**：

```
lib/immersive-training/
├── types.ts                      ✅ 类型定义
├── immersive-runtime.ts           🆕 沉浸式运行时
├── scene-judge.ts                🆕 场景判定器
├── state-updater.ts               🆕 状态更新器
└── index.ts                      ✅ 统一导出

app/api/immersive-training/
├── sessions/
│   ├── route.ts                  🆕 会话 CRUD
│   └── [id]/
│       ├── route.ts              🆕 会话详情/更新
│       └── turn/route.ts         🆕 对话轮次
└── runtime/
    └── turn/route.ts             🆕 运行时入口
```

**验收标准**：
- [ ] 创建会话成功
- [ ] 学生发言 → AI 角色回复
- [ ] 角色满意度随对话变化
- [ ] 挑战进度随对话更新
- [ ] 会话可暂停/恢复

### 阶段 2：核心功能

**时间**：第 4-6 天

**交付物**：

```
app/api/immersive-training/
├── access/
│   ├── generate/route.ts         🆕 生成访问码
│   └── verify/route.ts           🆕 验证访问码
├── class/
│   └── publish/route.ts           🆕 发布到班级
└── reports/
    └── [sessionId]/route.ts      🆕 评估报告
```

**验收标准**：
- [ ] 生成 6 位访问码
- [ ] 学生凭访问码进入实训
- [ ] 发布到班级，班级学生可见
- [ ] 完成实训后生成评估报告
- [ ] 报告包含满意度、挑战、建议

### 阶段 3：前端改造

**时间**：第 7-9 天

**交付物**：

```
app/teacher/training/
├── create/
│   └── page.tsx                  🔄 改造现有页面
└── [id]/
    └── edit/page.tsx              🆕 实训编辑页

app/student/training/
├── access/
│   └── page.tsx                  🆕 访问码入口
├── [sessionId]/
│   └── page.tsx                  🔄 沉浸式对话页面
└── reports/
    └── [sessionId]/page.tsx       🆕 报告查看页
```

**验收标准**：
- [ ] 教师可创建/编辑/发布实训
- [ ] 学生可凭访问码进入
- [ ] 沉浸式对话界面符合设计稿
- [ ] 报告页面包含雷达图、曲线图

### 阶段 4：集成测试

**时间**：第 10-11 天

**测试用例**：

| 用例 | 步骤 | 预期结果 |
|------|------|---------|
| UC01 | 教师创建 → 发布 → 学生访问 | 全链路成功 |
| UC02 | 凭错误访问码访问 | 提示"访问码无效" |
| UC03 | 学生发言 → AI 回复 → 满意度变化 | 满意度数值变化 |
| UC04 | 完成所有挑战 → 生成报告 | 报告生成成功 |
| UC05 | 教师查看班级报告 | 显示班级所有学生报告 |
| UC06 | 学生无权限访问实训 | 提示"无权访问" |

---

## 十一、技术债务与后续优化

### 技术债务

| 债务项 | 描述 | 优先级 | 预计工时 |
|--------|------|--------|---------|
| 现有 chat API 废弃 | 现有的 MVP chat API 需要废弃 | P1 | 2h |
| 现有 evaluation API 改造 | 现有评估 API 需要适配新格式 | P2 | 4h |
| 重复类型定义 | ImmersiveScene 和 TrainingScenario 有重叠 | P2 | 2h |
| 缓存优化 | 对话历史分页加载 | P3 | 4h |

### 后续优化

| 优化项 | 描述 | 优先级 |
|--------|------|--------|
| 模板市场 | 预置常用实训模板 | P2 |
| 对话回放 | 支持回放历史对话 | P2 |
| 批量导入 | 支持 CSV 批量创建 | P3 |
| 数据分析 | 教师端统计分析 | P3 |
| 社交分享 | 分享到微信/钉钉 | P4 |

---

## 十二、FAQ

### Q1: 与现有 TrainingScenario 的关系？

**A**: ImmersiveScene 是 TrainingScenario 的扩展版本。主要区别：
- 增加了场景角色语义（client/colleague/evaluator）
- 增加了角色满意度追踪
- 增加了挑战驱动的剧情推进
- 移除了导师角色的假设

### Q2: 如何保证评估的公平性？

**A**: 
1. 每次实训使用相同的评估 prompt
2. 角色满意度基于客观的对话内容
3. 提供详细的评估理由
4. 允许教师手动调整分数

### Q3: 如果 AI 生成的角色回复质量差？

**A**:
1. 提供角色 prompt 模板优化指南
2. 支持手动编辑角色设定
3. 提供"重新生成"功能
4. 收集反馈数据持续优化

### Q4: 如何防止学生"刷分"？

**A**:
1. 班级关联时设置 deadline
2. 记录每次尝试的时间戳
3. 允许/禁止 retake（可配置）
4. 取最高分或最新分（可配置）

---

## 附录 A：API 详细规格

### A.1 创建场景

```
POST /api/immersive-training/scenes
```

**请求体**:
```json
{
  "title": "销售谈判实训",
  "description": "模拟销售员向企业客户推销产品的场景",
  "setting": {
    "background": "某企业会议室",
    "time": "周一上午 10:00",
    "atmosphere": "tense"
  },
  "characters": [...],
  "challenges": [...],
  "props": [...],
  "meta": {
    "difficulty": "intermediate",
    "estimatedDuration": 30,
    "mode": "single"
  }
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "title": "销售谈判实训",
    "status": "draft",
    "createdAt": "2026-01-15T10:00:00Z"
  }
}
```

### A.2 生成场景

```
POST /api/immersive-training/generate
```

**请求体**:
```json
{
  "userDemand": "模拟一个销售员向客户推销产品的场景",
  "language": "zh-CN",
  "difficulty": "intermediate",
  "mode": "single"
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "scene": {
      "id": "uuid",
      "title": "销售谈判实训",
      "description": "...",
      "setting": {...},
      "characters": [...],
      "challenges": [...],
      "props": [...]
    }
  }
}
```

### A.3 对话轮次

```
POST /api/immersive-training/sessions/[sessionId]/turn
```

**请求体**:
```json
{
  "message": "张总，我们这个方案...",
  "targetCharacterId": "npc-1",
  "propUsage": [
    {
      "propId": "prop-1",
      "action": "view",
      "result": "展示了产品手册"
    }
  ]
}
```

**响应 (SSE)**:
```json
{
  "type": "dialogue",
  "data": {
    "id": "msg-xxx",
    "speakerId": "npc-1",
    "speakerName": "客户张总",
    "content": "这个方案听起来不错，但是价格...",
    "emotion": "dissatisfied"
  }
}
---
{
  "type": "judgment",
  "data": {
    "satisfactionDelta": {
      "characterId": "npc-1",
      "delta": 5,
      "reasons": ["态度专业", "回应及时"]
    },
    "progressUpdate": {
      "challengeId": "challenge-1",
      "newProgress": 65,
      "achievedCheckpoints": ["建立信任"]
    },
    "challengeStatus": "active",
    "hints": []
  }
}
---
{
  "type": "done"
}
```

### A.4 获取评估报告

```
GET /api/immersive-training/reports/[sessionId]
```

**响应**:
```json
{
  "success": true,
  "data": {
    "overallScore": 78,
    "passed": true,
    "dimensionScores": [
      {
        "dimension": "沟通能力",
        "score": 82,
        "weight": 0.25,
        "feedback": "表达清晰有条理，善于倾听客户需求"
      },
      ...
    ],
    "satisfactionSummary": [
      {
        "characterId": "npc-1",
        "characterName": "客户张总",
        "finalSatisfaction": 75,
        "keyMoments": [
          "成功展示产品价值",
          "有效处理价格异议"
        ]
      }
    ],
    "challengeResults": [
      {
        "challengeId": "challenge-1",
        "title": "初次接触",
        "status": "resolved",
        "score": 80,
        "feedback": "建立了良好的初步印象"
      }
    ],
    "strengths": [
      "专业的产品知识",
      "良好的沟通技巧"
    ],
    "improvements": [
      "处理价格异议时可以更灵活",
      "增加更多案例展示"
    ],
    "generatedAt": "2026-01-15T10:30:00Z"
  }
}
```

---

## 附录 B：数据库迁移脚本

```sql
-- 迁移脚本: 001_immersive_training.sql

-- 1. 创建沉浸式场景表
CREATE TABLE IF NOT EXISTS immersive_scenes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  setting JSONB NOT NULL DEFAULT '{}',
  characters JSONB NOT NULL DEFAULT '[]',
  challenges JSONB NOT NULL DEFAULT '[]',
  props JSONB NOT NULL DEFAULT '[]',
  meta JSONB NOT NULL DEFAULT '{}',
  tenant_id UUID,
  created_by UUID,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  status VARCHAR(50) DEFAULT 'draft',
  published_at TIMESTAMP,
  textbook_id UUID,
  class_id UUID
);

-- 2. 创建实训会话表
CREATE TABLE IF NOT EXISTS training_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scene_id UUID NOT NULL,
  scene_snapshot JSONB NOT NULL,
  student_id UUID NOT NULL,
  student_name VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'not_started',
  current_challenge_id VARCHAR(255),
  completed_challenge_ids TEXT[] DEFAULT '{}',
  dialogues JSONB DEFAULT '[]',
  character_states JSONB DEFAULT '[]',
  evaluation_report JSONB,
  started_at TIMESTAMP,
  paused_at TIMESTAMP,
  completed_at TIMESTAMP,
  total_duration INTEGER,
  class_id UUID,
  learning_record_id UUID,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 3. 创建访问码表
CREATE TABLE IF NOT EXISTS training_access_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scene_id UUID NOT NULL REFERENCES immersive_scenes(id),
  access_code VARCHAR(20) NOT NULL UNIQUE,
  created_by UUID NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  expires_at TIMESTAMP,
  max_uses INTEGER,
  used_count INTEGER DEFAULT 0
);

-- 4. 创建索引
CREATE INDEX IF NOT EXISTS idx_immersive_scenes_tenant ON immersive_scenes(tenant_id);
CREATE INDEX IF NOT EXISTS idx_immersive_scenes_status ON immersive_scenes(status);
CREATE INDEX IF NOT EXISTS idx_immersive_scenes_created_by ON immersive_scenes(created_by);
CREATE INDEX IF NOT EXISTS idx_training_sessions_student ON training_sessions(student_id);
CREATE INDEX IF NOT EXISTS idx_training_sessions_scene ON training_sessions(scene_id);
CREATE INDEX IF NOT EXISTS idx_training_sessions_status ON training_sessions(status);
CREATE INDEX IF NOT EXISTS idx_training_access_codes_scene ON training_access_codes(scene_id);
CREATE INDEX IF NOT EXISTS idx_training_access_codes_code ON training_access_codes(access_code);

-- 5. 添加外键约束（可选，如果需要强一致性）
ALTER TABLE immersive_scenes 
  ADD CONSTRAINT fk_immersive_scenes_tenant 
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE SET NULL;

ALTER TABLE training_sessions 
  ADD CONSTRAINT fk_training_sessions_scene 
  FOREIGN KEY (scene_id) REFERENCES immersive_scenes(id) ON DELETE CASCADE;
```

---

**文档版本历史**:

| 版本 | 日期 | 修改内容 |
|------|------|---------|
| v1.0 | 2026-01-15 | 初始版本 |
