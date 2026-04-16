'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Search,
  Building2,
  Mail,
  Calendar,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Plus,
  X,
  Eye,
  EyeOff,
  Edit,
  MoreVertical,
} from 'lucide-react';
import { Card, Tag, Button } from '@/components/ui-library';
import { useAdmin } from '../layout';

// 用户类型
interface User {
  id: string;
  tenant_id: string | null;
  email: string | null;
  phone: string | null;
  nickname: string;
  real_name: string | null;
  user_type: string;
  status: string;
  identity_type: string | null;
  created_at: string;
  tenant?: {
    name: string;
  };
}

// 租户类型
interface Tenant {
  id: string;
  name: string;
}

// 用户类型选项
const USER_TYPE_OPTIONS = [
  { value: 'platform_admin', label: '平台管理员', description: '管理整个平台，可访问所有学校数据', defaultIdentity: 'staff' },
  { value: 'tenant_admin', label: '学校管理员', description: '管理本校用户、组织架构、专业建设', defaultIdentity: 'staff' },
  { value: 'college_admin', label: '学院管理员', description: '管理本院系的专业和课程', defaultIdentity: 'teacher' },
  { value: 'major_admin', label: '专业负责人', description: '管理本专业的培养方案和课程体系', defaultIdentity: 'teacher' },
  { value: 'teacher', label: '教师', description: '创建教材、管理课堂、指导学生', defaultIdentity: 'teacher' },
  { value: 'student', label: '学生', description: '学习课程、参与实训、完成作业', defaultIdentity: 'student' },
];

