'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  Plus,
  Search,
  MoreHorizontal,
  Edit,
  Trash2,
  Eye,
  X,
  CheckCircle,
  AlertCircle,
  Phone,
  Mail,
} from 'lucide-react';
import { Card, Tag, Button } from '@/components/ui-library';

// 租户类型
interface Tenant {
  id: string;
  name: string;
  code: string;
  contact_name?: string;
  contact_phone?: string;
  contact_email?: string;
  status: string;
  subscription?: {
    plan: string;
    startedAt: string;
  };
  config?: {
    requireAudit: boolean;
    allowSelfRegister: boolean;
  };
  created_at: string;
  userCount?: number;
}

export default function TenantsPage() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);

  // 表单状态
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
    requireAudit: true,
    allowSelfRegister: true,
  });
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchTenants = async () => {
    setLoading(true);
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
      console.error('获取租户列表失败:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTenants();
  }, []);

  const handleCreate = async () => {
    if (!formData.name || !formData.code) {
      setFormError('请填写学校名称和编码');
      return;
    }

    setFormLoading(true);
    setFormError('');

    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/tenants', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: formData.name,
          code: formData.code.toUpperCase(),
          contactName: formData.contactName,
          contactPhone: formData.contactPhone,
          contactEmail: formData.contactEmail,
          config: {
            requireAudit: formData.requireAudit,
            allowSelfRegister: formData.allowSelfRegister,
          },
        }),
      });

      const data = await res.json();

      if (data.success) {
        setShowCreateModal(false);
        resetForm();
        fetchTenants();
      } else {
        setFormError(data.error || '创建失败');
      }
    } catch (err) {
      setFormError('网络错误');
    } finally {
      setFormLoading(false);
    }
  };

  const handleUpdate = async () => {
    if (!editingTenant) return;

    setFormLoading(true);
    setFormError('');

    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/tenants', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: editingTenant.id,
          name: formData.name,
          contactName: formData.contactName,
          contactPhone: formData.contactPhone,
          contactEmail: formData.contactEmail,
          config: {
            requireAudit: formData.requireAudit,
            allowSelfRegister: formData.allowSelfRegister,
          },
        }),
      });

      const data = await res.json();

      if (data.success) {
        setEditingTenant(null);
        resetForm();
        fetchTenants();
      } else {
        setFormError(data.error || '更新失败');
      }
    } catch (err) {
      setFormError('网络错误');
    } finally {
      setFormLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      code: '',
      contactName: '',
      contactPhone: '',
      contactEmail: '',
      requireAudit: true,
      allowSelfRegister: true,
    });
    setFormError('');
  };

  const openEditModal = (tenant: Tenant) => {
    setEditingTenant(tenant);
    setFormData({
      name: tenant.name,
      code: tenant.code,
      contactName: tenant.contact_name || '',
      contactPhone: tenant.contact_phone || '',
      contactEmail: tenant.contact_email || '',
      requireAudit: tenant.config?.requireAudit ?? true,
      allowSelfRegister: tenant.config?.allowSelfRegister ?? true,
    });
  };

  const filteredTenants = tenants.filter(
    (t) =>
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* 页面标题和操作 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-warm-wood">租户管理</h1>
          <p className="text-warm-wood/60 mt-1">管理平台下的所有学校租户</p>
        </div>
        <Button onClick={() => setShowCreateModal(true)}>
          <Plus className="w-4 h-4" />
          创建租户
        </Button>
      </div>

      {/* 搜索栏 */}
      <div className="relative max-w-md">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-warm-wood/40" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="搜索学校名称或编码..."
          className="w-full pl-11 pr-4 py-2.5 bg-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/40 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none transition-all"
        />
      </div>

      {/* 租户列表 */}
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin w-8 h-8 border-4 border-morning-orange/20 border-t-morning-orange rounded-full" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <AnimatePresence>
            {filteredTenants.map((tenant, index) => (
              <motion.div
                key={tenant.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card variant="interactive" padding="none" className="overflow-hidden">
                  <div className="p-5">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-morning-orange/10 flex items-center justify-center">
                          <Building2 className="w-6 h-6 text-morning-orange" />
                        </div>
                        <div>
                          <h3 className="font-bold text-warm-wood">{tenant.name}</h3>
                          <p className="text-sm text-warm-wood/50 font-mono">{tenant.code}</p>
                        </div>
                      </div>
                      <Tag variant={tenant.status === 'active' ? 'success' : 'error'} size="sm">
                        {tenant.status === 'active' ? '正常' : '停用'}
                      </Tag>
                    </div>

                    {/* 联系信息 */}
                    {(tenant.contact_name || tenant.contact_email) && (
                      <div className="mt-4 pt-4 border-t border-warm-wood/10 space-y-2">
                        {tenant.contact_name && (
                          <p className="text-sm text-warm-wood/60">
                            联系人：{tenant.contact_name}
                          </p>
                        )}
                        {tenant.contact_email && (
                          <p className="text-sm text-warm-wood/60 flex items-center gap-1">
                            <Mail className="w-3 h-3" />
                            {tenant.contact_email}
                          </p>
                        )}
                      </div>
                    )}

                    {/* 配置信息 */}
                    <div className="mt-4 flex items-center gap-2">
                      {tenant.config?.requireAudit && (
                        <Tag variant="warning" size="sm">需审核</Tag>
                      )}
                      {tenant.config?.allowSelfRegister && (
                        <Tag variant="info" size="sm">允许自注册</Tag>
                      )}
                    </div>

                    {/* 创建时间 */}
                    <p className="text-xs text-warm-wood/40 mt-4">
                      创建于 {new Date(tenant.created_at).toLocaleDateString('zh-CN')}
                    </p>
                  </div>

                  {/* 操作栏 */}
                  <div className="px-5 py-3 bg-warm-wood/5 flex justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditModal(tenant)}
                    >
                      <Edit className="w-4 h-4" />
                      编辑
                    </Button>
                  </div>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>

          {filteredTenants.length === 0 && (
            <div className="col-span-full text-center py-12 text-warm-wood/40">
              <Building2 className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>暂无租户数据</p>
            </div>
          )}
        </div>
      )}

      {/* 创建/编辑弹窗 */}
      <AnimatePresence>
        {(showCreateModal || editingTenant) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center p-4"
            onClick={() => { setShowCreateModal(false); setEditingTenant(null); resetForm(); }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl w-full max-w-md shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 border-b border-warm-wood/10 flex items-center justify-between">
                <h2 className="text-lg font-bold text-warm-wood">
                  {editingTenant ? '编辑租户' : '创建租户'}
                </h2>
                <button
                  onClick={() => { setShowCreateModal(false); setEditingTenant(null); resetForm(); }}
                  className="p-2 text-warm-wood/40 hover:text-warm-wood rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {formError && (
                  <div className="flex items-center gap-2 text-sm text-coral-red bg-coral-red/10 rounded-lg px-4 py-2">
                    <AlertCircle className="w-4 h-4" />
                    {formError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                    学校名称 <span className="text-coral-red">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="请输入学校名称"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/40 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none"
                    disabled={!!editingTenant}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                    学校编码 <span className="text-coral-red">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    placeholder="如：BJ-UNIV"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/40 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none font-mono uppercase"
                    disabled={!!editingTenant}
                  />
                  <p className="text-xs text-warm-wood/40 mt-1">唯一标识，创建后不可修改</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                    联系人
                  </label>
                  <input
                    type="text"
                    value={formData.contactName}
                    onChange={(e) => setFormData({ ...formData, contactName: e.target.value })}
                    placeholder="联系人姓名"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/40 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                    联系邮箱
                  </label>
                  <input
                    type="email"
                    value={formData.contactEmail}
                    onChange={(e) => setFormData({ ...formData, contactEmail: e.target.value })}
                    placeholder="contact@school.edu.cn"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/40 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-warm-wood/60 uppercase tracking-wider mb-2">
                    联系电话
                  </label>
                  <input
                    type="tel"
                    value={formData.contactPhone}
                    onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })}
                    placeholder="13800138000"
                    className="w-full px-4 py-2.5 bg-cream-white border border-warm-wood/10 rounded-xl text-warm-wood placeholder:text-warm-wood/40 focus:ring-2 focus:ring-morning-orange/20 focus:border-morning-orange outline-none"
                  />
                </div>

                <div className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-medium text-warm-wood">注册需审核</p>
                    <p className="text-xs text-warm-wood/50">用户注册后需管理员审核</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, requireAudit: !formData.requireAudit })}
                    className={`w-12 h-6 rounded-full transition-colors ${formData.requireAudit ? 'bg-morning-orange' : 'bg-warm-wood/20'}`}
                  >
                    <div className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${formData.requireAudit ? 'translate-x-6' : 'translate-x-0.5'}`} />
                  </button>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-medium text-warm-wood">允许自注册</p>
                    <p className="text-xs text-warm-wood/50">用户可自主注册账号</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, allowSelfRegister: !formData.allowSelfRegister })}
                    className={`w-12 h-6 rounded-full transition-colors ${formData.allowSelfRegister ? 'bg-morning-orange' : 'bg-warm-wood/20'}`}
                  >
                    <div className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${formData.allowSelfRegister ? 'translate-x-6' : 'translate-x-0.5'}`} />
                  </button>
                </div>
              </div>

              <div className="p-5 border-t border-warm-wood/10 flex justify-end gap-3">
                <Button
                  variant="outline"
                  onClick={() => { setShowCreateModal(false); setEditingTenant(null); resetForm(); }}
                >
                  取消
                </Button>
                <Button onClick={editingTenant ? handleUpdate : handleCreate} disabled={formLoading}>
                  {formLoading ? '处理中...' : editingTenant ? '保存' : '创建'}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
