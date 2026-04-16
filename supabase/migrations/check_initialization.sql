-- ============================================================
-- 系统初始化检查脚本
-- 用于验证系统是否可以正常初始化平台管理员
-- ============================================================

-- 检查 user_accounts 表结构
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'user_accounts'
ORDER BY ordinal_position;

-- 检查是否有 user_type 字段
SELECT EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_name = 'user_accounts' AND column_name = 'user_type'
) AS has_user_type_field;

-- 检查 roles 表是否存在
SELECT EXISTS (
  SELECT 1 FROM information_schema.tables
  WHERE table_name = 'roles'
) AS roles_table_exists;

-- 检查是否有 platform_admin 角色
SELECT * FROM roles WHERE code = 'platform_admin';

-- 检查是否已存在平台管理员
SELECT * FROM user_accounts WHERE user_type = 'platform_admin';

-- 检查 user_roles 表结构
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'user_roles'
ORDER BY ordinal_position;
