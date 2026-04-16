-- ============================================
-- 能力追踪与过程记录系统
-- 支持：每个过程节点的分析记录
-- ============================================

-- 1. 能力追踪主记录表
CREATE TABLE IF NOT EXISTS student_capability_tracking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(50),
  
  -- 学生信息
  student_id VARCHAR(50) NOT NULL,
  student_name VARCHAR(100),
  
  -- 能力维度得分（10维度，对应OBE毕业要求）
  capability_scores JSONB NOT NULL DEFAULT '{}',
  -- 格式：{ "practical_operation": 85, "innovation_design": 78, ... }
  
  -- 综合评分
  overall_score DECIMAL(5,2) DEFAULT 0,
  grade_level VARCHAR(2) DEFAULT 'D',
  
  -- 能力等级（1-5级）
  capability_levels JSONB DEFAULT '{}',
  -- 格式：{ "practical_operation": 3, "innovation_design": 3, ... }
  
  -- 能力趋势
  capability_trends JSONB DEFAULT '{}',
  -- 格式：{ "practical_operation": "improving", ... }
  
  -- 分析摘要
  analysis_summary TEXT,
  
  -- 优势和不足
  strengths JSONB DEFAULT '[]',
  weaknesses JSONB DEFAULT '[]',
  
  -- 时间信息
  semester VARCHAR(10),
  record_date DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. 过程节点分析记录表
CREATE TABLE IF NOT EXISTS learning_process_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(50),
  
  -- 关联信息
  student_id VARCHAR(50) NOT NULL,
  course_id VARCHAR(50),
  activity_id VARCHAR(50),  -- 活动唯一标识
  
  -- 活动类型
  activity_type VARCHAR(30) NOT NULL,
  -- classroom|homework|quiz|exam|training|textbook
  
  -- 活动名称
  activity_name VARCHAR(200),
  
  -- 详细分析数据
  analysis_data JSONB NOT NULL DEFAULT '{}',
  /* 格式：
  {
    "dimensionScores": { "工程知识": 85, "问题分析": 78 },
    "taskCompletion": { "completed": true, "taskName": "xxx" },
    "interactionAnalysis": { "rounds": 5, "depth": "good" },
    "knowledgePoints": ["知识点1", "知识点2"],
    "performanceHighlights": ["亮点1", "亮点2"],
    "areasForImprovement": ["不足1", "不足2"],
    "specificEvidence": [
      { "type": "dialogue", "content": "学生说..." },
      { "type": "answer", "content": "学生答案是..." }
    ]
  }
  */
  
  -- 原始评分
  raw_score DECIMAL(5,2),
  max_score DECIMAL(5,2) DEFAULT 100,
  score_percentage DECIMAL(5,2),
  
  -- 评估详情
  evaluation_details JSONB DEFAULT '{}',
  -- 包含评估依据、丢分原因、改进建议
  
  -- 评价标签
  evaluation_tags JSONB DEFAULT '[]',
  -- ["professional", "learning", "needs_improvement"]
  
  -- 时间戳
  activity_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. 能力维度详细记录表（每次评估的维度细分）
