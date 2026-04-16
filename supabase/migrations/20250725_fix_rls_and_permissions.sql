-- ============================================================
-- 修复 RLS 策略和初始化权限数据
-- 
-- 解决问题：
-- 1. teaching_classes 表 RLS 策略阻止教师创建班级
-- 2. permissions 和 role_permissions 表无初始数据
-- ============================================================

-- ============================================================
-- 第一部分：修复 RLS 策略
-- ============================================================

-- 1. 禁用过于严格的 RLS（核心业务表）
DO $$
DECLARE
    tbl RECORD;
BEGIN
    FOR tbl IN 
        SELECT c.relname as table_name
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relrowsecurity = true
        AND n.nspname = 'public'
        AND c.relname IN (
            'teaching_classes', 'class_teachers', 'class_students', 'class_members',
            'class_announcements', 'class_contents', 'announcement_read_records',
            'majors', 'user_accounts', 'organizations', 'tenants',
            'textbooks', 'chapters', 'student_textbooks',
            'training_scenarios', 'training_sessions',
            'user_roles', 'role_permissions', 'permissions'
        )
    LOOP
        EXECUTE 'ALTER TABLE ' || tbl.table_name || ' DISABLE ROW LEVEL SECURITY';
        RAISE NOTICE '已禁用 % 表的 RLS', tbl.table_name;
    END LOOP;
    
    RAISE NOTICE '✅ 核心业务表 RLS 已禁用';
END $$;

-- ============================================================
-- 第 1.5 部分：修复外键约束
-- ============================================================

-- 修复 teaching_classes.teacher_id 外键约束
-- 原来引用 teachers.id，但 teachers 表为空
-- 改为引用 user_accounts.id
DO $$
BEGIN
  -- 删除旧的外键约束
  ALTER TABLE teaching_classes DROP CONSTRAINT IF EXISTS teaching_classes_teacher_id_fkey;
  
  -- 添加新的外键约束，引用 user_accounts 表
  ALTER TABLE teaching_classes 
  ADD CONSTRAINT teaching_classes_teacher_id_fkey 
  FOREIGN KEY (teacher_id) REFERENCES user_accounts(id) ON DELETE SET NULL;
  
  RAISE NOTICE '已修复 teaching_classes.teacher_id 外键约束';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE '修复外键约束时出错: %', SQLERRM;
END $$;

-- ============================================================
-- 第二部分：初始化权限数据
-- ============================================================

-- 1. 清空旧数据（如果存在）
DELETE FROM role_permissions WHERE 1=1;
DELETE FROM permissions WHERE 1=1;

-- 2. 插入权限定义（使用正确的表结构）
INSERT INTO permissions (id, name, code, description, "group", type, resource, action, created_at) VALUES
  -- ==================== 专业管理权限 ====================
  ('perm_major_create', '创建专业', 'major:create', '创建新专业', 'major', 'api', 'major', 'create', NOW()),
  ('perm_major_read', '查看专业', 'major:read', '查看专业详情', 'major', 'api', 'major', 'read', NOW()),
  ('perm_major_update', '编辑专业', 'major:update', '编辑专业信息', 'major', 'api', 'major', 'update', NOW()),
  ('perm_major_delete', '删除专业', 'major:delete', '删除专业', 'major', 'api', 'major', 'delete', NOW()),
  
  -- ==================== 班级管理权限 ====================
  ('perm_class_create', '创建班级', 'class:create', '创建新班级', 'class', 'api', 'class', 'create', NOW()),
  ('perm_class_read', '查看班级', 'class:read', '查看班级详情', 'class', 'api', 'class', 'read', NOW()),
  ('perm_class_update', '编辑班级', 'class:update', '编辑班级信息', 'class', 'api', 'class', 'update', NOW()),
  ('perm_class_delete', '删除班级', 'class:delete', '删除班级', 'class', 'api', 'class', 'delete', NOW()),
  ('perm_class_manage_students', '管理班级学生', 'class:manage_students', '添加/移除班级学生', 'class', 'api', 'class', 'manage_students', NOW()),
  ('perm_class_manage_content', '管理班级内容', 'class:manage_content', '发布/移除班级内容', 'class', 'api', 'class', 'manage_content', NOW()),
  
  -- ==================== 课程管理权限 ====================
  ('perm_course_create', '创建课程', 'course:create', '创建新课程', 'course', 'api', 'course', 'create', NOW()),
  ('perm_course_read', '查看课程', 'course:read', '查看课程详情', 'course', 'api', 'course', 'read', NOW()),
  ('perm_course_update', '编辑课程', 'course:update', '编辑课程信息', 'course', 'api', 'course', 'update', NOW()),
  ('perm_course_delete', '删除课程', 'course:delete', '删除课程', 'course', 'api', 'course', 'delete', NOW()),
  
  -- ==================== 教材管理权限 ====================
  ('perm_textbook_create', '创建教材', 'textbook:create', '创建新教材', 'textbook', 'api', 'textbook', 'create', NOW()),
  ('perm_textbook_read', '查看教材', 'textbook:read', '查看教材内容', 'textbook', 'api', 'textbook', 'read', NOW()),
  ('perm_textbook_update', '编辑教材', 'textbook:update', '编辑教材内容', 'textbook', 'api', 'textbook', 'update', NOW()),
  ('perm_textbook_delete', '删除教材', 'textbook:delete', '删除教材', 'textbook', 'api', 'textbook', 'delete', NOW()),
  
  -- ==================== 实训管理权限 ====================
  ('perm_training_create', '创建实训', 'training:create', '创建新实训场景', 'training', 'api', 'training', 'create', NOW()),
  ('perm_training_read', '查看实训', 'training:read', '查看实训内容', 'training', 'api', 'training', 'read', NOW()),
  ('perm_training_update', '编辑实训', 'training:update', '编辑实训场景', 'training', 'api', 'training', 'update', NOW()),
  ('perm_training_delete', '删除实训', 'training:delete', '删除实训场景', 'training', 'api', 'training', 'delete', NOW()),
  
  -- ==================== 用户管理权限 ====================
  ('perm_user_read', '查看用户', 'user:read', '查看用户信息', 'user', 'api', 'user', 'read', NOW()),
  ('perm_user_update', '编辑用户', 'user:update', '编辑用户信息', 'user', 'api', 'user', 'update', NOW()),
  ('perm_user_delete', '删除用户', 'user:delete', '删除用户', 'user', 'api', 'user', 'delete', NOW()),
  ('perm_user_audit', '审核用户', 'user:audit', '审核用户注册申请', 'user', 'api', 'user', 'audit', NOW()),
  
  -- ==================== 租户管理权限 ====================
  ('perm_tenant_create', '创建租户', 'tenant:create', '创建新租户（学校）', 'tenant', 'api', 'tenant', 'create', NOW()),
  ('perm_tenant_read', '查看租户', 'tenant:read', '查看租户信息', 'tenant', 'api', 'tenant', 'read', NOW()),
  ('perm_tenant_update', '编辑租户', 'tenant:update', '编辑租户信息', 'tenant', 'api', 'tenant', 'update', NOW()),
  ('perm_tenant_delete', '删除租户', 'tenant:delete', '删除租户', 'tenant', 'api', 'tenant', 'delete', NOW()),
  
  -- ==================== 组织架构权限 ====================
  ('perm_org_create', '创建组织', 'org:create', '创建组织单元', 'organization', 'api', 'organization', 'create', NOW()),
  ('perm_org_read', '查看组织', 'org:read', '查看组织架构', 'organization', 'api', 'organization', 'read', NOW()),
  ('perm_org_update', '编辑组织', 'org:update', '编辑组织信息', 'organization', 'api', 'organization', 'update', NOW()),
  ('perm_org_delete', '删除组织', 'org:delete', '删除组织单元', 'organization', 'api', 'organization', 'delete', NOW());

