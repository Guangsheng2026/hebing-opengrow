/**
 * 实训模拟数据生成器
 * 
 * 用于 MVP 验证，生成固定的测试场景
 */

import { 
  TrainingScenario, 
  TrainingCharacter, 
  TrainingTask,
  TrainingProp,
  DialogueMessage 
} from './types';

/**
 * 生成模拟实训场景：代码评审会议
 */
export function generateMockScenario(): TrainingScenario {
  const scenarioId = 'scenario-code-review-001';
  
  // 道具：要评审的设计方案
  const props: TrainingProp[] = [
    {
      id: 'prop-design-doc',
      title: '用户认证系统设计方案',
      type: 'document',
      defaultExpanded: true,
      content: `# 用户认证系统设计方案

## 1. 架构概述
本系统采用 JWT Token 进行身份认证，支持单点登录（SSO）。

## 2. 技术选型
| 组件 | 技术方案 |
|------|----------|
| 认证服务 | 自研认证中心 |
| Token 存储 | LocalStorage |
| 会话管理 | Redis 缓存 |

## 3. 关键设计

### 3.1 登录流程
\`\`\`
用户 → 前端输入账号密码
     → 认证中心验证
     → 生成 JWT Token
     → 存储到 LocalStorage
     → 后续请求携带 Token
\`\`\`

### 3.2 Token 管理
- **存储位置**: LocalStorage
- **过期时间**: 7 天
- **刷新机制**: 无

### 3.3 安全措施
1. 使用 HTTPS 传输
2. Token 签名验证
3. 密码加密存储（MD5）

## 4. 系统架构图
\`\`\`
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   前端应用   │────→│  认证中心   │────→│  Redis缓存  │
└─────────────┘     └─────────────┘     └─────────────┘
                            │
                            ↓
                     ┌─────────────┐
                     │   数据库    │
                     └─────────────┘
\`\`\`

## 5. 待评审要点
请从安全性、可用性、可扩展性三个维度进行评审。`,
    },
    {
      id: 'prop-code-sample',
      title: '核心代码示例',
      type: 'code',
      language: 'typescript',
      content: `// 登录处理
async function handleLogin(username: string, password: string) {
  // 验证用户
  const user = await db.query('SELECT * FROM users WHERE username = ?', [username]);
  
  // 验证密码（MD5加密）
  const hashedPassword = md5(password);
  if (user.password !== hashedPassword) {
    throw new Error('密码错误');
  }
  
  // 生成 JWT Token
  const token = jwt.sign({ userId: user.id }, SECRET_KEY, {
    expiresIn: '7d'  // 7天过期
  });
  
  // 返回 Token 给前端存储
  return { token, user };
}

// 前端存储 Token
function saveToken(token: string) {
  localStorage.setItem('auth_token', token);
}

// 请求拦截器
axios.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = \`Bearer \${token}\`;
  }
  return config;
});`,
    },
  ];
  
  // 角色
  const characters: TrainingCharacter[] = [
    {
      id: 'char-architect',
      name: '李架构师',
      role: 'evaluator',
      age: 38,
      roleName: '资深技术架构师',
      portrait: {
        imageUrl: '', // MVP 阶段使用默认头像
        description: '资深技术架构师，10年经验，负责评审技术方案',
      },
      personality: '严谨、专业、注重细节',
      background: '前阿里P8，专注于分布式系统设计',
      appearance: '戴眼镜、身材适中、略显严肃',
      clothing: '深色西装、白衬衫',
      initialGoal: '确保设计方案符合技术标准，规避潜在风险',
      speakingStyle: '专业严谨，习惯用数据和架构图解释问题',
      voice: {
        provider: 'coze',
        voiceId: 'male_professional',
        speed: 1.0,
        pitch: 1.0,
      },
      position: { x: 25, y: 60 },
      zIndex: 1,
    },
    {
      id: 'char-pm',
      name: '王产品经理',
      role: 'stakeholder',
      age: 32,
      roleName: '产品经理',
      portrait: {
        imageUrl: '',
        description: '产品经理，关注用户价值和业务目标',
      },
      personality: '务实、数据驱动、善于沟通',
      background: '负责核心业务线，对用户需求有深刻理解',
      appearance: '短发干练、笑容亲和',
      clothing: '浅色职业套装',
      initialGoal: '推动产品按时上线，实现业务目标',
      speakingStyle: '善于表达、数据支撑、注重用户价值',
      voice: {
        provider: 'coze',
        voiceId: 'zh_female_vv_uranus_bigtts', // Vivi 知性女声
        speed: 1.0,
        pitch: 1.0,
      },
      position: { x: 75, y: 60 },
      zIndex: 1,
    },
  ];
  
  // 任务
  const tasks: TrainingTask[] = [
    {
      id: 'task-1',
      title: '分析设计方案',
      description: '阅读并分析提供的系统设计方案，找出其中的问题',
      type: 'analysis',
      status: 'available',
      config: {
        type: 'analysis',
        material: {
          type: 'document',
          content: `
## 用户认证系统设计方案

### 架构概述
采用 JWT Token 进行身份认证，支持单点登录（SSO）。

### 技术选型
- 认证服务：自研认证中心
- Token 存储：LocalStorage
- 会话管理：Redis 缓存

### 关键设计
1. 用户登录后生成 JWT Token
2. Token 存储在前端 LocalStorage
3. 每次请求携带 Token 进行验证
4. Token 过期时间为 7 天

### 安全措施
- 使用 HTTPS 传输
- Token 签名验证
- 密码加密存储
          `.trim(),
        },
        requirements: [
          '识别架构设计中的问题',
          '评估安全风险',
          '提出改进建议',
        ],
      },
      completionCriteria: {
        type: 'submission',
        value: true,
      },
      scoringDimensions: [
        { name: '问题识别', description: '能否准确发现设计中的问题', maxScore: 30, weight: 0.3 },
        { name: '分析深度', description: '问题分析是否深入、有见地', maxScore: 30, weight: 0.3 },
        { name: '改进建议', description: '改进建议是否合理、可行', maxScore: 40, weight: 0.4 },
      ],
      required: true,
    },
    {
      id: 'task-2',
      title: '讨论改进方案',
      description: '与团队成员讨论如何改进设计方案',
      type: 'discussion',
      status: 'locked',
      config: {
        type: 'discussion',
        topic: '如何改进用户认证系统的安全性和可用性',
        keyPoints: [
          'Token 存储方式的安全性',
          '单点登录的高可用性',
          '认证服务的可扩展性',
        ],
        minContributions: 2,
      },
      completionCriteria: {
        type: 'consensus',
        value: true,
      },
      scoringDimensions: [
        { name: '沟通能力', description: '表达是否清晰、有条理', maxScore: 50, weight: 0.5 },
        { name: '专业素养', description: '技术观点是否专业、有价值', maxScore: 50, weight: 0.5 },
      ],
      required: true,
    },
  ];
  
  // 初始对话
  const dialogues: DialogueMessage[] = [
    {
      id: 'dialogue-1',
      speakerId: 'char-architect',
      speakerName: '李架构师',
      content: '大家好，今天我们来进行这次用户认证系统的设计评审。首先，请阅读一下这份设计方案，然后我们来讨论。',
      type: 'dialogue',
      timestamp: new Date().toISOString(),
    },
    {
      id: 'dialogue-2',
      speakerId: 'char-pm',
      speakerName: '王产品经理',
      content: '这份方案我已经看过了。从业务角度看，它能满足基本需求，但我对安全性方面有些担心。',
      type: 'dialogue',
      timestamp: new Date().toISOString(),
    },
    {
      id: 'dialogue-3',
      speakerId: 'char-architect',
      speakerName: '李架构师',
      content: '没错，安全是关键。同学，作为本次评审的参与者，请你先阅读这份设计方案，找出其中的问题。我们准备了一些选项，请选择你认为最重要的设计缺陷。',
      type: 'dialogue',
      timestamp: new Date().toISOString(),
    },
  ];
  
  // 场景
  const scenario: TrainingScenario = {
    id: scenarioId,
    title: '代码评审会议 - 用户认证系统',
    description: '参与一场真实的代码评审会议，发现设计方案中的问题，并提出改进建议。',
    background: {
      imageUrl: '',
      description: '现代化会议室，落地窗外是城市天际线',
      atmosphere: 'indoor',
    },
    characters,
    tasks,
    props,
    dialogues,
    status: 'ready',
    currentTaskIndex: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  
  return scenario;
}

/**
 * 生成模拟对话响应
 */
export function generateMockDialogueResponse(
  characterId: string,
  userChoice: string
): DialogueMessage {
  const responses: Record<string, Record<string, string>> = {
    'char-architect': {
      'choice-1': '你的观察很敏锐！Token 存储在 LocalStorage 确实存在 XSS 攻击风险。这是一个严重的安全隐患。',
      'choice-2': '你说得对，单点登录服务没有考虑高可用性。一旦认证服务宕机，整个系统都无法登录。',
      'choice-3': 'Token 过期时间 7 天确实太长了，这增加了 Token 泄露后的风险窗口。',
    },
    'char-pm': {
      'choice-1': '我也注意到了这个问题。对用户来说，安全是第一位的。',
      'choice-2': '从业务角度，如果认证服务不可用，用户就无法使用产品，影响很大。',
      'choice-3': '用户长期登录虽然方便，但安全性和便捷性需要平衡。',
    },
  };
  
  return {
    id: `dialogue-${Date.now()}`,
    speakerId: characterId,
    speakerName: characterId === 'char-architect' ? '李架构师' : '王产品经理',
    content: responses[characterId]?.[userChoice] || '这是一个很好的观点，让我们继续讨论。',
    type: 'dialogue',
    timestamp: new Date().toISOString(),
  };
}
