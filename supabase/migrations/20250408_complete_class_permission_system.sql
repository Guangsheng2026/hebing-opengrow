-- ============================================================================
-- 数据迁移脚本 - 班级关系系统和权限配置系统（完整版）
-- 日期：2025-04-08
-- 说明：创建和修复班级关系系统、权限配置系统的所有必要表和字段
-- 使用方法: psql -h localhost -U postgres -d ai_teaching -f 20250408_complete_class_permission_system.sql
-- ============================================================================

-- 启用必要的扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 第一部分：用户认证和会话管理
-- ============================================================================

-- 1. 用户审核日志表
CREATE TABLE IF NOT EXISTS user_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(50),
  user_id VARCHAR(50) NOT NULL,
  
  action VARCHAR(50) NOT NULL,
  from_status VARCHAR(20),
  to_status VARCHAR(20),
  
  operator_id VARCHAR(50),
  operator_name VARCHAR(100),
  reason TEXT,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_audit_logs_user ON user_audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_user_audit_logs_tenant ON user_audit_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_user_audit_logs_action ON user_audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_user_audit_logs_created ON user_audit_logs(created_at DESC);

-- 2. 用户会话表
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
  last_used_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_tenant ON user_sessions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_access_token ON user_sessions(access_token);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires ON user_sessions(expires_at);

-- ============================================================================
-- 第二部分：班级关系系统
-- ============================================================================

