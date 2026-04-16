# 核心系统架构

## 认证授权系统

### 职责
- 用户注册、登录、登出
- Token 生成与验证
- 权限检查与授权
- 会话管理

### 目录结构
```
lib/auth/
├── auth-utils.ts           # 认证工具函数
├── jwt.ts                  # JWT 处理
└── types.ts                # 类型定义

app/api/auth/
├── login/route.ts          # 登录 API
├── register/route.ts       # 注册 API
├── logout/route.ts         # 登出 API
└── me/route.ts             # 当前用户信息 API

app/api/admin/
└── init-platform-admin/route.ts  # 平台管理员初始化
```

### 核心接口
```typescript
interface AuthService {
  login(email: string, password: string): Promise<AuthResponse>;
  register(data: RegisterRequest): Promise<AuthResponse>;
  logout(token: string): Promise<void>;
  verifyToken(token: string): TokenPayload;
  checkPermission(userId: string, action: string): Promise<boolean>;
}
```

### 数据表
- `user_accounts` - 用户账号
- `user_sessions` - 用户会话
- `roles` - 角色定义
- `user_roles` - 用户角色关联
- `permissions` - 权限定义
- `role_permissions` - 角色权限关联

---

## 多租户系统

### 职责
- 租户管理（学校）
- 组织架构（学院/专业/班级）
- 数据隔离
- 租户配置

### 目录结构
```
lib/services/tenant/
├── tenant-service.ts       # 租户服务
├── organization-service.ts # 组织服务
├── types.ts                # 类型定义
└── index.ts                # 导出

app/api/tenants/
├── route.ts                # 租户列表
└── [id]/route.ts           # 租户详情

app/api/organizations/
├── route.ts                # 组织架构树
└── [id]/route.ts           # 组织详情
```

### 核心接口
```typescript
interface TenantService {
  create(data: CreateTenantRequest): Promise<Tenant>;
  update(id: string, data: UpdateTenantRequest): Promise<Tenant>;
  delete(id: string): Promise<void>;
  getTree(tenantId: string): Promise<OrganizationTree>;
}

interface OrganizationService {
  create(data: CreateOrgRequest): Promise<Organization>;
  update(id: string, data: UpdateOrgRequest): Promise<Organization>;
  delete(id: string): Promise<void>;
  getChildren(parentId: string): Promise<Organization[]>;
}
```

### 数据表
- `tenants` - 租户表
- `organizations` - 组织架构表
- `operation_logs` - 操作日志

---

## 用户管理系统

### 职责
- 用户 CRUD
- 用户审核
- 用户档案
- 用户状态管理

### 目录结构
```
lib/services/user/
├── user-service.ts         # 用户服务
├── types.ts                # 类型定义
└── index.ts                # 导出

app/api/users/
├── route.ts                # 用户列表
├── [id]/route.ts           # 用户详情
└── audit/route.ts          # 用户审核
```

### 核心接口
```typescript
interface UserService {
  create(data: CreateUserRequest): Promise<User>;
  update(id: string, data: UpdateUserRequest): Promise<User>;
  delete(id: string): Promise<void>;
  list(filters: UserFilters): Promise<PaginatedResult<User>>;
  approve(userId: string): Promise<void>;
  reject(userId: string, reason: string): Promise<void>;
}
```

### 数据表
- `users` - 用户表（兼容旧版）
- `user_audit_logs` - 用户审核记录

---

## 依赖关系

```
认证授权系统
    ↓
    ├──→ 多租户系统（可选）
    ├──→ 用户管理系统（核心依赖）
    └──→ 权限管理系统（核心依赖）

多租户系统
    ↓
    └──→ 组织管理系统（核心依赖）

用户管理系统
    ↓
    └──→ 所有业务系统（通过 tenant_id 关联）
```

## 核心服务接口

### 认证服务
```typescript
// lib/auth/auth-service.ts
export class AuthService {
  async login(email: string, password: string): Promise<AuthResponse> {
    // 1. 验证用户
    // 2. 生成 Token
    // 3. 创建会话
    // 4. 返回响应
  }

  async register(data: RegisterRequest): Promise<AuthResponse> {
    // 1. 创建用户
    // 2. 分配默认角色
    // 3. 生成 Token
    // 4. 创建会话
  }

  async verifyToken(token: string): Promise<TokenPayload> {
    // 1. 解析 Token
    // 2. 验证签名
    // 3. 返回载荷
  }

  async checkPermission(userId: string, action: string): Promise<boolean> {
    // 1. 获取用户角色
    // 2. 获取角色权限
    // 3. 检查权限
  }
}
```