CREATE TABLE IF NOT EXISTS capability_dimension_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(50),
  
  -- 关联主记录
  tracking_id UUID REFERENCES student_capability_tracking(id),
  process_record_id UUID REFERENCES learning_process_records(id),
  
  -- 能力维度
  dimension_id VARCHAR(50) NOT NULL,
  -- practical_operation|innovation_design|teamwork|...
  
  dimension_name VARCHAR(100),
  
  -- 得分
  score DECIMAL(5,2) NOT NULL,
  max_score DECIMAL(5,2) DEFAULT 100,
  score_rate DECIMAL(5,2) GENERATED ALWAYS AS (
    CASE WHEN max_score > 0 THEN (score / max_score * 100) ELSE 0 END
  ) STORED,
  
  -- 等级
  level INTEGER CHECK (level >= 1 AND level <= 5),
  
  -- 趋势
  trend VARCHAR(20),  -- improving|stable|declining
  
  -- 评估证据
  evidence JSONB DEFAULT '[]',
  /* 格式：
  [
    {
      "type": "dialogue",
      "content": "学生的原话...",
      "timestamp": "2024-01-15T10:30:00Z"
    },
    {
      "type": "answer",
      "content": "学生的答案...",
      "taskName": "任务名称",
      "isCorrect": true
    }
  ]
  */
  
  -- 丢分原因
  deductions JSONB DEFAULT '[]',
  /* 格式：
  [
    {
      "reason": "分析深度不足",
      "impact": "导致该维度得分偏低",
      "severity": "medium"
    }
  ]
  */
  
  -- 改进建议
  improvements JSONB DEFAULT '[]',
  
  -- 创建时间
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. 课程目标达成记录表
CREATE TABLE IF NOT EXISTS course_objective_tracking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(50),
  
  student_id VARCHAR(50) NOT NULL,
  course_id VARCHAR(50) NOT NULL,
  
  -- 课程目标（每个课程3-5个目标）
  objectives JSONB NOT NULL DEFAULT '[]',
  /* 格式：
  [
    {
      "objectiveId": "CO1",
      "objectiveName": "掌握核心理论",
      "achievementRate": 0.85,
      "assessmentEvidence": ["evidence1", "evidence2"],
      "status": "achieved" | "in_progress" | "not_achieved"
    }
  ]
  */
  
  -- 综合达成度
  overall_achievement DECIMAL(5,2) DEFAULT 0,
  
  -- 学期
  semester VARCHAR(10),
  
  -- 更新时间
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- 索引
-- ============================================

-- 能力追踪表索引
CREATE INDEX IF NOT EXISTS idx_capability_tracking_student ON student_capability_tracking(student_id);
CREATE INDEX IF NOT EXISTS idx_capability_tracking_semester ON student_capability_tracking(semester);
CREATE INDEX IF NOT EXISTS idx_capability_tracking_date ON student_capability_tracking(record_date);

-- 过程记录表索引
CREATE INDEX IF NOT EXISTS idx_process_records_student ON learning_process_records(student_id);
CREATE INDEX IF NOT EXISTS idx_process_records_activity ON learning_process_records(activity_type, activity_id);
CREATE INDEX IF NOT EXISTS idx_process_records_course ON learning_process_records(course_id);
CREATE INDEX IF NOT EXISTS idx_process_records_date ON learning_process_records(activity_date DESC);

-- 能力维度记录索引
CREATE INDEX IF NOT EXISTS idx_dimension_records_tracking ON capability_dimension_records(tracking_id);
CREATE INDEX IF NOT EXISTS idx_dimension_records_process ON capability_dimension_records(process_record_id);
CREATE INDEX IF NOT EXISTS idx_dimension_records_dimension ON capability_dimension_records(dimension_id);

-- 课程目标追踪索引
CREATE INDEX IF NOT EXISTS idx_course_objective_student ON course_objective_tracking(student_id);
CREATE INDEX IF NOT EXISTS idx_course_objective_course ON course_objective_tracking(course_id);

-- ============================================
-- RLS 策略
-- ============================================

ALTER TABLE student_capability_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_process_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE capability_dimension_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE capability_dimension_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_objective_tracking ENABLE ROW LEVEL SECURITY;

-- 学生只能看自己的记录
CREATE POLICY "capability_tracking_student_select" ON student_capability_tracking
  FOR SELECT USING (
    student_id = current_setting('app.user_id', true)::VARCHAR
    OR current_setting('app.user_role', true) IN ('teacher', 'platform_admin', 'tenant_admin')
  );

-- 教师可操作
CREATE POLICY "capability_tracking_teacher_all" ON student_capability_tracking
  FOR ALL USING (
    current_setting('app.user_role', true) IN ('teacher', 'platform_admin', 'tenant_admin')
  );

-- 过程记录 - 学生只能看自己
CREATE POLICY "process_records_student_select" ON learning_process_records
  FOR SELECT USING (
    student_id = current_setting('app.user_id', true)::VARCHAR
    OR current_setting('app.user_role', true) IN ('teacher', 'platform_admin', 'tenant_admin')
  );

