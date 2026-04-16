import { redirect } from 'next/navigation';

/**
 * 重定向到统一的评估报告页面
 * @deprecated 请使用 /student/training/report/[sessionId]
 */
export default function ImmersiveReportPage() {
  // 这个页面需要动态路由，直接重定向到列表
  redirect('/student/training');
}
