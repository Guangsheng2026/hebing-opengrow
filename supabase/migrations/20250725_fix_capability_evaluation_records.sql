-- ============================================================
-- 修复 capability_evaluation_records 表结构
-- 
-- 问题：迁移文件中的表结构与 schema.ts 定义不一致
-- 解决：添加缺失的字段，确保表结构完整
-- ============================================================

-- 1. 添加缺失的字段
DO $$
BEGIN
  -- task_id 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'capability_evaluation_records' AND column_name = 'task_id'
  ) THEN
    ALTER TABLE capability_evaluation_records ADD COLUMN task_id VARCHAR(100);
  END IF;
  
  -- capability_details 字段（替换 dimension_scores）
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'capability_evaluation_records' AND column_name = 'capability_details'
  ) THEN
    ALTER TABLE capability_evaluation_records ADD COLUMN capability_details JSONB DEFAULT '[]'::jsonb;
  END IF;
  
  -- overall_level 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'capability_evaluation_records' AND column_name = 'overall_level'
  ) THEN
    ALTER TABLE capability_evaluation_records ADD COLUMN overall_level INTEGER DEFAULT 1;
  END IF;
  
  -- summary 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'capability_evaluation_records' AND column_name = 'summary'
  ) THEN
    ALTER TABLE capability_evaluation_records ADD COLUMN summary TEXT;
  END IF;
  
  -- passed 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'capability_evaluation_records' AND column_name = 'passed'
  ) THEN
    ALTER TABLE capability_evaluation_records ADD COLUMN passed BOOLEAN DEFAULT false;
  END IF;
  
  -- evaluated_at 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'capability_evaluation_records' AND column_name = 'evaluated_at'
  ) THEN
    ALTER TABLE capability_evaluation_records ADD COLUMN evaluated_at TIMESTAMPTZ DEFAULT NOW();
  END IF;
  
END $$;

-- 2. 创建缺失的索引
CREATE INDEX IF NOT EXISTS capability_evaluation_records_session_id_idx ON capability_evaluation_records(session_id);
CREATE INDEX IF NOT EXISTS capability_evaluation_records_tenant_id_idx ON capability_evaluation_records(tenant_id);
CREATE INDEX IF NOT EXISTS capability_evaluation_records_evaluation_type_idx ON capability_evaluation_records(evaluation_type);

-- 3. 迁移旧数据（如果 dimension_scores 有数据，转换到 capability_details）
UPDATE capability_evaluation_records
SET capability_details = (
  SELECT jsonb_agg(
    jsonb_build_object(
      'dimensionId', key,
      'score', value
    )
  )
  FROM jsonb_each_text(dimension_scores)
)
WHERE capability_details IS NULL OR capability_details = '[]'::jsonb
  AND dimension_scores IS NOT NULL 
  AND dimension_scores != '{}'::jsonb;

-- 4. 完成提示
DO $$
BEGIN
  RAISE NOTICE '✅ capability_evaluation_records 表结构已修复';
END $$;