### 租户服务
```typescript
// lib/services/tenant-service.ts
export class TenantService {
  async create(data: CreateTenantRequest): Promise<Tenant> {
    // 1. 创建租户
    // 2. 创建默认组织
    // 3. 初始化权限
  }

  async getTree(tenantId: string): Promise<OrganizationTree> {
    // 1. 获取根组织
    // 2. 递归获取子组织
    // 3. 构建树结构
  }
}
```

### 用户服务
```typescript
// lib/services/user-service.ts
export class UserService {
  async create(data: CreateUserRequest): Promise<User> {
    // 1. 验证数据
    // 2. 密码哈希
    // 3. 创建用户
    // 4. 分配角色
  }

  async list(filters: UserFilters): Promise<PaginatedResult<User>> {
    // 1. 构建查询
    // 2. 分页查询
    // 3. 返回结果
  }
}
```

## 安全机制

### 1. 密码安全
```typescript
// 密码哈希
const hash = await hashPassword(password);

// 密码验证
const isValid = await verifyPassword(password, hash);
```

### 2. Token 安全
```typescript
// 生成 Token
const accessToken = generateAccessToken({
  userId,
  userType,
  roles
});

// 验证 Token
const { valid, payload } = verifyToken(token);
```

### 3. 权限控制
```typescript
// 检查权限
const hasPermission = await checkPermission(userId, 'manage_tenant');

// 路由守卫
<Route path="/admin" element={<RoleGuard roles={['platform_admin']}>...</Route>}>
```

### 4. 数据隔离
```typescript
// 查询时自动过滤
const textbooks = await prisma.textbook.findMany({
  where: {
    tenantId: currentTenantId
  }
});
```

## 事件流

### 用户登录事件
```
用户登录
    ↓
AuthService.login()
    ↓
验证用户
    ↓
生成 Token
    ↓
创建会话
    ↓
触发事件: user.logged_in
    ↓
权限系统监听 → 更新缓存
```

### 用户注册事件
```
用户注册
    ↓
AuthService.register()
    ↓
创建用户
    ↓
分配默认角色
    ↓
触发事件: user.registered
    ↓
权限系统监听 → 初始化权限
租户系统监听 → 关联租户（如有）
```

### 租户创建事件
```
创建租户
    ↓
TenantService.create()
    ↓
创建租户
    ↓
创建默认组织
    ↓
初始化权限
    ↓
触发事件: tenant.created
    ↓
用户系统监听 → 创建管理员
权限系统监听 → 初始化权限
```

## 监控指标

```typescript
// 关键指标
{
  "auth": {
    "login_success_rate": "99.5%",
    "login_avg_time": "200ms",
    "token_validation_time": "5ms"
  },
  "tenant": {
    "total_tenants": 150,
    "active_tenants": 145,
    "avg_org_per_tenant": "12"
  },
  "user": {
    "total_users": 50000,
    "active_users": 45000,
    "avg_login_per_day": "3"
  }
}
```

## 扩展点

### 1. 自定义认证方式
```typescript
interface AuthProvider {
  name: string;
  authenticate(credentials: any): Promise<AuthResponse>;
}

// 注册自定义认证
authProviders.register(new EmailAuthProvider());
authProviders.register(new OAuthProvider());
```

### 2. 自定义权限规则
```typescript
interface PermissionRule {
  name: string;
  check: (userId: string, action: string, context: any) => Promise<boolean>;
}

// 注册自定义规则
permissionRules.register(new TimeBasedRule());
permissionRules.register(new LocationBasedRule());
```

### 3. 自定义租户配置
```typescript
interface TenantConfig {
  features: string[];
  limits: {
    maxUsers: number;
    maxStorage: number;
  };
}

// 租户自定义配置
await tenantService.updateConfig(tenantId, {
  features: ['textbook', 'training', 'openmic'],
  limits: { maxUsers: 1000, maxStorage: 100 * 1024 * 1024 * 1024 }
});
```

## 总结

核心系统（认证授权、多租户、用户管理）是整个平台的基础设施，提供了统一的身份管理、权限控制和数据隔离能力。所有业务系统都依赖于这些核心服务，确保了系统的安全性和可扩展性。
