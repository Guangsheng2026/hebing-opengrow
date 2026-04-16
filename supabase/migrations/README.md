# 数据库迁移脚本说明

## 概述

本目录包含 OBE 工程认证专业建设系统的数据库迁移脚本。迁移脚本用于初始化和升级数据库结构，确保系统功能的完整性。

## 可用迁移脚本

### 1. 20250120_add_multi_tenant_system.sql

**说明**: 多租户系统核心表创建

**包含内容**:
- 租户表（tenants）
- 组织架构表（organizations）
- 用户账号表（user_accounts）
- 用户审核日志表（user_audit_logs）
- 角色和权限表（roles, permissions, user_roles, role_permissions）
- 操作日志表（operation_logs）

**执行命令**:
```bash
psql -h localhost -U postgres -d ai_teaching -f supabase/migrations/20250120_add_multi_tenant_system.sql
```

### 2. 20250408_complete_class_permission_system.sql

**说明**: 班级关系系统和权限配置系统完整迁移脚本

**包含内容**:

#### 第一部分：用户认证和会话管理
- 用户审核日志表（user_audit_logs）
- 用户会话表（user_sessions）

#### 第二部分：班级关系系统
- 学生-班级关系表（student_class_relations）
  - 每个学生固定属于一个班级
  - 支持入学年份、学期、学号等信息
  - 支持状态管理（在读、毕业、退学、休学）
- 老师-班级关系表（teacher_class_relations）
  - 支持多角色：班主任、授课教师、辅导员、助教
  - 支持关联课程、学期、时间段
  - 支持主班标识
- 老师-组织关系表（teacher_organization_relations）
  - 支持管理角色：专业负责人、学院管理员、部门负责人、院长
  - 支持主组织标识

#### 第三部分：权限配置系统
- 专业管理表（major_managers）
  - 支持多种角色类型：owner、creator、manager、viewer
  - 支持细粒度权限控制

#### 第四部分：字段修复和补充
- 修复 user_accounts 表：添加 identity_type、identity_number、status_reason、avatar 字段
- 修复 majors 表：添加 organization_id、category、objectives、requirements、student_count、teacher_count 字段
- 修复 organizations 表：添加 leader_id、order_index 字段
- 确保 teaching_classes 表存在

#### 第五部分：数据完整性验证
- 检查所有关键表是否存在
- 统计表记录数
- 生成验证报告

**执行命令**:
```bash
psql -h localhost -U postgres -d ai_teaching -f supabase/migrations/20250408_complete_class_permission_system.sql
```

## 执行顺序

迁移脚本必须按照以下顺序执行：

1. **20250120_add_multi_tenant_system.sql** - 必须首先执行，创建核心表结构
2. **20250408_complete_class_permission_system.sql** - 在第一个脚本之后执行，创建班级关系和权限系统

## 执行前准备

### 1. 确认数据库连接

```bash
# 测试数据库连接
psql -h localhost -U postgres -d ai_teaching
```

如果提示输入密码，请提供正确的数据库密码。

### 2. 备份数据库（重要！）

在执行迁移脚本之前，强烈建议备份数据库：

```bash
# 创建备份
pg_dump -h localhost -U postgres ai_teaching > backup_$(date +%Y%m%d).sql

# 恢复备份（如需要）
psql -h localhost -U postgres ai_teaching < backup_20250408.sql
```

### 3. 检查现有表结构

```bash
# 查看现有表
psql -h localhost -U postgres -d ai_teaching -c "\dt"

# 查看特定表结构
psql -h localhost -U postgres -d ai_teaching -c "\d user_accounts"
```

## 执行迁移

### 本地环境执行

```bash
# 执行第一个迁移脚本
psql -h localhost -U postgres -d ai_teaching -f supabase/migrations/20250120_add_multi_tenant_system.sql

# 执行第二个迁移脚本
psql -h localhost -U postgres -d ai_teaching -f supabase/migrations/20250408_complete_class_permission_system.sql
```

### Docker 环境执行

如果数据库运行在 Docker 容器中：

```bash
# 复制脚本到容器
docker cp supabase/migrations/20250408_complete_class_permission_system.sql postgres:/tmp/

# 在容器内执行
docker exec -i postgres psql -U postgres -d ai_teaching < /tmp/20250408_complete_class_permission_system.sql
```

### 云端数据库执行（Supabase）

```bash
# 使用 Supabase CLI
supabase db push

# 或使用 psql 连接到 Supabase
psql $DATABASE_URL -f supabase/migrations/20250408_complete_class_permission_system.sql
```

## 验证迁移结果

### 检查表是否创建成功

