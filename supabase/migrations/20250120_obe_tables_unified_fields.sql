-- ============================================================
-- OBE 表字段统一迁移脚本
-- 为所有 OBE 相关表添加多租户和上下文字段
-- 执行时间：2025-01-XX
-- ============================================================

-- 1. training_goals 表（培养目标）
-- 添加缺失的上下文字段
DO $$
BEGIN
  -- 检查并添加 college_id 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_goals' AND column_name = 'college_id'
  ) THEN
    ALTER TABLE training_goals ADD COLUMN college_id BIGINT;
    COMMENT ON COLUMN training_goals.college_id IS '学院ID，用于学院级统计';
  END IF;

  -- 检查并添加 created_by 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_goals' AND column_name = 'created_by'
  ) THEN
    ALTER TABLE training_goals ADD COLUMN created_by BIGINT;
    COMMENT ON COLUMN training_goals.created_by IS '创建者用户ID';
  END IF;

  -- 检查并添加 updated_by 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_goals' AND column_name = 'updated_by'
  ) THEN
    ALTER TABLE training_goals ADD COLUMN updated_by BIGINT;
    COMMENT ON COLUMN training_goals.updated_by IS '最后更新者用户ID';
  END IF;

  -- 确保 tenant_id 存在
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_goals' AND column_name = 'tenant_id'
  ) THEN
    ALTER TABLE training_goals ADD COLUMN tenant_id BIGINT NOT NULL DEFAULT 0;
    COMMENT ON COLUMN training_goals.tenant_id IS '租户ID（学校）';
  END IF;
END $$;

-- 2. graduate_requirements 表（毕业要求）
-- 添加多租户字段，支持专业独立数据
DO $$
BEGIN
  -- 检查并添加 major_id 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'graduate_requirements' AND column_name = 'major_id'
  ) THEN
    ALTER TABLE graduate_requirements ADD COLUMN major_id BIGINT;
    COMMENT ON COLUMN graduate_requirements.major_id IS '专业ID，null表示全局预设';
  END IF;

  -- 检查并添加 tenant_id 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'graduate_requirements' AND column_name = 'tenant_id'
  ) THEN
    ALTER TABLE graduate_requirements ADD COLUMN tenant_id BIGINT;
    COMMENT ON COLUMN graduate_requirements.tenant_id IS '租户ID（学校）';
  END IF;

  -- 检查并添加 college_id 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'graduate_requirements' AND column_name = 'college_id'
  ) THEN
    ALTER TABLE graduate_requirements ADD COLUMN college_id BIGINT;
    COMMENT ON COLUMN graduate_requirements.college_id IS '学院ID';
  END IF;

  -- 检查并添加 created_by 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'graduate_requirements' AND column_name = 'created_by'
  ) THEN
    ALTER TABLE graduate_requirements ADD COLUMN created_by BIGINT;
    COMMENT ON COLUMN graduate_requirements.created_by IS '创建者用户ID';
  END IF;
END $$;

-- 修改 code 字段的唯一约束（改为复合唯一约束）
-- 先删除旧的单字段唯一约束（如果存在）
DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  SELECT conname INTO constraint_name
  FROM pg_constraint
  WHERE conrelid = 'graduate_requirements'::regclass
    AND contype = 'u'
    AND conname LIKE '%code%';
  
  IF constraint_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE graduate_requirements DROP CONSTRAINT ' || constraint_name;
  END IF;
END $$;

-- 添加新的复合唯一约束（code + major_id）
-- 注意：这允许多个专业使用相同的 code（如 GR-1, GR-2）
-- 但同一专业内的 code 必须唯一
CREATE UNIQUE INDEX IF NOT EXISTS idx_gr_code_major 
  ON graduate_requirements (code, major_id) 
  WHERE major_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_gr_code_global 
  ON graduate_requirements (code) 
  WHERE major_id IS NULL;

-- 3. indicators 表（指标点）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'indicators' AND column_name = 'major_id'
  ) THEN
    ALTER TABLE indicators ADD COLUMN major_id BIGINT;
    COMMENT ON COLUMN indicators.major_id IS '专业ID';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'indicators' AND column_name = 'tenant_id'
  ) THEN
    ALTER TABLE indicators ADD COLUMN tenant_id BIGINT;
    COMMENT ON COLUMN indicators.tenant_id IS '租户ID（学校）';
  END IF;
END $$;

