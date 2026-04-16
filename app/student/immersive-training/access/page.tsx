import { redirect } from 'next/navigation';

/**
 * 重定向到统一的访问码入口
 * @deprecated 请使用 /student/training/access
 */
export default function ImmersiveAccessPage() {
  redirect('/student/training/access');
}
