-- ============================================================
-- AI智能教学平台 - 完整初始化数据脚本
-- 用于插入系统运行所需的默认数据
-- 使用方法: psql -h localhost -U postgres -d ai_teaching -f 20250703_seed_initial_data.sql
-- ============================================================

-- ============================================================
-- 1. 默认租户数据
-- ============================================================

-- 插入默认租户（示例学校）
INSERT INTO tenants (id, name, code, logo_url, description, domain, status, settings)
VALUES
  ('tenant_default', '格物教育示范校', 'DEMO_SCHOOL', NULL, 'AI智能教学平台示范学校', 'demo.ai-teaching.com', 'active', '{"features": {"obe": true, "training": true, "open_mic": true}}'::jsonb)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  code = EXCLUDED.code,
  description = EXCLUDED.description;

-- ============================================================
-- 2. 组织架构数据
-- ============================================================

-- 插入默认组织架构
INSERT INTO organizations (id, tenant_id, parent_id, name, type, code, level, path, description)
VALUES
  -- 学校根节点
  ('org_school', 'tenant_default', NULL, '格物教育示范校', 'school', 'SCHOOL', 1, '/SCHOOL', '学校组织'),

  -- 学院
  ('org_college_computer', 'tenant_default', 'org_school', '计算机学院', 'college', 'CS', 2, '/SCHOOL/CS', '计算机科学与技术学院'),
  ('org_college_math', 'tenant_default', 'org_school', '数学学院', 'college', 'MATH', 2, '/SCHOOL/MATH', '数学学院'),
  ('org_college_engineering', 'tenant_default', 'org_school', '工程学院', 'college', 'ENG', 2, '/SCHOOL/ENG', '工程学院'),

  -- 专业
  ('org_major_software', 'tenant_default', 'org_college_computer', '软件工程专业', 'major', 'SE', 3, '/SCHOOL/CS/SE', '软件工程专业'),
  ('org_major_ai', 'tenant_default', 'org_college_computer', '人工智能专业', 'major', 'AI', 3, '/SCHOOL/CS/AI', '人工智能专业'),
  ('org_major_math', 'tenant_default', 'org_college_math', '应用数学专业', 'major', 'AM', 3, '/SCHOOL/MATH/AM', '应用数学专业'),
  ('org_major_civil', 'tenant_default', 'org_college_engineering', '土木工程专业', 'major', 'CE', 3, '/SCHOOL/ENG/CE', '土木工程专业'),

  -- 班级
  ('org_class_se_2023_1', 'tenant_default', 'org_major_software', '软件工程23级1班', 'class', 'SE202301', 4, '/SCHOOL/CS/SE/SE202301', '软件工程23级1班'),
  ('org_class_se_2023_2', 'tenant_default', 'org_major_software', '软件工程23级2班', 'class', 'SE202302', 4, '/SCHOOL/CS/SE/SE202302', '软件工程23级2班'),
  ('org_class_ai_2023_1', 'tenant_default', 'org_major_ai', '人工智能23级1班', 'class', 'AI202301', 4, '/SCHOOL/CS/AI/AI202301', '人工智能23级1班')
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description;

-- ============================================================
-- 3. 角色数据（已在主迁移脚本中插入，此处验证）
-- ============================================================

-- 验证系统角色是否存在，不存在则插入
INSERT INTO roles (id, tenant_id, name, code, description, level)
VALUES
  ('role_platform_admin', NULL, '平台超级管理员', 'platform_admin', '平台最高权限管理员，可管理所有租户', 1),
  ('role_tenant_admin', NULL, '学校管理员', 'tenant_admin', '租户（学校）管理员，管理本校所有事务', 100),
  ('role_college_admin', NULL, '学院管理员', 'college_admin', '学院级管理员，管理本院事务', 200),
  ('role_major_admin', NULL, '专业负责人', 'major_admin', '专业级管理员，管理本专业事务', 300),
  ('role_teacher', NULL, '教师', 'teacher', '教师，管理自己的课程和学生', 500),
  ('role_student', NULL, '学生', 'student', '学生，查看和参与学习', 1000)
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- 4. 测试数据（不包含用户，用户通过界面创建）
-- ============================================================
-- 5. 示例班级数据
-- ============================================================