export default function PlatformUsersPage() {
  const { user: _currentUser } = useAdmin();
  const [users, setUsers] = useState<User[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTenant, setFilterTenant] = useState('');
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
    tenantId: '',
    organizationId: '',  // ⭐ 新增：组织ID
  });
  const [createError, setCreateError] = useState('');

  // 编辑用户弹窗状态
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editForm, setEditForm] = useState({
    nickname: '',
    realName: '',
    email: '',
    phone: '',
    userType: '',
    tenantId: '',
    status: '',
    password: '',
  });
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);

  // ⭐ 组织列表（用于 college_admin/major_admin 选择所属组织）
  const [organizations, setOrganizations] = useState<Array<{ id: string; name: string; type: string }>>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(false);

  const pageSize = 10;

  // ⭐ 当选择租户时，加载该租户下的组织
  const fetchOrganizations = async (tenantId: string) => {
    if (!tenantId) {
      setOrganizations([]);
      return;
    }
    setLoadingOrgs(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/organizations?tenantId=${tenantId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setOrganizations(data.organizations || []);
      }
    } catch (err) {
      console.error('加载组织列表失败:', err);
    } finally {
      setLoadingOrgs(false);
    }
  };

  // 加载租户列表（用于筛选）
  useEffect(() => {
    const fetchTenants = async () => {
      try {
        const token = localStorage.getItem('accessToken');
        const res = await fetch('/api/tenants', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setTenants(data.tenants || []);
        }
      } catch (err) {
        console.error('加载租户列表失败:', err);
      }
    };
    fetchTenants();
  }, []);

  // 加载用户列表
  useEffect(() => {
    const fetchUsers = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem('accessToken');
        const params = new URLSearchParams({
          page: page.toString(),
          pageSize: pageSize.toString(),
          ...(searchQuery && { search: searchQuery }),
          ...(filterTenant && { tenantId: filterTenant }),
          ...(filterStatus && { status: filterStatus }),
          ...(filterUserType && { userType: filterUserType }),
        });

        const res = await fetch(`/api/platform/users?${params}`, {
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
    };
    fetchUsers();
  }, [page, searchQuery, filterTenant, filterStatus, filterUserType]);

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
      platform_admin: { color: 'text-morning-orange', label: '平台管理员' },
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

  // 创建用户
  const handleCreateUser = async () => {
    setCreateError('');

    // 验证
    if (!newUser.nickname || !newUser.password) {
      setCreateError('请填写昵称和密码');
      return;
    }

    if (!newUser.email && !newUser.phone) {
      setCreateError('邮箱和手机号至少填写一个');
      return;
    }

    // 平台管理员必须选择租户（除了创建平台管理员）
    if (newUser.userType !== 'platform_admin' && !newUser.tenantId) {
      setCreateError('请选择所属学校');
      return;
    }

    setCreating(true);

    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/platform/users', {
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
          tenantId: newUser.userType === 'platform_admin' ? undefined : newUser.tenantId,
          organizationId: newUser.organizationId || undefined,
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
        tenantId: '',
        organizationId: '',
      });
      setShowCreateModal(false);

      // 刷新列表
      setPage(1);
      // 重新获取用户列表
      const params = new URLSearchParams({
        page: '1',
        pageSize: pageSize.toString(),
      });
      const listRes = await fetch(`/api/platform/users?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (listRes.ok) {
        const listData = await listRes.json();
        setUsers(listData.users || []);
        setTotal(listData.total || 0);
      }
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : '创建失败');
    } finally {
      setCreating(false);
    }
  };

  // 处理搜索
  const handleSearch = () => {
    setPage(1);
  };

  // 重置筛选
  const handleReset = () => {
    setSearchQuery('');
    setFilterTenant('');
    setFilterStatus('');
    setFilterUserType('');
    setPage(1);
  };

  // 打开编辑弹窗
  const openEditModal = (user: User) => {
    setEditingUser(user);
    setEditForm({
      nickname: user.nickname || '',
      realName: user.real_name || '',
      email: user.email || '',
      phone: user.phone || '',
      userType: user.user_type || 'student',
      tenantId: user.tenant_id || '',
      status: user.status || 'active',
      password: '',
    });
    setEditError('');
    setShowEditModal(true);
  };

  // 保存编辑
  const handleSaveEdit = async () => {
    if (!editingUser) return;
    setEditError('');

    if (!editForm.nickname) {
      setEditError('请填写昵称');
      return;
    }

    setSaving(true);

    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/platform/users', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userId: editingUser.id,
          nickname: editForm.nickname,
          realName: editForm.realName || undefined,
          email: editForm.email || undefined,
          phone: editForm.phone || undefined,
          userType: editForm.userType,
          tenantId: editForm.userType === 'platform_admin' ? undefined : editForm.tenantId,
          status: editForm.status,
          password: editForm.password || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || '保存失败');
      }

      setShowEditModal(false);
      setEditingUser(null);

      // 刷新列表
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
      });
      const listRes = await fetch(`/api/platform/users?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (listRes.ok) {
        const listData = await listRes.json();
        setUsers(listData.users || []);
        setTotal(listData.total || 0);
      }
    } catch (err) {
      setEditError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-warm-wood">用户管理</h1>
          <p className="text-warm-wood/60 mt-1">查看和管理平台所有用户</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="primary" size="sm" onClick={() => setShowCreateModal(true)}>
            <Plus className="w-4 h-4" />
            添加用户
          </Button>
          <Button variant="outline" size="sm" onClick={handleReset}>
            <RefreshCw className="w-4 h-4" />
            刷新
          </Button>
        </div>
      </div>

      {/* 筛选区域 */}
      <Card variant="default" padding="lg">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* 搜索框 */}
          <div className="lg:col-span-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="搜索邮箱、昵称、手机号..."
                className="w-full pl-10 pr-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
              />
            </div>
          </div>

          {/* 租户筛选 */}
          <div>
            <select
              value={filterTenant}
              onChange={(e) => { setFilterTenant(e.target.value); setPage(1); }}
              className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood appearance-none focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
            >
              <option value="">全部学校</option>
              <option value="null">平台用户</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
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
              <option value="rejected">已拒绝</option>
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
              <option value="platform_admin">平台管理员</option>
              <option value="tenant_admin">学校管理员</option>
              <option value="user">普通用户</option>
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
                <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">所属学校</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">用户类型</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">状态</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">注册时间</th>
                <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <div className="animate-spin w-5 h-5 border-2 border-morning-orange/20 border-t-morning-orange rounded-full" />
                      <span className="text-warm-wood/60">加载中...</span>
                    </div>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-warm-wood/40">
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
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-warm-wood/40" />
                        <span className="text-warm-wood/60">
                          {user.tenant?.name || (user.user_type === 'platform_admin' ? '平台' : '-')}
                        </span>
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
                      <button
                        onClick={() => openEditModal(user)}
                        className="flex items-center gap-1 px-3 py-1.5 text-warm-wood/60 hover:text-morning-orange hover:bg-morning-orange/10 rounded-lg transition-colors text-sm"
                      >
                        <Edit className="w-4 h-4" />
                        编辑
                      </button>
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
                  <p className="mt-1 text-xs text-warm-wood/50">
                    {USER_TYPE_OPTIONS.find(o => o.value === newUser.userType)?.description}
                  </p>
                </div>

                {/* 所属学校（非平台管理员必选） */}
                {newUser.userType !== 'platform_admin' && (
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-2">
                      所属学校 <span className="text-coral-red">*</span>
                    </label>
                    <select
                      value={newUser.tenantId}
                      onChange={(e) => {
                        const tid = e.target.value;
                        setNewUser({ ...newUser, tenantId: tid, organizationId: '' });
                        fetchOrganizations(tid);
                      }}
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                    >
                      <option value="">请选择学校</option>
                      {tenants.map(t => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* 所属组织（college_admin/major_admin/teacher 必选） */}
                {newUser.userType !== 'platform_admin' && newUser.userType !== 'tenant_admin' && newUser.userType !== 'student' && newUser.tenantId && (
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-2">
                      所属组织 <span className="text-coral-red">*</span>
                    </label>
                    <select
                      value={newUser.organizationId}
                      onChange={(e) => setNewUser({ ...newUser, organizationId: e.target.value })}
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                      disabled={loadingOrgs}
                    >
                      <option value="">{loadingOrgs ? '加载中...' : '请选择组织'}</option>
                      {/* college_admin 只看学院级，major_admin 看专业级 */}
                      {organizations
                        .filter(org => {
                          if (newUser.userType === 'college_admin') return org.type === 'college';
                          if (newUser.userType === 'major_admin') return org.type === 'major';
                          return true; // teacher 看所有
                        })
                        .map(org => (
                          <option key={org.id} value={org.id}>
                            {org.type === 'college' ? '学院' : org.type === 'major' ? '专业' : org.type} - {org.name}
                          </option>
                        ))
                      }
                    </select>
                    <p className="mt-1 text-xs text-warm-wood/50">
                      {newUser.userType === 'college_admin' && '选择学院后，该管理员将管理此学院'}
                      {newUser.userType === 'major_admin' && '选择专业后，该负责人将管理此专业'}
                      {newUser.userType === 'teacher' && '选择教师所属的组织'}
                    </p>
                  </div>
                )}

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

      {/* 编辑用户弹窗 */}
      <AnimatePresence>
        {showEditModal && editingUser && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4"
            onClick={() => setShowEditModal(false)}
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
                <h3 className="text-lg font-bold text-warm-wood">编辑用户</h3>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="p-2 text-warm-wood/40 hover:text-warm-wood hover:bg-warm-wood/5 rounded-lg transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 表单 */}
              <div className="p-6 space-y-4">
                {editError && (
                  <div className="px-4 py-3 bg-coral-red/10 text-coral-red rounded-xl text-sm">
                    {editError}
                  </div>
                )}

                {/* 用户类型 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">
                    用户类型 <span className="text-coral-red">*</span>
                  </label>
                  <select
                    value={editForm.userType}
                    onChange={(e) => setEditForm({ ...editForm, userType: e.target.value })}
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  >
                    {USER_TYPE_OPTIONS.map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </div>

                {/* 所属学校 */}
                {editForm.userType !== 'platform_admin' && (
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-2">
                      所属学校 <span className="text-coral-red">*</span>
                    </label>
                    <select
                      value={editForm.tenantId}
                      onChange={(e) => setEditForm({ ...editForm, tenantId: e.target.value })}
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                    >
                      <option value="">请选择学校</option>
                      {tenants.map(t => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* 状态 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">状态</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  >
                    <option value="active">正常</option>
                    <option value="suspended">已停用</option>
                    <option value="pending">待审核</option>
                  </select>
                </div>

                {/* 昵称 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">
                    昵称 <span className="text-coral-red">*</span>
                  </label>
                  <input
                    type="text"
                    value={editForm.nickname}
                    onChange={(e) => setEditForm({ ...editForm, nickname: e.target.value })}
                    placeholder="请输入昵称"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  />
                </div>

                {/* 真实姓名 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">真实姓名</label>
                  <input
                    type="text"
                    value={editForm.realName}
                    onChange={(e) => setEditForm({ ...editForm, realName: e.target.value })}
                    placeholder="请输入真实姓名"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  />
                </div>

                {/* 邮箱 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">邮箱</label>
                  <input
                    type="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    placeholder="请输入邮箱"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  />
                </div>

                {/* 手机号 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">手机号</label>
                  <input
                    type="tel"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    placeholder="请输入手机号"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                  />
                </div>

                {/* 重置密码 */}
                <div>
                  <label className="block text-sm font-medium text-warm-wood mb-2">重置密码</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={editForm.password}
                      onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                      placeholder="留空则不修改密码"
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
                  <p className="mt-1 text-xs text-warm-wood/50">留空则不修改密码</p>
                </div>
              </div>

              {/* 操作按钮 */}
              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-warm-wood/10">
                <Button variant="ghost" onClick={() => setShowEditModal(false)}>
                  取消
                </Button>
                <Button variant="primary" onClick={handleSaveEdit} disabled={saving}>
                  {saving ? '保存中...' : '保存修改'}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
