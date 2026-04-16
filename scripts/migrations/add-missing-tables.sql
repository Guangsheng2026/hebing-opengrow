-- 创建缺失的表和字段

-- 1. 给 chapters 表添加 images 字段
ALTER TABLE chapters 
ADD COLUMN IF NOT EXISTS images TEXT[];

COMMENT ON COLUMN chapters.images IS '章节配图 URL 数组';

-- 2. 创建 generation_jobs 表
CREATE TABLE IF NOT EXISTS generation_jobs (
  id VARCHAR(20) PRIMARY KEY,
  job_type VARCHAR(50) NOT NULL,
  entity_type VARCHAR(20) NOT NULL,
  entity_id VARCHAR(50) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'queued',
  step VARCHAR(50),
  progress INTEGER DEFAULT 0,
  message TEXT,
  input JSONB,
  result JSONB,
  error TEXT,
  error_code VARCHAR(50),
  retry_count INTEGER DEFAULT 0,
  max_retries INTEGER DEFAULT 3,
  depends_on TEXT[],
  priority INTEGER DEFAULT 0,
  created_by VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_generation_jobs_status ON generation_jobs(status);
CREATE INDEX IF NOT EXISTS idx_generation_jobs_entity ON generation_jobs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_generation_jobs_created ON generation_jobs(created_at DESC);

COMMENT ON TABLE generation_jobs IS '统一生成任务状态管理表';

-- 3. 创建 generation_job_logs 表
CREATE TABLE IF NOT EXISTS generation_job_logs (
  id VARCHAR(20) PRIMARY KEY DEFAULT nanoid(10),
  job_id VARCHAR(20) NOT NULL REFERENCES generation_jobs(id) ON DELETE CASCADE,
  level VARCHAR(20) NOT NULL,
  message TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_generation_job_logs_job ON generation_job_logs(job_id, created_at DESC);

COMMENT ON TABLE generation_job_logs IS '生成任务日志表';

-- 4. 检查 exercises 表是否有 order_index 字段
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'exercises' AND column_name = 'order_index'
  ) THEN
    ALTER TABLE exercises ADD COLUMN order_index INTEGER DEFAULT 0;
  END IF;
END $$;

-- 5. 给 textbooks 表添加 generation_job_id 字段（如果不存在）
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'textbooks' AND column_name = 'generation_job_id'
  ) THEN
    ALTER TABLE textbooks ADD COLUMN generation_job_id VARCHAR(20);
  END IF;
END $$;

-- 6. 给 textbooks 表添加 generation_status 字段（如果不存在）
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'textbooks' AND column_name = 'generation_status'
  ) THEN
    ALTER TABLE textbooks ADD COLUMN generation_status VARCHAR(20) DEFAULT 'pending';
  END IF;
END $$;