-- 插入示例班级
INSERT INTO teaching_classes (id, name, description, join_code, tenant_id, creator_id)
VALUES
  (
    gen_random_uuid(),
    '软件工程23级1班',
    '软件工程专业23级1班',
    'A1B2C3D4',
    'tenant_default',
    (SELECT id FROM user_accounts WHERE email = 'teacher1@demo.com' LIMIT 1)
  ),
  (
    gen_random_uuid(),
    '人工智能23级1班',
    '人工智能专业23级1班',
    'E5F6G7H8',
    'tenant_default',
    (SELECT id FROM user_accounts WHERE email = 'teacher2@demo.com' LIMIT 1)
  )
ON CONFLICT (join_code) DO NOTHING;

-- ============================================================
-- 6. 示例教材数据
-- ============================================================

-- 注意：需要先确保用户表有对应的教师记录
INSERT INTO textbooks (
  id, title, description, cover_url, author_id, status,
  language, metadata, access_code, tenant_id
)
VALUES
  (
    gen_random_uuid(),
    '软件工程导论',
    '软件工程专业基础教材，介绍软件开发的基本概念、方法和工具。',
    NULL,
    (SELECT id FROM users WHERE nickname = '李老师' LIMIT 1),
    'published',
    'zh-CN',
    '{"level": "undergraduate", "hours": 64}'::jsonb,
    'BOOK001',
    'tenant_default'
  ),
  (
    gen_random_uuid(),
    '人工智能基础',
    '人工智能专业入门教材，介绍机器学习、深度学习等核心概念。',
    NULL,
    (SELECT id FROM users WHERE nickname = '王老师' LIMIT 1),
    'published',
    'zh-CN',
    '{"level": "undergraduate", "hours": 48}'::jsonb,
    'BOOK002',
    'tenant_default'
  )
ON CONFLICT (access_code) DO NOTHING;

-- ============================================================
-- 7. 示例作业数据
-- ============================================================

-- 插入示例作业
INSERT INTO assignments (
  id, title, description, type, questions, time_limit, pass_score,
  creator_id, tenant_id
)
VALUES
  (
    gen_random_uuid(),
    '软件工程第一次作业',
    '软件开发基础概念测试',
    'homework',
    '[
      {
        "id": 1,
        "type": "choice",
        "question": "软件开发生命周期不包括哪个阶段？",
        "options": ["需求分析", "系统设计", "编码实现", "硬件维护"],
        "answer": 3,
        "score": 10
      },
      {
        "id": 2,
        "type": "choice",
        "question": "敏捷开发的核心价值观是什么？",
        "options": ["文档优先", "代码优先", "人和交互高于流程和工具", "流程优先"],
        "answer": 2,
        "score": 10
      }
    ]'::jsonb,
    60,
    60,
    (SELECT id FROM users WHERE nickname = '李老师' LIMIT 1),
    'tenant_default'
  )
ON CONFLICT DO NOTHING;

-- ============================================================
-- 8. 示例公告数据
-- ============================================================

-- 插入示例公告
INSERT INTO class_announcements (
  id, class_id, author_id, title, content
)
VALUES
  (
    gen_random_uuid(),
    (SELECT id FROM teaching_classes WHERE join_code = 'A1B2C3D4' LIMIT 1),
    (SELECT id FROM user_accounts WHERE email = 'teacher1@demo.com' LIMIT 1),
    '开学通知',
    '各位同学，本学期将于9月1日正式开始，请按时到校报到。'
  )
ON CONFLICT DO NOTHING;

-- ============================================================
-- 初始化完成报告
-- ============================================================

-- 统计插入的数据
SELECT '=== 初始化数据报告 ===' AS report_section;

SELECT
  '租户' AS data_type,
  COUNT(*) AS count
FROM tenants
UNION ALL
SELECT
  '组织架构',
  COUNT(*)
FROM organizations
UNION ALL
SELECT
  '用户账号',
  COUNT(*)
FROM user_accounts
UNION ALL
SELECT
  '角色',
  COUNT(*)
FROM roles
UNION ALL
SELECT
  '班级',
  COUNT(*)
FROM teaching_classes
UNION ALL
SELECT
  '教材',
  COUNT(*)
FROM textbooks
UNION ALL
SELECT
  '作业',
  COUNT(*)
FROM assignments
UNION ALL
SELECT
  '公告',
  COUNT(*)
FROM class_announcements;

-- 显示示例账号信息
SELECT '=== 示例账号信息 ===' AS info_section;

SELECT
  email,
  nickname,
  real_name,
  user_type,
  '密码默认为: password123（请使用初始化API创建真实账号）' AS password_hint
FROM user_accounts
ORDER BY user_type, nickname;