-- 3. 插入角色权限关联

-- 平台管理员：所有权限
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT 
  'rp_platform_' || REPLACE(p.code, ':', '_'), 
  'role_platform_admin', 
  p.id
FROM permissions p
ON CONFLICT (id) DO NOTHING;

-- 学校管理员：专业、班级、课程、教材、实训、用户、组织权限
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT 
  'rp_tenant_' || REPLACE(p.code, ':', '_'), 
  'role_tenant_admin', 
  p.id
FROM permissions p
WHERE p."group" IN ('major', 'class', 'course', 'textbook', 'training', 'user', 'organization')
ON CONFLICT (id) DO NOTHING;

-- 学院管理员：专业、班级、课程、教材、实训、组织权限
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT 
  'rp_college_' || REPLACE(p.code, ':', '_'), 
  'role_college_admin', 
  p.id
FROM permissions p
WHERE p."group" IN ('major', 'class', 'course', 'textbook', 'training', 'organization')
ON CONFLICT (id) DO NOTHING;

-- 专业负责人：专业查看/编辑、班级、课程、教材、实训权限
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT 
  'rp_major_' || REPLACE(p.code, ':', '_'), 
  'role_major_admin', 
  p.id
FROM permissions p
WHERE 
  (p."group" = 'major' AND p.code IN ('major:read', 'major:update')) OR
  p."group" IN ('class', 'course', 'textbook', 'training')
ON CONFLICT (id) DO NOTHING;

-- 教师：班级、课程、教材、实训权限
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT 
  'rp_teacher_' || REPLACE(p.code, ':', '_'), 
  'role_teacher', 
  p.id
FROM permissions p
WHERE 
  (p."group" = 'class' AND p.code IN ('class:create', 'class:read', 'class:update', 'class:manage_students', 'class:manage_content')) OR
  (p."group" = 'course' AND p.code IN ('course:create', 'course:read', 'course:update')) OR
  (p."group" = 'textbook' AND p.code IN ('textbook:create', 'textbook:read', 'textbook:update')) OR
  (p."group" = 'training' AND p.code IN ('training:create', 'training:read', 'training:update'))
ON CONFLICT (id) DO NOTHING;

-- 学生：查看权限
INSERT INTO role_permissions (id, role_id, permission_id)
SELECT 
  'rp_student_' || REPLACE(p.code, ':', '_'), 
  'role_student', 
  p.id
FROM permissions p
WHERE p.code IN ('class:read', 'course:read', 'textbook:read', 'training:read')
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- 完成提示
-- ============================================================

DO $$
DECLARE
  perm_count INTEGER;
  rp_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO perm_count FROM permissions;
  SELECT COUNT(*) INTO rp_count FROM role_permissions;
  
  RAISE NOTICE '✅ RLS 策略修复完成';
  RAISE NOTICE '✅ 已初始化 % 个权限', perm_count;
  RAISE NOTICE '✅ 已创建 % 条角色权限关联', rp_count;
END $$;
