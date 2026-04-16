请分析以下实训需求，提取结构化信息：

## 用户需求

{{requirement}}

## 用户指定的角色

{{userRole}}

## 专业标签（如有）

{{majorTag}}

---

请输出以下 JSON 格式：

```json
{
  "sceneType": "场景类型（如：商务谈判、客户服务、面试招聘等）",
  "sceneDescription": "1-2句话描述这个场景要模拟什么",
  "studentRole": {
    "name": "角色名（如：销售员）",
    "gender": "male 或 female",
    "description": "角色描述",
    "responsibilities": ["职责1", "职责2"]
  },
  "npcRoles": [
    {
      "name": "角色姓名（中国人的名字）",
      "roleType": "evaluator | collaborator | stakeholder | expert | mentor",
      "gender": "male 或 female",
      "age": 数字,
      "appearance": "外貌描述",
      "clothing": "穿着描述",
      "description": "角色职能描述",
      "demand": "核心诉求",
      "bottomLine": "底线",
      "personality": "性格特点",
      "humanFlaw": "人性缺陷（如：固执、急性子、优柔寡断）",
      "initialEmotion": "初始情绪"
    }
  ],
  "rgc": {
    "rCode": "R1 | R2 | R3 | R4",
    "gCodes": ["G1", "G3"],
    "cCode": "C1 | C2 | C3",
    "rReason": "选择该立场关系的原因",
    "gReasons": ["选择该目标的原因"],
    "cReason": "选择该约束的原因"
  },
  "majorTag": "专业领域",
  "cognitiveLevel": "记忆 | 理解 | 应用 | 分析 | 评价 | 创造",
  "difficulty": "easy | medium | hard",
  "knowledgePoints": ["这个场景涉及的核心知识点1", "知识点2"],
  "skillPoints": ["这个场景锻炼的核心技能1", "技能2"],
  "props": ["场景需要的道具/资料1", "道具2"]
}
```

{{snippet:json-output-rules}}
