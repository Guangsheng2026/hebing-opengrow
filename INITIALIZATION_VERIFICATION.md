# 系统初始化验证指南

本文档用于验证「AI智能教学平台」的初始化功能是否正常工作。

## 初始化流程概述

1. 数据库迁移 - 创建所有表和初始数据
2. 访问初始化页面 - `/admin/init`
3. 创建平台管理员账号
4. 登录系统

## 详细验证步骤

### 步骤 1: 验证数据库迁移

```bash
# 执行完整迁移脚本
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/20250701_complete_local_migration.sql

# 或者执行修复脚本（如果之前执行过迁移）
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/20250702_fix_initialization.sql
```

### 步骤 2: 检查表结构

```bash
# 检查 user_accounts 表
docker exec -i postgres psql -U postgres -d ai_teaching -c "
  SELECT column_name, data_type, is_nullable
  FROM information_schema.columns
  WHERE table_name = 'user_accounts'
  ORDER BY ordinal_position;
"

# 检查 roles 表
docker exec -i postgres psql -U postgres -d ai_teaching -c "SELECT * FROM roles WHERE code = 'platform_admin';"

# 检查是否已有管理员
docker exec -i postgres psql -U postgres -d ai_teaching -c "SELECT COUNT(*) as admin_count FROM user_accounts WHERE user_type = 'platform_admin';"
```

### 步骤 3: 验证 API 响应

```bash
# 检查系统是否已初始化
curl http://localhost:5000/api/admin/init-platform-admin

# 预期响应（未初始化）:
# {
#   "initialized": false,
#   "message": "系统未初始化，请创建平台管理员"
# }
```

### 步骤 4: 创建管理员账号

访问初始化页面并填写表单：

```bash
# 访问初始化页面
open http://localhost:5000/admin/init

# 或使用 curl 测试
curl -X POST http://localhost:5000/api/admin/init-platform-admin \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@example.com",
    "password": "admin123456",
    "nickname": "超级管理员"
  }'

# 预期响应:
# {
#   "success": true,
#   "message": "平台管理员创建成功",
#   "user": { ... },
#   "accessToken": "...",
#   "refreshToken": "..."
# }
```

### 步骤 5: 验证管理员创建成功

```bash
# 检查管理员是否创建
docker exec -i postgres psql -U postgres -d ai_teaching -c "
  SELECT id, email, nickname, user_type, status
  FROM user_accounts
  WHERE user_type = 'platform_admin';
"

# 检查角色分配
docker exec -i postgres psql -U postgres -d ai_teaching -c "
  SELECT ur.user_id, r.code as role_code, r.name as role_name
  FROM user_roles ur
  JOIN roles r ON ur.role_id = r.id
  JOIN user_accounts ua ON ur.user_id = ua.id
  WHERE ua.user_type = 'platform_admin';
"
```

### 步骤 6: 验证登录功能

```bash
# 测试登录
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@example.com",
    "password": "admin123456"
  }'

# 预期响应:
# {
#   "success": true,
#   "user": { ... },
#   "accessToken": "...",
#   "refreshToken": "..."
# }
```

## 常见问题排查

### 问题 1: 初始化页面显示"系统已初始化"

**原因**: 数据库中已存在平台管理员

**解决方法**:

```bash
# 检查是否有管理员
docker exec -i postgres psql -U postgres -d ai_teaching -c "
  SELECT * FROM user_accounts WHERE user_type = 'platform_admin';
"

# 删除现有管理员（如果需要重新初始化）
docker exec -i postgres psql -U postgres -d ai_teaching -c "
  DELETE FROM user_roles WHERE user_id IN (
    SELECT id FROM user_accounts WHERE user_type = 'platform_admin'
  );
  DELETE FROM user_accounts WHERE user_type = 'platform_admin';
"
```

### 问题 2: API 返回"系统已初始化，平台管理员已存在"

**原因**: 数据库中有 `user_type = 'platform_admin'` 的记录

**解决方法**: 同上，删除现有管理员

### 问题 3: 初始化页面无法加载

**原因**: 应用未启动或端口配置错误

**解决方法**:

```bash
# 检查应用是否运行
curl http://localhost:5000

# 检查应用日志
tail -f /app/work/logs/bypass/app.log

# 重启应用
pnpm dev
```

### 问题 4: 创建管理员时提示"邮箱已被使用"

**原因**: 数据库中已有相同邮箱的用户

**解决方法**:

```bash
# 检查邮箱是否存在
docker exec -i postgres psql -U postgres -d ai_teaching -c "
  SELECT id, email, user_type, status
  FROM user_accounts
  WHERE email = 'admin@example.com';
"

# 使用不同的邮箱
```

### 问题 5: 创建管理员成功但无法登录

**原因**: Token 生成或验证问题

**解决方法**:

```bash
# 检查 JWT_SECRET 是否配置
echo $JWT_SECRET

# 查看应用日志
tail -f /app/work/logs/bypass/app.log | grep -i error
```

## 完整初始化流程

```bash
#!/bin/bash

# 1. 启动服务
docker-compose up -d

# 2. 等待服务就绪
sleep 30

# 3. 执行数据库迁移
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/20250701_complete_local_migration.sql

# 4. 验证表结构
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/check_initialization.sql

# 5. 启动应用
pnpm dev &

# 6. 等待应用启动
sleep 10

# 7. 检查系统状态
curl http://localhost:5000/api/admin/init-platform-admin

# 8. 访问初始化页面
open http://localhost:5000/admin/init

echo "✅ 初始化准备完成，请访问 http://localhost:5000/admin/init 创建管理员"
```

## 验证清单

初始化完成后，请验证以下项目：

- [ ] 数据库所有表都已创建
- [ ] `user_accounts` 表包含 `user_type` 和 `nickname` 字段
- [ ] `roles` 表包含 `platform_admin` 角色
- [ ] 初始化页面可以正常访问
- [ ] API 返回正确的初始化状态
- [ ] 可以成功创建管理员账号
- [ ] 管理员账号可以登录
- [ ] 管理员拥有正确的角色权限
- [ ] 可以访问管理后台

## 成功标志

如果以下条件都满足，说明初始化成功：

1. ✅ 访问 `/admin/init` 可以看到初始化表单
2. ✅ 填写表单后可以创建管理员
3. ✅ 创建成功后自动跳转到管理后台
4. ✅ 使用管理员账号可以登录
5. ✅ 可以访问所有管理功能

## 技术支持

如果遇到问题：

1. 查看应用日志：`tail -f /app/work/logs/bypass/app.log`
2. 查看数据库日志：`docker logs postgres`
3. 运行验证脚本：`psql -f supabase/migrations/check_initialization.sql`
4. 执行修复脚本：`psql -f supabase/migrations/20250702_fix_initialization.sql`
