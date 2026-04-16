/**
 * OBE工程认证专业建设系统 - PostgreSQL Schema 定义
 * 
 * 数据模型基于《工程教育认证标准（2024版）》
 * 已转换为 PostgreSQL 语法并添加多租户字段
 */

// ==================== 核心 SQL 建表语句 ====================

export const CREATE_MAJOR_TABLES = `
-- 专业表
CREATE TABLE IF NOT EXISTS majors (
  id BIGSERIAL PRIMARY KEY,
  tenant_id BIGINT NOT NULL,
  organization_id BIGINT, -- 所属学院ID，实现学院级别隔离
  name VARCHAR(100) NOT NULL,
  code VARCHAR(32) UNIQUE,
  level VARCHAR(20) NOT NULL DEFAULT '本科', -- 本科/高职/研究生
  total_credit DECIMAL(5,1) DEFAULT 0,
  total_hour INTEGER DEFAULT 0,
  description TEXT,
  status VARCHAR(20) DEFAULT 'draft', -- draft/reviewing/approved/archived
  current_version VARCHAR(20),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 专业负责人/协作者表
CREATE TABLE IF NOT EXISTS major_managers (
  id VARCHAR(50) PRIMARY KEY,
  major_id BIGINT NOT NULL,
  user_id VARCHAR(50) NOT NULL,
  tenant_id BIGINT NOT NULL,
  role_type VARCHAR(20) DEFAULT 'manager', -- creator/manager/collaborator
  permissions TEXT[], -- ['read', 'write', 'delete', 'manage_managers']
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(major_id, user_id)
);

-- 培养目标表
CREATE TABLE IF NOT EXISTS training_goals (
  id BIGSERIAL PRIMARY KEY,
  major_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  content TEXT NOT NULL,
  version VARCHAR(20),
  is_active BOOLEAN DEFAULT TRUE,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 毕业要求表（12项标准，预置数据）
CREATE TABLE IF NOT EXISTS graduate_requirements (
  id BIGSERIAL PRIMARY KEY,
  code VARCHAR(10) UNIQUE NOT NULL, -- GR1 ~ GR12
  name VARCHAR(100) NOT NULL,
  description TEXT,
  weight DECIMAL(3,2) DEFAULT 1.0,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 指标点表（36个标准，预置数据）
CREATE TABLE IF NOT EXISTS indicators (
  id BIGSERIAL PRIMARY KEY,
  gr_id BIGINT NOT NULL,
  code VARCHAR(20) UNIQUE NOT NULL, -- GR1-1, GR1-2, ...
  name VARCHAR(200) NOT NULL,
  description TEXT,
  threshold DECIMAL(5,2) DEFAULT 0.70, -- 达成阈值
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 课程表
CREATE TABLE IF NOT EXISTS courses (
  id BIGSERIAL PRIMARY KEY,
  major_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  name VARCHAR(100) NOT NULL,
  code VARCHAR(32),
  type VARCHAR(20) NOT NULL, -- 通识教育/学科基础/专业核心/专业选修/实践教学
  credit DECIMAL(3,1) NOT NULL DEFAULT 0,
  hour INTEGER DEFAULT 0,
  semester INTEGER DEFAULT 1,
  is_required BOOLEAN DEFAULT TRUE,
  description TEXT,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 课程目标表
CREATE TABLE IF NOT EXISTS course_objectives (
  id BIGSERIAL PRIMARY KEY,
  course_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  content TEXT NOT NULL,
  weight DECIMAL(3,2) DEFAULT 0.20,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 先修关系表
CREATE TABLE IF NOT EXISTS course_prerequisites (
  id BIGSERIAL PRIMARY KEY,
  course_id BIGINT NOT NULL,
  pre_course_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  type VARCHAR(10) DEFAULT '必须', -- 必须/建议
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 培养目标-毕业要求映射表
CREATE TABLE IF NOT EXISTS goal_gr_mappings (
  id BIGSERIAL PRIMARY KEY,
  goal_id BIGINT NOT NULL,
  gr_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  level VARCHAR(1) NOT NULL, -- H/M/L
  reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 课程目标-指标点支撑表
CREATE TABLE IF NOT EXISTS course_indicator_supports (
  id BIGSERIAL PRIMARY KEY,
  objective_id BIGINT NOT NULL,
  indicator_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  weight DECIMAL(3,2) DEFAULT 0.20,
  level VARCHAR(1), -- H/M/L
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 教学章节表
CREATE TABLE IF NOT EXISTS teaching_chapters (
  id BIGSERIAL PRIMARY KEY,
  course_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  name VARCHAR(200) NOT NULL,
  hour INTEGER DEFAULT 2,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 考核环节表
CREATE TABLE IF NOT EXISTS assessment_methods (
  id BIGSERIAL PRIMARY KEY,
  course_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  name VARCHAR(100) NOT NULL,
  ratio DECIMAL(5,2) NOT NULL, -- 占比百分比
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 课程大纲表
CREATE TABLE IF NOT EXISTS course_syllabi (
  id BIGSERIAL PRIMARY KEY,
  course_id BIGINT NOT NULL UNIQUE,
  tenant_id BIGINT NOT NULL,
  teaching_methods TEXT,
  textbook VARCHAR(200),
  references TEXT[],
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 达成度记录表
CREATE TABLE IF NOT EXISTS achievement_records (
  id BIGSERIAL PRIMARY KEY,
  major_id BIGINT NOT NULL,
  target_type VARCHAR(20) NOT NULL, -- goal/gr/indicator/course/objective
  target_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  expected_value DECIMAL(5,2) DEFAULT 0.70,
  actual_value DECIMAL(5,2) DEFAULT 0,
  achievement_rate DECIMAL(5,2) DEFAULT 0,
  level VARCHAR(20) DEFAULT '不合格', -- 优秀/良好/合格/不合格
  semester VARCHAR(20),
  academic_year VARCHAR(20),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 改进措施表
CREATE TABLE IF NOT EXISTS improvement_measures (
  id BIGSERIAL PRIMARY KEY,
  major_id BIGINT NOT NULL,
  target_type VARCHAR(20) NOT NULL,
  target_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  problem TEXT NOT NULL,
  measure TEXT NOT NULL,
  responsible_person VARCHAR(100),
  deadline DATE,
  status VARCHAR(20) DEFAULT 'pending', -- pending/in_progress/completed
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 版本历史表
CREATE TABLE IF NOT EXISTS version_histories (
  id BIGSERIAL PRIMARY KEY,
  major_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  version VARCHAR(20) NOT NULL,
  change_description TEXT,
  changed_by BIGINT,
  snapshot JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 岗位能力映射表（可选）
CREATE TABLE IF NOT EXISTS job_capability_mappings (
  id BIGSERIAL PRIMARY KEY,
  job_name VARCHAR(100) NOT NULL,
  industry VARCHAR(100),
  indicator_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  capability_keywords TEXT[],
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
`;

