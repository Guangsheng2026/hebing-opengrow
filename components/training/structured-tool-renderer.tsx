'use client';

import { useMemo } from 'react';

/**
 * 结构化工具渲染器
 * 
 * 将工具的结构化数据（data）转换为可交互的 HTML 界面
 */

interface StructuredToolRendererProps {
  type: string;
  data: any;
  tool: {
    id?: string;
    title: string;
    description: string;
    capability: string;
  };
}

export function StructuredToolRenderer({ type, data, tool }: StructuredToolRendererProps) {
  // 根据类型渲染不同的界面
  const content = useMemo(() => {
    switch (type) {
      case 'reference':
        return renderReference(data, tool);
      case 'manipulation':
        return renderManipulation(data, tool);
      case 'simulation':
        return renderSimulation(data, tool);
      case 'communication':
        return renderCommunication(data, tool);
      case 'analysis':
        return renderAnalysis(data, tool);
      default:
        return <div className="p-8 text-center text-slate-500">未知工具类型：{type}</div>;
    }
  }, [type, data, tool]);

  return <>{content}</>;
}

/**
 * 参考文档类型
 */
function renderReference(data: any, tool: any) {
  const sections = data?.sections || [];
  const quickReference = data?.quickReference || [];

  return (
    <div className="h-full flex flex-col bg-slate-50">
      {/* 顶部搜索栏 */}
      <div className="p-4 bg-white border-b shrink-0">
        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="搜索关键词..."
            className="flex-1 px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600">
            搜索
          </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* 左侧目录 */}
        <div className="w-64 border-r bg-white overflow-auto shrink-0">
          <div className="p-4 font-semibold text-slate-600 border-b">目录</div>
          {sections.map((section: any, idx: number) => (
            <div
              key={idx}
              className="px-4 py-3 cursor-pointer hover:bg-blue-50 border-b border-slate-100"
              onClick={() => {
                const el = document.getElementById(`section-${idx}`);
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <div className="text-sm font-medium">{section.title}</div>
            </div>
          ))}
        </div>

        {/* 右侧内容区 */}
        <div className="flex-1 overflow-auto p-6">
          {/* 速查卡片 */}
          {quickReference.length > 0 && (
            <div className="mb-6 grid grid-cols-2 gap-4">
              {quickReference.map((item: any, idx: number) => (
                <div key={idx} className="p-4 bg-white rounded-lg border border-slate-200 shadow-sm">
                  <div className="font-semibold text-blue-600 mb-2">{item.term}</div>
                  <div className="text-sm text-slate-600">{item.definition || item.content}</div>
                </div>
              ))}
            </div>
          )}

          {/* 章节内容 */}
          {sections.map((section: any, idx: number) => (
            <div key={idx} id={`section-${idx}`} className="mb-8 bg-white rounded-lg border border-slate-200 p-6">
              <h2 className="text-xl font-bold text-slate-800 mb-4">{section.title}</h2>
              <div className="text-slate-600 leading-relaxed whitespace-pre-wrap">
                {section.content}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * 操作表单类型
 */
function renderManipulation(data: any, tool: any) {
  const fields = data?.fields || [];
  const submitText = data?.submitText || '提交';

  return (
    <div className="h-full overflow-auto bg-slate-50 p-6">
      <div className="max-w-2xl mx-auto bg-white rounded-lg border border-slate-200 p-6">
        <h2 className="text-xl font-bold text-slate-800 mb-2">{tool.title}</h2>
        <p className="text-slate-600 mb-6">{tool.description}</p>

        <form className="space-y-4" onSubmit={(e) => {
          e.preventDefault();
          alert('表单已提交！');
        }}>
          {fields.map((field: any, idx: number) => (
            <div key={idx}>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {field.label}
                {field.required && <span className="text-red-500 ml-1">*</span>}
              </label>
              {field.type === 'textarea' ? (
                <textarea
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[100px]"
                  placeholder={field.placeholder}
                  required={field.required}
                />
              ) : field.type === 'select' ? (
                <select
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required={field.required}
                >
                  <option value="">请选择</option>
                  {field.options?.map((opt: any, i: number) => (
                    <option key={i} value={opt.value || opt}>{opt.label || opt}</option>
                  ))}
                </select>
              ) : field.type === 'date' ? (
                <input
                  type="datetime-local"
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required={field.required}
                />
              ) : (
                <input
                  type="text"
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder={field.placeholder}
                  required={field.required}
                />
              )}
            </div>
          ))}
          <button
            type="submit"
            className="w-full py-3 bg-blue-500 text-white rounded-lg font-medium hover:bg-blue-600 transition-colors"
          >
            {submitText}
          </button>
        </form>
      </div>
    </div>
  );
}

/**
 * 模拟系统类型
 */
function renderSimulation(data: any, tool: any) {
  const modules = data?.modules || [];
  const mockData = data?.mockData || {};

  return (
    <div className="h-full flex flex-col bg-slate-100">
      {/* 顶部导航 */}
      <div className="bg-white border-b px-4 py-2 flex items-center gap-4 shrink-0">
        <div className="font-bold text-lg text-slate-800">{tool.title}</div>
        <div className="flex-1" />
        <div className="text-sm text-slate-500">模拟系统</div>
      </div>

      <div className="flex-1 overflow-auto p-4">
        {modules.map((module: any, idx: number) => (
          <div key={idx} className="mb-4 bg-white rounded-lg border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b font-medium">{module.name}</div>
            <div className="p-4">
              {module.type === 'list' && renderListModule(module.data)}
              {module.type === 'form' && renderFormModule(module.data)}
              {module.type === 'detail' && renderDetailModule(module.data, mockData)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * 沟通工具类型
 */
function renderCommunication(data: any, tool: any) {
  const templates = data?.templates || [];
  const phrases = data?.phrases || {};

  return (
    <div className="h-full flex bg-slate-100">
      {/* 左侧联系人列表 */}
      <div className="w-72 bg-white border-r flex flex-col shrink-0">
        <div className="p-4 border-b font-semibold">沟通对象</div>
        <div className="flex-1 overflow-auto">
          {templates.map((template: any, idx: number) => (
            <div
              key={idx}
              className="p-4 border-b cursor-pointer hover:bg-blue-50"
              onClick={() => {
                const el = document.getElementById(`chat-${idx}`);
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <div className="font-medium">{template.scenario}</div>
              <div className="text-sm text-slate-500 truncate">{template.content.slice(0, 30)}...</div>
            </div>
          ))}
        </div>
      </div>

      {/* 右侧聊天区域 */}
      <div className="flex-1 flex flex-col">
        {/* 消息列表 */}
        <div className="flex-1 overflow-auto p-4 space-y-4">
          {templates.map((template: any, idx: number) => (
            <div key={idx} id={`chat-${idx}`} className="bg-white rounded-lg p-4 border">
              <div className="text-sm text-slate-500 mb-2">{template.scenario}</div>
              <div className="p-3 bg-blue-50 rounded-lg text-slate-700">{template.content}</div>
              {template.tips && (
                <div className="mt-2 text-sm text-slate-500">
                  💡 {template.tips.join(' | ')}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* 输入框 */}
        <div className="p-4 bg-white border-t">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="输入消息..."
              className="flex-1 px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600">
              发送
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 分析工具类型
 */
function renderAnalysis(data: any, tool: any) {
  return (
    <div className="h-full overflow-auto bg-slate-50 p-6">
      <div className="bg-white rounded-lg border border-slate-200 p-6">
        <h2 className="text-xl font-bold text-slate-800 mb-4">{tool.title}</h2>
        <p className="text-slate-600 mb-6">{tool.description}</p>
        <div className="p-8 text-center text-slate-500">
          📊 分析图表展示区域（待实现）
        </div>
      </div>
    </div>
  );
}

// ========================================
// 辅助渲染函数
// ========================================

function renderListModule(data: any) {
  if (!data) return <div className="text-slate-500">暂无数据</div>;
  
  // 消息列表
  if (data.messageList) {
    return (
      <div className="space-y-3">
        {data.messageList.map((msg: any, idx: number) => (
          <div key={idx} className={`p-3 rounded-lg ${msg.sender === '客户' ? 'bg-slate-100' : 'bg-blue-50'}`}>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-medium text-sm">{msg.sender}</span>
              <span className="text-xs text-slate-400">{msg.time}</span>
            </div>
            <div className="text-slate-700">{msg.content}</div>
          </div>
        ))}
      </div>
    );
  }

  return <div className="text-slate-500">暂无数据</div>;
}

function renderFormModule(data: any) {
  if (!data) return <div className="text-slate-500">暂无表单</div>;

  const fields = data.formFields || [];
  const orderDetail = data.orderDetail;

  return (
    <div>
      {orderDetail && (
        <div className="mb-4 p-4 bg-slate-50 rounded-lg">
          <div className="font-medium mb-2">订单信息</div>
          <div className="text-sm text-slate-600">
            <div>订单号：{orderDetail.orderNo}</div>
            <div>商品：{orderDetail.productName}</div>
            <div>状态：{orderDetail.status}</div>
          </div>
        </div>
      )}
      
      <div className="space-y-3">
        {fields.map((field: any, idx: number) => (
          <div key={idx}>
            <label className="block text-sm font-medium text-slate-700 mb-1">{field.label}</label>
            {field.type === 'select' ? (
              <select className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm">
                {field.options?.map((opt: any, i: number) => (
                  <option key={i} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            ) : field.type === 'textarea' ? (
              <textarea
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm min-h-[80px]"
                defaultValue={field.value}
              />
            ) : (
              <input
                type="text"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                defaultValue={field.value}
                disabled={field.disabled}
              />
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 flex gap-2">
        {data.draftBtnText && (
          <button className="flex-1 py-2 border border-slate-200 rounded-lg hover:bg-slate-50">
            {data.draftBtnText}
          </button>
        )}
        {data.submitBtnText && (
          <button className="flex-1 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600">
            {data.submitBtnText}
          </button>
        )}
      </div>
    </div>
  );
}

function renderDetailModule(data: any, mockData: any) {
  const items = mockData?.items || [];
  
  return (
    <div className="space-y-4">
      <div className="text-center text-slate-500 py-8">
        <div className="text-4xl mb-2">🖥️</div>
        <div>便利店库存管理系统</div>
        <div className="text-sm mt-2">点击下方功能模块进行操作</div>
      </div>
      
      {items.length > 0 && (
        <div className="border rounded-lg overflow-hidden">
          <div className="bg-slate-50 px-4 py-2 border-b font-medium">库存列表</div>
          <div className="divide-y">
            {items.map((item: any, idx: number) => (
              <div key={idx} className="px-4 py-3 hover:bg-slate-50">
                <div className="font-medium">{item.name}</div>
                <div className="text-sm text-slate-500">
                  {item.orderNo && <span>订单：{item.orderNo}</span>}
                  {item.status && <span className="ml-2">状态：{item.status}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default StructuredToolRenderer;
