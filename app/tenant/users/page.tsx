'use client';

import { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Search,
  Mail,
  Calendar,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Plus,
  X,
  Eye,
  EyeOff,
  CheckCircle,
  XCircle,
} from 'lucide-react';
import { Card, Tag, Button } from '@/components/ui-library';
import { useTenantAdmin } from '../layout';

// 用户类型
interface User {
  id: string;
  email: string | null;
  phone: string | null;
  nickname: string;
  real_name: string | null;
  user_type: string;
  status: string;
  identity_type: string | null;
  created_at: string;
}

// 用户类型选项（租户管理员可创建的角色）
const USER_TYPE_OPTIONS = [
  { value: 'tenant_admin', label: '学校管理员', defaultIdentity: 'staff' },
  { value: 'college_admin', label: '学院管理员', defaultIdentity: 'teacher' },
  { value: 'major_admin', label: '专业负责人', defaultIdentity: 'teacher' },
  { value: 'teacher', label: '教师', defaultIdentity: 'teacher' },
  { value: 'student', label: '学生', defaultIdentity: 'student' },
];

export default function TenantUsersPage() {
  const { tenantId } = useTenantAdmin();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterUserType, setFilterUserType] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // 创建用户弹窗状态
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [newUser, setNewUser] = useState({
    email: '',
    phone: '',
    password: '',
    nickname: '',
    realName: '',
    userType: 'student',
  });
  const [createError, setCreateError] = useState('');

  const pageSize = 10;

  // 加载用户列表
  const fetchUsers = useCallback(async () => {
    if (!tenantId) return;

    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
        tenantId,
        ...(searchQuery && { search: searchQuery }),
        ...(filterStatus && { status: filterStatus }),
        ...(filterUserType && { userType: filterUserType }),
      });

      const res = await fetch(`/api/tenant/users?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
        setTotal(data.total || 0);
        setTotalPages(Math.ceil((data.total || 0) / pageSize));
      }
    } catch (err) {
      console.error('加载用户列表失败:', err);
    } finally {
      setLoading(false);
    }
  }, [page, searchQuery, filterStatus, filterUserType, tenantId]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // 获取状态标签
  const getStatusTag = (status: string) => {
    const statusMap: Record<string, { variant: 'success' | 'warning' | 'error' | 'default'; label: string }> = {
      active: { variant: 'success', label: '正常' },
      pending: { variant: 'warning', label: '待审核' },
      suspended: { variant: 'error', label: '已停用' },
      rejected: { variant: 'error', label: '已拒绝' },
    };
    const config = statusMap[status] || { variant: 'default', label: status };
    return <Tag variant={config.variant}>{config.label}</Tag>;
  };

  // 获取用户类型标签
  const getUserTypeTag = (userType: string) => {
    const typeMap: Record<string, { color: string; label: string }> = {
      tenant_admin: { color: 'text-mint-green', label: '学校管理员' },
      college_admin: { color: 'text-sky-blue', label: '学院管理员' },
      major_admin: { color: 'text-sky-blue', label: '专业负责人' },
      teacher: { color: 'text-warm-wood', label: '教师' },
      student: { color: 'text-warm-wood/60', label: '学生' },
      user: { color: 'text-warm-wood', label: '普通用户' },
    };
    const config = typeMap[userType] || { color: 'text-warm-wood', label: userType };
    return <span className={`font-medium ${config.color}`}>{config.label}</span>;
  };

  // 审核用户
  const handleAudit = async (userId: string, action: 'approve' | 'reject') => {
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/users/audit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tenantId,
          userId,
          action,
        }),
      });

      if (res.ok) {
        fetchUsers();
      } else {
        const data = await res.json();
        alert(data.error || '操作失败');
      }
    } catch (err) {
      console.error('审核失败:', err);
    }
  };

  // 创建用户
  const handleCreateUser = async () => {
    setCreateError('');

    if (!newUser.nickname || !newUser.password) {
      setCreateError('请填写昵称和密码');
      return;
    }

    if (!newUser.email && !newUser.phone) {
      setCreateError('邮箱和手机号至少填写一个');
      return;
    }

    setCreating(true);

    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/tenant/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email: newUser.email || undefined,
          phone: newUser.phone || undefined,
          password: newUser.password,
          nickname: newUser.nickname,
          realName: newUser.realName || undefined,
          userType: newUser.userType,
          // 自动根据用户类型推断身份类型
          identityType: USER_TYPE_OPTIONS.find(o => o.value === newUser.userType)?.defaultIdentity || 'staff',
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || '创建失败');
      }

      // 重置表单并关闭弹窗
      setNewUser({
        email: '',
        phone: '',
        password: '',
        nickname: '',
        realName: '',
        userType: 'student',
      });
      setShowCreateModal(false);
      fetchUsers();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : '创建失败');
    } finally {
      setCreating(false);
    }
  };

  // 待审核数量
  const pendingCount = users.filter(u => u.status === 'pending').length;

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-warm-wood">用户管理</h1>
          <p className="text-warm-wood/60 mt-1">
            管理本校用户，审核注册申请
            {pendingCount > 0 && (
              <span className="ml-2 text-morning-orange font-medium">
                ({pendingCount} 人待审核)
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="primary" size="sm" onClick={() => setShowCreateModal(true)}>
            <Plus className="w-4 h-4" />
            添加用户
          </Button>
          <Button variant="outline" size="sm" onClick={() => fetchUsers()}>
            <RefreshCw className="w-4 h-4" />
            刷新
          </Button>
        </div>
      </div>

      {/* 筛选区域 */}
      <Card variant="default" padding="lg">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* 搜索框 */}
          <div className="md:col-span-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchUsers()}
                placeholder="搜索邮箱、昵称、手机号..."
                className="w-full pl-10 pr-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
              />
            </div>
          </div>

          {/* 状态筛选 */}
          <div>
            <select
              value={filterStatus}
              onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }}
              className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood appearance-none focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
            >
              <option value="">全部状态</option>
              <option value="active">正常</option>
              <option value="pending">待审核</option>
              <option value="suspended">已停用</option>
            </select>
          </div>

          {/* 用户类型筛选 */}
          <div>
            <select
              value={filterUserType}
              onChange={(e) => { setFilterUserType(e.target.value); setPage(1); }}
              className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood appearance-none focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
            >
              <option value="">全部类型</option>
              {USER_TYPE_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* 用户列表 */}
      <Card variant="default" padding="none">
        {/* 统计信息 */}
        <div className="px-5 py-4 border-b border-warm-wood/10 flex items-center justify-between">
          <p className="text-sm text-warm-wood/60">
            共 <span className="font-bold text-warm-wood">{total}</span> 个用户
          </p>
        </div>

        {/* 表格 */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-warm-wood/5">
                <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">用户信息</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">用户类型</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">状态</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">注册时间</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <div className="animate-spin w-5 h-5 border-2 border-morning-orange/20 border-t-morning-orange rounded-full" />
                      <span className="text-warm-wood/60">加载中...</span>
                    </div>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-warm-wood/40">
                    <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p>暂无用户数据</p>
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id} className="border-b border-warm-wood/5 hover:bg-warm-wood/5 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-morning-orange/10 flex items-center justify-center text-morning-orange font-bold">
                          {user.nickname?.charAt(0) || 'U'}
                        </div>
                        <div>
                          <p className="font-medium text-warm-wood">{user.nickname}</p>
                          <div className="flex items-center gap-2 text-xs text-warm-wood/50">
                            {user.email && (
                              <span className="flex items-center gap-1">
                                <Mail className="w-3 h-3" />
                                {user.email}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      {getUserTypeTag(user.user_type)}
                    </td>
                    <td className="px-5 py-4">
                      {getStatusTag(user.status)}
                    </td>
                    <td className="px-5 py-4 text-warm-wood/60 text-sm">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(user.created_at).toLocaleDateString('zh-CN')}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      {user.status === 'pending' ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleAudit(user.id, 'approve')}
                            className="flex items-center gap-1 px-3 py-1.5 bg-mint-green/10 text-mint-green rounded-lg hover:bg-mint-green/20 transition-colors text-sm"
                          >
                            <CheckCircle className="w-4 h-4" />
                            通过
                          </button>
                          <button
                            onClick={() => handleAudit(user.id, 'reject')}
                            className="flex items-center gap-1 px-3 py-1.5 bg-coral-red/10 text-coral-red rounded-lg hover:bg-coral-red/20 transition-colors text-sm"
                          >
                            <XCircle className="w-4 h-4" />
                            拒绝
                          </button>
                        </div>
                      ) : (
                        <span className="text-warm-wood/30 text-sm">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* 分页 */}
        {totalPages > 1 && (
          <div className="px-5 py-4 border-t border-warm-wood/10 flex items-center justify-between">
            <p className="text-sm text-warm-wood/60">
              第 {page} / {totalPages} 页
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft className="w-4 h-4" />
                上一页
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                下一页
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* 创建用户弹窗 */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4"
            onClick={() => setShowCreateModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              {/* 弹窗标题 */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-warm-wood/10">
                <h3 className="text-lg font-bold text-warm-wood">添加用户</h3>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-2 text-warm-wood/40 hover:text-warm-wood hover:bg-warm-wood/5 rounded-lg transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 表单 */}
              <div className="p-6 space-y-4">
                {createError && (
                  <div className="px-4 py-3 bg-coral-red/10 text-coral-red rounded-xl text-sm">
                    {createError}
                  </div>
                )}

                {/* 用户类型 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">
                    用户类型 <span className="text-coral-red">*</span>
                  </label>
                  <select
                    value={newUser.userType}
                    onChange={(e) => setNewUser({ ...newUser, userType: e.target.value })}
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  >
                    {USER_TYPE_OPTIONS.map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </div>

                {/* 昵称 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">
                    昵称 <span className="text-coral-red">*</span>
                  </label>
                  <input
                    type="text"
                    value={newUser.nickname}
                    onChange={(e) => setNewUser({ ...newUser, nickname: e.target.value })}
                    placeholder="请输入昵称"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  />
                </div>

                {/* 真实姓名 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">真实姓名</label>
                  <input
                    type="text"
                    value={newUser.realName}
                    onChange={(e) => setNewUser({ ...newUser, realName: e.target.value })}
                    placeholder="请输入真实姓名（选填）"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  />
                </div>

                {/* 邮箱 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">邮箱</label>
                  <input
                    type="email"
                    value={newUser.email}
                    onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                    placeholder="请输入邮箱（邮箱或手机号至少填一个）"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  />
                </div>

                {/* 手机号 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">手机号</label>
                  <input
                    type="tel"
                    value={newUser.phone}
                    onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                    placeholder="请输入手机号"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  />
                </div>

                {/* 密码 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">
                    密码 <span className="text-coral-red">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={newUser.password}
                      onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                      placeholder="请输入密码"
                      className="w-full px-4 py-2.5 pr-12 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-warm-wood/40 hover:text-warm-wood"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {/* 身份类型提示 */}
                <div className="px-4 py-3 bg-sky-blue/10 rounded-xl">
                  <p className="text-sm text-sky-blue">
                    <strong>身份类型：</strong>
                    {USER_TYPE_OPTIONS.find(o => o.value === newUser.userType)?.defaultIdentity === 'teacher' && '教师'}
                    {USER_TYPE_OPTIONS.find(o => o.value === newUser.userType)?.defaultIdentity === 'student' && '学生'}
                    {USER_TYPE_OPTIONS.find(o => o.value === newUser.userType)?.defaultIdentity === 'staff' && '职工'}
                    <span className="text-warm-wood/50 ml-2">（根据角色自动确定）</span>
                  </p>
                </div>
              </div>

              {/* 操作按钮 */}
              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-warm-wood/10">
                <Button variant="ghost" onClick={() => setShowCreateModal(false)}>
                  取消
                </Button>
                <Button variant="primary" onClick={handleCreateUser} disabled={creating}>
                  {creating ? '创建中...' : '创建用户'}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
