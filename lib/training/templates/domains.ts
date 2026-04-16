/**
 * 领域知识库
 * 
 * 为不同场景类型提供专业的领域知识
 */

/**
 * 领域知识类型
 */
export interface DomainKnowledge {
  // 领域名称
  name: string;
  
  // 场景类型
  scenarioType: string;
  
  // 关键知识点
  knowledgePoints: string[];
  
  // 关键技能点
  skillPoints: string[];
  
  // 常见场景
  commonScenarios: string[];
  
  // 常见NPC角色
  commonNPCRoles: Array<{
    name: string;
    role: string;
    personality: string;
    speakingStyle: string;
  }>;
  
  // 常见任务
  commonTasks: Array<{
    title: string;
    description: string;
    type: string;
  }>;
  
  // 评价维度
  evaluationDimensions: string[];
  
  // 行业术语
  terminology: Record<string, string>;
}

/**
 * 领域知识库
 */
const DOMAIN_KNOWLEDGE_BASE: Record<string, DomainKnowledge> = {
  customer_service: {
    name: '客户服务',
    scenarioType: 'customer_service',
    knowledgePoints: [
      '客户服务流程',
      '投诉处理原则',
      '情绪管理技巧',
      '沟通话术',
      '产品知识',
      '售后服务政策',
      '客户满意度评估',
    ],
    skillPoints: [
      '倾听能力',
      '同理心表达',
      '问题诊断',
      '解决方案制定',
      '情绪安抚',
      '冲突化解',
      '服务补救',
    ],
    commonScenarios: [
      '产品质量投诉处理',
      '物流配送问题解决',
      '退换货服务',
      '会员权益咨询',
      '产品使用指导',
      '价格争议处理',
      '服务态度投诉',
    ],
    commonNPCRoles: [
      { name: '客户', role: 'stakeholder', personality: '情绪激动，期望得到满意解决方案', speakingStyle: '表达直接，可能带有情绪' },
      { name: '资深客服', role: 'mentor', personality: '经验丰富，冷静专业', speakingStyle: '温和，有同理心' },
      { name: '产品经理', role: 'expert', personality: '专业，关注产品改进', speakingStyle: '条理清晰，数据驱动' },
    ],
    commonTasks: [
      { title: '初步了解情况', description: '倾听客户诉求，记录关键信息', type: 'dialogue' },
      { title: '分析问题原因', description: '诊断问题根源，判断责任归属', type: 'analysis' },
      { title: '提出解决方案', description: '根据公司政策，提供合理的解决方案', type: 'choice' },
      { title: '确认客户满意', description: '确保客户对解决方案满意', type: 'dialogue' },
    ],
    evaluationDimensions: ['沟通能力', '情绪管理', '问题解决', '服务意识', '专业素养'],
    terminology: {
      NPS: '净推荐值',
      CSAT: '客户满意度',
      FCR: '首次解决率',
      SLA: '服务级别协议',
      SOP: '标准操作流程',
    },
  },
  
  business_negotiation: {
    name: '商务谈判',
    scenarioType: 'business_negotiation',
    knowledgePoints: [
      '谈判准备流程',
      'BATNA 最佳替代方案',
      '谈判心理技巧',
      '让步策略',
      '合同条款解读',
      '利益分析框架',
      '谈判伦理',
    ],
    skillPoints: [
      '利益分析',
      '方案设计',
      '风险评估',
      '说服技巧',
      '让步把控',
      '僵局突破',
      '关系维护',
    ],
    commonScenarios: [
      '价格谈判',
      '合同条款协商',
      '合作伙伴洽谈',
      '供应商谈判',
      '投资协议谈判',
      '并购谈判',
    ],
    commonNPCRoles: [
      { name: '合作方代表', role: 'stakeholder', personality: '精明，注重利益', speakingStyle: '直接，善于施压' },
      { name: '法务顾问', role: 'expert', personality: '严谨，注重风险', speakingStyle: '专业，强调细节' },
      { name: '财务总监', role: 'collaborator', personality: '保守，关注成本', speakingStyle: '数据化，谨慎' },
    ],
    commonTasks: [
      { title: '前期准备', description: '收集对方信息，制定谈判策略', type: 'analysis' },
      { title: '开局谈判', description: '建立谈判框架，明确各方立场', type: 'dialogue' },
      { title: '利益交换', description: '在关键条款上达成共识', type: 'discussion' },
      { title: '最终确认', description: '敲定协议细节', type: 'choice' },
    ],
    evaluationDimensions: ['谈判策略', '沟通技巧', '利益分析', '风险把控', '关系维护'],
    terminology: {
      BATNA: '谈判协议的最佳替代方案',
      ZOPA: '可能达成协议的区间',
      MOU: '谅解备忘录',
      NDA: '保密协议',
      LOI: '意向书',
    },
  },
  
  team_meeting: {
    name: '团队会议',
    scenarioType: 'team_meeting',
    knowledgePoints: [
      '会议管理流程',
      '团队协作原则',
      '决策方法论',
      '冲突解决技巧',
      '项目管理知识',
      '沟通效率提升',
    ],
    skillPoints: [
      '议题把控',
      '意见引导',
      '决策推动',
      '冲突调解',
      '会议总结',
      '行动追踪',
    ],
    commonScenarios: [
      '项目启动会议',
      '进度汇报会议',
      '问题解决会议',
      '头脑风暴会议',
      '绩效评估会议',
    ],
    commonNPCRoles: [
      { name: '团队成员', role: 'collaborator', personality: '有想法，需要被引导', speakingStyle: '表达观点，寻求认同' },
      { name: '项目经理', role: 'mentor', personality: '组织能力强，目标明确', speakingStyle: '条理清晰，善于总结' },
      { name: '技术负责人', role: 'expert', personality: '专注技术，重视细节', speakingStyle: '技术导向，严谨' },
    ],
    commonTasks: [
      { title: '会议开场', description: '介绍议题，明确目标', type: 'dialogue' },
      { title: '讨论环节', description: '引导团队成员发言，收集意见', type: 'discussion' },
      { title: '决策环节', description: '对关键议题进行决策', type: 'choice' },
      { title: '总结跟进', description: '总结会议成果，分配任务', type: 'operation' },
    ],
    evaluationDimensions: ['会议组织', '沟通引导', '决策能力', '冲突管理', '执行推动'],
    terminology: {
      Agenda: '会议议程',
      ActionItem: '行动项',
      RACI: '责任分配矩阵',
      ParkingLot: '议题暂存区',
    },
  },
  
  sales: {
    name: '销售场景',
    scenarioType: 'sales',
    knowledgePoints: [
      '销售流程管理',
      '客户需求分析',
      '产品价值呈现',
      '异议处理技巧',
      '成交技巧',
      '客户关系维护',
    ],
    skillPoints: [
      '需求挖掘',
      '价值传递',
      '异议化解',
      '谈判成交',
      '关系建立',
      '跟进维护',
    ],
    commonScenarios: [
      '产品介绍',
      '客户拜访',
      '方案演示',
      '价格谈判',
      '合同签订',
    ],
    commonNPCRoles: [
      { name: '客户', role: 'stakeholder', personality: '有购买意向但有顾虑', speakingStyle: '提问式，关注性价比' },
      { name: '销售经理', role: 'mentor', personality: '经验丰富，善于把握节奏', speakingStyle: '引导式，强调价值' },
      { name: '技术支持', role: 'expert', personality: '专业，能解答技术问题', speakingStyle: '技术性强，严谨' },
    ],
    commonTasks: [
      { title: '建立信任', description: '开场破冰，建立良好关系', type: 'dialogue' },
      { title: '需求分析', description: '了解客户痛点和需求', type: 'discussion' },
      { title: '方案呈现', description: '展示产品价值', type: 'operation' },
      { title: '异议处理', description: '解决客户顾虑', type: 'choice' },
      { title: '促成成交', description: '推动客户做决定', type: 'dialogue' },
    ],
    evaluationDimensions: ['沟通能力', '需求洞察', '价值呈现', '异议处理', '成交技巧'],
    terminology: {
      USP: '独特卖点',
      ROI: '投资回报率',
      AIDA: '注意-兴趣-欲望-行动',
      BANT: '预算-权限-需求-时间',
    },
  },
  
  interview: {
    name: '面试场景',
    scenarioType: 'interview',
    knowledgePoints: [
      '面试流程规范',
      '常见面试问题',
      '行为面试法',
      '压力面试技巧',
      '自我介绍策略',
      '职业发展规划',
    ],
    skillPoints: [
      '自我表达',
      '问题理解',
      '案例讲述',
      '压力应对',
      '提问技巧',
      '职业形象',
    ],
    commonScenarios: [
      '技术面试',
      'HR面试',
      '管理岗位面试',
      '压力面试',
      '群面/无领导小组讨论',
    ],
    commonNPCRoles: [
      { name: '面试官', role: 'evaluator', personality: '专业，有挑战性', speakingStyle: '提问式，追问细节' },
      { name: 'HR', role: 'collaborator', personality: '亲和，关注匹配度', speakingStyle: '开放式问题' },
      { name: '部门主管', role: 'expert', personality: '关注能力', speakingStyle: '专业，具体' },
    ],
    commonTasks: [
      { title: '自我介绍', description: '简洁介绍自己的背景和优势', type: 'input' },
      { title: '专业问答', description: '回答专业相关问题', type: 'choice' },
      { title: '行为面试', description: '用STAR法则讲述案例', type: 'discussion' },
      { title: '提问环节', description: '向面试官提问', type: 'dialogue' },
    ],
    evaluationDimensions: ['专业能力', '沟通表达', '逻辑思维', '应变能力', '职业形象'],
    terminology: {
      STAR: '情境-任务-行动-结果',
      JD: '职位描述',
      ATS: '人才招聘系统',
      HRBP: '人力资源业务伙伴',
    },
  },
};

