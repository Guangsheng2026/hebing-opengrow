-- ============================================================================
-- 补充数据迁移脚本 - 班级关系系统和权限配置系统
-- 日期：2025-04-08
-- 说明：确保所有必要的表都已创建，补充缺失的表和索引
-- ============================================================================

-- 启用必要的扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. 检查并创建用户审核日志表
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(50),
  user_id VARCHAR(50) NOT NULL,
  
  action VARCHAR(50) NOT NULL, -- register, approve, reject, suspend, reactivate
  from_status VARCHAR(20),
  to_status VARCHAR(20),
  
  operator_id VARCHAR(50),
  operator_name VARCHAR(100),
  reason TEXT,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS user_audit_logs_user_id_idx ON user_audit_logs(user_id);
CREATE INDEX IF NOT EXISTS user_audit_logs_tenant_id_idx ON user_audit_logs(tenant_id);
CREATE INDEX IF NOT EXISTS user_audit_logs_action_idx ON user_audit_logs(action);

-- ============================================================================
-- 2. 检查并创建用户会话表
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_sessions (
  id VARCHAR(100) PRIMARY KEY,
  user_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50),
  
  access_token VARCHAR(500),
  refresh_token VARCHAR(500),
  
  device_type VARCHAR(50),
  device_info JSONB,
  ip_address VARCHAR(50),
  user_agent TEXT,
  
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_used_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS user_sessions_user_id_idx ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS user_sessions_tenant_id_idx ON user_sessions(tenant_id);
CREATE INDEX IF NOT EXISTS user_sessions_access_token_idx ON user_sessions(access_token);

-- ============================================================================
-- 3. 检查并创建学生-班级关系表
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

CREATE INDEX IF NOT EXISTS idx_student_class_student ON student_class_relations(student_id);
CREATE INDEX IF NOT EXISTS idx_student_class_class ON student_class_relations(class_id);
CREATE INDEX IF NOT EXISTS idx_student_class_status ON student_class_relations(status);
CREATE INDEX IF NOT EXISTS idx_student_class_enrollment_year ON student_class_relations(enrollment_year);

-- ============================================================================
-- 4. 检查并创建老师-班级关系表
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

CREATE INDEX IF NOT EXISTS idx_teacher_class_teacher ON teacher_class_relations(teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_class_class ON teacher_class_relations(class_id);
CREATE INDEX IF NOT EXISTS idx_teacher_class_role ON teacher_class_relations(role_type);
CREATE INDEX IF NOT EXISTS idx_teacher_class_course ON teacher_class_relations(course_id);
CREATE INDEX IF NOT EXISTS idx_teacher_class_semester ON teacher_class_relations(semester);

-- ============================================================================
-- 5. 检查并创建老师-组织关系表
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

CREATE INDEX IF NOT EXISTS idx_teacher_org_teacher ON teacher_organization_relations(teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_org_org ON teacher_organization_relations(organization_id);
CREATE INDEX IF NOT EXISTS idx_teacher_org_role ON teacher_organization_relations(role_type);

-- ============================================================================
-- 6. 检查并创建专业管理表
-- ============================================================================
CREATE TABLE IF NOT EXISTS major_managers (
  id VARCHAR(50) PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  major_id VARCHAR(50) NOT NULL,
  user_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  role_type VARCHAR(30) DEFAULT 'manager' CHECK (role_type IN ('owner', 'creator', 'manager', 'viewer')),
  permissions JSONB DEFAULT '["read","write","delete"]'::jsonb,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT uk_major_manager UNIQUE (major_id, user_id),
  CONSTRAINT fk_major_manager_major FOREIGN KEY (major_id) REFERENCES majors(id) ON DELETE CASCADE,
  CONSTRAINT fk_major_manager_user FOREIGN KEY (user_id) REFERENCES user_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_major_manager_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_major_managers_major ON major_managers(major_id);
CREATE INDEX IF NOT EXISTS idx_major_managers_user ON major_managers(user_id);
CREATE INDEX IF NOT EXISTS idx_major_managers_tenant ON major_managers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_major_managers_role ON major_managers(role_type);

-- ============================================================================
-- 7. 检查并修复 user_accounts 表结构
-- ============================================================================
-- 检查是否需要重命名 organization_id 为 primary_organization_id
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_accounts'
    AND column_name = 'organization_id'
    AND NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'user_accounts'
      AND column_name = 'primary_organization_id'
    )
  ) THEN
    ALTER TABLE user_accounts RENAME COLUMN organization_id TO primary_organization_id;
    COMMENT ON COLUMN user_accounts.primary_organization_id IS '主组织ID，用于显示和权限判断的默认组织';
    RAISE NOTICE '✓ 已重命名 user_accounts.organization_id 为 primary_organization_id';
  END IF;
END $$;

-- 添加缺失的字段（如果不存在）
DO $$
BEGIN
  -- 检查并添加 identity_type 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_accounts'
    AND column_name = 'identity_type'
  ) THEN
    ALTER TABLE user_accounts ADD COLUMN identity_type VARCHAR(20);
    RAISE NOTICE '✓ 已添加 user_accounts.identity_type 字段';
  END IF;

  -- 检查并添加 identity_number 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_accounts'
    AND column_name = 'identity_number'
  ) THEN
    ALTER TABLE user_accounts ADD COLUMN identity_number VARCHAR(50);
    RAISE NOTICE '✓ 已添加 user_accounts.identity_number 字段';
  END IF;

  -- 检查并添加 status_reason 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_accounts'
    AND column_name = 'status_reason'
  ) THEN
    ALTER TABLE user_accounts ADD COLUMN status_reason TEXT;
    RAISE NOTICE '✓ 已添加 user_accounts.status_reason 字段';
  END IF;

  -- 检查并添加 avatar 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_accounts'
    AND column_name = 'avatar'
  ) THEN
    ALTER TABLE user_accounts ADD COLUMN avatar VARCHAR(500);
    RAISE NOTICE '✓ 已添加 user_accounts.avatar 字段';
  END IF;
