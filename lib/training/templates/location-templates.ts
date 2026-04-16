/**
 * 任务阶段地点模板 - 支持场景图片生成
 * 
 * 每个地点包含：
 * - 基本信息：名称、描述
 * - 视觉提示：用于AI生成场景图片
 * - 氛围设置：影响整体色调和风格
 * - 交互元素：可点击/可操作的区域
 */

import type { TrainingProp } from '../types';

/**
 * 场景类型
 */
export type SceneType = 
  | 'office'          // 办公室
  | 'meeting_room'    // 会议室
  | 'reception'       // 接待区/前台
  | 'call_center'     // 客服中心
  | 'workshop'        // 车间/工厂
  | 'store'           // 商店/门店
  | 'outdoor'         // 户外
  | 'home'            // 家庭环境
  | 'restaurant'      // 餐厅
  | 'hospital'        // 医院
  | 'school'          // 学校
  | 'court'           // 法庭
  | 'negotiation'     // 谈判桌
  | 'online_meeting'  // 线上会议
  | 'custom';         // 自定义

/**
 * 氛围类型
 */
export type AtmosphereType = 
  | 'professional'    // 专业、正式
  | 'casual'          // 轻松、随意
  | 'tense'           // 紧张
  | 'warm'            // 温馨
  | 'modern'          // 现代、科技
  | 'traditional'     // 传统、经典
  | 'minimalist'      // 简约
  | 'luxurious';      // 奢华

/**
 * 场景地点模板
 */
export interface LocationTemplate {
  // 地点ID
  id: string;
  
  // 地点名称
  name: string;
  
  // 场景类型
  sceneType: SceneType;
  
  // 地点描述
  description: string;
  
  // 图片生成提示词
  imagePrompt: {
    // 主体描述
    main: string;
    
    // 环境细节
    environment: string;
    
    // 光线
    lighting: string;
    
    // 风格
    style: string;
    
    // 完整提示词（组合）
    fullPrompt: string;
  };
  
  // 氛围
  atmosphere: AtmosphereType;
  
  // 色调建议
  colorTone: {
    primary: string;
    secondary: string;
    accent: string;
  };
  
  // 交互元素
  interactiveElements: Array<{
    id: string;
    type: 'button' | 'screen' | 'document' | 'object' | 'door';
    name: string;
    position: { x: number; y: number };
    description: string;
  }>;
  
  // 默认道具
  defaultProps: TrainingProp[];
}

/**
 * 预定义地点模板库
 */