/**
 * 获取领域知识
 */
export function getDomainKnowledge(scenarioType: string): DomainKnowledge | undefined {
  return DOMAIN_KNOWLEDGE_BASE[scenarioType];
}

/**
 * 获取所有领域
 */
export function getAllDomains(): DomainKnowledge[] {
  return Object.values(DOMAIN_KNOWLEDGE_BASE);
}

/**
 * 获取领域的知识点
 */
export function getKnowledgePoints(scenarioType: string): string[] {
  const domain = DOMAIN_KNOWLEDGE_BASE[scenarioType];
  return domain?.knowledgePoints || [];
}

/**
 * 获取领域的技能点
 */
export function getSkillPoints(scenarioType: string): string[] {
  const domain = DOMAIN_KNOWLEDGE_BASE[scenarioType];
  return domain?.skillPoints || [];
}

/**
 * 获取领域的常见NPC角色
 */
export function getCommonNPCRoles(scenarioType: string): DomainKnowledge['commonNPCRoles'] {
  const domain = DOMAIN_KNOWLEDGE_BASE[scenarioType];
  return domain?.commonNPCRoles || [];
}

/**
 * 获取领域的常见任务
 */
export function getCommonTasks(scenarioType: string): DomainKnowledge['commonTasks'] {
  const domain = DOMAIN_KNOWLEDGE_BASE[scenarioType];
  return domain?.commonTasks || [];
}

/**
 * 获取领域的评价维度
 */
export function getEvaluationDimensions(scenarioType: string): string[] {
  const domain = DOMAIN_KNOWLEDGE_BASE[scenarioType];
  return domain?.evaluationDimensions || [];
}
