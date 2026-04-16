-- ============================================================================
-- 迁移：添加班级关系系统（支持真实高校师生关系）
-- 日期：2025-04-08
-- 说明：创建学生-班级、老师-班级、老师-组织的关联表，支持多角色管理
-- ============================================================================

-- ============================================================================
-- 1. 创建学生-班级关系表
-- 说明：每个学生固定属于一个班级（主班级）
-- ============================================================================
CREATE TABLE IF NOT EXISTS student_class_relations (
  id VARCHAR(50) PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  student_id VARCHAR(50) NOT NULL,
  class_id VARCHAR(50) NOT NULL,
  enrollment_year INTEGER NOT NULL,
  enrollment_semester INTEGER DEFAULT 1,
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'graduated', 'withdraw', 'suspended')),
  student_number VARCHAR(50),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT uk_student_class_student UNIQUE (student_id),
  CONSTRAINT fk_student_class_student FOREIGN KEY (student_id) REFERENCES user_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_student_class_class FOREIGN KEY (class_id) REFERENCES organizations(id) ON DELETE CASCADE
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_student_class_student ON student_class_relations(student_id);
CREATE INDEX IF NOT EXISTS idx_student_class_class ON student_class_relations(class_id);
CREATE INDEX IF NOT EXISTS idx_student_class_status ON student_class_relations(status);
CREATE INDEX IF NOT EXISTS idx_student_class_enrollment_year ON student_class_relations(enrollment_year);

-- 添加注释
COMMENT ON TABLE student_class_relations IS '学生-班级关系表（每个学生固定属于一个班级）';
COMMENT ON COLUMN student_class_relations.status IS '状态：active-在读, graduated-毕业, withdraw-退学, suspended-休学';
COMMENT ON COLUMN student_class_relations.student_number IS '学号';