// ==================== 索引创建 ====================

export const CREATE_MAJOR_INDEXES = `
-- 创建索引
CREATE INDEX IF NOT EXISTS idx_majors_tenant ON majors(tenant_id);
CREATE INDEX IF NOT EXISTS idx_majors_code ON majors(code);
CREATE INDEX IF NOT EXISTS idx_training_goals_major ON training_goals(major_id);
CREATE INDEX IF NOT EXISTS idx_training_goals_tenant ON training_goals(tenant_id);
CREATE INDEX IF NOT EXISTS idx_courses_major ON courses(major_id);
CREATE INDEX IF NOT EXISTS idx_courses_tenant ON courses(tenant_id);
CREATE INDEX IF NOT EXISTS idx_courses_type ON courses(type);
CREATE INDEX IF NOT EXISTS idx_courses_semester ON courses(semester);
CREATE INDEX IF NOT EXISTS idx_course_objectives_course ON course_objectives(course_id);
CREATE INDEX IF NOT EXISTS idx_course_objectives_tenant ON course_objectives(tenant_id);
CREATE INDEX IF NOT EXISTS idx_course_prerequisites_course ON course_prerequisites(course_id);
CREATE INDEX IF NOT EXISTS idx_course_prerequisites_tenant ON course_prerequisites(tenant_id);
CREATE INDEX IF NOT EXISTS idx_goal_gr_mappings_goal ON goal_gr_mappings(goal_id);
CREATE INDEX IF NOT EXISTS idx_goal_gr_mappings_gr ON goal_gr_mappings(gr_id);
CREATE INDEX IF NOT EXISTS idx_goal_gr_mappings_tenant ON goal_gr_mappings(tenant_id);
CREATE INDEX IF NOT EXISTS idx_course_indicator_supports_objective ON course_indicator_supports(objective_id);
CREATE INDEX IF NOT EXISTS idx_course_indicator_supports_indicator ON course_indicator_supports(indicator_id);
CREATE INDEX IF NOT EXISTS idx_course_indicator_supports_tenant ON course_indicator_supports(tenant_id);
CREATE INDEX IF NOT EXISTS idx_achievement_records_major ON achievement_records(major_id);
CREATE INDEX IF NOT EXISTS idx_achievement_records_target ON achievement_records(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_achievement_records_tenant ON achievement_records(tenant_id);
CREATE INDEX IF NOT EXISTS idx_improvement_measures_major ON improvement_measures(major_id);
CREATE INDEX IF NOT EXISTS idx_improvement_measures_tenant ON improvement_measures(tenant_id);
CREATE INDEX IF NOT EXISTS idx_version_histories_major ON version_histories(major_id);
CREATE INDEX IF NOT EXISTS idx_version_histories_tenant ON version_histories(tenant_id);
`;

