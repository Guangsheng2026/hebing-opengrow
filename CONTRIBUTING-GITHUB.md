# 贡献指南

感谢你对 AI智能教学平台 感兴趣！本文档将帮助你参与项目开发。

## 🚀 快速开始

### 1. Fork 并克隆仓库

```bash
# Fork 后克隆你的仓库
git clone https://github.com/YOUR_USERNAME/ai-teaching.git
cd ai-teaching
```

### 2. 安装依赖

```bash
# 安装 pnpm（如未安装）
npm install -g pnpm

# 安装项目依赖
pnpm install
```

### 3. 配置环境变量

```bash
# 复制环境变量模板
cp .env.example .env.local

# 编辑 .env.local，配置必要的服务
```

**最小化配置**（本地开发）：
```env
# 数据库（必须）
DATABASE_URL=postgresql://postgres:password@localhost:5432/ai_teaching

# AI 服务（至少配置一个）
# 使用扣子内置 SDK（推荐，无需 API Key）
# 或配置 OpenAI/DeepSeek 等
OPENAI_API_KEY=sk-xxx
```

### 4. 初始化数据库

```bash
# 创建数据库
createdb ai_teaching

# 执行迁移脚本
psql -d ai_teaching -f supabase/migrations/20250120_add_multi_tenant_system.sql
psql -d ai_teaching -f supabase/migrations/20250408_complete_class_permission_system.sql
```

### 5. 启动开发服务器

```bash
pnpm dev
```

访问 http://localhost:5000

## 📁 项目结构

```
├── app/                    # Next.js App Router
│   ├── api/               # API 路由
│   ├── teacher/           # 教师端页面
│   ├── student/           # 学生端页面
│   └── platform/          # 平台管理页面
├── components/            # React 组件
│   └── ui/               # shadcn/ui 组件
├── lib/                   # 核心库
│   ├── ai/               # AI 服务
│   ├── training/         # 实训系统
│   └── server/           # 服务端逻辑
├── src/
│   └── storage/          # 数据库层
└── supabase/
    └── migrations/       # 数据库迁移脚本
```

## 🔨 开发规范

### 代码风格

- 使用 **TypeScript** 严格模式
- 使用 **ESLint** + **Prettier** 格式化
- 组件使用 **函数式组件 + Hooks**
- 样式使用 **Tailwind CSS**

### 提交规范

使用 Conventional Commits：

```
feat: 新增功能
fix: 修复 Bug
docs: 文档更新
style: 代码格式化
refactor: 代码重构
test: 测试相关
chore: 构建/工具相关
```

示例：
```
feat(training): 添加 RGC 场景生成功能
fix(auth): 修复 Token 过期问题
docs: 更新部署文档
```

### 分支管理

```
main        # 主分支，稳定版本
develop     # 开发分支
feature/*   # 功能分支
fix/*       # Bug 修复分支
release/*   # 发布分支
```

## 🧪 测试

```bash
# 类型检查
pnpm ts-check

# 代码检查
pnpm lint

# 构建测试
pnpm build
```

## 📝 Pull Request 流程

1. **Fork** 仓库
2. 创建功能分支：`git checkout -b feature/your-feature`
3. 提交更改：`git commit -m 'feat: your feature'`
4. 推送分支：`git push origin feature/your-feature`
5. 创建 **Pull Request**

### PR 检查清单

- [ ] 代码通过类型检查
- [ ] 代码通过 Lint 检查
- [ ] 构建成功
- [ ] 新功能有对应的文档
- [ ] 不包含敏感信息（密钥、密码等）

## 🐛 报告问题

在 [Issues](https://github.com/YOUR_USERNAME/ai-teaching/issues) 页面：

1. 使用 Issue 模板
2. 描述问题现象
3. 提供复现步骤
4. 附上环境信息

## 💬 讨论

- GitHub Discussions: 功能讨论、问答
- Issues: Bug 报告、功能请求

## 📄 许可证

本项目基于 MIT 许可证开源。贡献的代码将以相同许可证发布。

---

感谢你的贡献！🎉
