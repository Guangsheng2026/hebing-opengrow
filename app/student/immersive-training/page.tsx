import { redirect } from 'next/navigation';

/**
 * 重定向到统一的实训入口
 * @deprecated 请使用 /student/training
 */
export default function ImmersiveTrainingPage() {
  redirect('/student/training');
}
