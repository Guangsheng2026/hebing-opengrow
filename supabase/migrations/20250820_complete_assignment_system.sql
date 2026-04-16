-- ============================================================
-- 作业考试系统完善
-- 补充缺失字段和索引
-- ============================================================

-- 1. 补充 assignments 表缺失字段
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'draft';
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS total_points INTEGER DEFAULT 0;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS start_time TIMESTAMPTZ;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS end_time TIMESTAMPTZ;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS duration INTEGER;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS settings JSONB DEFAULT '{}';
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS course_id UUID;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS textbook_id UUID;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS chapter_id UUID;

-- 添加索引
CREATE INDEX IF NOT EXISTS assignments_status_idx ON assignments(status);
CREATE INDEX IF NOT EXISTS assignments_start_time_idx ON assignments(start_time);
CREATE INDEX IF NOT EXISTS assignments_end_time_idx ON assignments(end_time);

-- 2. 补充 submissions 表缺失字段
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS attempt_number INTEGER DEFAULT 1;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS total_points INTEGER DEFAULT 0;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS grading JSONB;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS time_spent INTEGER;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50);
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;

-- 添加索引
CREATE INDEX IF NOT EXISTS submissions_status_idx ON submissions(status);
CREATE INDEX IF NOT EXISTS submissions_tenant_id_idx ON submissions(tenant_id);

-- 3. 添加外键约束（如果不存在）
DO $$
BEGIN
  -- assignments 外键
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'assignments_course_id_fkey' 
    AND table_name = 'assignments'
  ) THEN
    ALTER TABLE assignments ADD CONSTRAINT assignments_course_id_fkey 
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL;
  END IF;
  
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'assignments_textbook_id_fkey' 
    AND table_name = 'assignments'
  ) THEN
    ALTER TABLE assignments ADD CONSTRAINT assignments_textbook_id_fkey 
    FOREIGN KEY (textbook_id) REFERENCES textbooks(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 4. 更新现有数据的 status 字段
UPDATE assignments SET status = 'published' WHERE status IS NULL OR status = 'draft';

-- 5. 添加注释
COMMENT ON COLUMN assignments.status IS '作业状态: draft, published, closed, archived';
COMMENT ON COLUMN assignments.total_points IS '总分';
COMMENT ON COLUMN assignments.start_time IS '开始时间';
COMMENT ON COLUMN assignments.end_time IS '截止时间';
COMMENT ON COLUMN assignments.duration IS '考试时长（分钟）';
COMMENT ON COLUMN assignments.settings IS '作业设置（JSONB）';

COMMENT ON COLUMN submissions.attempt_number IS '提交次数';
COMMENT ON COLUMN submissions.total_points IS '试卷总分';
COMMENT ON COLUMN submissions.grading IS '评分详情（JSONB）';
COMMENT ON COLUMN submissions.time_spent IS '答题用时（秒）';

-- 6. 创建作业-班级关联表（用于发布到班级）
CREATE TABLE IF NOT EXISTS assignment_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES teaching_classes(id) ON DELETE CASCADE,
  published_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(assignment_id, class_id)
);

CREATE INDEX IF NOT EXISTS assignment_classes_assignment_id_idx ON assignment_classes(assignment_id);
CREATE INDEX IF NOT EXISTS assignment_classes_class_id_idx ON assignment_classes(class_id);

COMMENT ON TABLE assignment_classes IS '作业-班级关联表';

-- 7. RLS 策略
ALTER TABLE assignment_classes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "作业班级关联公开读" ON assignment_classes
  FOR SELECT USING (true);

CREATE POLICY "教师可以管理作业班级" ON assignment_classes
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM assignments 
      WHERE assignments.id = assignment_classes.assignment_id 
      AND assignments.creator_id = auth.uid()
    )
  );
