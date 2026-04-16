请为以下实训场景生成任务序列：

## 场景信息

**场景类型**：{{sceneType}}
**场景描述**：{{sceneDescription}}
**专业领域**：{{majorTag}}
**难度**：{{difficulty}}

## R/G/C 配置

**立场关系**：{{rCode}}（{{rDescription}}）
**核心目标**：{{gDescription}}
**规则约束**：{{cCode}}（{{cDescription}}）

## 角色

**学生角色**：{{studentRole}}

**NPC 角色**：
{{npcRolesInfo}}

## 知识与技能

**核心知识点**：{{knowledgePoints}}
**核心技能点**：{{skillPoints}}
**可用道具**：{{props}}

---

请输出 JSON 数组，每个元素是一个任务：

```json
[
  {
    "id": "task-1",
    "title": "任务标题（具体、有场景感，不要用'核心任务1'这种占位标题）",
    "description": "任务描述（2-3句话，说明学生需要做什么）",
    "type": "choice | discussion | input | operation | analysis",
    "positioning": {
      "sequence": 0,
      "type": "opening | core | checkpoint | summary"
    },
    "objective": {
      "immediate": "即时目标",
      "intermediate": ["中间目标1", "中间目标2"],
      "ultimate": "终极目标"
    },
    "motivation": {
      "importance": "为什么要做",
      "consequences": ["不做的后果1"],
      "benefits": ["做的好处1"]
    },
    "guidance": {
      "correctApproach": ["正确方法1", "正确方法2"],
      "commonMistakes": ["常见错误1"],
      "knowledgeCards": ["知识卡片1"],
      "guidanceTriggers": {
        "silenceTooLong": true,
        "deviationDetected": true,
        "mistakeDetected": false
      }
    },
    "evaluation": {
      "quantitative": [{ "metric": "指标名", "target": "目标值", "weight": 0.5 }],
      "qualitative": [{ "dimension": "维度名", "indicators": ["指标1"], "weight": 0.5 }],
      "successIndicators": ["成功标志1"],
      "failureIndicators": ["失败标志1"]
    },
    "npcBehavior": {
      "initialEmotion": "NPC初始情绪",
      "npcGoal": "NPC在这个任务中的目标",
      "expectedStudentBehavior": "期望学生如何表现"
    },
    "completionCriteria": {
      "type": "submission | interaction | score",
      "value": "完成条件描述"
    },
    "scoringDimensions": [
      { "name": "维度名", "description": "描述", "maxScore": 30, "weight": 0.3 }
    ],
    "successConditions": ["成功条件1"],
    "obeMapping": [
      { "dimensionId": "practical_operation", "weight": 0.4 }
    ]
  }
]
```

{{snippet:json-output-rules}}
