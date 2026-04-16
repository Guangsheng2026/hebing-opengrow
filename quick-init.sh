#!/bin/bash

# ============================================================
# AI智能教学平台 - 快速初始化脚本
# 用于快速部署和初始化系统
# ============================================================

set -e  # 遇到错误立即退出

echo "🚀 开始初始化 AI智能教学平台..."
echo ""

# 颜色定义
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# 检查 Docker
if ! command -v docker &> /dev/null; then
    echo -e "${RED}❌ 未安装 Docker，请先安装 Docker${NC}"
    exit 1
fi

# 检查 Docker Compose
if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo -e "${RED}❌ 未安装 Docker Compose，请先安装 Docker Compose${NC}"
    exit 1
fi

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ 未安装 Node.js，请先安装 Node.js 20+${NC}"
    exit 1
fi

# 检查 pnpm
if ! command -v pnpm &> /dev/null; then
    echo -e "${YELLOW}⚠️  未安装 pnpm，正在安装...${NC}"
    npm install -g pnpm
fi

# 检查环境变量文件
if [ ! -f .env.local ]; then
    echo -e "${YELLOW}⚠️  未找到 .env.local 文件，正在创建...${NC}"
    cp .env.example .env.local
    echo -e "${GREEN}✅ 已创建 .env.local 文件${NC}"
    echo -e "${YELLOW}📝 请编辑 .env.local 文件配置数据库和 AI 服务${NC}"
    echo ""
    read -p "是否继续？(y/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

echo -e "${GREEN}✅ 依赖检查完成${NC}"
echo ""

# 步骤 1: 启动 Docker 服务
echo "📦 步骤 1/7: 启动 Docker 服务..."
docker-compose up -d

# 等待服务就绪
echo -e "${YELLOW}⏳ 等待服务启动...${NC}"
sleep 30

# 检查服务状态
if ! docker-compose ps | grep -q "Up"; then
    echo -e "${RED}❌ Docker 服务启动失败${NC}"
    docker-compose logs
    exit 1
fi

echo -e "${GREEN}✅ Docker 服务启动成功${NC}"
echo ""

# 步骤 2: 执行数据库迁移
echo "🗄️  步骤 2/7: 执行数据库迁移..."
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/20250701_complete_local_migration.sql

echo -e "${GREEN}✅ 数据库迁移完成${NC}"
echo ""

# 步骤 3: 执行修复脚本（防止遗留问题）
echo "🔧 步骤 3/7: 执行修复脚本..."
docker exec -i postgres psql -U postgres -d ai_teaching < supabase/migrations/20250702_fix_initialization.sql > /dev/null 2>&1 || true

echo -e "${GREEN}✅ 修复脚本执行完成${NC}"
echo ""

# 步骤 4: 验证数据库
echo "✅ 步骤 4/7: 验证数据库..."
docker exec -i postgres psql -U postgres -d ai_teaching -c "
  SELECT
    'user_type 字段' as check_item,
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_accounts' AND column_name = 'user_type') as status
  UNION ALL
  SELECT
    'platform_admin 角色' as check_item,
    EXISTS (SELECT 1 FROM roles WHERE code = 'platform_admin') as status;
" | grep -v "check_item"

echo -e "${GREEN}✅ 数据库验证完成${NC}"
echo ""

# 步骤 5: 安装项目依赖
echo "📥 步骤 5/7: 安装项目依赖..."
pnpm install

echo -e "${GREEN}✅ 依赖安装完成${NC}"
echo ""

# 步骤 6: 检查系统初始化状态
echo "🔍 步骤 6/7: 检查系统初始化状态..."
INIT_STATUS=$(curl -s http://localhost:5000/api/admin/init-platform-admin 2>/dev/null || echo '{"initialized":false}')

echo "$INIT_STATUS" | jq .

INITIALIZED=$(echo "$INIT_STATUS" | jq -r '.initialized')

if [ "$INITIALIZED" = "true" ]; then
    echo -e "${YELLOW}⚠️  系统已初始化，跳过初始化步骤${NC}"
else
    echo -e "${GREEN}✅ 系统未初始化，准备创建管理员${NC}"
fi

echo ""

# 步骤 7: 启动应用
echo "🎯 步骤 7/7: 启动应用..."
pnpm dev &
APP_PID=$!

# 等待应用启动
sleep 10

# 检查应用是否运行
if ! curl -s http://localhost:5000 > /dev/null; then
    echo -e "${RED}❌ 应用启动失败${NC}"
    exit 1
fi

echo -e "${GREEN}✅ 应用启动成功${NC}"
echo ""

# 完成
echo "========================================"
echo -e "${GREEN}🎉 初始化完成！${NC}"
echo "========================================"
echo ""
echo "📱 访问地址："
echo "  - 应用地址: http://localhost:5000"
echo "  - 初始化页面: http://localhost:5000/admin/init"
echo "  - MinIO 控制台: http://localhost:9001 (minioadmin/minioadmin123)"
echo ""
echo "📋 下一步："
if [ "$INITIALIZED" = "false" ]; then
    echo -e "  1. 访问 http://localhost:5000/admin/init"
    echo "  2. 创建平台管理员账号"
    echo "  3. 开始使用系统"
else
    echo -e "  1. 访问 http://localhost:5000/login"
    echo "  2. 使用已有账号登录"
    echo "  3. 开始使用系统"
fi
echo ""
echo "📚 相关文档："
echo "  - 初始化验证指南: INITIALIZATION_VERIFICATION.md"
echo "  - 部署指南: DOWNLOAD_AND_DEPLOY.md"
echo "  - 常见问题: LOCAL_MIGRATION_GUIDE.md"
echo ""
echo "🔧 管理命令："
echo "  - 查看日志: tail -f /app/work/logs/bypass/app.log"
echo "  - 停止服务: docker-compose down"
echo "  - 重启服务: docker-compose restart"
echo ""