// ==================== 预置数据 ====================

export const INSERT_GRADUATE_REQUIREMENTS = `
-- 插入12项毕业要求标准数据
INSERT INTO graduate_requirements (code, name, description, weight, order_index) VALUES
('GR1', '工程知识', '能够将数学、自然科学、工程基础和专业知识用于解决复杂工程问题', 1.0, 1),
('GR2', '问题分析', '能够应用数学、自然科学和工程科学的基本原理，识别、表达、并通过文献研究分析复杂工程问题，以获得有效结论', 1.0, 2),
('GR3', '设计/开发解决方案', '能够设计针对复杂工程问题的解决方案，设计满足特定需求的系统、单元（部件）或工艺流程，并能够在设计环节中体现创新意识，考虑社会、健康、安全、法律、文化以及环境等因素', 1.0, 3),
('GR4', '研究', '能够基于科学原理并采用科学方法对复杂工程问题进行研究，包括设计实验、分析与解释数据、并通过信息综合得到合理有效的结论', 1.0, 4),
('GR5', '使用现代工具', '能够针对复杂工程问题，开发、选择与使用恰当的技术、资源、现代工程工具和信息技术工具，包括对复杂工程问题的预测与模拟，并能够理解其局限性', 1.0, 5),
('GR6', '工程与社会', '能够基于工程相关背景知识进行合理分析，评价专业工程实践和复杂工程问题解决方案对社会、健康、安全、法律、文化及伦理的影响，并理解应承担的责任', 1.0, 6),
('GR7', '工程伦理', '能够理解和评价针对复杂工程问题的工程实践对环境、社会可持续发展的影响', 1.0, 7),
('GR8', '个人与团队', '能够在多学科背景下的团队中承担个体、团队成员以及负责人的角色', 1.0, 8),
('GR9', '沟通', '能够就复杂工程问题与业界同行及社会公众进行有效沟通和交流，包括撰写报告和设计文稿、陈述发言、清晰表达或回应指令。并具备一定的国际视野，能够在跨文化背景下进行沟通和交流', 1.0, 9),
('GR10', '项目管理', '理解并掌握工程管理原理与经济决策方法，并能在多学科环境中应用', 1.0, 10),
('GR11', '终身学习', '具有自主学习和终身学习的意识，有不断学习和适应发展的能力', 1.0, 11),
('GR12', '复杂工程问题解决', '能够综合运用所学知识解决复杂工程问题，体现系统性、综合性和创新性', 1.0, 12)
ON CONFLICT (code) DO NOTHING;
`;