-- 4. goal_gr_mappings 表（培养目标-毕业要求映射）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'goal_gr_mappings' AND column_name = 'tenant_id'
  ) THEN
    ALTER TABLE goal_gr_mappings ADD COLUMN tenant_id BIGINT;
    COMMENT ON COLUMN goal_gr_mappings.tenant_id IS '租户ID（学校）';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'goal_gr_mappings' AND column_name = 'college_id'
  ) THEN
    ALTER TABLE goal_gr_mappings ADD COLUMN college_id BIGINT;
    COMMENT ON COLUMN goal_gr_mappings.college_id IS '学院ID';
  END IF;
END $$;

-- 5. courses 表（课程）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'courses' AND column_name = 'college_id'
  ) THEN
    ALTER TABLE courses ADD COLUMN college_id BIGINT;
    COMMENT ON COLUMN courses.college_id IS '学院ID';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'courses' AND column_name = 'created_by'
  ) THEN
    ALTER TABLE courses ADD COLUMN created_by BIGINT;
    COMMENT ON COLUMN courses.created_by IS '创建者用户ID';
  END IF;
END $$;

-- 6. course_objectives 表（课程目标）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'course_objectives' AND column_name = 'major_id'
  ) THEN
    ALTER TABLE course_objectives ADD COLUMN major_id BIGINT;
    COMMENT ON COLUMN course_objectives.major_id IS '专业ID';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'course_objectives' AND column_name = 'tenant_id'
  ) THEN
    ALTER TABLE course_objectives ADD COLUMN tenant_id BIGINT;
    COMMENT ON COLUMN course_objectives.tenant_id IS '租户ID（学校）';
  END IF;
END $$;

-- 7. course_indicator_supports 表（课程目标-指标点支撑）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'course_indicator_supports' AND column_name = 'major_id'
  ) THEN
    ALTER TABLE course_indicator_supports ADD COLUMN major_id BIGINT;
    COMMENT ON COLUMN course_indicator_supports.major_id IS '专业ID';
  END IF;
END $$;

-- ============================================================
-- 创建索引以提高查询性能
-- ============================================================

-- training_goals 索引
CREATE INDEX IF NOT EXISTS idx_training_goals_tenant ON training_goals(tenant_id);
CREATE INDEX IF NOT EXISTS idx_training_goals_major ON training_goals(major_id);
CREATE INDEX IF NOT EXISTS idx_training_goals_college ON training_goals(college_id);
CREATE INDEX IF NOT EXISTS idx_training_goals_created_by ON training_goals(created_by);

-- graduate_requirements 索引
CREATE INDEX IF NOT EXISTS idx_gr_tenant ON graduate_requirements(tenant_id);
CREATE INDEX IF NOT EXISTS idx_gr_major ON graduate_requirements(major_id);
CREATE INDEX IF NOT EXISTS idx_gr_college ON graduate_requirements(college_id);

-- indicators 索引
CREATE INDEX IF NOT EXISTS idx_indicators_tenant ON indicators(tenant_id);
CREATE INDEX IF NOT EXISTS idx_indicators_major ON indicators(major_id);
CREATE INDEX IF NOT EXISTS idx_indicators_gr ON indicators(gr_id);

-- goal_gr_mappings 索引
CREATE INDEX IF NOT EXISTS idx_mappings_tenant ON goal_gr_mappings(tenant_id);
CREATE INDEX IF NOT EXISTS idx_mappings_major ON goal_gr_mappings(major_id);
CREATE INDEX IF NOT EXISTS idx_mappings_goal ON goal_gr_mappings(goal_id);
CREATE INDEX IF NOT EXISTS idx_mappings_gr ON goal_gr_mappings(gr_id);

-- ============================================================
-- 验证迁移结果
-- ============================================================

DO $$
DECLARE
  result TEXT;
BEGIN
  -- 检查 training_goals 表结构
  SELECT string_agg(column_name || ' (' || data_type || ')', ', ' ORDER BY ordinal_position)
  INTO result
  FROM information_schema.columns
  WHERE table_name = 'training_goals';
  
  RAISE NOTICE 'training_goals 表字段: %', result;
  
  -- 检查 graduate_requirements 表结构
  SELECT string_agg(column_name || ' (' || data_type || ')', ', ' ORDER BY ordinal_position)
  INTO result
  FROM information_schema.columns
  WHERE table_name = 'graduate_requirements';
  
  RAISE NOTICE 'graduate_requirements 表字段: %', result;
END $$;

-- 迁移完成提示
SELECT 'OBE 表字段统一迁移完成！' AS status;