export const LOCATION_TEMPLATES: Record<SceneType, LocationTemplate> = {
  office: {
    id: 'loc-office',
    name: '办公室',
    sceneType: 'office',
    description: '现代化办公环境，适合日常工作场景',
    imagePrompt: {
      main: 'modern office interior with desks and computers',
      environment: 'open-plan workspace with glass partitions, indoor plants, and natural light from large windows',
      lighting: 'bright natural daylight, soft ambient lighting',
      style: 'professional, clean, minimalist, photorealistic',
      fullPrompt: 'Chinese modern office interior with desks and computers, open-plan workspace with glass partitions, Chinese city skyline visible through windows, Chinese documents on desks, tea cups, bright natural daylight, soft ambient lighting, professional, clean, minimalist, photorealistic, 4K',
    },
    atmosphere: 'professional',
    colorTone: {
      primary: '#E8ECF0',
      secondary: '#2C3E50',
      accent: '#3498DB',
    },
    interactiveElements: [
      { id: 'elem-computer', type: 'screen', name: '电脑', position: { x: 50, y: 60 }, description: '办公电脑' },
      { id: 'elem-documents', type: 'document', name: '文件', position: { x: 30, y: 70 }, description: '桌面文件' },
    ],
    defaultProps: [],
  },
  
  meeting_room: {
    id: 'loc-meeting-room',
    name: '会议室',
    sceneType: 'meeting_room',
    description: '专业会议环境，适合讨论和决策场景',
    imagePrompt: {
      main: 'professional meeting room with large conference table',
      environment: 'modern conference room with projector screen, whiteboard, ergonomic chairs, and glass walls',
      lighting: 'even lighting, some natural light from windows',
      style: 'corporate, professional, clean, photorealistic',
      fullPrompt: 'Chinese modern conference room with large table, projector screen, Chinese whiteboard, ergonomic chairs, glass walls, Chinese city view, even lighting, corporate, professional, clean, photorealistic, 4K',
    },
    atmosphere: 'professional',
    colorTone: {
      primary: '#F5F6FA',
      secondary: '#2C3E50',
      accent: '#27AE60',
    },
    interactiveElements: [
      { id: 'elem-whiteboard', type: 'screen', name: '白板', position: { x: 50, y: 20 }, description: '交互式白板' },
      { id: 'elem-projector', type: 'screen', name: '投影仪', position: { x: 50, y: 15 }, description: '投影屏幕' },
    ],
    defaultProps: [],
  },
  
  call_center: {
    id: 'loc-call-center',
    name: '客服中心',
    sceneType: 'call_center',
    description: '客服工作环境，适合客户服务场景',
    imagePrompt: {
      main: 'busy call center with multiple workstations',
      environment: 'modern call center with headset-equipped agents, computer monitors, and organized desk spaces',
      lighting: 'bright fluorescent lighting, professional atmosphere',
      style: 'professional, organized, active, photorealistic',
      fullPrompt: 'Chinese modern call center with multiple workstations, Chinese agents with headsets, computer monitors, organized desk spaces, bright fluorescent lighting, professional atmosphere, photorealistic, 4K',
    },
    atmosphere: 'professional',
    colorTone: {
      primary: '#ECF0F1',
      secondary: '#34495E',
      accent: '#E74C3C',
    },
    interactiveElements: [
      { id: 'elem-phone', type: 'object', name: '电话', position: { x: 45, y: 55 }, description: '客服电话' },
      { id: 'elem-crm', type: 'screen', name: 'CRM系统', position: { x: 50, y: 60 }, description: '客户管理系统' },
    ],
    defaultProps: [],
  },
  
  reception: {
    id: 'loc-reception',
    name: '接待区',
    sceneType: 'reception',
    description: '公司前台接待区，适合客户接待场景',
    imagePrompt: {
      main: 'elegant reception area with front desk',
      environment: 'modern lobby with comfortable seating, company logo, and welcoming atmosphere',
      lighting: 'warm welcoming light, natural light from entrance',
      style: 'welcoming, professional, elegant, photorealistic',
      fullPrompt: 'Chinese modern company reception area with front desk, comfortable seating, Chinese company logo on wall, welcoming atmosphere, warm welcoming light, natural light from entrance, photorealistic, 4K',
    },
    atmosphere: 'warm',
    colorTone: {
      primary: '#FDFBF7',
      secondary: '#8E44AD',
      accent: '#F39C12',
    },
    interactiveElements: [
      { id: 'elem-front-desk', type: 'object', name: '前台', position: { x: 50, y: 40 }, description: '接待台' },
    ],
    defaultProps: [],
  },
  
  negotiation: {
    id: 'loc-negotiation',
    name: '谈判桌',
    sceneType: 'negotiation',
    description: '商务谈判环境，适合合同协商场景',
    imagePrompt: {
      main: 'formal negotiation table with two opposing sides',
      environment: 'elegant boardroom with polished table, comfortable chairs, and professional atmosphere',
      lighting: 'dramatic focused lighting, serious atmosphere',
      style: 'formal, professional, serious, photorealistic',
      fullPrompt: 'Chinese formal negotiation room with polished table, comfortable chairs, Chinese tea set on table, professional atmosphere, dramatic focused lighting, serious atmosphere, photorealistic, 4K',
    },
    atmosphere: 'tense',
    colorTone: {
      primary: '#2C3E50',
      secondary: '#1ABC9C',
      accent: '#E74C3C',
    },
    interactiveElements: [
      { id: 'elem-contract', type: 'document', name: '合同', position: { x: 50, y: 50 }, description: '待签署合同' },
    ],
    defaultProps: [],
  },
  
  outdoor: {
    id: 'loc-outdoor',
    name: '户外场景',
    sceneType: 'outdoor',
    description: '户外环境，适合实地考察等场景',
    imagePrompt: {
      main: 'outdoor scene with natural environment',
      environment: 'varies by context - could be street, park, construction site, etc.',
      lighting: 'natural daylight',
      style: 'realistic, natural, photorealistic',
      fullPrompt: 'Chinese city outdoor scene, Chinese street with Chinese signage, natural daylight, realistic, photorealistic, 4K',
    },
    atmosphere: 'casual',
    colorTone: {
      primary: '#87CEEB',
      secondary: '#228B22',
      accent: '#FFD700',
    },
    interactiveElements: [],
    defaultProps: [],
  },
  
  home: {
    id: 'loc-home',
    name: '家庭环境',
    sceneType: 'home',
    description: '居家环境，适合远程工作或家庭场景',
    imagePrompt: {
      main: 'cozy home interior with home office setup',
      environment: 'comfortable living space with desk, laptop, and personal items',
      lighting: 'warm home lighting, relaxed atmosphere',
      style: 'cozy, personal, comfortable, photorealistic',
      fullPrompt: 'Chinese modern home interior with home office setup, Chinese living space with desk, laptop, tea cup, warm home lighting, relaxed atmosphere, photorealistic, 4K',
    },
    atmosphere: 'warm',
    colorTone: {
      primary: '#F5E6D3',
      secondary: '#8B4513',
      accent: '#DAA520',
    },
    interactiveElements: [
      { id: 'elem-laptop', type: 'screen', name: '笔记本电脑', position: { x: 50, y: 55 }, description: '远程办公设备' },
    ],
    defaultProps: [],
  },
  
  store: {
    id: 'loc-store',
    name: '商店/门店',
    sceneType: 'store',
    description: '零售环境，适合销售和服务场景',
    imagePrompt: {
      main: 'modern retail store interior',
      environment: 'well-organized store with product displays, checkout counter, and customer service area',
      lighting: 'bright retail lighting, inviting atmosphere',
      style: 'modern, clean, commercial, photorealistic',
      fullPrompt: 'Chinese modern retail store interior, well-organized store with product displays, Chinese price tags, checkout counter, customer service area, bright retail lighting, inviting atmosphere, photorealistic, 4K',
    },
    atmosphere: 'modern',
    colorTone: {
      primary: '#FFFFFF',
      secondary: '#FF6B6B',
      accent: '#4ECDC4',
    },
    interactiveElements: [
      { id: 'elem-products', type: 'object', name: '商品', position: { x: 30, y: 50 }, description: '商品展示' },
      { id: 'elem-counter', type: 'object', name: '收银台', position: { x: 70, y: 60 }, description: '收银区域' },
    ],
    defaultProps: [],
  },
  
  restaurant: {
    id: 'loc-restaurant',
    name: '餐厅',
    sceneType: 'restaurant',
    description: '餐饮环境，适合商务宴请或服务场景',
    imagePrompt: {
      main: 'elegant restaurant interior',
      environment: 'upscale restaurant with tables, ambient lighting, and refined atmosphere',
      lighting: 'warm ambient lighting, intimate atmosphere',
      style: 'elegant, sophisticated, warm, photorealistic',
      fullPrompt: 'Chinese elegant restaurant interior, upscale Chinese restaurant with round tables, Chinese tea set, ambient lighting, refined atmosphere, photorealistic, 4K',
    },
    atmosphere: 'warm',
    colorTone: {
      primary: '#2C1810',
      secondary: '#D4A574',
      accent: '#C9A227',
    },
    interactiveElements: [],
    defaultProps: [],
  },
  
  hospital: {
    id: 'loc-hospital',
    name: '医院',
    sceneType: 'hospital',
    description: '医疗环境，适合医疗护理场景',
    imagePrompt: {
      main: 'modern hospital interior',
      environment: 'clean medical facility with equipment, patient areas, and professional staff',
      lighting: 'bright clinical lighting, sterile environment',
      style: 'clean, professional, clinical, photorealistic',
      fullPrompt: 'Chinese modern hospital interior, clean medical facility with Chinese signage, equipment, patient areas, bright clinical lighting, sterile environment, photorealistic, 4K',
    },
    atmosphere: 'professional',
    colorTone: {
      primary: '#F0F8FF',
      secondary: '#4682B4',
      accent: '#32CD32',
    },
    interactiveElements: [],
    defaultProps: [],
  },
  
  school: {
    id: 'loc-school',
    name: '学校/教室',
    sceneType: 'school',
    description: '教育环境，适合教学场景',
    imagePrompt: {
      main: 'modern classroom interior',
      environment: 'educational setting with desks, whiteboard, and learning materials',
      lighting: 'bright natural light, conducive to learning',
      style: 'educational, clean, organized, photorealistic',
      fullPrompt: 'Chinese modern classroom interior, educational setting with desks, Chinese whiteboard with Chinese text, learning materials, bright natural light, conducive to learning, photorealistic, 4K',
    },
    atmosphere: 'casual',
    colorTone: {
      primary: '#FFF8DC',
      secondary: '#4169E1',
      accent: '#FF6347',
    },
    interactiveElements: [
      { id: 'elem-whiteboard', type: 'screen', name: '白板', position: { x: 50, y: 15 }, description: '教学白板' },
    ],
    defaultProps: [],
  },
  
  court: {
    id: 'loc-court',
    name: '法庭',
    sceneType: 'court',
    description: '司法环境，适合法律相关场景',
    imagePrompt: {
      main: 'formal courtroom interior',
      environment: 'dignified courtroom with judges bench, witness stand, and legal proceedings setup',
      lighting: 'formal lighting, serious atmosphere',
      style: 'formal, authoritative, dignified, photorealistic',
      fullPrompt: 'Chinese courtroom interior, Chinese national emblem on wall, judges bench, witness stand, Chinese legal proceedings setup, formal lighting, serious atmosphere, photorealistic, 4K',
    },
    atmosphere: 'tense',
    colorTone: {
      primary: '#8B4513',
      secondary: '#2F4F4F',
      accent: '#B8860B',
    },
    interactiveElements: [],
    defaultProps: [],
  },
  
  workshop: {
    id: 'loc-workshop',
    name: '车间/工厂',
    sceneType: 'workshop',
    description: '工业环境，适合生产制造场景',
    imagePrompt: {
      main: 'modern factory workshop',
      environment: 'industrial setting with machinery, safety equipment, and production lines',
      lighting: 'bright industrial lighting, functional atmosphere',
      style: 'industrial, functional, realistic, photorealistic',
      fullPrompt: 'Chinese modern factory workshop, industrial setting with Chinese safety signage, machinery, production lines, bright industrial lighting, functional atmosphere, photorealistic, 4K',
    },
    atmosphere: 'professional',
    colorTone: {
      primary: '#A9A9A9',
      secondary: '#FF8C00',
      accent: '#FFD700',
    },
    interactiveElements: [],
    defaultProps: [],
  },
  
  online_meeting: {
    id: 'loc-online-meeting',
    name: '线上会议',
    sceneType: 'online_meeting',
    description: '虚拟会议环境，适合远程协作场景',
    imagePrompt: {
      main: 'video conference interface with multiple participants',
      environment: 'digital meeting space with screen sharing and participant windows',
      lighting: 'screen glow, modern digital atmosphere',
      style: 'digital, modern, tech-focused, photorealistic',
      fullPrompt: 'Chinese video conference interface with Chinese participants, digital meeting space with screen sharing, Chinese UI text, screen glow, modern digital atmosphere, photorealistic, 4K',
    },
    atmosphere: 'modern',
    colorTone: {
      primary: '#1A1A2E',
      secondary: '#16213E',
      accent: '#0F3460',
    },
    interactiveElements: [
      { id: 'elem-screen-share', type: 'screen', name: '共享屏幕', position: { x: 50, y: 40 }, description: '屏幕共享区域' },
    ],
    defaultProps: [],
  },
  
  custom: {
    id: 'loc-custom',
    name: '自定义场景',
    sceneType: 'custom',
    description: '用户自定义场景',
    imagePrompt: {
      main: 'custom scene',
      environment: 'custom environment',
      lighting: 'appropriate lighting',
      style: 'realistic, photorealistic',
      fullPrompt: 'Chinese custom scene, Chinese modern environment, appropriate lighting, realistic, photorealistic, 4K',
    },
    atmosphere: 'professional',
    colorTone: {
      primary: '#FFFFFF',
      secondary: '#333333',
      accent: '#0066CC',
    },
    interactiveElements: [],
    defaultProps: [],
  },
};

