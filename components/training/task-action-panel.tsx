'use client';

import { useState } from 'react';
import { TrainingTask } from '@/lib/training/types';
import { cn } from '@/lib/utils';
import {
  FileText,
  CheckCircle,
  XCircle,
  Send,
  DollarSign,
  MessageSquare,
  ClipboardList,
  AlertCircle,
} from 'lucide-react';

/**
 * 任务操作面板
 * 
 * 根据任务类型动态生成操作界面：
 * - 退款审批
 * - 工单提交
 * - 方案选择
 * - 文档查看
 */

interface TaskActionPanelProps {
  task: TrainingTask;
  onComplete: (action: string, data: Record<string, any>) => void;
  className?: string;
}

export function TaskActionPanel({ task, onComplete, className }: TaskActionPanelProps) {
  // 根据任务类型选择面板
  const renderPanel = () => {
    // 从任务描述中推断操作类型
    const desc = task.description.toLowerCase();
    
    if (desc.includes('退款') || desc.includes('refund')) {
      return <RefundPanel task={task} onComplete={onComplete} />;
    }
    
    if (desc.includes('工单') || desc.includes('提交') || desc.includes('方案')) {
      return <WorkOrderPanel task={task} onComplete={onComplete} />;
    }
    
    if (desc.includes('安抚') || desc.includes('沟通') || desc.includes('对话')) {
      return <DialogueGuidePanel task={task} onComplete={onComplete} />;
    }
    
    if (desc.includes('核实') || desc.includes('确认') || desc.includes('查询')) {
      return <VerifyPanel task={task} onComplete={onComplete} />;
    }
    
    // 默认：通用操作面板
    return <GenericActionPanel task={task} onComplete={onComplete} />;
  };
  
  return (
    <div className={cn(
      'bg-slate-800/95 backdrop-blur-sm rounded-xl border border-slate-600',
      'p-4 space-y-4',
      className
    )}>
      <div className="flex items-center gap-2 text-white font-medium">
        <ClipboardList className="w-5 h-5 text-primary" />
        <span>任务操作</span>
      </div>
      {renderPanel()}
    </div>
  );
}

/**
 * 退款审批面板
 */
function RefundPanel({ task, onComplete }: { task: TrainingTask; onComplete: (action: string, data: any) => void }) {
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [refundAmount, setRefundAmount] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [compensation, setCompensation] = useState<string>('0');
  
  const options = [
    { id: 'full', label: '全额退款', icon: DollarSign, color: 'text-green-400' },
    { id: 'partial', label: '部分退款', icon: DollarSign, color: 'text-yellow-400' },
    { id: 'reject', label: '拒绝退款', icon: XCircle, color: 'text-red-400' },
    { id: 'exchange', label: '换货处理', icon: MessageSquare, color: 'text-blue-400' },
  ];
  
  const handleComplete = () => {
    if (selectedOption) {
      onComplete('refund', {
        option: selectedOption,
        amount: refundAmount,
        reason,
        compensation,
      });
    }
  };
  
  return (
    <div className="space-y-4">
      <div className="text-sm text-slate-300 mb-3">
        请选择退款处理方案：
      </div>
      
      <div className="grid grid-cols-2 gap-2">
        {options.map((opt) => (
          <button
            key={opt.id}
            onClick={() => setSelectedOption(opt.id)}
            className={cn(
              'flex items-center gap-2 p-3 rounded-lg transition-all',
              'border-2 text-left',
              selectedOption === opt.id
                ? 'border-primary bg-primary/10'
                : 'border-slate-600 hover:border-slate-400'
            )}
          >
            <opt.icon className={cn('w-5 h-5', opt.color)} />
            <span className="text-white text-sm">{opt.label}</span>
          </button>
        ))}
      </div>
      
      {selectedOption === 'partial' && (
        <div className="space-y-2">
          <label className="text-sm text-slate-300">退款金额</label>
          <input
            type="number"
            value={refundAmount}
            onChange={(e) => setRefundAmount(e.target.value)}
            placeholder="输入退款金额"
            className="w-full px-3 py-2 rounded-lg bg-slate-700 border border-slate-600 text-white"
          />
        </div>
      )}
      
      {selectedOption && selectedOption !== 'reject' && (
        <div className="space-y-2">
          <label className="text-sm text-slate-300">补偿金额（可选）</label>
          <input
            type="number"
            value={compensation}
            onChange={(e) => setCompensation(e.target.value)}
            placeholder="输入补偿金额"
            className="w-full px-3 py-2 rounded-lg bg-slate-700 border border-slate-600 text-white"
          />
        </div>
      )}
      
      <div className="space-y-2">
        <label className="text-sm text-slate-300">处理说明</label>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="请输入处理说明..."
          rows={2}
          className="w-full px-3 py-2 rounded-lg bg-slate-700 border border-slate-600 text-white resize-none"
        />
      </div>
      
      <button
        onClick={handleComplete}
        disabled={!selectedOption}
        className={cn(
          'w-full py-2 rounded-lg font-medium transition-all',
          selectedOption
            ? 'bg-primary text-white hover:bg-primary/90'
            : 'bg-slate-600 text-slate-400 cursor-not-allowed'
        )}
      >
        确认处理方案
      </button>
    </div>
  );
}

