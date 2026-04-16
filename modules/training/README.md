# 实训模块 (Training Module)

## 模块概述

独立的实训系统模块，包含场景创建、对话交互、能力评估等功能。

## 目录结构

```
training/
├── api/                    # 统一的 API 端点
│   ├── scenario/           # 场景管理（创建、发布、查询）
│   ├── session/            # 会话管理（开始、对话、结束）
│   ├── evaluation/         # 评估报告
│   └── index.ts            # 路由导出
├── lib/
│   ├── core/               # 核心类型和常量
│   │   ├── types.ts        # 统一类型定义
│   │   └── constants.ts    # 常量
│   ├── services/           # 业务服务
│   │   ├── scenario-service.ts      # 场景服务
│   │   ├── dialogue-service.ts      # 对话服务
│   │   ├── evaluation-service.ts    # 评估服务
│   │   └── tts-service.ts           # TTS服务
│   └── utils/              # 工具函数
├── components/             # UI组件
│   ├── TrainingScene.tsx
│   ├── DialoguePanel.tsx
│   └── EvaluationReport.tsx
└── index.ts                # 模块导出
```

## API 端点规划

### 场景管理
| 端点 | 方法 | 说明 |
|------|------|------|
| /api/training/scenarios | GET | 场景列表 |
| /api/training/scenarios | POST | 创建场景 |
| /api/training/scenarios/[id] | GET | 场景详情 |
| /api/training/scenarios/[id]/publish | POST | 发布场景 |

### 会话管理
| 端点 | 方法 | 说明 |
|------|------|------|
| /api/training/sessions | POST | 创建会话 |
| /api/training/sessions/[id] | GET | 会话详情 |
| /api/training/sessions/[id]/chat | POST | 对话 |
| /api/training/sessions/[id]/complete | POST | 完成会话 |

### 评估报告
| 端点 | 方法 | 说明 |
|------|------|------|
| /api/training/reports/[sessionId] | GET | 评估报告 |

## 清理计划

### 废弃的 API（可删除）
- /api/training/create-scenario → 合并到 /api/training/scenarios
- /api/training/create-v2 → 合并到 /api/training/scenarios
- /api/training/generate-scenario → 合并到 /api/training/scenarios
- /api/training/run-scenario → 合并到 /api/training/sessions
- /api/training/rate → 未使用
- /api/immersive-training/dialogue → 使用 chat
- /api/immersive-training/send → 使用 chat

### 保留的 API
- /api/training/list → 重命名为 /api/training/scenarios
- /api/training/square → 保留（实训广场）
- /api/training/chat-stream → 合并到 sessions/[id]/chat
- /api/training/create-chat → 合并到 sessions
- /api/immersive-training/access → 保留
- /api/immersive-training/stream → 合并到 chat
