'use client';

import { useEffect, useState } from 'react';

interface ClickLog {
  time: string;
  tag: string;
  cls: string;
  text: string;
  reactHandler: boolean;
  nativeHandler: boolean;
  pointerEvents: string;
  zIndex: string;
}

/**
 * 点击诊断组件 — 在页面右下角显示一个可展开的面板，
 * 记录所有点击事件的详细信息，帮助排查"点击无反应"问题。
 */
export function ClickDiagnostics() {
  const [logs, setLogs] = useState<ClickLog[]>([]);
  const [open, setOpen] = useState(false);
  const [totalClicks, setTotalClicks] = useState(0);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      setTotalClicks((c) => c + 1);

      const target = e.target as HTMLElement;
      if (!target) return;

      const tag = target.tagName.toLowerCase();
      const cls = target.className?.toString?.()?.substring(0, 60) || '';
      const text = (target.innerText || target.value || '').substring(0, 30);

      // 检查 React 事件处理器（通过 __reactFiber / __reactInternalInstance）
      const reactKey = Object.keys(target).find(
        (k) => k.startsWith('__reactFiber') || k.startsWith('__reactInternalInstance')
      );
      const reactHandler = !!reactKey;

      // 检查原生 onclick
      const nativeHandler = !!(target as any).onclick || !!target.getAttribute('onclick');

      // 检查 pointer-events
      const computed = window.getComputedStyle(target);
      const pointerEvents = computed.pointerEvents;

      // 检查 z-index
      const zIndex = computed.zIndex;

      // 检查元素是否被覆盖（元素之上是否有其他元素）
      const elemAtPoint = document.elementFromPoint(e.clientX, e.clientY);
      const isCovered = elemAtPoint !== target && !target.contains(elemAtPoint);
      const coverTag = isCovered
        ? `${elemAtPoint?.tagName}.${(elemAtPoint?.className?.toString?.() || '').substring(0, 40)}`
        : '';

      const log: ClickLog = {
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false, fractionalSecondDigits: 1 }),
        tag,
        cls,
        text,
        reactHandler,
        nativeHandler,
        pointerEvents,
        zIndex,
      };

      // 控制台也输出详细信息
      console.log(`[ClickDiag] ${tag}.${cls} | pe=${pointerEvents} react=${reactHandler} native=${nativeHandler} covered=${isCovered} coverBy=${coverTag} | text="${text}"`);

      setLogs((prev) => {
        const next = [log, ...prev].slice(0, 50);
        return next;
      });
    };

    // capture 阶段捕获，确保最先执行
    document.addEventListener('click', handler, true);
    return () => document.removeEventListener('click', handler, true);
  }, []);

  // 只在开发环境显示
  if (process.env.NODE_ENV !== 'development') return null;

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 12,
        right: 12,
        zIndex: 999999,
        fontFamily: 'monospace',
        fontSize: 12,
        lineHeight: 1.4,
      }}
    >
      {/* 收起时的浮动按钮 */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          style={{
            background: '#FF8C42',
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            padding: '8px 14px',
            cursor: 'pointer',
            boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          🔍 点击诊断 ({totalClicks})
        </button>
      )}

      {/* 展开时的面板 */}
      {open && (
        <div
          style={{
            background: '#1a1a2e',
            color: '#e0e0e0',
            border: '2px solid #FF8C42',
            borderRadius: 10,
            width: 420,
            maxHeight: '60vh',
            overflow: 'auto',
            boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
          }}
        >
          {/* 标题栏 */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '8px 12px',
              borderBottom: '1px solid #333',
              background: '#FF8C42',
              color: '#fff',
              borderRadius: '8px 8px 0 0',
            }}
          >
            <span style={{ fontWeight: 700 }}>🔍 点击诊断面板</span>
            <button
              onClick={() => setOpen(false)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#fff',
                cursor: 'pointer',
                fontSize: 16,
              }}
            >
              ✕
            </button>
          </div>

          {/* 统计栏 */}
          <div style={{ padding: '6px 12px', borderBottom: '1px solid #333', color: '#FF8C42' }}>
            总点击: {totalClicks} | 记录: {logs.length}
          </div>

          {/* 日志列表 */}
          <div style={{ padding: 4 }}>
            {logs.length === 0 && (
              <div style={{ padding: 12, color: '#888', textAlign: 'center' }}>
                点击页面任意位置，这里会显示诊断信息
              </div>
            )}
            {logs.map((log, i) => (
              <div
                key={i}
                style={{
                  padding: '6px 8px',
                  borderBottom: '1px solid #222',
                  background: i === 0 ? '#2a2a4a' : 'transparent',
                }}
              >
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ color: '#888' }}>{log.time}</span>
                  <span
                    style={{
                      background: '#333',
                      padding: '1px 6px',
                      borderRadius: 3,
                      color: '#8B6914',
                    }}
                  >
                    {log.tag}
                  </span>
                  {log.text && (
                    <span style={{ color: '#aaa' }}>"{log.text}"</span>
                  )}
                </div>
                <div style={{ marginTop: 2, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      color: log.reactHandler ? '#3CB371' : '#FF6B6B',
                    }}
                  >
                    React:{log.reactHandler ? '✓' : '✗'}
                  </span>
                  <span
                    style={{
                      color: log.nativeHandler ? '#3CB371' : '#888',
                    }}
                  >
                    Native:{log.nativeHandler ? '✓' : '—'}
                  </span>
                  <span
                    style={{
                      color: log.pointerEvents === 'none' ? '#FF6B6B' : '#888',
                    }}
                  >
                    pe:{log.pointerEvents}
                  </span>
                  {log.zIndex !== 'auto' && (
                    <span style={{ color: '#87CEEB' }}>z:{log.zIndex}</span>
                  )}
                </div>
                {log.cls && (
                  <div
                    style={{
                      marginTop: 2,
                      color: '#666',
                      fontSize: 10,
                      wordBreak: 'break-all',
                    }}
                  >
                    .{log.cls}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
