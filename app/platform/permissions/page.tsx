'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Shield,
  Users,
  Key,
  Check,
  X,
  Edit3,
  Save,
  Plus,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { Card, Tag, Button } from '@/components/ui-library';
import { useAdmin } from '../layout';

// 角色类型
interface Role {
  id: string;
  name: string;
  code: string;
  type: string;
  description: string | null;
  level: number;
  is_default: boolean;
  created_at: string;
}

// 权限类型
interface Permission {
  id: string;
  name: string;
  code: string;
  resource: string;
  action: string;
  description: string | null;
}

// 新角色表单
interface NewRoleForm {
  name: string;
  code: string;
  description: string;
  level: number;
}

export default function PlatformPermissionsPage() {
  const { user: currentUser } = useAdmin();
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'roles' | 'permissions'>('roles');
  
  // 弹窗状态
  const [showAddRoleModal, setShowAddRoleModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // 新角色表单
  const [newRole, setNewRole] = useState<NewRoleForm>({
    name: '',
    code: '',
    description: '',
    level: 10,
  });

  // 加载数据
  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      
      // 加载角色
      const rolesRes = await fetch('/api/platform/roles', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (rolesRes.ok) {
        const data = await rolesRes.json();
        setRoles(data.roles || []);
      }

      // 加载权限
      const permsRes = await fetch('/api/platform/permissions', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (permsRes.ok) {
        const data = await permsRes.json();
        setPermissions(data.permissions || []);
      }
    } catch (err) {
      console.error('加载数据失败:', err);
    } finally {
      setLoading(false);
    }
  };

  // 打开添加角色弹窗
  const handleOpenAddRole = () => {
    setNewRole({ name: '', code: '', description: '', level: 10 });
    setError('');
    setSuccess('');
    setShowAddRoleModal(true);
  };

  // 提交创建角色
  const handleSubmitRole = async () => {
    setError('');
    
    // 验证
    if (!newRole.name.trim()) {
      setError('请输入角色名称');
      return;
    }
    if (!newRole.code.trim()) {
      setError('请输入角色编码');
      return;
    }
    if (!/^[a-z_]+$/.test(newRole.code)) {
      setError('角色编码只能包含小写字母和下划线');
      return;
    }

    setSubmitting(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/platform/roles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(newRole),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '创建失败');
      } else {
        setSuccess('角色创建成功！');
        // 刷新列表
        await fetchData();
        // 2秒后关闭弹窗
        setTimeout(() => {
          setShowAddRoleModal(false);
          setSuccess('');
        }, 1500);
      }
    } catch (err) {
      setError('网络错误，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  // 获取角色类型标签
  const getRoleTypeTag = (type: string) => {
    const typeMap: Record<string, { variant: 'success' | 'warning' | 'default'; label: string }> = {
      system: { variant: 'success', label: '系统角色' },
      custom: { variant: 'warning', label: '自定义角色' },
    };
    const config = typeMap[type] || { variant: 'default', label: type };
    return <Tag variant={config.variant}>{config.label}</Tag>;
  };

  // 获取资源类型标签
  const getResourceTag = (resource: string) => {
    const colors: Record<string, string> = {
      platform: 'text-morning-orange',
      tenant: 'text-mint-green',
      textbook: 'text-sky-blue',
      user: 'text-warm-wood',
    };
    return <span className={`font-medium ${colors[resource] || 'text-warm-wood'}`}>{resource}</span>;
  };

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-warm-wood">权限管理</h1>
          <p className="text-warm-wood/60 mt-1">管理角色和权限配置</p>
        </div>
      </div>

      {/* 标签切换 */}
      <div className="flex bg-warm-wood/5 rounded-full p-1 w-fit">
        <button
          onClick={() => setActiveTab('roles')}
          className={`px-5 py-2 text-sm font-bold rounded-full transition-all ${
            activeTab === 'roles'
              ? 'bg-white text-warm-wood shadow-sm'
              : 'text-warm-wood/60 hover:text-warm-wood'
          }`}
        >
          <Users className="w-4 h-4 inline mr-2" />
          角色管理
        </button>
        <button
          onClick={() => setActiveTab('permissions')}
          className={`px-5 py-2 text-sm font-bold rounded-full transition-all ${
            activeTab === 'permissions'
              ? 'bg-white text-warm-wood shadow-sm'
              : 'text-warm-wood/60 hover:text-warm-wood'
          }`}
        >
          <Key className="w-4 h-4 inline mr-2" />
          权限列表
        </button>
      </div>

      {/* 角色管理 */}
      {activeTab === 'roles' && (
        <Card variant="default" padding="none">
          <div className="px-5 py-4 border-b border-warm-wood/10 flex items-center justify-between">
            <h3 className="font-bold text-warm-wood">系统角色</h3>
            <Button variant="outline" size="sm" onClick={handleOpenAddRole}>
              <Plus className="w-4 h-4" />
              添加角色
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-warm-wood/5">
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">角色名称</th>
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">角色编码</th>
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">类型</th>
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">层级</th>
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">描述</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-warm-wood/40">
                      加载中...
                    </td>
                  </tr>
                ) : roles.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-warm-wood/40">
                      暂无角色数据
                    </td>
                  </tr>
                ) : (
                  roles.map((role) => (
                    <tr key={role.id} className="border-b border-warm-wood/5 hover:bg-warm-wood/5 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <Shield className="w-4 h-4 text-morning-orange" />
                          <span className="font-medium text-warm-wood">{role.name}</span>
                          {role.is_default && <Tag variant="info">默认</Tag>}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-warm-wood/60 font-mono text-sm">{role.code}</td>
                      <td className="px-5 py-4">{getRoleTypeTag(role.type)}</td>
                      <td className="px-5 py-4 text-warm-wood">{role.level}</td>
                      <td className="px-5 py-4 text-warm-wood/60 text-sm">{role.description || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 权限列表 */}
      {activeTab === 'permissions' && (
        <Card variant="default" padding="none">
          <div className="px-5 py-4 border-b border-warm-wood/10">
            <h3 className="font-bold text-warm-wood">权限列表</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-warm-wood/5">
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">权限名称</th>
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">权限编码</th>
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">资源</th>
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">操作</th>
                  <th className="text-left px-5 py-3 text-xs font-bold text-warm-wood/60 uppercase tracking-wider">描述</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-warm-wood/40">
                      加载中...
                    </td>
                  </tr>
                ) : permissions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-warm-wood/40">
                      暂无权限数据
                    </td>
                  </tr>
                ) : (
                  permissions.map((perm) => (
                    <tr key={perm.id} className="border-b border-warm-wood/5 hover:bg-warm-wood/5 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <Key className="w-4 h-4 text-mint-green" />
                          <span className="font-medium text-warm-wood">{perm.name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-warm-wood/60 font-mono text-sm">{perm.code}</td>
                      <td className="px-5 py-4">{getResourceTag(perm.resource)}</td>
                      <td className="px-5 py-4">
                        <Tag variant="default">{perm.action}</Tag>
                      </td>
                      <td className="px-5 py-4 text-warm-wood/60 text-sm">{perm.description || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 说明 */}
      <Card variant="default" padding="lg" className="bg-morning-orange/5 border-morning-orange/10">
        <div className="flex items-start gap-3">
          <Shield className="w-5 h-5 text-morning-orange mt-0.5" />
          <div>
            <h4 className="font-bold text-warm-wood mb-1">权限说明</h4>
            <p className="text-sm text-warm-wood/60">
              系统采用 RBAC（基于角色的访问控制）模型。用户通过分配角色获得相应权限。
              系统角色不可编辑，但可以创建自定义角色并分配权限。
            </p>
          </div>
        </div>
      </Card>

      {/* 添加角色弹窗 */}
      <AnimatePresence>
        {showAddRoleModal && (
          <>
            {/* 背景遮罩 */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/30 z-50"
              onClick={() => !submitting && setShowAddRoleModal(false)}
            />
            
            {/* 弹窗内容 */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md"
            >
              <Card variant="elevated" padding="none" className="bg-white">
                {/* 头部 */}
                <div className="px-6 py-4 border-b border-warm-wood/10 flex items-center justify-between">
                  <h3 className="font-bold text-warm-wood text-lg">添加角色</h3>
                  <button
                    onClick={() => !submitting && setShowAddRoleModal(false)}
                    className="p-1 text-warm-wood/40 hover:text-warm-wood rounded-lg"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* 表单 */}
                <div className="p-6 space-y-4">
                  {/* 角色名称 */}
                  <div>
                    <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                      角色名称 <span className="text-coral-red">*</span>
                    </label>
                    <input
                      type="text"
                      value={newRole.name}
                      onChange={(e) => setNewRole({ ...newRole, name: e.target.value })}
                      placeholder="如：课程管理员"
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                    />
                  </div>

                  {/* 角色编码 */}
                  <div>
                    <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                      角色编码 <span className="text-coral-red">*</span>
                    </label>
                    <input
                      type="text"
                      value={newRole.code}
                      onChange={(e) => setNewRole({ ...newRole, code: e.target.value.toLowerCase().replace(/[^a-z_]/g, '') })}
                      placeholder="如：course_admin"
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all font-mono"
                    />
                    <p className="text-xs text-warm-wood/40 mt-1">只能包含小写字母和下划线</p>
                  </div>

                  {/* 层级 */}
                  <div>
                    <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                      层级
                    </label>
                    <input
                      type="number"
                      value={newRole.level}
                      onChange={(e) => setNewRole({ ...newRole, level: parseInt(e.target.value) || 10 })}
                      min={1}
                      max={100}
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
                    />
                    <p className="text-xs text-warm-wood/40 mt-1">数值越小权限越高</p>
                  </div>

                  {/* 描述 */}
                  <div>
                    <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                      描述
                    </label>
                    <textarea
                      value={newRole.description}
                      onChange={(e) => setNewRole({ ...newRole, description: e.target.value })}
                      placeholder="角色职责说明..."
                      rows={3}
                      className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/30 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all resize-none"
                    />
                  </div>

                  {/* 错误/成功提示 */}
                  {error && (
                    <div className="flex items-center gap-2 px-4 py-3 bg-coral-red/10 border border-coral-red/20 rounded-xl text-coral-red text-sm">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      {error}
                    </div>
                  )}
                  {success && (
                    <div className="flex items-center gap-2 px-4 py-3 bg-mint-green/10 border border-mint-green/20 rounded-xl text-mint-green text-sm">
                      <Check className="w-4 h-4 flex-shrink-0" />
                      {success}
                    </div>
                  )}
                </div>

                {/* 底部按钮 */}
                <div className="px-6 py-4 border-t border-warm-wood/10 flex items-center justify-end gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setShowAddRoleModal(false)}
                    disabled={submitting}
                  >
                    取消
                  </Button>
                  <Button
                    variant="primary"
                    onClick={handleSubmitRole}
                    disabled={submitting}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        创建中...
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        创建角色
                      </>
                    )}
                  </Button>
                </div>
              </Card>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
