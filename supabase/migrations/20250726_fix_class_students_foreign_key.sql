-- 修复 class_students 表的 student_id 外键
-- 从引用 users(id) 改为引用 user_accounts(id)

-- 1. 先检查外键是否存在
DO $$
BEGIN
  -- 删除旧的外键约束
  ALTER TABLE class_students DROP CONSTRAINT IF EXISTS class_students_student_id_fkey;
  
  -- 添加新的外键约束，引用 user_accounts 表
  ALTER TABLE class_students 
  ADD CONSTRAINT class_students_student_id_fkey 
  FOREIGN KEY (student_id) REFERENCES user_accounts(id) ON DELETE CASCADE;
  
  RAISE NOTICE '已修复 class_students.student_id 外键约束，现在引用 user_accounts(id)';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE '修复外键约束时出错: %', SQLERRM;
END $$;

-- 2. 如果需要迁移现有数据，从 users 表复制到 user_accounts 表
-- 检查是否有数据需要迁移
DO $$
DECLARE
  missing_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO missing_count
  FROM class_students cs
  LEFT JOIN user_accounts ua ON ua.id = cs.student_id
  WHERE ua.id IS NULL;
  
  RAISE NOTICE 'class_students 中引用不存在的 user_accounts 记录数: %', missing_count;
END $$;
