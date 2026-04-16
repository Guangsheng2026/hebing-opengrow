'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useUser } from '@/lib/textbook/UserContext';
import { 
  Bell, 
  CheckCircle, 
  XCircle, 
  Clock, 
  Users, 
  ArrowLeft,
  Loader2
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface Invitation {
  id: string;
  class_id: string;
  class_name: string;
  class_description?: string;
  inviter_name: string;
  role: string;
  status: string;
  expires_at: string;
  created_at: string;
  invite_code: string;
}

export default function TeacherInvitationsPage() {
  const router = useRouter();
  const { user } = useUser();
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchInvitations = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/teacher/invitations', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      if (res.ok) {
        const data = await res.json();
        setInvitations(data.invitations || []);
      }
    } catch (error) {
      console.error('获取邀请列表失败:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchInvitations();
    }
  }, [user]);

  const handleAccept = async (inviteCode: string) => {
    setProcessingId(inviteCode);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/invitations/${inviteCode}/accept`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      const data = await res.json();
      
      if (data.success) {
        alert(data.message);
        // 移除已处理的邀请
        setInvitations(prev => prev.filter(inv => inv.invite_code !== inviteCode));
      } else {
        alert(data.error || '接受邀请失败');
      }
    } catch (error) {
      console.error('接受邀请失败:', error);
      alert('接受邀请失败，请重试');
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (inviteCode: string) => {
    if (!confirm('确定要拒绝这个邀请吗？')) return;
    
    setProcessingId(inviteCode);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/teacher/invitations/${inviteCode}/accept`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      const data = await res.json();
      
      if (data.success) {
        alert(data.message);
        // 移除已处理的邀请
        setInvitations(prev => prev.filter(inv => inv.invite_code !== inviteCode));
      } else {
        alert(data.error || '拒绝邀请失败');
      }
    } catch (error) {
      console.error('拒绝邀请失败:', error);
      alert('拒绝邀请失败，请重试');
    } finally {
      setProcessingId(null);
    }
  };

  const getRoleName = (role: string) => {
    const roleMap: Record<string, string> = {
      'head_teacher': '班主任',
      'assistant_teacher': '助教',
      'teacher': '教师',
    };
    return roleMap[role] || role;
  };

  const getTimeRemaining = (expiresAt: string | null) => {
    if (!expiresAt) return ''; // 永不过期，不显示
    
    const expires = new Date(expiresAt);
    const now = new Date();
    const diff = expires.getTime() - now.getTime();
    
    if (diff <= 0) return '已过期';
    
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    
    if (days > 0) return `${days}天后过期`;
    if (hours > 0) return `${hours}小时后过期`;
    return '即将过期';
  };

  return (
    <div className="min-h-screen bg-cream-white p-6">
      <div className="max-w-4xl mx-auto">
        {/* 头部 */}
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.back()}
            className="text-warm-wood"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            返回
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-warm-wood">班级邀请</h1>
            <p className="text-sm text-warm-wood/60">管理您的班级邀请</p>
          </div>
        </div>

        {/* 邀请列表 */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-morning-orange" />
          </div>
        ) : invitations.length === 0 ? (
          <Card variant="elevated" className="p-12 text-center">
            <Bell className="w-16 h-16 text-warm-wood/20 mx-auto mb-4" />
            <h2 className="text-lg font-medium text-warm-wood mb-2">暂无待处理的邀请</h2>
            <p className="text-sm text-warm-wood/50">当有新的班级邀请时，会显示在这里</p>
          </Card>
        ) : (
          <div className="space-y-4">
            {invitations.map((invitation) => (
              <Card 
                key={invitation.id} 
                variant="elevated" 
                className="p-6 hover:shadow-lg transition-shadow"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-12 h-12 rounded-xl bg-morning-orange/10 flex items-center justify-center">
                        <Users className="w-6 h-6 text-morning-orange" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-warm-wood">
                          {invitation.class_name}
                        </h3>
                        <p className="text-sm text-warm-wood/60">
                          邀请人：{invitation.inviter_name}
                        </p>
                      </div>
                    </div>
                    
                    {invitation.class_description && (
                      <p className="text-sm text-warm-wood/70 mb-3 ml-15">
                        {invitation.class_description}
                      </p>
                    )}
                    
                    <div className="flex items-center gap-4 text-sm">
                      <span className="px-2 py-1 bg-mint-green/10 text-mint-green rounded-full text-xs">
                        {getRoleName(invitation.role)}
                      </span>
                      {invitation.expires_at && (
                        <span className="flex items-center gap-1 text-warm-wood/50">
                          <Clock className="w-3 h-3" />
                          {getTimeRemaining(invitation.expires_at)}
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleReject(invitation.invite_code)}
                      disabled={processingId === invitation.invite_code}
                      className="text-coral-red border-coral-red/30 hover:bg-coral-red/10"
                    >
                      <XCircle className="w-4 h-4 mr-1" />
                      拒绝
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleAccept(invitation.invite_code)}
                      disabled={processingId === invitation.invite_code}
                    >
                      {processingId === invitation.invite_code ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <CheckCircle className="w-4 h-4 mr-1" />
                          接受
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
