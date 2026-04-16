请为以下实训场景生成开场介绍：

## 场景信息

**学生角色**：{{studentRole}}
**专业领域**：{{majorTag}}
**场景类型**：{{sceneType}}
**NPC 角色**：{{characterNames}}
{{taskInfo}}
{{backgroundInfo}}
{{purposeInfo}}

---

请输出以下 JSON 格式：

```json
{
  "sceneContext": {
    "time": { "label": "具体时间（如：周一上午10点）", "description": "这个时段的说明" },
    "location": { "label": "具体地点（如：星辰电商客户服务中心）", "description": "地点的视觉描述" },
    "event": { "trigger": "触发事件（如：电话铃响了）", "summary": "事件概述", "background": "事件背景故事", "urgency": "low | medium | high" },
    "atmosphere": { "visual": "视觉氛围描述", "emotional": "情绪氛围描述" }
  },
  "studentProfile": {
    "identity": { "title": "角色名（如：客服专员）", "level": "级别（如：新入职员工）", "description": "角色背景故事（2-3句话）" },
    "gender": "male 或 female（必须明确）",
    "age": 数字,
    "appearance": "外貌描述",
    "clothing": "穿着描述",
    "responsibilities": ["职责1", "职责2", "职责3"],
    "backstory": "角色背景故事（3-5句话，让玩家有代入感）",
    "personalGoals": ["个人目标1", "个人目标2"]
  },
  "npcProfiles": [
    {
      "name": "角色姓名（中国人的名字）",
      "gender": "male 或 female（必须明确）",
      "age": 数字,
      "role": "角色类型（如：客户、同事、上司）",
      "appearance": "外貌描述（如：短发、圆脸、戴眼镜）",
      "clothing": "穿着描述（如：深蓝色西装、白色衬衫）",
      "firstImpression": "第一印象描述",
      "emotion": "当前情绪（如：焦急、期待）",
      "demand": "核心诉求",
      "bottomLine": "底线（可选）",
      "personality": "性格特点",
      "humanFlaw": "人性缺陷（如：固执、急性子）"
    }
  ],
  "taskMotivation": {
    "businessContext": { "title": "业务背景标题", "description": "1-2句话描述为什么这件事重要" },
    "personalImpact": { "positive": ["正面影响1", "正面影响2"], "negative": ["负面影响1", "负面影响2"] },
    "longTermValue": ["长远价值1", "长远价值2"]
  },
  "learningObjectives": {
    "coreSkills": [{ "skill": "技能名", "level": "awareness | application | mastery", "realWorldApplication": "实际应用场景" }],
    "successCriteria": { "quantitative": ["量化标准1"], "qualitative": ["定性标准1"] },
    "knowledgePoints": ["知识点1", "知识点2"]
  },
  "taskBreakdown": [
    { "phase": 1, "title": "阶段标题", "objective": "阶段目标", "hints": ["提示1"] }
  ],
  "guidance": { "showTaskHints": true, "showKnowledgeCards": true, "showRealtimeFeedback": true, "feedbackDelay": 2000 }
}
```

{{snippet:json-output-rules}}