-- ============================================================================
-- 2. 创建老师-班级关系表
-- 说明：老师可以在多个班级担任不同角色（班主任/授课教师/辅导员）
-- ============================================================================
CREATE TABLE IF NOT EXISTS teacher_class_relations (
  id VARCHAR(50) PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  teacher_id VARCHAR(50) NOT NULL,
  class_id VARCHAR(50) NOT NULL,
  role_type VARCHAR(30) NOT NULL CHECK (role_type IN ('head_teacher', 'subject_teacher', 'counselor', 'assistant')),
  course_id VARCHAR(50),
  semester VARCHAR(20),
  start_date DATE,
  end_date DATE,
  is_primary BOOLEAN DEFAULT FALSE,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT fk_teacher_class_teacher FOREIGN KEY (teacher_id) REFERENCES user_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_teacher_class_class FOREIGN KEY (class_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_teacher_class_course FOREIGN KEY (course_id) REFERENCES textbooks(id) ON DELETE SET NULL
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_teacher_class_teacher ON teacher_class_relations(teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_class_class ON teacher_class_relations(class_id);
CREATE INDEX IF NOT EXISTS idx_teacher_class_role ON teacher_class_relations(role_type);
CREATE INDEX IF NOT EXISTS idx_teacher_class_course ON teacher_class_relations(course_id);
CREATE INDEX IF NOT EXISTS idx_teacher_class_semester ON teacher_class_relations(semester);

-- 添加注释
COMMENT ON TABLE teacher_class_relations IS '老师-班级关系表（支持多角色管理）';
COMMENT ON COLUMN teacher_class_relations.role_type IS '角色类型：head_teacher-班主任, subject_teacher-授课教师, counselor-辅导员, assistant-助教';
COMMENT ON COLUMN teacher_class_relations.course_id IS '关联课程（授课教师用）';
COMMENT ON COLUMN teacher_class_relations.semester IS '学期（如 2023-1）';

-- ============================================================================
-- 3. 创建老师-组织关系表
-- 说明：老师可以担任专业负责人、学院负责人等管理角色
-- ============================================================================
CREATE TABLE IF NOT EXISTS teacher_organization_relations (
  id VARCHAR(50) PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  teacher_id VARCHAR(50) NOT NULL,
  organization_id VARCHAR(50) NOT NULL,
  role_type VARCHAR(30) NOT NULL CHECK (role_type IN ('major_admin', 'college_admin', 'department_head', 'dean')),
  is_primary BOOLEAN DEFAULT FALSE,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT uk_teacher_org UNIQUE (teacher_id, organization_id, role_type),
  CONSTRAINT fk_teacher_org_teacher FOREIGN KEY (teacher_id) REFERENCES user_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_teacher_org_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_teacher_org_teacher ON teacher_organization_relations(teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_org_org ON teacher_organization_relations(organization_id);
CREATE INDEX IF NOT EXISTS idx_teacher_org_role ON teacher_organization_relations(role_type);

-- 添加注释
COMMENT ON TABLE teacher_organization_relations IS '老师-组织关系表（支持多组织管理）';
COMMENT ON COLUMN teacher_organization_relations.role_type IS '角色类型：major_admin-专业负责人, college_admin-学院负责人, department_head-系主任, dean-院长';

-- ============================================================================
-- 4. 修改 user_accounts 表结构
-- 说明：重命名 organization_id 为 primary_organization_id，保持向后兼容
-- ============================================================================
-- 检查是否已存在 primary_organization_id 列
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_accounts'
    AND column_name = 'primary_organization_id'
  ) THEN
    -- 重命名列
    ALTER TABLE user_accounts RENAME COLUMN organization_id TO primary_organization_id;

    -- 添加注释
    COMMENT ON COLUMN user_accounts.primary_organization_id IS '主组织ID，用于显示和权限判断的默认组织';
  END IF;
END $$;

-- ============================================================================
-- 5. 数据迁移：迁移现有学生数据
-- ============================================================================
INSERT INTO student_class_relations (
  id,
  student_id,
  class_id,
  enrollment_year,
  enrollment_semester,
  status,
  student_number,
  created_at,
  updated_at
)
SELECT 
  gen_random_uuid()::text,
  ua.id as student_id,
  ua.primary_organization_id as class_id,
  EXTRACT(YEAR FROM ua.created_at)::integer as enrollment_year,
  1 as enrollment_semester,
  CASE 
    WHEN ua.status = 'active' THEN 'active'
    WHEN ua.status = 'inactive' THEN 'suspended'
    ELSE 'active'
  END as status,
  NULL as student_number,  -- 如果用户表有学号字段，可以映射
  ua.created_at,
  NOW()
FROM user_accounts ua
JOIN organizations o ON ua.primary_organization_id = o.id
WHERE ua.user_type = 'student' 
  AND o.type = 'class'
ON CONFLICT (student_id) DO NOTHING;  -- 避免重复

-- 输出迁移统计
DO $$
DECLARE
  student_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO student_count FROM student_class_relations;
  RAISE NOTICE '✓ 已迁移 % 个学生到班级关系表', student_count;
END $$;

-- ============================================================================
-- 6. 数据迁移：迁移现有专业负责人数据
-- ============================================================================
INSERT INTO teacher_organization_relations (
  id,
  teacher_id,
  organization_id,
  role_type,
  is_primary,
  created_at,
  updated_at
)
SELECT 
  gen_random_uuid()::text,
  ua.id as teacher_id,
  ua.primary_organization_id as organization_id,
  CASE 
    WHEN ua.user_type = 'major_admin' THEN 'major_admin'
    WHEN ua.user_type = 'college_admin' THEN 'college_admin'
    WHEN ua.user_type = 'platform_admin' THEN 'dean'
    ELSE 'major_admin'
  END as role_type,
  true as is_primary,
  ua.created_at,
  NOW()
FROM user_accounts ua
JOIN organizations o ON ua.primary_organization_id = o.id
WHERE ua.user_type IN ('major_admin', 'college_admin', 'platform_admin')
  AND o.type IN ('major', 'college')
ON CONFLICT (teacher_id, organization_id, role_type) DO NOTHING;

-- 输出迁移统计
DO $$
DECLARE
  teacher_org_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO teacher_org_count FROM teacher_organization_relations;
  RAISE NOTICE '✓ 已迁移 % 个老师到组织关系表', teacher_org_count;
END $$;

-- ============================================================================
-- 7. 验证数据完整性
-- ============================================================================
DO $$
DECLARE
  student_count INTEGER;
  teacher_class_count INTEGER;
  teacher_org_count INTEGER;
  error_count INTEGER := 0;
BEGIN
  -- 统计学生数量
  SELECT COUNT(*) INTO student_count FROM student_class_relations;
  RAISE NOTICE '--------------------------------------------------';
  RAISE NOTICE '数据迁移统计：';
  RAISE NOTICE '--------------------------------------------------';
  RAISE NOTICE '学生-班级关系记录: % 条', student_count;

  -- 统计老师班级关系数量
  SELECT COUNT(*) INTO teacher_class_count FROM teacher_class_relations;
  RAISE NOTICE '老师-班级关系记录: % 条', teacher_class_count;

  -- 统计老师组织关系数量
  SELECT COUNT(*) INTO teacher_org_count FROM teacher_organization_relations;
  RAISE NOTICE '老师-组织关系记录: % 条', teacher_org_count;
  RAISE NOTICE '--------------------------------------------------';

  -- 检查是否有学生未关联到班级
  IF EXISTS (
    SELECT 1 FROM user_accounts ua
    JOIN organizations o ON ua.primary_organization_id = o.id
    WHERE ua.user_type = 'student' AND o.type = 'class'
    AND ua.id NOT IN (SELECT student_id FROM student_class_relations)
  ) THEN
    RAISE NOTICE '⚠ 警告：仍有学生未迁移到班级关系表';
    error_count := error_count + 1;
  END IF;

  -- 检查是否有专业负责人未迁移
  IF EXISTS (
    SELECT 1 FROM user_accounts ua
    JOIN organizations o ON ua.primary_organization_id = o.id
    WHERE ua.user_type = 'major_admin' AND o.type = 'major'
    AND ua.id NOT IN (SELECT teacher_id FROM teacher_organization_relations)
  ) THEN
    RAISE NOTICE '⚠ 警告：仍有专业负责人未迁移到组织关系表';
    error_count := error_count + 1;
  END IF;

  IF error_count = 0 THEN
    RAISE NOTICE '✓ 数据迁移完成，未发现异常';
  ELSE
    RAISE NOTICE '⚠ 发现 % 个警告，请检查数据', error_count;
  END IF;
END $$;
