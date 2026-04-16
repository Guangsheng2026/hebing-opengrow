请为以下实训场景生成世界书：

## 场景需求

**用户需求**：{{requirement}}
**场景类型**：{{sceneType}}
**专业领域**：{{majorTag}}
**难度**：{{difficulty}}

## R/G/C 配置

**立场关系**：{{rCode}}
**核心目标**：{{gCodes}}
**规则约束**：{{cCode}}

## 角色信息

**学生角色**：{{studentRoleInfo}}

**NPC 角色**：
{{npcRolesInfo}}

## 知识与技能

**核心知识点**：{{knowledgePoints}}
**核心技能点**：{{skillPoints}}

---

请输出以下 JSON 格式：

```json
{
  "sceneFacts": {
    "background": "背景故事（3-5句话，交代事件来龙去脉，让学生有代入感）",
    "time": "具体时间（如：2024年11月15日 周五下午2点）",
    "location": "具体地点（如：星辰电商客户服务中心）",
    "purpose": "场景目的",
    "coreEvent": "核心事件描述",
    "atmosphere": "氛围描述",
    "keyProps": ["关键道具1", "关键道具2"]
  },
  "characters": [
    {
      "characterId": "student",
      "characterName": "角色名",
      "roleType": "student",
      "gender": "male 或 female",
      "age": 数字,
      "appearance": "外貌描述",
      "clothing": "穿着描述",
      "description": "角色描述",
      "personality": ["性格特征1", "性格特征2"],
      "knowledgeBoundary": {
        "knownFacts": ["角色知道的信息1"],
        "unknownFacts": ["角色不知道的信息1"],
        "expertise": ["专长领域1"],
        "shareableInfo": ["可以分享的信息1"],
        "secretInfo": ["秘密信息1"]
      },
      "dialogueStyle": "说话风格描述",
      "goal": "角色目标",
      "stance": "R1 | R2 | R3 | R4"
    }
  ],
  "interactionRules": {
    "basicRules": ["基本互动规则1", "基本互动规则2"],
    "rgcRules": ["RGC相关规则1"],
    "forbiddenContent": ["禁止内容1"]
  },
  "knowledgeGraph": [
    {
      "id": "kg-1",
      "type": "concept | rule | fact",
      "name": "知识节点名称",
      "description": "知识节点描述",
      "importance": "core | important | minor"
    }
  ],
  "npcPrompts": {
    "npc-1": "NPC-1 的系统提示词（包含角色信息、知识边界、对话约束）"
  }
}
```

{{snippet:json-output-rules}}