-- 3. 学生-班级关系表（每个学生固定属于一个班级）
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
  left_at TIMESTAMP,
  CONSTRAINT uk_student_class_student UNIQUE (student_id),
  CONSTRAINT fk_scr_student FOREIGN KEY (student_id) REFERENCES user_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_scr_class FOREIGN KEY (class_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_scr_student ON student_class_relations(student_id);
CREATE INDEX IF NOT EXISTS idx_scr_class ON student_class_relations(class_id);
CREATE INDEX IF NOT EXISTS idx_scr_status ON student_class_relations(status);
CREATE INDEX IF NOT EXISTS idx_scr_year ON student_class_relations(enrollment_year);

-- 4. 老师-班级关系表（支持多角色）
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
  CONSTRAINT fk_tcr_teacher FOREIGN KEY (teacher_id) REFERENCES user_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_tcr_class FOREIGN KEY (class_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_tcr_course FOREIGN KEY (course_id) REFERENCES textbooks(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_tcr_teacher ON teacher_class_relations(teacher_id);
CREATE INDEX IF NOT EXISTS idx_tcr_class ON teacher_class_relations(class_id);
CREATE INDEX IF NOT EXISTS idx_tcr_role ON teacher_class_relations(role_type);
CREATE INDEX IF NOT EXISTS idx_tcr_course ON teacher_class_relations(course_id);
CREATE INDEX IF NOT EXISTS idx_tcr_semester ON teacher_class_relations(semester);
CREATE INDEX IF NOT EXISTS idx_tcr_primary ON teacher_class_relations(is_primary) WHERE is_primary = TRUE;

-- 5. 老师-组织关系表（支持管理角色）
CREATE TABLE IF NOT EXISTS teacher_organization_relations (
  id VARCHAR(50) PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  teacher_id VARCHAR(50) NOT NULL,
  organization_id VARCHAR(50) NOT NULL,
  role_type VARCHAR(30) NOT NULL CHECK (role_type IN ('major_admin', 'college_admin', 'department_head', 'dean')),
  is_primary BOOLEAN DEFAULT FALSE,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT uk_tor_org_role UNIQUE (teacher_id, organization_id, role_type),
  CONSTRAINT fk_tor_teacher FOREIGN KEY (teacher_id) REFERENCES user_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_tor_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tor_teacher ON teacher_organization_relations(teacher_id);
CREATE INDEX IF NOT EXISTS idx_tor_org ON teacher_organization_relations(organization_id);
CREATE INDEX IF NOT EXISTS idx_tor_role ON teacher_organization_relations(role_type);
CREATE INDEX IF NOT EXISTS idx_tor_primary ON teacher_organization_relations(is_primary) WHERE is_primary = TRUE;

-- ============================================================================
-- 第三部分：权限配置系统
-- ============================================================================

-- 6. 专业管理表
CREATE TABLE IF NOT EXISTS major_managers (
  id VARCHAR(50) PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  major_id VARCHAR(50) NOT NULL,
  user_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  role_type VARCHAR(30) DEFAULT 'manager' CHECK (role_type IN ('owner', 'creator', 'manager', 'viewer')),
  permissions JSONB DEFAULT '["read","write","delete","manage_managers"]'::jsonb,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT uk_mm_major_user UNIQUE (major_id, user_id),
  CONSTRAINT fk_mm_major FOREIGN KEY (major_id) REFERENCES majors(id) ON DELETE CASCADE,
  CONSTRAINT fk_mm_user FOREIGN KEY (user_id) REFERENCES user_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_mm_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mm_major ON major_managers(major_id);
CREATE INDEX IF NOT EXISTS idx_mm_user ON major_managers(user_id);
CREATE INDEX IF NOT EXISTS idx_mm_tenant ON major_managers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_mm_role ON major_managers(role_type);

-- ============================================================================
-- 第四部分：字段修复和补充
-- ============================================================================

-- 7. 修复 user_accounts 表结构
DO $$
BEGIN
  -- 检查并添加 identity_type 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_accounts'
    AND column_name = 'identity_type'
  ) THEN
    ALTER TABLE user_accounts ADD COLUMN identity_type VARCHAR(20);
    RAISE NOTICE '✓ 已添加 user_accounts.identity_type';
  END IF;

  -- 检查并添加 identity_number 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_accounts'
    AND column_name = 'identity_number'
  ) THEN
    ALTER TABLE user_accounts ADD COLUMN identity_number VARCHAR(50);
    RAISE NOTICE '✓ 已添加 user_accounts.identity_number';
  END IF;

  -- 检查并添加 status_reason 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_accounts'
    AND column_name = 'status_reason'
  ) THEN
    ALTER TABLE user_accounts ADD COLUMN status_reason TEXT;
    RAISE NOTICE '✓ 已添加 user_accounts.status_reason';
  END IF;

  -- 检查并添加 avatar 字段（替代 avatar_url）
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_accounts'
    AND column_name = 'avatar'
  ) THEN
    ALTER TABLE user_accounts ADD COLUMN avatar VARCHAR(500);
    RAISE NOTICE '✓ 已添加 user_accounts.avatar';
  END IF;
END $$;

-- 8. 修复 majors 表结构
DO $$
BEGIN
  -- 检查并添加 organization_id 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'majors'
    AND column_name = 'organization_id'
  ) THEN
    ALTER TABLE majors ADD COLUMN organization_id VARCHAR(50);
    -- 添加外键约束
    ALTER TABLE majors 
      ADD CONSTRAINT fk_majors_organization 
      FOREIGN KEY (organization_id) REFERENCES organizations(id) 
      ON DELETE SET NULL;
    RAISE NOTICE '✓ 已添加 majors.organization_id';
  END IF;

  -- 检查并添加 category 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'majors'
    AND column_name = 'category'
  ) THEN
    ALTER TABLE majors ADD COLUMN category VARCHAR(50);
    RAISE NOTICE '✓ 已添加 majors.category';
  END IF;

  -- 检查并添加 objectives 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'majors'
    AND column_name = 'objectives'
  ) THEN
    ALTER TABLE majors ADD COLUMN objectives TEXT;
    RAISE NOTICE '✓ 已添加 majors.objectives';
  END IF;

  -- 检查并添加 requirements 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'majors'
    AND column_name = 'requirements'
  ) THEN
    ALTER TABLE majors ADD COLUMN requirements TEXT;
    RAISE NOTICE '✓ 已添加 majors.requirements';
  END IF;

  -- 检查并添加 student_count 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'majors'
    AND column_name = 'student_count'
  ) THEN
    ALTER TABLE majors ADD COLUMN student_count INTEGER DEFAULT 0;
    RAISE NOTICE '✓ 已添加 majors.student_count';
  END IF;

  -- 检查并添加 teacher_count 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'majors'
    AND column_name = 'teacher_count'
  ) THEN
    ALTER TABLE majors ADD COLUMN teacher_count INTEGER DEFAULT 0;
    RAISE NOTICE '✓ 已添加 majors.teacher_count';
  END IF;
END $$;