export const INSERT_INDICATORS = `
-- 插入36个指标点标准数据
INSERT INTO indicators (gr_id, code, name, description, threshold, order_index) VALUES
-- GR1 工程知识
((SELECT id FROM graduate_requirements WHERE code = 'GR1'), 'GR1-1', '数学知识应用', '能够运用数学知识解决工程问题', 0.70, 1),
((SELECT id FROM graduate_requirements WHERE code = 'GR1'), 'GR1-2', '自然科学知识应用', '能够运用自然科学知识解释工程现象', 0.70, 2),
((SELECT id FROM graduate_requirements WHERE code = 'GR1'), 'GR1-3', '工程基础与专业知识应用', '能够运用工程基础与专业知识完成典型工程任务', 0.70, 3),

-- GR2 问题分析
((SELECT id FROM graduate_requirements WHERE code = 'GR2'), 'GR2-1', '问题边界识别', '能够识别与界定复杂工程问题的边界与约束', 0.70, 1),
((SELECT id FROM graduate_requirements WHERE code = 'GR2'), 'GR2-2', '文献检索分析', '能够检索、筛选与分析工程文献与资料', 0.70, 2),
((SELECT id FROM graduate_requirements WHERE code = 'GR2'), 'GR2-3', '问题建模分析', '能够建立合理模型，完成问题的机理分析', 0.70, 3),

-- GR3 设计/开发解决方案
((SELECT id FROM graduate_requirements WHERE code = 'GR3'), 'GR3-1', '工程系统设计', '能够设计满足需求的工程系统、部件或流程', 0.70, 1),
((SELECT id FROM graduate_requirements WHERE code = 'GR3'), 'GR3-2', '设计约束考虑', '能够在设计中考虑安全、环境、伦理等约束', 0.70, 2),
((SELECT id FROM graduate_requirements WHERE code = 'GR3'), 'GR3-3', '创新设计与优化', '能够完成创新设计与综合优化', 0.70, 3),

-- GR4 研究
((SELECT id FROM graduate_requirements WHERE code = 'GR4'), 'GR4-1', '实验方案设计', '能够设计可行的实验方案', 0.70, 1),
((SELECT id FROM graduate_requirements WHERE code = 'GR4'), 'GR4-2', '数据处理分析', '能够完成数据采集、处理与统计分析', 0.70, 2),
((SELECT id FROM graduate_requirements WHERE code = 'GR4'), 'GR4-3', '研究结论归纳', '能够归纳结论并完成验证', 0.70, 3),

-- GR5 使用现代工具
((SELECT id FROM graduate_requirements WHERE code = 'GR5'), 'GR5-1', '工程工具选择使用', '能够合理选择与使用工程工具与软硬件', 0.70, 1),
((SELECT id FROM graduate_requirements WHERE code = 'GR5'), 'GR5-2', '仿真工具应用', '能够使用仿真工具完成模拟与分析', 0.70, 2),
((SELECT id FROM graduate_requirements WHERE code = 'GR5'), 'GR5-3', '工具局限性理解', '能够理解工具的适用范围与局限性', 0.70, 3),

-- GR6 工程与社会
((SELECT id FROM graduate_requirements WHERE code = 'GR6'), 'GR6-1', '社会影响评价', '能够评价工程对社会、健康、安全的影响', 0.70, 1),
((SELECT id FROM graduate_requirements WHERE code = 'GR6'), 'GR6-2', '标准法规遵守', '能够遵守行业标准、法律法规', 0.70, 2),
((SELECT id FROM graduate_requirements WHERE code = 'GR6'), 'GR6-3', '可持续发展考虑', '能够考虑环境、资源与可持续发展要求', 0.70, 3),

-- GR7 工程伦理
((SELECT id FROM graduate_requirements WHERE code = 'GR7'), 'GR7-1', '责任与质量意识', '能够树立工程师责任与质量意识', 0.70, 1),
((SELECT id FROM graduate_requirements WHERE code = 'GR7'), 'GR7-2', '学术诚信遵守', '能够遵守学术诚信与职业道德', 0.70, 2),
((SELECT id FROM graduate_requirements WHERE code = 'GR7'), 'GR7-3', '工程人文理解', '能够理解工程与人文、社会的关系', 0.70, 3),

-- GR8 个人与团队
((SELECT id FROM graduate_requirements WHERE code = 'GR8'), 'GR8-1', '团队协作沟通', '能够在团队中完成协作与沟通', 0.70, 1),
((SELECT id FROM graduate_requirements WHERE code = 'GR8'), 'GR8-2', '自我管理与执行', '能够明确分工，完成自我管理与执行', 0.70, 2),
((SELECT id FROM graduate_requirements WHERE code = 'GR8'), 'GR8-3', '多学科团队工作', '能够在多学科团队中有效工作', 0.70, 3),

-- GR9 沟通
((SELECT id FROM graduate_requirements WHERE code = 'GR9'), 'GR9-1', '口头表达汇报', '能够完成清晰的口头表达与汇报', 0.70, 1),
((SELECT id FROM graduate_requirements WHERE code = 'GR9'), 'GR9-2', '技术文档撰写', '能够撰写规范的技术文档与报告', 0.70, 2),
((SELECT id FROM graduate_requirements WHERE code = 'GR9'), 'GR9-3', '跨文化沟通', '能够完成跨专业、跨文化的有效沟通', 0.70, 3),

-- GR10 项目管理
((SELECT id FROM graduate_requirements WHERE code = 'GR10'), 'GR10-1', '项目计划制定', '能够制定项目计划，分解任务', 0.70, 1),
((SELECT id FROM graduate_requirements WHERE code = 'GR10'), 'GR10-2', '成本进度控制', '能够完成成本、进度、质量的控制', 0.70, 2),
((SELECT id FROM graduate_requirements WHERE code = 'GR10'), 'GR10-3', '风险识别应对', '能够识别风险，制定应对预案', 0.70, 3),

-- GR11 终身学习
((SELECT id FROM graduate_requirements WHERE code = 'GR11'), 'GR11-1', '自主学习能力', '能够开展自主学习，获取新知识', 0.70, 1),
((SELECT id FROM graduate_requirements WHERE code = 'GR11'), 'GR11-2', '自我反思改进', '能够完成自我反思与改进', 0.70, 2),
((SELECT id FROM graduate_requirements WHERE code = 'GR11'), 'GR11-3', '技术发展适应', '能够适应新技术与行业发展', 0.70, 3),

-- GR12 复杂工程问题解决
((SELECT id FROM graduate_requirements WHERE code = 'GR12'), 'GR12-1', '多领域知识综合', '能够综合运用多领域知识解决复杂工程问题', 0.70, 1),
((SELECT id FROM graduate_requirements WHERE code = 'GR12'), 'GR12-2', '全流程工程实践', '能够完成全流程的工程实践', 0.70, 2),
((SELECT id FROM graduate_requirements WHERE code = 'GR12'), 'GR12-3', '创新质量可持续', '能够在实践中体现创新、质量与可持续性', 0.70, 3)
ON CONFLICT (code) DO NOTHING;
`;

// ==================== 导出迁移脚本 ====================

export const MIGRATION_SCRIPT = `
-- OBE工程认证专业建设系统 - 数据库迁移脚本
-- 版本: V1.0
-- 日期: 2025-01-XX

BEGIN;

${CREATE_MAJOR_TABLES}

${CREATE_MAJOR_INDEXES}

${INSERT_GRADUATE_REQUIREMENTS}

${INSERT_INDICATORS}

COMMIT;
`;
