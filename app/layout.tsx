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
import { ClickDiagnostics } from '@/components/click-diagnostics';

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
                <ClickDiagnostics />
              </BookwormProvider>
            </UserProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
