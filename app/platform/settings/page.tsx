'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Settings,
  Globe,
  Mail,
  Shield,
  Database,
  Server,
  Check,
  AlertCircle,
  RefreshCw,
  Save,
  Loader2,
  ToggleLeft,
  ToggleRight,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { Card, Tag, Button } from '@/components/ui-library';
import { useAdmin } from '../layout';

// 系统信息类型
interface SystemInfo {
  version: string;
  nodeVersion: string;
  environment: string;
  database: {
    type: string;
    status: string;
    host: string;
  };
  storage: {
    type: string;
    status: string;
    bucket: string;
  };
  ai: {
    provider: string;
    model: string;
  };
}

// 安全设置类型
interface SecuritySettings {
  requireAudit: boolean;
  mfaEnabled: boolean;
  loginLogEnabled: boolean;
  passwordMinLength: number;
  sessionExpiry: number;
}

export default function PlatformSettingsPage() {
  const { user: currentUser } = useAdmin();
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [securitySettings, setSecuritySettings] = useState<SecuritySettings>({
    requireAudit: true,
    mfaEnabled: false,
    loginLogEnabled: true,
    passwordMinLength: 8,
    sessionExpiry: 7,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // 加载系统信息
  useEffect(() => {
    fetchSystemInfo();
  }, []);

  const fetchSystemInfo = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/platform/settings', {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      if (res.ok) {
        const data = await res.json();
        setSystemInfo(data.systemInfo);
        if (data.securitySettings) {
          setSecuritySettings(data.securitySettings);
        }
      } else {
        // 使用默认数据
        setSystemInfo({
          version: '2.0.0',
          nodeVersion: process.env.NODE_VERSION || '20.x',
          environment: process.env.NODE_ENV || 'production',
          database: {
            type: 'PostgreSQL',
            status: 'connected',
            host: process.env.DATABASE_HOST || 'localhost',
          },
          storage: {
            type: 'OSS / MinIO',
            status: 'connected',
            bucket: process.env.MINIO_BUCKET || 'ai-teaching',
          },
          ai: {
            provider: 'Coze 内置模型',
            model: 'doubao-seed-2-0-pro',
          },
        });
      }
    } catch (err) {
      console.error('加载系统信息失败:', err);
    } finally {
      setLoading(false);
    }
  };

  // 切换安全设置
  const toggleSetting = async (key: keyof SecuritySettings) => {
    const newValue = !securitySettings[key];
    setSecuritySettings(prev => ({ ...prev, [key]: newValue }));
    
    // 保存到后端
    try {
      const token = localStorage.getItem('accessToken');
      await fetch('/api/platform/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ [key]: newValue }),
      });
      
      setMessage({ type: 'success', text: '设置已保存' });
      setTimeout(() => setMessage(null), 2000);
    } catch (err) {
      // 回滚
      setSecuritySettings(prev => ({ ...prev, [key]: !newValue }));
      setMessage({ type: 'error', text: '保存失败' });
    }
  };

  // 清空缓存
  const handleClearCache = async () => {
    if (!confirm('确定要清空系统缓存吗？这将清除所有临时数据。')) {
      return;
    }

    setClearingCache(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/platform/settings/cache', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (res.ok) {
        setMessage({ type: 'success', text: '缓存已清空' });
      } else {
        setMessage({ type: 'error', text: data.error || '清空失败' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: '网络错误' });
    } finally {
      setClearingCache(false);
      setTimeout(() => setMessage(null), 3000);
    }
  };

  // 重置系统（仅显示确认，不实际执行）
  const handleResetSystem = () => {
    if (confirm('⚠️ 警告：此操作将删除所有数据，包括用户、租户、教材等，且不可恢复！\n\n确定要继续吗？')) {
      if (confirm('🚨 最后确认：您真的要重置整个系统吗？此操作无法撤销！')) {
        // 实际重置逻辑需要非常谨慎，这里只是示例
        setMessage({ type: 'error', text: '重置功能已禁用，请联系技术支持' });
      }
    }
  };

  // 获取状态标签
  const getStatusTag = (status: string) => {
    const statusMap: Record<string, { variant: 'success' | 'error' | 'warning'; label: string }> = {
      connected: { variant: 'success', label: '已连接' },
      disconnected: { variant: 'error', label: '未连接' },
      error: { variant: 'warning', label: '异常' },
    };
    const config = statusMap[status] || { variant: 'warning', label: status };
    return <Tag variant={config.variant}>{config.label}</Tag>;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin w-8 h-8 border-4 border-morning-orange/20 border-t-morning-orange rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-warm-wood">系统设置</h1>
          <p className="text-warm-wood/60 mt-1">查看和管理系统配置</p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchSystemInfo}>
          <RefreshCw className="w-4 h-4" />
          刷新
        </Button>
      </div>

      {/* 消息提示 */}
      <AnimatePresence>
        {message && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`flex items-center gap-2 px-4 py-3 rounded-xl ${
              message.type === 'success' 
                ? 'bg-mint-green/10 border border-mint-green/20 text-mint-green' 
                : 'bg-coral-red/10 border border-coral-red/20 text-coral-red'
            }`}
          >
            {message.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {message.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 系统信息 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 基本信息 */}
        <Card variant="default" padding="lg">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 rounded-lg bg-morning-orange/10">
              <Server className="w-5 h-5 text-morning-orange" />
            </div>
            <h3 className="font-bold text-warm-wood">系统信息</h3>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between py-3 border-b border-warm-wood/10">
              <span className="text-warm-wood/60">系统版本</span>
              <span className="font-medium text-warm-wood">{systemInfo?.version || '-'}</span>
            </div>
            <div className="flex items-center justify-between py-3 border-b border-warm-wood/10">
              <span className="text-warm-wood/60">Node.js 版本</span>
              <span className="font-medium text-warm-wood">{systemInfo?.nodeVersion || '-'}</span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-warm-wood/60">运行环境</span>
              <Tag variant={systemInfo?.environment === 'production' ? 'success' : 'warning'}>
                {systemInfo?.environment === 'production' ? '生产环境' : '开发环境'}
              </Tag>
            </div>
          </div>
        </Card>

        {/* 数据库状态 */}
        <Card variant="default" padding="lg">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 rounded-lg bg-mint-green/10">
              <Database className="w-5 h-5 text-mint-green" />
            </div>
            <h3 className="font-bold text-warm-wood">数据库</h3>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between py-3 border-b border-warm-wood/10">
              <span className="text-warm-wood/60">数据库类型</span>
              <span className="font-medium text-warm-wood">{systemInfo?.database.type || '-'}</span>
            </div>
            <div className="flex items-center justify-between py-3 border-b border-warm-wood/10">
              <span className="text-warm-wood/60">主机地址</span>
              <span className="font-medium text-warm-wood font-mono text-sm">{systemInfo?.database.host || '-'}</span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-warm-wood/60">连接状态</span>
              {getStatusTag(systemInfo?.database.status || 'disconnected')}
            </div>
          </div>
        </Card>

        {/* 存储状态 */}
        <Card variant="default" padding="lg">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 rounded-lg bg-sky-blue/10">
              <Globe className="w-5 h-5 text-sky-blue" />
            </div>
            <h3 className="font-bold text-warm-wood">对象存储</h3>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between py-3 border-b border-warm-wood/10">
              <span className="text-warm-wood/60">存储类型</span>
              <span className="font-medium text-warm-wood">{systemInfo?.storage.type || '-'}</span>
            </div>
            <div className="flex items-center justify-between py-3 border-b border-warm-wood/10">
              <span className="text-warm-wood/60">存储桶</span>
              <span className="font-medium text-warm-wood font-mono text-sm">{systemInfo?.storage.bucket || '-'}</span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-warm-wood/60">连接状态</span>
              {getStatusTag(systemInfo?.storage.status || 'disconnected')}
            </div>
          </div>
        </Card>

        {/* AI 配置 */}
        <Card variant="default" padding="lg">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 rounded-lg bg-warm-wood/10">
              <Shield className="w-5 h-5 text-warm-wood" />
            </div>
            <h3 className="font-bold text-warm-wood">AI 模型</h3>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between py-3 border-b border-warm-wood/10">
              <span className="text-warm-wood/60">模型提供商</span>
              <span className="font-medium text-warm-wood">{systemInfo?.ai.provider || '-'}</span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-warm-wood/60">默认模型</span>
              <span className="font-medium text-warm-wood font-mono text-sm">{systemInfo?.ai.model || '-'}</span>
            </div>
          </div>
        </Card>
      </div>

      {/* 安全设置 - 可操作 */}
      <Card variant="default" padding="lg">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 rounded-lg bg-coral-red/10">
            <Shield className="w-5 h-5 text-coral-red" />
          </div>
          <h3 className="font-bold text-warm-wood">安全设置</h3>
        </div>

        <div className="space-y-4">
          {/* 用户注册审核 */}
          <div className="flex items-center justify-between py-4 border-b border-warm-wood/10">
            <div>
              <p className="font-medium text-warm-wood">用户注册审核</p>
              <p className="text-sm text-warm-wood/60 mt-1">新用户注册需管理员审核后才能使用系统</p>
            </div>
            <button
              onClick={() => toggleSetting('requireAudit')}
              className="flex items-center gap-2"
            >
              {securitySettings.requireAudit ? (
                <>
                  <ToggleRight className="w-10 h-6 text-morning-orange" />
                  <span className="text-sm text-morning-orange font-medium">已开启</span>
                </>
              ) : (
                <>
                  <ToggleLeft className="w-10 h-6 text-warm-wood/40" />
                  <span className="text-sm text-warm-wood/40">已关闭</span>
                </>
              )}
            </button>
          </div>

          {/* 多因素认证 */}
          <div className="flex items-center justify-between py-4 border-b border-warm-wood/10">
            <div>
              <p className="font-medium text-warm-wood">多因素认证</p>
              <p className="text-sm text-warm-wood/60 mt-1">登录时需要验证手机或邮箱验证码</p>
            </div>
            <button
              onClick={() => toggleSetting('mfaEnabled')}
              className="flex items-center gap-2"
            >
              {securitySettings.mfaEnabled ? (
                <>
                  <ToggleRight className="w-10 h-6 text-morning-orange" />
                  <span className="text-sm text-morning-orange font-medium">已开启</span>
                </>
              ) : (
                <>
                  <ToggleLeft className="w-10 h-6 text-warm-wood/40" />
                  <span className="text-sm text-warm-wood/40">已关闭</span>
                </>
              )}
            </button>
          </div>

          {/* 登录日志 */}
          <div className="flex items-center justify-between py-4 border-b border-warm-wood/10">
            <div>
              <p className="font-medium text-warm-wood">登录日志</p>
              <p className="text-sm text-warm-wood/60 mt-1">记录所有用户的登录行为，便于安全审计</p>
            </div>
            <button
              onClick={() => toggleSetting('loginLogEnabled')}
              className="flex items-center gap-2"
            >
              {securitySettings.loginLogEnabled ? (
                <>
                  <ToggleRight className="w-10 h-6 text-morning-orange" />
                  <span className="text-sm text-morning-orange font-medium">已开启</span>
                </>
              ) : (
                <>
                  <ToggleLeft className="w-10 h-6 text-warm-wood/40" />
                  <span className="text-sm text-warm-wood/40">已关闭</span>
                </>
              )}
            </button>
          </div>

          {/* 密码最小长度 */}
          <div className="flex items-center justify-between py-4 border-b border-warm-wood/10">
            <div>
              <p className="font-medium text-warm-wood">密码最小长度</p>
              <p className="text-sm text-warm-wood/60 mt-1">用户设置密码时的最小字符数</p>
            </div>
            <select
              value={securitySettings.passwordMinLength}
              onChange={(e) => setSecuritySettings(prev => ({ ...prev, passwordMinLength: parseInt(e.target.value) }))}
              className="px-4 py-2 bg-cream-white border border-warm-wood/10 rounded-lg text-warm-wood"
            >
              <option value={6}>6 位</option>
              <option value={8}>8 位</option>
              <option value={10}>10 位</option>
              <option value={12}>12 位</option>
            </select>
          </div>

          {/* 会话过期时间 */}
          <div className="flex items-center justify-between py-4">
            <div>
              <p className="font-medium text-warm-wood">会话过期时间</p>
              <p className="text-sm text-warm-wood/60 mt-1">用户登录状态的有效期，过期后需重新登录</p>
            </div>
            <select
              value={securitySettings.sessionExpiry}
              onChange={(e) => setSecuritySettings(prev => ({ ...prev, sessionExpiry: parseInt(e.target.value) }))}
              className="px-4 py-2 bg-cream-white border border-warm-wood/10 rounded-lg text-warm-wood"
            >
              <option value={1}>1 天</option>
              <option value={3}>3 天</option>
              <option value={7}>7 天</option>
              <option value={14}>14 天</option>
              <option value={30}>30 天</option>
            </select>
          </div>
        </div>
      </Card>

      {/* 系统维护 */}
      <Card variant="default" padding="lg">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 rounded-lg bg-morning-orange/10">
            <Settings className="w-5 h-5 text-morning-orange" />
          </div>
          <h3 className="font-bold text-warm-wood">系统维护</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* 清空缓存 */}
          <div className="p-4 bg-cream-white rounded-xl border border-warm-wood/10">
            <div className="flex items-center gap-3 mb-3">
              <Trash2 className="w-5 h-5 text-warm-wood" />
              <span className="font-medium text-warm-wood">清空缓存</span>
            </div>
            <p className="text-sm text-warm-wood/60 mb-4">清除系统临时缓存，解决部分显示问题</p>
            <Button
              variant="outline"
              size="sm"
              onClick={handleClearCache}
              disabled={clearingCache}
            >
              {clearingCache ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  清空中...
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  清空缓存
                </>
              )}
            </Button>
          </div>

          {/* 导出日志 */}
          <div className="p-4 bg-cream-white rounded-xl border border-warm-wood/10">
            <div className="flex items-center gap-3 mb-3">
              <Database className="w-5 h-5 text-warm-wood" />
              <span className="font-medium text-warm-wood">导出日志</span>
            </div>
            <p className="text-sm text-warm-wood/60 mb-4">下载系统运行日志用于分析</p>
            <Button variant="outline" size="sm">
              <Database className="w-4 h-4" />
              导出日志
            </Button>
          </div>

          {/* 检查更新 */}
          <div className="p-4 bg-cream-white rounded-xl border border-warm-wood/10">
            <div className="flex items-center gap-3 mb-3">
              <RefreshCw className="w-5 h-5 text-warm-wood" />
              <span className="font-medium text-warm-wood">检查更新</span>
            </div>
            <p className="text-sm text-warm-wood/60 mb-4">检查是否有新版本可用</p>
            <Button variant="outline" size="sm">
              <RefreshCw className="w-4 h-4" />
              检查更新
            </Button>
          </div>
        </div>
      </Card>

      {/* 危险操作 */}
      <Card variant="default" padding="lg" className="border-coral-red/20">
        <div className="flex items-center gap-3 mb-4">
          <AlertCircle className="w-5 h-5 text-coral-red" />
          <h3 className="font-bold text-coral-red">危险操作</h3>
        </div>
        <p className="text-warm-wood/60 text-sm mb-4">
          以下操作不可逆，请谨慎操作。
        </p>
        <div className="flex gap-3">
          <Button variant="danger" size="sm" onClick={handleClearCache} disabled={clearingCache}>
            {clearingCache ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                处理中...
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4" />
                清空缓存
              </>
            )}
          </Button>
          <Button variant="outline" size="sm" onClick={handleResetSystem}>
            <RotateCcw className="w-4 h-4" />
            重置系统
          </Button>
        </div>
      </Card>
    </div>
  );
}
