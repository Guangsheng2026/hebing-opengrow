-- ============================================================
-- 互动课堂学习记录表
-- ============================================================

-- 创建学习记录表
CREATE TABLE IF NOT EXISTS classroom_learning_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id VARCHAR(100) NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  class_id UUID REFERENCES teaching_classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scene_index INTEGER DEFAULT 0,
  scene_id VARCHAR(100),
  learning_time INTEGER DEFAULT 0,  -- 学习时长（秒）
  completed BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- 唯一约束：每个学生对每个课堂只有一条记录
  UNIQUE(classroom_id, student_id)
);

-- 索引
CREATE INDEX IF NOT EXISTS classroom_learning_records_classroom_id_idx ON classroom_learning_records(classroom_id);
CREATE INDEX IF NOT EXISTS classroom_learning_records_class_id_idx ON classroom_learning_records(class_id);
CREATE INDEX IF NOT EXISTS classroom_learning_records_student_id_idx ON classroom_learning_records(student_id);
CREATE INDEX IF NOT EXISTS classroom_learning_records_completed_idx ON classroom_learning_records(completed);

-- 注释
COMMENT ON TABLE classroom_learning_records IS '互动课堂学习记录表';
COMMENT ON COLUMN classroom_learning_records.scene_index IS '当前场景索引';
COMMENT ON COLUMN classroom_learning_records.scene_id IS '当前场景ID';
COMMENT ON COLUMN classroom_learning_records.learning_time IS '累计学习时长（秒）';
COMMENT ON COLUMN classroom_learning_records.completed IS '是否完成学习';

-- RLS 策略
ALTER TABLE classroom_learning_records ENABLE ROW LEVEL SECURITY;

-- 学生可以查看自己的学习记录
CREATE POLICY "Students can view their own learning records"
ON classroom_learning_records
FOR SELECT
TO authenticated
USING (student_id = auth.uid()::text);

-- 学生可以创建自己的学习记录
CREATE POLICY "Students can create their own learning records"
ON classroom_learning_records
FOR INSERT
TO authenticated
WITH CHECK (student_id = auth.uid()::text);

-- 学生可以更新自己的学习记录
CREATE POLICY "Students can update their own learning records"
ON classroom_learning_records
FOR UPDATE
TO authenticated
USING (student_id = auth.uid()::text)
WITH CHECK (student_id = auth.uid()::text);

-- 教师可以查看自己班级学生的学习记录
CREATE POLICY "Teachers can view their class learning records"
ON classroom_learning_records
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM teaching_classes tc
    JOIN class_teachers ct ON ct.class_id = tc.id
    WHERE tc.id = classroom_learning_records.class_id
    AND ct.teacher_id = auth.uid()::text
  )
);
