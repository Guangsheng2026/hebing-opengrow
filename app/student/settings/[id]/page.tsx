'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle,
  Loader2,
  Copy,
  Check,
  Bell,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { QQIcon, FeishuIcon, DingTalkIcon } from '@/components/brand-icons';

interface Binding {
  platform: string;
  platform_user_name: string;
  is_active: boolean;
  created_at: string;
}

export default function SocialSettingsPage() {
  const router = useRouter();
  const params = useParams();
  const userId = params.id as string;

  const [bindings, setBindings] = useState<Binding[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);

  // 推送计划
  const [schedules, setSchedules] = useState<any[]>([]);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [newSchedule, setNewSchedule] = useState({
    name: '',
    contentType: 'fortune',
    scheduleType: 'daily',
    scheduleTime: '08:00',
    scheduleDays: [0, 1, 2, 3, 4, 5, 6],
    channels: [] as string[],
    customMessage: '',
    newsKeywords: '',
  });

  // 绑定表单
  const [feishuUserId, setFeishuUserId] = useState('');
  const [dingtalkUserId, setDingtalkUserId] = useState('');
  const [dingtalkWebhook, setDingtalkWebhook] = useState('');
  const [qqUserId, setQqUserId] = useState('');
  const [bindingPlatform, setBindingPlatform] = useState<string | null>(null);

  // 获取当前域名（开发和生产环境自动适配）
  const [baseUrl, setBaseUrl] = useState('');
  
  useEffect(() => {
    // 使用当前页面的域名，自动适配开发/生产环境
    if (typeof window !== 'undefined') {
      setBaseUrl(window.location.origin);
    }
  }, []);

  const webhookUrls = {
    feishu: `${baseUrl}/api/social/feishu`,
    dingtalk: `${baseUrl}/api/social/dingtalk`,
    qq: `${baseUrl}/api/social/qq`,
  };

  useEffect(() => {
    loadBindings();
    loadSchedules();
  }, [userId]);

  const loadSchedules = async () => {
    try {
      const res = await fetch(`/api/bookworm/schedule?userId=${userId}`);
      const data = await res.json();
      if (data.schedules) {
        setSchedules(data.schedules);
      }
    } catch (error) {
      console.error('加载推送计划失败:', error);
    }
  };

  const createSchedule = async () => {
    try {
      const res = await fetch('/api/bookworm/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          name: newSchedule.name,
          contentType: newSchedule.contentType,
          scheduleType: newSchedule.scheduleType,
          scheduleTime: newSchedule.scheduleTime,
          scheduleDays: newSchedule.scheduleDays,
          channels: newSchedule.channels,
          contentConfig: {
            message: newSchedule.customMessage,
            keywords: newSchedule.newsKeywords?.split(/[,，]/).map(k => k.trim()).filter(Boolean),
          },
        }),
      });
      
      const data = await res.json();
      if (data.success) {
        setShowScheduleModal(false);
        loadSchedules();
        setNewSchedule({
          name: '',
          contentType: 'fortune',
          scheduleType: 'daily',
          scheduleTime: '08:00',
          scheduleDays: [0, 1, 2, 3, 4, 5, 6],
          channels: [],
          customMessage: '',
          newsKeywords: '',
        });
      } else {
        alert(data.error || '创建失败');
      }
    } catch (error) {
      alert('创建失败');
    }
  };

  const toggleSchedule = async (id: string, enabled: boolean) => {
    try {
      await fetch('/api/bookworm/schedule/[id]', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, userId, enabled }),
      });
      loadSchedules();
    } catch (error) {
      alert('操作失败');
    }
  };

  const deleteSchedule = async (id: string) => {
    if (!confirm('确定要删除这个推送计划吗？')) return;
    
    try {
      await fetch(`/api/bookworm/schedule/[id]?id=${id}&userId=${userId}`, {
        method: 'DELETE',
      });
      loadSchedules();
    } catch (error) {
      alert('删除失败');
    }
  };

  const testSchedule = async (id: string) => {
    try {
      const res = await fetch('/api/bookworm/schedule/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scheduleId: id, test: true }),
      });
      
      const data = await res.json();
      if (data.success) {
        alert('测试推送已发送！');
      } else {
        alert(data.error || '测试失败');
      }
    } catch (error) {
      alert('测试失败');
    }
  };

  const loadBindings = async () => {
    try {
      const res = await fetch(`/api/social/bind?userId=${userId}`);
      const data = await res.json();
      if (data.success) {
        setBindings(data.bindings);
      }
    } catch (error) {
      console.error('加载绑定失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleBind = async (platform: 'feishu' | 'dingtalk' | 'qq') => {
    const platformUserId = platform === 'feishu' 
      ? feishuUserId 
      : platform === 'qq' 
        ? qqUserId 
        : dingtalkUserId;
    
    if (!platformUserId) {
      alert('请填写平台用户ID');
      return;
    }

    setBindingPlatform(platform);

    try {
      const res = await fetch('/api/social/bind', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          platform,
          platformUserId,
          webhookUrl: platform === 'dingtalk' ? dingtalkWebhook : undefined,
        }),
      });

      const data = await res.json();
      if (data.success) {
        alert('绑定成功！');
        loadBindings();
        if (platform === 'feishu') setFeishuUserId('');
        else if (platform === 'qq') setQqUserId('');
        else setDingtalkUserId('');
      } else {
        alert(data.error || '绑定失败');
      }
    } catch (error) {
      alert('绑定失败');
    } finally {
      setBindingPlatform(null);
    }
  };

  const handleUnbind = async (platform: string) => {
    if (!confirm('确定要解绑吗？')) return;

    try {
      const res = await fetch(`/api/social/bind?userId=${userId}&platform=${platform}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        loadBindings();
      }
    } catch (error) {
      alert('解绑失败');
    }
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };

  const getBindingStatus = (platform: string) => {
    return bindings.find(b => b.platform === platform);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-green-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border-b">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center gap-4">
          <button
            onClick={() => router.push('/student')}
            className="p-2 hover:bg-gray-100 rounded-lg"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-gray-800">社交账号绑定</h1>
            <p className="text-sm text-gray-500">绑定后，书虫可以通过飞书/钉钉和你聊天</p>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        {/* 引导说明 */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-2xl p-5"
        >
          <h4 className="font-bold text-green-800 mb-3 flex items-center gap-2">
            <span className="text-lg">🐛</span>
            如何在社交平台找到书虫？
          </h4>
          <div className="text-sm text-green-700 space-y-3">
            <div className="flex items-start gap-3">
              <span className="flex-shrink-0 w-6 h-6 rounded-full bg-green-500 text-white text-xs flex items-center justify-center font-bold">1</span>
              <div>
                <strong>老师创建机器人</strong>：老师需要在飞书/钉钉/QQ开放平台创建机器人，并配置 Webhook
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="flex-shrink-0 w-6 h-6 rounded-full bg-green-500 text-white text-xs flex items-center justify-center font-bold">2</span>
              <div>
                <strong>添加机器人为好友</strong>：在对应平台搜索机器人，添加好友或加入群聊
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="flex-shrink-0 w-6 h-6 rounded-full bg-green-500 text-white text-xs flex items-center justify-center font-bold">3</span>
              <div>
                <strong>绑定你的账号</strong>：在下方填写你在该平台的用户ID，完成绑定
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="flex-shrink-0 w-6 h-6 rounded-full bg-green-500 text-white text-xs flex items-center justify-center font-bold">4</span>
              <div>
                <strong>开始聊天</strong>：@书虫 或直接发送消息，书虫就会回复你啦！
              </div>
            </div>
          </div>
          <div className="mt-4 p-3 bg-white/50 rounded-xl text-xs text-green-600">
            💡 提示：如果老师还没配置机器人，请提醒老师联系管理员获取配置指南
          </div>
        </motion.div>

        {/* QQ绑定 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl border border-gray-200 overflow-hidden"
        >
          <div className="p-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center">
              <QQIcon size={24} />
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-gray-800">QQ</h3>
              <p className="text-xs text-gray-500">在QQ频道/群里和书虫聊天</p>
            </div>
            {getBindingStatus('qq') && (
              <span className="flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-1 rounded-full">
                <CheckCircle className="w-3 h-3" />
                已绑定
              </span>
            )}
          </div>

          <div className="p-4 space-y-4">
            {/* Webhook 地址 */}
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">
                Webhook 地址
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={webhookUrls.qq}
                  readOnly
                  className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-600"
                />
                <button
                  onClick={() => copyToClipboard(webhookUrls.qq, 'qq-url')}
                  className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                >
                  {copied === 'qq-url' ? (
                    <Check className="w-4 h-4 text-green-500" />
                  ) : (
                    <Copy className="w-4 h-4 text-gray-500" />
                  )}
                </button>
              </div>
              <p className="text-xs text-gray-400 mt-1">
                将此地址配置到QQ机器人的事件订阅地址
              </p>
            </div>

            {/* 用户ID绑定 */}
            {!getBindingStatus('qq') ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={qqUserId}
                  onChange={(e) => setQqUserId(e.target.value)}
                  placeholder="输入你的QQ号或频道用户ID"
                  className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none"
                />
                <button
                  onClick={() => handleBind('qq')}
                  disabled={bindingPlatform === 'qq'}
                  className="px-4 py-2 bg-green-500 text-white text-sm font-medium rounded-lg hover:bg-green-600 disabled:opacity-50 transition-colors"
                >
                  {bindingPlatform === 'qq' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    '绑定'
                  )}
                </button>
              </div>
            ) : (
              <button
                onClick={() => handleUnbind('qq')}
                className="w-full py-2 text-red-500 hover:bg-red-50 rounded-lg text-sm transition-colors"
              >
                解除绑定
              </button>
            )}
          </div>
        </motion.div>

        {/* 飞书绑定 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white rounded-2xl border border-gray-200 overflow-hidden"
        >
          <div className="p-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center">
              <FeishuIcon size={24} />
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-gray-800">飞书</h3>
              <p className="text-xs text-gray-500">在飞书里和书虫聊天</p>
            </div>
            {getBindingStatus('feishu') && (
              <span className="flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-1 rounded-full">
                <CheckCircle className="w-3 h-3" />
                已绑定
              </span>
            )}
          </div>

          <div className="p-4 space-y-4">
            {/* Webhook 地址 */}
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">
                Webhook 地址
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={webhookUrls.feishu}
                  readOnly
                  className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-600"
                />
                <button
                  onClick={() => copyToClipboard(webhookUrls.feishu, 'feishu-url')}
                  className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                >
                  {copied === 'feishu-url' ? (
                    <Check className="w-4 h-4 text-green-500" />
                  ) : (
                    <Copy className="w-4 h-4 text-gray-500" />
                  )}
                </button>
              </div>
              <p className="text-xs text-gray-400 mt-1">
                将此地址配置到飞书应用的消息接收地址
              </p>
            </div>

            {/* 用户ID绑定 */}
            {!getBindingStatus('feishu') ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={feishuUserId}
                  onChange={(e) => setFeishuUserId(e.target.value)}
                  placeholder="输入你的飞书用户ID (open_id)"
                  className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                />
                <button
                  onClick={() => handleBind('feishu')}
                  disabled={bindingPlatform === 'feishu'}
                  className="px-4 py-2 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 disabled:opacity-50 transition-colors"
                >
                  {bindingPlatform === 'feishu' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    '绑定'
                  )}
                </button>
              </div>
            ) : (
              <button
                onClick={() => handleUnbind('feishu')}
                className="w-full py-2 text-red-500 hover:bg-red-50 rounded-lg text-sm transition-colors"
              >
                解除绑定
              </button>
            )}
          </div>
        </motion.div>

        {/* 钉钉绑定 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white rounded-2xl border border-gray-200 overflow-hidden"
        >
          <div className="p-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center">
              <DingTalkIcon size={24} />
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-gray-800">钉钉</h3>
              <p className="text-xs text-gray-500">在钉钉里和书虫聊天</p>
            </div>
            {getBindingStatus('dingtalk') && (
              <span className="flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-1 rounded-full">
                <CheckCircle className="w-3 h-3" />
                已绑定
              </span>
            )}
          </div>

          <div className="p-4 space-y-4">
            {/* Webhook 地址 */}
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">
                Webhook 地址
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={webhookUrls.dingtalk}
                  readOnly
                  className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-600"
                />
                <button
                  onClick={() => copyToClipboard(webhookUrls.dingtalk, 'dingtalk-url')}
                  className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                >
                  {copied === 'dingtalk-url' ? (
                    <Check className="w-4 h-4 text-green-500" />
                  ) : (
                    <Copy className="w-4 h-4 text-gray-500" />
                  )}
                </button>
              </div>
              <p className="text-xs text-gray-400 mt-1">
                将此地址配置到钉钉机器人的 Outgoing Webhook
              </p>
            </div>

            {/* 用户ID绑定 */}
            {!getBindingStatus('dingtalk') ? (
              <>
                <input
                  type="text"
                  value={dingtalkUserId}
                  onChange={(e) => setDingtalkUserId(e.target.value)}
                  placeholder="输入你的钉钉用户ID (staffId)"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none"
                />
                <input
                  type="text"
                  value={dingtalkWebhook}
                  onChange={(e) => setDingtalkWebhook(e.target.value)}
                  placeholder="钉钉机器人 Webhook 地址（可选，用于主动推送）"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none"
                />
                <button
                  onClick={() => handleBind('dingtalk')}
                  disabled={bindingPlatform === 'dingtalk'}
                  className="w-full py-2 bg-cyan-500 text-white text-sm font-medium rounded-lg hover:bg-cyan-600 disabled:opacity-50 transition-colors"
                >
                  {bindingPlatform === 'dingtalk' ? (
                    <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                  ) : (
                    '绑定'
                  )}
                </button>
              </>
            ) : (
              <button
                onClick={() => handleUnbind('dingtalk')}
                className="w-full py-2 text-red-500 hover:bg-red-50 rounded-lg text-sm transition-colors"
              >
                解除绑定
              </button>
            )}
          </div>
        </motion.div>

        {/* 使用说明 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-amber-50 border border-amber-200 rounded-2xl p-4"
        >
          <h4 className="font-bold text-amber-800 mb-2">📖 使用说明</h4>
          <ol className="text-sm text-amber-700 space-y-2 list-decimal list-inside">
            <li>复制上方的 Webhook 地址</li>
            <li>
              <strong>飞书</strong>：在飞书开放平台创建应用，配置消息接收地址
            </li>
            <li>
              <strong>钉钉</strong>：在钉钉群添加自定义机器人，勾选 Outgoing 功能，填入 Webhook 地址
            </li>
            <li>
              <strong>QQ</strong>：在QQ机器人开放平台创建机器人，配置事件订阅地址
            </li>
            <li>绑定你的平台用户ID</li>
            <li>在飞书/钉钉/QQ里发消息给机器人，书虫就会回复你啦！</li>
          </ol>
        </motion.div>

        {/* 推送计划管理 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-white border border-gray-200 rounded-2xl p-5"
        >
          <div className="flex items-center justify-between mb-4">
            <h4 className="font-bold text-gray-800 flex items-center gap-2">
              <span className="text-lg">📅</span>
              书虫定时推送
            </h4>
            <button
              onClick={() => setShowScheduleModal(true)}
              className="px-3 py-1.5 bg-green-500 text-white text-sm rounded-lg hover:bg-green-600 transition-colors"
            >
              + 新建计划
            </button>
          </div>
          
          {schedules.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              <p className="mb-2">还没有推送计划</p>
              <p className="text-sm">点击上方按钮，让书虫定时给你推送运势、新闻、学习提醒等</p>
            </div>
          ) : (
            <div className="space-y-3">
              {schedules.map((schedule) => (
                <div
                  key={schedule.id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-xl"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-800">{schedule.name}</span>
                      <span className={cn(
                        "px-2 py-0.5 text-xs rounded-full",
                        schedule.enabled 
                          ? "bg-green-100 text-green-700" 
                          : "bg-gray-200 text-gray-500"
                      )}>
                        {schedule.enabled ? '已启用' : '已暂停'}
                      </span>
                    </div>
                    <div className="text-sm text-gray-500 mt-1">
                      {schedule.schedule_type === 'daily' && '每天'}
                      {schedule.schedule_type === 'weekly' && '每周特定天'}
                      {schedule.schedule_time.slice(0, 5)} 推送
                      {' · '}
                      {schedule.channels.map((c: string) => c === 'qq' ? 'QQ' : c === 'feishu' ? '飞书' : '钉钉').join('、')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleSchedule(schedule.id, !schedule.enabled)}
                      className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
                    >
                      {schedule.enabled ? '⏸️' : '▶️'}
                    </button>
                    <button
                      onClick={() => testSchedule(schedule.id)}
                      className="p-2 hover:bg-gray-200 rounded-lg transition-colors text-sm"
                    >
                      🧪
                    </button>
                    <button
                      onClick={() => deleteSchedule(schedule.id)}
                      className="p-2 hover:bg-red-100 rounded-lg transition-colors text-red-500"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      </main>

      {/* 新建推送计划弹窗 */}
      {showScheduleModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl p-6 w-full max-w-md max-h-[80vh] overflow-y-auto"
          >
            <h3 className="text-lg font-bold text-gray-800 mb-4">新建推送计划</h3>
            
            <div className="space-y-4">
              {/* 计划名称 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">计划名称</label>
                <input
                  type="text"
                  value={newSchedule.name}
                  onChange={(e) => setNewSchedule({ ...newSchedule, name: e.target.value })}
                  placeholder="如：每日运势提醒"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none"
                />
              </div>
              
              {/* 内容类型 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">推送内容</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: 'fortune', label: '每日运势', icon: '🔮' },
                    { value: 'news', label: '新闻摘要', icon: '📰' },
                    { value: 'summary', label: '学习总结', icon: '📊' },
                    { value: 'reminder', label: '自定义提醒', icon: '⏰' },
                  ].map((type) => (
                    <button
                      key={type.value}
                      onClick={() => setNewSchedule({ ...newSchedule, contentType: type.value })}
                      className={cn(
                        "p-3 rounded-xl border-2 text-left transition-all",
                        newSchedule.contentType === type.value
                          ? "border-green-500 bg-green-50"
                          : "border-gray-200 hover:border-gray-300"
                      )}
                    >
                      <span className="text-lg">{type.icon}</span>
                      <div className="text-sm font-medium mt-1">{type.label}</div>
                    </button>
                  ))}
                </div>
              </div>
              
              {/* 推送时间 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">推送时间</label>
                <input
                  type="time"
                  value={newSchedule.scheduleTime}
                  onChange={(e) => setNewSchedule({ ...newSchedule, scheduleTime: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none"
                />
              </div>
              
              {/* 推送频率 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">推送频率</label>
                <select
                  value={newSchedule.scheduleType}
                  onChange={(e) => setNewSchedule({ ...newSchedule, scheduleType: e.target.value as 'daily' | 'weekly' })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none"
                >
                  <option value="daily">每天</option>
                  <option value="weekly">每周特定天</option>
                </select>
                
                {newSchedule.scheduleType === 'weekly' && (
                  <div className="flex gap-1 mt-2">
                    {['日', '一', '二', '三', '四', '五', '六'].map((day, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          const days = newSchedule.scheduleDays.includes(i)
                            ? newSchedule.scheduleDays.filter(d => d !== i)
                            : [...newSchedule.scheduleDays, i];
                          setNewSchedule({ ...newSchedule, scheduleDays: days });
                        }}
                        className={cn(
                          "flex-1 py-1.5 text-xs rounded-lg transition-all",
                          newSchedule.scheduleDays.includes(i)
                            ? "bg-green-500 text-white"
                            : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                        )}
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              
              {/* 推送渠道 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">推送渠道</label>
                <div className="flex gap-2">
                  {[
                    { value: 'qq', label: 'QQ', icon: <QQIcon size={20} /> },
                    { value: 'feishu', label: '飞书', icon: <FeishuIcon size={20} /> },
                    { value: 'dingtalk', label: '钉钉', icon: <DingTalkIcon size={20} /> },
                  ].map((channel) => {
                    const isBound = bindings.some(b => b.platform === channel.value);
                    return (
                      <button
                        key={channel.value}
                        onClick={() => {
                          if (!isBound) return;
                          const channels = newSchedule.channels.includes(channel.value)
                            ? newSchedule.channels.filter(c => c !== channel.value)
                            : [...newSchedule.channels, channel.value];
                          setNewSchedule({ ...newSchedule, channels });
                        }}
                        disabled={!isBound}
                        className={cn(
                          "flex-1 p-3 rounded-xl border-2 transition-all",
                          !isBound && "opacity-50 cursor-not-allowed",
                          newSchedule.channels.includes(channel.value)
                            ? "border-green-500 bg-green-50"
                            : "border-gray-200 hover:border-gray-300"
                        )}
                      >
                        <div className="flex justify-center mb-1">{channel.icon}</div>
                        <div className="text-xs">{channel.label}</div>
                        {!isBound && <div className="text-[10px] text-gray-400">未绑定</div>}
                      </button>
                    );
                  })}
                </div>
              </div>
              
              {/* 自定义提醒内容 */}
              {newSchedule.contentType === 'reminder' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">提醒内容</label>
                  <textarea
                    value={newSchedule.customMessage}
                    onChange={(e) => setNewSchedule({ ...newSchedule, customMessage: e.target.value })}
                    placeholder="输入提醒内容..."
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none resize-none"
                  />
                </div>
              )}
              
              {/* 新闻关键词 */}
              {newSchedule.contentType === 'news' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">新闻关键词</label>
                  <input
                    type="text"
                    value={newSchedule.newsKeywords}
                    onChange={(e) => setNewSchedule({ ...newSchedule, newsKeywords: e.target.value })}
                    placeholder="如：AI、教育、科技（逗号分隔）"
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none"
                  />
                </div>
              )}
            </div>
            
            {/* 操作按钮 */}
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowScheduleModal(false)}
                className="flex-1 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50 transition-colors"
              >
                取消
              </button>
              <button
                onClick={createSchedule}
                disabled={!newSchedule.name || !newSchedule.contentType || newSchedule.channels.length === 0}
                className="flex-1 py-2 bg-green-500 text-white text-sm rounded-lg hover:bg-green-600 disabled:opacity-50 transition-colors"
              >
                创建
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