```bash
psql -h localhost -U postgres -d ai_teaching -c "
SELECT 
  table_name,
  CASE 
    WHEN table_name IN ('student_class_relations', 'teacher_class_relations', 'teacher_organization_relations', 'major_managers') 
    THEN '✓ 关键表'
    ELSE '其他表'
  END as status
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('student_class_relations', 'teacher_class_relations', 'teacher_organization_relations', 'major_managers')
ORDER BY table_name;
"
```

### 检查表结构

```bash
# 检查 student_class_relations 表结构
psql -h localhost -U postgres -d ai_teaching -c "\d student_class_relations"

# 检查索引
psql -h localhost -U postgres -d ai_teaching -c "\di student_class_relations*"
```

### 检查数据统计

```bash
psql -h localhost -U postgres -d ai_teaching -c "
SELECT 
  'student_class_relations' as table_name, COUNT(*) as record_count FROM student_class_relations
UNION ALL
SELECT 
  'teacher_class_relations' as table_name, COUNT(*) as record_count FROM teacher_class_relations
UNION ALL
SELECT 
  'teacher_organization_relations' as table_name, COUNT(*) as record_count FROM teacher_organization_relations
UNION ALL
SELECT 
  'major_managers' as table_name, COUNT(*) as record_count FROM major_managers;
"
```

## 常见问题

### 1. 表已存在错误

**错误信息**: `ERROR: relation "student_class_relations" already exists`

**解决方案**: 脚本使用了 `CREATE TABLE IF NOT EXISTS`，可以重复执行。如果需要完全重建，先删除表：

```bash
psql -h localhost -U postgres -d ai_teaching -c "DROP TABLE IF EXISTS student_class_relations CASCADE;"
```

### 2. 外键约束失败

**错误信息**: `ERROR: insert or update on table violates foreign key constraint`

**解决方案**: 确保引用的表和记录已存在。检查数据完整性：

```bash
# 检查是否存在孤立的记录
SELECT * FROM student_class_relations 
WHERE student_id NOT IN (SELECT id FROM user_accounts)
   OR class_id NOT IN (SELECT id FROM organizations);
```

### 3. 权限不足

**错误信息**: `ERROR: permission denied for table user_accounts`

**解决方案**: 使用具有足够权限的用户执行（通常是 postgres 或超级用户）：

```bash
# 使用 postgres 用户
psql -h localhost -U postgres -d ai_teaching -f supabase/migrations/20250408_complete_class_permission_system.sql
```

## 回滚迁移

如果迁移出现问题，可以使用以下方法回滚：

### 方法1：恢复备份

```bash
psql -h localhost -U postgres -d ai_teaching < backup_20250408.sql
```

### 方法2：手动删除表

```bash
psql -h localhost -U postgres -d ai_teaching << EOF
DROP TABLE IF EXISTS major_managers CASCADE;
DROP TABLE IF EXISTS teacher_organization_relations CASCADE;
DROP TABLE IF EXISTS teacher_class_relations CASCADE;
DROP TABLE IF EXISTS student_class_relations CASCADE;
DROP TABLE IF EXISTS user_sessions CASCADE;
DROP TABLE IF EXISTS user_audit_logs CASCADE;
EOF
```

## 后续步骤

迁移执行完成后，需要进行以下操作：

### 1. 初始化平台管理员

访问 `/admin/init` 页面创建平台管理员账号。

### 2. 创建测试数据

可以使用测试脚本创建示例数据，验证系统功能。

### 3. 重启应用

```bash
# 重启开发服务器
pnpm dev
```

## 技术支持

如果在迁移过程中遇到问题，请：

1. 查看完整错误信息
2. 检查数据库连接和权限
3. 确认数据备份是否完好
4. 联系技术支持团队

## 附录

### 表关系图

```
user_accounts (用户表)
    ├── student_class_relations (学生-班级关系) ──> organizations (班级)
    ├── teacher_class_relations (老师-班级关系) ──> organizations (班级)
    │                                                └── textbooks (课程)
    ├── teacher_organization_relations (老师-组织关系) ──> organizations (组织)
    └── major_managers (专业管理) ──> majors (专业)
                                      └── organizations (组织)
```

### 索引策略

所有关联表都创建了以下索引：
- 主键索引（PRIMARY KEY）
- 外键索引（FOREIGN KEY）
- 唯一约束索引（UNIQUE）
- 查询优化索引（基于常用查询字段）

### 性能优化建议

1. 定期分析表统计信息：
   ```bash
   ANALYZE student_class_relations;
   ```

2. 定期清理死元组：
   ```bash
   VACUUM student_class_relations;
   ```

3. 监控慢查询日志，优化索引

---

**最后更新**: 2025-04-08
**维护者**: 系统架构组