-- 9. 修复 organizations 表结构
DO $$
BEGIN
  -- 检查并添加 leader_id 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'organizations'
    AND column_name = 'leader_id'
  ) THEN
    ALTER TABLE organizations ADD COLUMN leader_id VARCHAR(50);
    -- 添加外键约束
    ALTER TABLE organizations 
      ADD CONSTRAINT fk_organizations_leader 
      FOREIGN KEY (leader_id) REFERENCES user_accounts(id) 
      ON DELETE SET NULL;
    RAISE NOTICE '✓ 已添加 organizations.leader_id';
  END IF;

  -- 检查并添加 order_index 字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'organizations'
    AND column_name = 'order_index'
  ) THEN
    ALTER TABLE organizations ADD COLUMN order_index INTEGER DEFAULT 0;
    RAISE NOTICE '✓ 已添加 organizations.order_index';
  END IF;
END $$;

-- 10. 确保 teaching_classes 表存在
CREATE TABLE IF NOT EXISTS teaching_classes (
  id VARCHAR(50) PRIMARY KEY,
  tenant_id VARCHAR(50) NOT NULL,
  organization_id VARCHAR(50),
  name VARCHAR(200) NOT NULL,
  code VARCHAR(50),
  grade INTEGER,
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT fk_teaching_classes_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_teaching_classes_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_teaching_classes_tenant ON teaching_classes(tenant_id);
CREATE INDEX IF NOT EXISTS idx_teaching_classes_org ON teaching_classes(organization_id);
CREATE INDEX IF NOT EXISTS idx_teaching_classes_code ON teaching_classes(code);

-- ============================================================================
-- 第五部分：数据完整性验证
-- ============================================================================
DO $$
DECLARE
  error_count INTEGER := 0;
  warning_count INTEGER := 0;
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '============================================================';
  RAISE NOTICE '数据完整性验证报告';
  RAISE NOTICE '============================================================';
  RAISE NOTICE '';

  -- 检查关键表是否存在
  DECLARE 
    tables_to_check TEXT[] := ARRAY[
      'student_class_relations', 
      'teacher_class_relations', 
      'teacher_organization_relations', 
      'major_managers', 
      'user_audit_logs', 
      'user_sessions',
      'user_accounts',
      'majors',
      'organizations',
      'tenants',
      'teaching_classes'
    ];
    table_name TEXT;
  BEGIN
    FOREACH table_name IN ARRAY tables_to_check
    LOOP
      IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = table_name) THEN
        RAISE NOTICE '✗ 缺失表: %', table_name;
        error_count := error_count + 1;
      ELSE
        RAISE NOTICE '✓ 表存在: %', table_name;
      END IF;
    END LOOP;
  END;

  RAISE NOTICE '';
  RAISE NOTICE '============================================================';
  
  -- 检查关键表记录数
  RAISE NOTICE '数据统计：';
  RAISE NOTICE '============================================================';
  
  EXECUTE format('SELECT COUNT(*) as cnt FROM student_class_relations') INTO result;
  RAISE NOTICE 'student_class_relations: % 条', result.cnt;
  
  EXECUTE format('SELECT COUNT(*) as cnt FROM teacher_class_relations') INTO result;
  RAISE NOTICE 'teacher_class_relations: % 条', result.cnt;
  
  EXECUTE format('SELECT COUNT(*) as cnt FROM teacher_organization_relations') INTO result;
  RAISE NOTICE 'teacher_organization_relations: % 条', result.cnt;
  
  EXECUTE format('SELECT COUNT(*) as cnt FROM major_managers') INTO result;
  RAISE NOTICE 'major_managers: % 条', result.cnt;
  
  EXECUTE format('SELECT COUNT(*) as cnt FROM user_accounts') INTO result;
  RAISE NOTICE 'user_accounts: % 条', result.cnt;
  
  EXECUTE format('SELECT COUNT(*) as cnt FROM majors') INTO result;
  RAISE NOTICE 'majors: % 条', result.cnt;
  
  EXECUTE format('SELECT COUNT(*) as cnt FROM organizations') INTO result;
  RAISE NOTICE 'organizations: % 条', result.cnt;

  RAISE NOTICE '';
  RAISE NOTICE '============================================================';
  
  IF error_count = 0 THEN
    RAISE NOTICE '✓ 数据迁移完成，所有表验证通过';
  ELSE
    RAISE NOTICE '✗ 发现 % 个缺失的表，请检查脚本', error_count;
  END IF;
  
  RAISE NOTICE '============================================================';
  
END $$;