END $$;

-- ============================================================================
-- 8. 检查并修复 majors 表结构
-- ============================================================================
-- 添加缺失的字段（如果不存在）
DO $$
BEGIN
  -- 检查并添加 organization_id 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'majors'
    AND column_name = 'organization_id'
  ) THEN
    ALTER TABLE majors ADD COLUMN organization_id VARCHAR(50) REFERENCES organizations(id);
    RAISE NOTICE '✓ 已添加 majors.organization_id 字段';
  END IF;

  -- 检查并添加 category 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'majors'
    AND column_name = 'category'
  ) THEN
    ALTER TABLE majors ADD COLUMN category VARCHAR(50);
    RAISE NOTICE '✓ 已添加 majors.category 字段';
  END IF;

  -- 检查并添加 objectives 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'majors'
    AND column_name = 'objectives'
  ) THEN
    ALTER TABLE majors ADD COLUMN objectives TEXT;
    RAISE NOTICE '✓ 已添加 majors.objectives 字段';
  END IF;

  -- 检查并添加 requirements 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'majors'
    AND column_name = 'requirements'
  ) THEN
    ALTER TABLE majors ADD COLUMN requirements TEXT;
    RAISE NOTICE '✓ 已添加 majors.requirements 字段';
  END IF;

  -- 检查并添加 student_count 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'majors'
    AND column_name = 'student_count'
  ) THEN
    ALTER TABLE majors ADD COLUMN student_count INTEGER DEFAULT 0;
    RAISE NOTICE '✓ 已添加 majors.student_count 字段';
  END IF;

  -- 检查并添加 teacher_count 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'majors'
    AND column_name = 'teacher_count'
  ) THEN
    ALTER TABLE majors ADD COLUMN teacher_count INTEGER DEFAULT 0;
    RAISE NOTICE '✓ 已添加 majors.teacher_count 字段';
  END IF;
END $$;

-- ============================================================================
-- 9. 检查并修复 organizations 表结构
-- ============================================================================
-- 添加缺失的字段（如果不存在）
DO $$
BEGIN
  -- 检查并添加 leader_id 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'organizations'
    AND column_name = 'leader_id'
  ) THEN
    ALTER TABLE organizations ADD COLUMN leader_id VARCHAR(50) REFERENCES user_accounts(id);
    RAISE NOTICE '✓ 已添加 organizations.leader_id 字段';
  END IF;

  -- 检查并添加 order_index 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'organizations'
    AND column_name = 'order_index'
  ) THEN
    ALTER TABLE organizations ADD COLUMN order_index INTEGER DEFAULT 0;
    RAISE NOTICE '✓ 已添加 organizations.order_index 字段';
  END IF;
END $$;

-- ============================================================================
-- 10. 检查并修复 teaching_classes 表结构
-- ============================================================================
-- 如果表不存在，创建它
CREATE TABLE IF NOT EXISTS teaching_classes (
  id VARCHAR(50) PRIMARY KEY,
  tenant_id VARCHAR(50) NOT NULL,
  organization_id VARCHAR(50) REFERENCES organizations(id),
  name VARCHAR(200) NOT NULL,
  code VARCHAR(50),
  grade INTEGER,
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_teaching_classes_tenant ON teaching_classes(tenant_id);
CREATE INDEX IF NOT EXISTS idx_teaching_classes_org ON teaching_classes(organization_id);

-- ============================================================================
-- 11. 数据完整性验证
-- ============================================================================
DO $$
DECLARE
  error_count INTEGER := 0;
BEGIN
  RAISE NOTICE '========================================';
  RAISE NOTICE '数据完整性验证';
  RAISE NOTICE '========================================';

  -- 验证关键表是否存在
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'student_class_relations') THEN
    RAISE NOTICE '✗ 缺失表: student_class_relations';
    error_count := error_count + 1;
  ELSE
    RAISE NOTICE '✓ student_class_relations 表存在';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'teacher_class_relations') THEN
    RAISE NOTICE '✗ 缺失表: teacher_class_relations';
    error_count := error_count + 1;
  ELSE
    RAISE NOTICE '✓ teacher_class_relations 表存在';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'teacher_organization_relations') THEN
    RAISE NOTICE '✗ 缺失表: teacher_organization_relations';
    error_count := error_count + 1;
  ELSE
    RAISE NOTICE '✓ teacher_organization_relations 表存在';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'major_managers') THEN
    RAISE NOTICE '✗ 缺失表: major_managers';
    error_count := error_count + 1;
  ELSE
    RAISE NOTICE '✓ major_managers 表存在';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_audit_logs') THEN
    RAISE NOTICE '✗ 缺失表: user_audit_logs';
    error_count := error_count + 1;
  ELSE
    RAISE NOTICE '✓ user_audit_logs 表存在';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_sessions') THEN
    RAISE NOTICE '✗ 缺失表: user_sessions';
    error_count := error_count + 1;
  ELSE
    RAISE NOTICE '✓ user_sessions 表存在';
  END IF;

  RAISE NOTICE '========================================';
  IF error_count = 0 THEN
    RAISE NOTICE '✓ 所有表验证通过，迁移完成';
  ELSE
    RAISE NOTICE '✗ 发现 % 个缺失的表', error_count;
  END IF;
  RAISE NOTICE '========================================';
END $$;
