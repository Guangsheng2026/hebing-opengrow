import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import './globals.css';
import 'animate.css';
import 'katex/dist/katex.min.css';
import { ThemeProvider } from '@/lib/hooks/use-theme';
import { I18nProvider } from '@/lib/hooks/use-i18n';
import { Toaster } from '@/components/ui/sonner';
import { UserProvider } from '@/lib/textbook/UserContext';
import { BookwormProvider } from '@/lib/bookworm-context';
import { ErrorReporterInit } from '@/components/error-reporter-init';
import { ServerProvidersInit } from '@/components/server-providers-init';
import { SchedulerInit } from '@/components/scheduler-init';

const inter = localFont({
  src: '../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  variable: '--font-sans',
  weight: '100 900',
});

export const metadata: Metadata = {
  title: 'AI智能教学平台',
  description:
    'AI赋能教学，智慧创造未来。AI 驱动的数字教材开发平台，支持智能课程生成、知识图谱、互动课堂、虚拟仿真实训。',
  icons: {
    icon: [
      { url: '/favicon.png', sizes: '64x64', type: 'image/png' },
      { url: '/icon.png', sizes: '256x256', type: 'image/png' },
    ],
    apple: '/logo-sunshine.png',
  },
};

// 原生 JS 点击诊断 — 不依赖 React，直接注入到 HTML
const clickDiagScript = `
(function() {
  // 防止重复注入
  if (window.__clickDiagInstalled) return;
  window.__clickDiagInstalled = true;

  var clickCount = 0;
  var logs = [];
  var panel = null;
  var logContainer = null;

  function createPanel() {
    panel = document.createElement('div');
    panel.id = '__click_diag_panel';
    panel.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:2147483647;font-family:monospace;font-size:12px;';

    // 按钮
    var btn = document.createElement('button');
    btn.id = '__click_diag_btn';
    btn.textContent = '🔍 点击诊断 (0)';
    btn.style.cssText = 'background:#FF8C42;color:#fff;border:none;border-radius:8px;padding:8px 14px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,0.3);font-size:13px;font-weight:600;';
    btn.onclick = function(e) {
      e.stopPropagation();
      togglePanel();
    };
    panel.appendChild(btn);

    // 详细面板（默认隐藏）
    var detail = document.createElement('div');
    detail.id = '__click_diag_detail';
    detail.style.cssText = 'display:none;background:#1a1a2e;color:#e0e0e0;border:2px solid #FF8C42;border-radius:10px;width:420px;max-height:60vh;overflow:auto;box-shadow:0 4px 20px rgba(0,0,0,0.5);margin-top:8px;';

    var header = document.createElement('div');
    header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-bottom:1px solid #333;background:#FF8C42;color:#fff;border-radius:8px 8px 0 0;font-weight:700;';
    header.innerHTML = '<span>🔍 原生点击诊断</span><span id="__click_diag_close" style="cursor:pointer;font-size:16px;">✕</span>';
    detail.appendChild(header);

    var stats = document.createElement('div');
    stats.id = '__click_diag_stats';
    stats.style.cssText = 'padding:6px 12px;border-bottom:1px solid #333;color:#FF8C42;';
    stats.textContent = '总点击: 0';
    detail.appendChild(stats);

    logContainer = document.createElement('div');
    logContainer.style.cssText = 'padding:4px;';
    logContainer.innerHTML = '<div style="padding:12px;color:#888;text-align:center;">点击页面任意位置查看诊断</div>';
    detail.appendChild(logContainer);

    panel.appendChild(detail);
    document.body.appendChild(panel);

    document.getElementById('__click_diag_close').onclick = function(e) {
      e.stopPropagation();
      togglePanel();
    };
  }

  function togglePanel() {
    var detail = document.getElementById('__click_diag_detail');
    if (!detail) return;
    detail.style.display = detail.style.display === 'none' ? 'block' : 'none';
  }

  function checkReact(el) {
    var keys = Object.keys(el);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf('__reactFiber') === 0 || keys[i].indexOf('__reactInternalInstance') === 0) return true;
    }
    // 检查父元素
    var parent = el.parentElement;
    var depth = 0;
    while (parent && depth < 3) {
      var pkeys = Object.keys(parent);
      for (var j = 0; j < pkeys.length; j++) {
        if (pkeys[j].indexOf('__reactFiber') === 0 || pkeys[j].indexOf('__reactInternalInstance') === 0) return true;
      }
      parent = parent.parentElement;
      depth++;
    }
    return false;
  }

  // 三个阶段全部监听：capture → target → bubble
  ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup'].forEach(function(evtName) {
    document.addEventListener(evtName, function(e) {
      if (e.target && (e.target.id || '').indexOf('__click_diag') === 0) return;
      if (e.target && e.target.closest && e.target.closest('#__click_diag_panel')) return;

      var target = e.target || document.elementFromPoint(e.clientX, e.clientY);
      if (!target) return;

      var info = {
        evtType: e.type,
        tag: target.tagName,
        cls: (target.className || '').toString().substring(0, 50),
        text: (target.innerText || '').substring(0, 20),
        pe: window.getComputedStyle(target).pointerEvents,
        hasReact: checkReact(target),
        isDefaultPrevented: e.defaultPrevented,
        // 检查 elementFromPoint 是否与 target 一致
        covered: false,
        coverBy: ''
      };

      var topEl = document.elementFromPoint(e.clientX, e.clientY);
      if (topEl !== target && !target.contains(topEl)) {
        info.covered = true;
        info.coverBy = topEl.tagName + '.' + (topEl.className || '').toString().substring(0, 30);
      }

      if (evtName === 'click') {
        clickCount++;
        logs.unshift(info);
        if (logs.length > 30) logs.pop();

        // 更新按钮
        var btn = document.getElementById('__click_diag_btn');
        if (btn) btn.textContent = '🔍 点击诊断 (' + clickCount + ')';

        // 更新面板
        var statsEl = document.getElementById('__click_diag_stats');
        if (statsEl) statsEl.textContent = '总点击: ' + clickCount + ' | 记录: ' + logs.length;

        if (logContainer) {
          var html = '';
          logs.forEach(function(log, i) {
            var bg = i === 0 ? 'background:#2a2a4a;' : '';
            html += '<div style="padding:6px 8px;border-bottom:1px solid #222;' + bg + '">';
            html += '<div style="display:flex;gap:6px;align-items:center;">';
            html += '<span style="color:#8B6914;background:#333;padding:1px 4px;border-radius:3px;">' + log.tag + '</span>';
            html += '<span style="color:#aaa;">"' + log.text + '"</span>';
            html += '</div>';
            html += '<div style="margin-top:2px;display:flex;gap:6px;flex-wrap:wrap;">';
            html += '<span style="color:' + (log.hasReact ? '#3CB371' : '#FF6B6B') + ';">React:' + (log.hasReact ? '✓' : '✗') + '</span>';
            html += '<span style="color:' + (log.pe === 'none' ? '#FF6B6B' : '#888') + ';">pe:' + log.pe + '</span>';
            if (log.covered) html += '<span style="color:#FF6B6B;">covered! by ' + log.coverBy + '</span>';
            html += '</div>';
            html += '<div style="margin-top:2px;color:#555;font-size:10px;word-break:break-all;">.' + log.cls + '</div>';
            html += '</div>';
          });
          logContainer.innerHTML = html || '<div style="padding:12px;color:#888;text-align:center;">无记录</div>';
        }
      }

      // 所有事件类型都打印到控制台
      console.log('[Diag:' + evtName + '] ' + info.tag + '.' + info.cls.substring(0,30) + ' pe=' + info.pe + ' react=' + info.hasReact + ' covered=' + info.covered + (info.covered ? ' by=' + info.coverBy : ''));
    }, true); // capture 阶段
  });

  // DOMContentLoaded 时创建面板
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createPanel);
  } else {
    createPanel();
  }

  console.log('[ClickDiag] 原生点击诊断已安装，右下角可见橙色按钮');
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className={inter.variable} suppressHydrationWarning>
      <body
        className={`${GeistSans.variable} ${GeistMono.variable} antialiased`}
        suppressHydrationWarning
      >
        <ThemeProvider>
          <I18nProvider>
            <UserProvider>
              <BookwormProvider>
                <ErrorReporterInit />
                <ServerProvidersInit />
                <SchedulerInit />
                {children}
                <Toaster position="top-center" />
              </BookwormProvider>
            </UserProvider>
          </I18nProvider>
        </ThemeProvider>
        {/* 原生点击诊断脚本 — 不依赖 React，在 </body> 前注入 */}
        <script dangerouslySetInnerHTML={{ __html: clickDiagScript }} />
      </body>
    </html>
  );
}