CREATE POLICY "process_records_teacher_insert" ON learning_process_records
  FOR INSERT WITH CHECK (
    current_setting('app.user_role', true) IN ('teacher', 'platform_admin', 'tenant_admin')
  );

-- 维度记录 - 学生只能看自己
CREATE POLICY "dimension_records_student_select" ON capability_dimension_records
  FOR SELECT USING (
    student_id = current_setting('app.user_id', true)::VARCHAR
    OR current_setting('app.user_role', true) IN ('teacher', 'platform_admin', 'tenant_admin')
  );

-- 课程目标追踪
CREATE POLICY "course_objective_student_select" ON course_objective_tracking
  FOR SELECT USING (
    student_id = current_setting('app.user_id', true)::VARCHAR
    OR current_setting('app.user_role', true) IN ('teacher', 'platform_admin', 'tenant_admin')
  );

CREATE POLICY "course_objective_teacher_all" ON course_objective_tracking
  FOR ALL USING (
    current_setting('app.user_role', true) IN ('teacher', 'platform_admin', 'tenant_admin')
  );

-- ============================================
-- 更新现有成绩表，添加能力维度得分字段
-- ============================================

-- 在student_assessment_scores表添加新字段
ALTER TABLE student_assessment_scores ADD COLUMN IF NOT EXISTS capability_scores JSONB;
ALTER TABLE student_assessment_scores ADD COLUMN IF NOT EXISTS evaluation_details JSONB;
ALTER TABLE student_assessment_scores ADD COLUMN IF NOT EXISTS process_node VARCHAR(50);

COMMENT ON COLUMN student_assessment_scores.capability_scores IS '能力维度得分 JSONB';
COMMENT ON COLUMN student_assessment_scores.evaluation_details IS '评估详情 JSONB';
COMMENT ON COLUMN student_assessment_scores.process_node IS '过程节点标识';

-- ============================================
-- 视图：学生能力趋势视图
-- ============================================

CREATE OR REPLACE VIEW v_student_capability_trend AS
SELECT 
  student_id,
  semester,
  record_date,
  capability_scores,
  overall_score,
  capability_levels,
  capability_trends
FROM student_capability_tracking
ORDER BY student_id, record_date DESC;

-- 视图：过程节点汇总
CREATE OR REPLACE VIEW v_learning_process_summary AS
SELECT 
  student_id,
  course_id,
  activity_type,
  COUNT(*) as activity_count,
  AVG(raw_score) as avg_score,
  AVG(score_percentage) as avg_percentage,
  MIN(activity_date) as first_activity,
  MAX(activity_date) as last_activity,
  jsonb_object_agg(activity_name, score_percentage) as activity_scores
FROM learning_process_records
GROUP BY student_id, course_id, activity_type;

-- 视图：能力维度雷达图数据
CREATE OR REPLACE VIEW v_capability_radar AS
SELECT 
  student_id,
  semester,
  jsonb_build_object(
    'practical_operation', (capability_scores->>'practical_operation')::DECIMAL,
    'innovation_design', (capability_scores->>'innovation_design')::DECIMAL,
    'teamwork', (capability_scores->>'teamwork')::DECIMAL,
    'project_management', (capability_scores->>'project_management')::DECIMAL,
    'communication', (capability_scores->>'communication')::DECIMAL,
    'engineering_cognition', (capability_scores->>'engineering_cognition')::DECIMAL,
    'problem_solving', (capability_scores->>'problem_solving')::DECIMAL,
    'engineering_ethics', (capability_scores->>'engineering_ethics')::DECIMAL,
    'sustainability', (capability_scores->>'sustainability')::DECIMAL,
    'lifelong_learning', (capability_scores->>'lifelong_learning')::DECIMAL
  ) as radar_data,
  overall_score,
  grade_level
FROM student_capability_tracking
WHERE record_date = (SELECT MAX(record_date) FROM student_capability_tracking sct2 WHERE sct2.student_id = student_capability_tracking.student_id);
