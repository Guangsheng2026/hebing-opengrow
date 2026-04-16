-- ============================================================
-- 修复初始化问题的迁移脚本
-- 用于修复缺少 user_type 字段和角色数据的问题
-- ============================================================

-- 1. 添加 user_type 字段（如果不存在）
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'user_accounts' AND column_name = 'user_type'
    ) THEN
        ALTER TABLE user_accounts ADD COLUMN user_type VARCHAR(20) DEFAULT 'user';
        CREATE INDEX IF NOT EXISTS user_accounts_user_type_idx ON user_accounts(user_type);
    END IF;
END $$;

-- 2. 添加 nickname 字段（如果不存在）
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'user_accounts' AND column_name = 'nickname'
    ) THEN
        ALTER TABLE user_accounts ADD COLUMN nickname VARCHAR(50);
    END IF;
END $$;

-- 3. 插入系统角色（如果不存在）
INSERT INTO roles (id, tenant_id, name, code, description, level)
VALUES
  ('role_platform_admin', NULL, '平台超级管理员', 'platform_admin', '平台最高权限管理员，可管理所有租户', 1),
  ('role_tenant_admin', NULL, '学校管理员', 'tenant_admin', '租户（学校）管理员，管理本校所有事务', 100),
  ('role_college_admin', NULL, '学院管理员', 'college_admin', '学院级管理员，管理本院事务', 200),
  ('role_major_admin', NULL, '专业负责人', 'major_admin', '专业级管理员，管理本专业事务', 300),
  ('role_teacher', NULL, '教师', 'teacher', '教师，管理自己的课程和学生', 500),
  ('role_student', NULL, '学生', 'student', '学生，查看和参与学习', 1000)
ON CONFLICT (id) DO NOTHING;

-- 验证修复结果
SELECT
    'user_type 字段' as check_item,
    EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'user_accounts' AND column_name = 'user_type'
    ) as is_fixed
UNION ALL
SELECT
    'nickname 字段' as check_item,
    EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'user_accounts' AND column_name = 'nickname'
    ) as is_fixed
UNION ALL
SELECT
    'platform_admin 角色' as check_item,
    EXISTS (SELECT 1 FROM roles WHERE code = 'platform_admin') as is_fixed;