/**
 * 根据场景类型获取地点模板
 */
export function getLocationTemplate(sceneType: SceneType): LocationTemplate {
  return LOCATION_TEMPLATES[sceneType] || LOCATION_TEMPLATES.custom;
}

/**
 * 根据任务描述推断场景类型
 */
export function inferSceneType(taskDescription: string): SceneType {
  const lower = taskDescription.toLowerCase();
  
  // 关键词匹配
  if (lower.includes('投诉') || lower.includes('客服') || lower.includes('电话')) {
    return 'call_center';
  }
  if (lower.includes('会议') || lower.includes('讨论') || lower.includes('汇报')) {
    return 'meeting_room';
  }
  if (lower.includes('谈判') || lower.includes('合同') || lower.includes('协商')) {
    return 'negotiation';
  }
  if (lower.includes('接待') || lower.includes('前台') || lower.includes('来访')) {
    return 'reception';
  }
  if (lower.includes('销售') || lower.includes('门店') || lower.includes('商店')) {
    return 'store';
  }
  if (lower.includes('医院') || lower.includes('病人') || lower.includes('护理')) {
    return 'hospital';
  }
  if (lower.includes('教室') || lower.includes('教学') || lower.includes('课程')) {
    return 'school';
  }
  if (lower.includes('远程') || lower.includes('线上') || lower.includes('视频')) {
    return 'online_meeting';
  }
  
  // 默认办公室
  return 'office';
}

/**
 * 生成场景图片提示词
 * 
 * ⭐ 所有图片提示词默认使用现代中国元素，除非用户明确指定外国场景
 */
export function generateSceneImagePrompt(
  sceneType: SceneType,
  customDescription?: string
): string {
  const template = getLocationTemplate(sceneType);
  
  // ⭐ 中国元素强制约束
  const CHINA_CONSTRAINTS = 'Chinese modern setting, no foreign people, no English text on walls or signs, no Western architecture landmarks, Chinese city environment, photorealistic, 4K';
  
  if (customDescription) {
    return `${customDescription}, ${template.imagePrompt.style}, ${CHINA_CONSTRAINTS}`;
  }
  
  return `${template.imagePrompt.fullPrompt}, ${CHINA_CONSTRAINTS}`;
}