/**
 * 工单提交面板
 */
function WorkOrderPanel({ task, onComplete }: { task: TrainingTask; onComplete: (action: string, data: any) => void }) {
  const [orderType, setOrderType] = useState<string>('repair');
  const [description, setDescription] = useState<string>('');
  const [priority, setPriority] = useState<string>('normal');
  const [notes, setNotes] = useState<string>('');
  
  const orderTypes = [
    { id: 'repair', label: '维修工单' },
    { id: 'replace', label: '换货工单' },
    { id: 'refund', label: '退款工单' },
    { id: 'parts', label: '配件补发' },
  ];
  
  const handleComplete = () => {
    onComplete('work_order', {
      type: orderType,
      description,
      priority,
      notes,
    });
  };
  
  return (
    <div className="space-y-4">
      <div className="text-sm text-slate-300 mb-3">
        创建售后工单：
      </div>
      
      <div className="space-y-2">
        <label className="text-sm text-slate-300">工单类型</label>
        <select
          value={orderType}
          onChange={(e) => setOrderType(e.target.value)}
          className="w-full px-3 py-2 rounded-lg bg-slate-700 border border-slate-600 text-white"
        >
          {orderTypes.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>
      </div>
      
      <div className="space-y-2">
        <label className="text-sm text-slate-300">问题描述</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="请描述问题详情..."
          rows={3}
          className="w-full px-3 py-2 rounded-lg bg-slate-700 border border-slate-600 text-white resize-none"
        />
      </div>
      
      <div className="space-y-2">
        <label className="text-sm text-slate-300">优先级</label>
        <div className="flex gap-2">
          {[
            { id: 'low', label: '低', color: 'bg-green-600' },
            { id: 'normal', label: '中', color: 'bg-yellow-600' },
            { id: 'high', label: '高', color: 'bg-red-600' },
          ].map((p) => (
            <button
              key={p.id}
              onClick={() => setPriority(p.id)}
              className={cn(
                'flex-1 py-1.5 rounded-lg text-white text-sm transition-all',
                priority === p.id ? p.color : 'bg-slate-600'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      
      <div className="space-y-2">
        <label className="text-sm text-slate-300">备注</label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="可选备注信息"
          className="w-full px-3 py-2 rounded-lg bg-slate-700 border border-slate-600 text-white"
        />
      </div>
      
      <button
        onClick={handleComplete}
        disabled={!description}
        className={cn(
          'w-full py-2 rounded-lg font-medium transition-all flex items-center justify-center gap-2',
          description
            ? 'bg-primary text-white hover:bg-primary/90'
            : 'bg-slate-600 text-slate-400 cursor-not-allowed'
        )}
      >
        <Send className="w-4 h-4" />
        提交工单
      </button>
    </div>
  );
}

/**
 * 对话引导面板
 */
function DialogueGuidePanel({ task, onComplete }: { task: TrainingTask; onComplete: (action: string, data: any) => void }) {
  const suggestions = task.requirements || [
    '使用共情话术安抚客户情绪',
    '核实客户诉求和问题详情',
    '提供解决方案',
  ];
  
  return (
    <div className="space-y-3">
      <div className="text-sm text-slate-300 mb-3">
        对话引导提示：
      </div>
      
      {suggestions.map((s, i) => (
        <div
          key={i}
          className="flex items-start gap-2 text-sm"
        >
          <CheckCircle className="w-4 h-4 text-primary mt-0.5 shrink-0" />
          <span className="text-slate-200">{s}</span>
        </div>
      ))}
      
      <div className="pt-2 border-t border-slate-600 mt-3">
        <button
          onClick={() => onComplete('guide_complete', { requirements: suggestions })}
          className="w-full py-2 rounded-lg bg-primary text-white hover:bg-primary/90"
        >
          标记完成引导
        </button>
      </div>
    </div>
  );
}

/**
 * 核实确认面板
 */
function VerifyPanel({ task, onComplete }: { task: TrainingTask; onComplete: (action: string, data: any) => void }) {
  const [verifiedItems, setVerifiedItems] = useState<Record<string, boolean>>({});
  
  const items = [
    { id: 'order', label: '订单信息' },
    { id: 'product', label: '产品型号' },
    { id: 'warranty', label: '保修状态' },
    { id: 'history', label: '售后记录' },
  ];
  
  const toggleItem = (id: string) => {
    setVerifiedItems(prev => ({
      ...prev,
      [id]: !prev[id],
    }));
  };
  
  const allVerified = items.every(i => verifiedItems[i.id]);
  
  return (
    <div className="space-y-3">
      <div className="text-sm text-slate-300 mb-3">
        请核实以下信息：
      </div>
      
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => toggleItem(item.id)}
          className={cn(
            'w-full flex items-center justify-between p-3 rounded-lg transition-all',
            verifiedItems[item.id]
              ? 'bg-green-600/20 border border-green-500'
              : 'bg-slate-700 border border-slate-600'
          )}
        >
          <span className="text-white text-sm">{item.label}</span>
          {verifiedItems[item.id] ? (
            <CheckCircle className="w-5 h-5 text-green-400" />
          ) : (
            <AlertCircle className="w-5 h-5 text-slate-400" />
          )}
        </button>
      ))}
      
      <button
        onClick={() => onComplete('verify', verifiedItems)}
        disabled={!allVerified}
        className={cn(
          'w-full py-2 rounded-lg font-medium transition-all',
          allVerified
            ? 'bg-primary text-white hover:bg-primary/90'
            : 'bg-slate-600 text-slate-400 cursor-not-allowed'
        )}
      >
        {allVerified ? '确认核实完成' : '请完成所有核实项'}
      </button>
    </div>
  );
}

/**
 * 通用操作面板
 */
function GenericActionPanel({ task, onComplete }: { task: TrainingTask; onComplete: (action: string, data: any) => void }) {
  const [notes, setNotes] = useState<string>('');
  
  return (
    <div className="space-y-4">
      <div className="text-sm text-slate-300 mb-3">
        完成任务操作：
      </div>
      
      <div className="text-sm text-slate-200">
        {task.description}
      </div>
      
      <div className="space-y-2">
        <label className="text-sm text-slate-300">操作备注</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="请输入操作说明..."
          rows={3}
          className="w-full px-3 py-2 rounded-lg bg-slate-700 border border-slate-600 text-white resize-none"
        />
      </div>
      
      <button
        onClick={() => onComplete('generic', { notes })}
        className="w-full py-2 rounded-lg bg-primary text-white hover:bg-primary/90"
      >
        标记任务完成
      </button>
    </div>
  );
}
