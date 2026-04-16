#!/bin/bash

# ============================================================================
# 用户权限配置系统测试脚本
# 说明: 测试用户权限配置系统的核心功能
# 使用方法: bash test-user-permission-system.sh
# ============================================================================

set -e  # 遇到错误立即退出

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# API 基础 URL
BASE_URL="http://localhost:5000"

# 测试结果统计
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0

# 打印函数
print_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
    ((PASSED_TESTS++))
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
    ((FAILED_TESTS++))
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

# 测试函数
test_api() {
    local test_name="$1"
    local method="$2"
    local endpoint="$3"
    local data="$4"
    local expected_code="${5:-200}"
    
    ((TOTAL_TESTS++))
    print_info "测试: $test_name"
    
    # 构造 curl 命令
    if [ -z "$data" ]; then
        response=$(curl -s -w "\n%{http_code}" -X "$method" "${BASE_URL}${endpoint}")
    else
        response=$(curl -s -w "\n%{http_code}" -X "$method" \
            -H "Content-Type: application/json" \
            -d "$data" \
            "${BASE_URL}${endpoint}")
    fi
    
    # 提取状态码和响应体
    http_code=$(echo "$response" | tail -n1)
    body=$(echo "$response" | sed '$d')
    
    # 验证状态码
    if [ "$http_code" = "$expected_code" ]; then
        print_success "$test_name - 状态码: $http_code"
        echo "$body" | head -c 200
        echo "..."
    else
        print_error "$test_name - 期望状态码: $expected_code, 实际: $http_code"
        echo "$body"
    fi
    echo ""
}

# ============================================================================
# 测试开始
# ============================================================================

echo ""
echo "=========================================="
echo "  用户权限配置系统测试"
echo "=========================================="
echo ""

# 检查服务是否运行
print_info "检查服务状态..."
if ! curl -s -f "${BASE_URL}/api/health" > /dev/null 2>&1; then
    print_warning "健康检查端点不存在，跳过"
else
    print_success "服务运行正常"
fi

echo ""

# ============================================================================
# 1. 测试学生班级关系 API
# ============================================================================

echo "=========================================="
echo "  测试 1: 学生班级关系 API"
echo "=========================================="
echo ""

# 假设有一个学生 ID（需要先创建用户）
STUDENT_ID="student-test-001"

# 获取学生班级关系
test_api \
    "获取学生班级关系" \
    "GET" \
    "/api/students/${STUDENT_ID}/class"

# 设置学生班级关系（需要实际的班级 ID）
test_api \
    "设置学生班级关系" \
    "POST" \
    "/api/students/${STUDENT_ID}/class" \
    '{"classId": "class-test-001", "enrollmentYear": 2024, "studentNumber": "2024001"}' \
    "201"

echo ""

# ============================================================================
# 2. 测试教师班级关系 API
# ============================================================================

echo "=========================================="
echo "  测试 2: 教师班级关系 API"
echo "=========================================="
echo ""

# 假设有一个教师 ID
TEACHER_ID="teacher-test-001"

# 获取教师班级关系
test_api \
    "获取教师班级关系列表" \
    "GET" \
    "/api/teachers/${TEACHER_ID}/classes"

# 添加教师班级关系
test_api \
    "添加教师班级关系" \
    "POST" \
    "/api/teachers/${TEACHER_ID}/classes" \
    '{"classId": "class-test-001", "roleType": "head_teacher", "semester": "2024-1"}' \
    "201"

echo ""

# ============================================================================
# 3. 测试教师组织关系 API
# ============================================================================

echo "=========================================="
echo "  测试 3: 教师组织关系 API"
echo "=========================================="
echo ""

# 获取教师组织关系
test_api \
    "获取教师组织关系列表" \
    "GET" \
    "/api/teachers/${TEACHER_ID}/organizations"

# 添加教师组织关系
test_api \
    "添加教师组织关系" \
    "POST" \
    "/api/teachers/${TEACHER_ID}/organizations" \
    '{"organizationId": "org-test-001", "roleType": "major_admin"}' \
    "201"

echo ""

# ============================================================================
# 4. 测试用户管理 API
# ============================================================================

echo "=========================================="
echo "  测试 4: 用户管理 API"
echo "=========================================="
echo ""

# 获取用户列表
test_api \
    "获取用户列表" \
    "GET" \
    "/api/admin/users?page=1&limit=10"

# 添加学生用户
test_api \
    "添加学生用户" \
    "POST" \
    "/api/admin/users" \
    '{
      "name": "测试学生",
      "email": "test.student@example.com",
      "phone": "13800000001",
      "role": "student",
      "password": "password123",
      "permissions": {
        "classId": "class-test-001",
        "enrollmentYear": 2024,
        "studentNumber": "2024002"
      }
    }' \
    "201"

# 添加教师用户
test_api \
    "添加教师用户" \
    "POST" \
    "/api/admin/users" \
    '{
      "name": "测试教师",
      "email": "test.teacher@example.com",
      "phone": "13800000002",
      "role": "teacher",
      "password": "password123",
      "permissions": {
        "classRelations": [
          {"classId": "class-test-001", "roleType": "subject_teacher"}
        ],
        "organizationRelations": [
          {"organizationId": "org-test-001", "roleType": "major_admin"}
        ]
      }
    }' \
    "201"

echo ""

# ============================================================================
# 5. 测试用户详情 API
# ============================================================================

echo "=========================================="
echo "  测试 5: 用户详情 API"
echo "=========================================="
echo ""

# 获取用户详情
test_api \
    "获取用户详情" \
    "GET" \
    "/api/admin/users/${STUDENT_ID}"

echo ""

# ============================================================================
# 6. 测试用户审核 API
# ============================================================================

echo "=========================================="
echo "  测试 6: 用户审核 API"
echo "=========================================="
echo ""

# 审核用户（通过）
test_api \
    "审核用户通过" \
    "POST" \
    "/api/users/audit" \
    '{
      "userId": "pending-user-001",
      "action": "approve",
      "reason": "审核通过",
      "permissions": {
        "classId": "class-test-001",
        "enrollmentYear": 2024
      }
    }'

echo ""

# ============================================================================
# 7. 测试当前用户信息 API
# ============================================================================

echo "=========================================="
echo "  测试 7: 当前用户信息 API"
echo "=========================================="
echo ""

# 获取当前用户信息
test_api \
    "获取当前用户信息" \
    "GET" \
    "/api/auth/me"

echo ""

# ============================================================================
# 测试总结
# ============================================================================

echo "=========================================="
echo "  测试总结"
echo "=========================================="
echo ""
print_info "总测试数: $TOTAL_TESTS"
print_success "通过: $PASSED_TESTS"
if [ $FAILED_TESTS -gt 0 ]; then
    print_error "失败: $FAILED_TESTS"
else
    print_success "失败: $FAILED_TESTS"
fi
echo ""

# 计算通过率
if [ $TOTAL_TESTS -gt 0 ]; then
    pass_rate=$((PASSED_TESTS * 100 / TOTAL_TESTS))
    print_info "通过率: ${pass_rate}%"
fi

echo ""

# 退出码
if [ $FAILED_TESTS -eq 0 ]; then
    print_success "所有测试通过！"
    exit 0
else
    print_error "部分测试失败，请检查日志"
    exit 1
fi
