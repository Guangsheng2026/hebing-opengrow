-- 修复 class_contents 表，添加缺失字段
-- 执行时间: 2025-08-12

-- 1. 添加缺失的字段
ALTER TABLE class_contents 
ADD COLUMN IF NOT EXISTS publisher_id UUID,
ADD COLUMN IF NOT EXISTS deadline TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS is_required BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'active',
ADD COLUMN IF NOT EXISTS description TEXT,
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 2. 添加唯一约束（防止重复发布）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'class_contents_unique'
  ) THEN
    ALTER TABLE class_contents 
    ADD CONSTRAINT class_contents_unique 
    UNIQUE (class_id, content_type, content_id);
  END IF;
END $$;

-- 3. 创建索引
CREATE INDEX IF NOT EXISTS class_contents_publisher_id_idx ON class_contents(publisher_id);
CREATE INDEX IF NOT EXISTS class_contents_status_idx ON class_contents(status);

-- 4. 添加外键约束
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'class_contents_publisher_id_fkey'
  ) THEN
    ALTER TABLE class_contents 
    ADD CONSTRAINT class_contents_publisher_id_fkey 
    FOREIGN KEY (publisher_id) REFERENCES users(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 5. 更新已有记录的状态
UPDATE class_contents 
SET status = 'active' 
WHERE status IS NULL;

COMMENT ON TABLE class_contents IS '班级内容关联表 - 管理班级关联的教材、作业、考试、实训等';
COMMENT ON COLUMN class_contents.publisher_id IS '发布者ID';
COMMENT ON COLUMN class_contents.deadline IS '截止时间';
COMMENT ON COLUMN class_contents.is_required IS '是否必做';
COMMENT ON COLUMN class_contents.status IS '状态: active-有效, archived-已归档';
