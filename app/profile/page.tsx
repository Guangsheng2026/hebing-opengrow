/**
 * 个人中心页面
 * 所有用户都可以访问，维护个人信息
 */

'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  User,
  Mail,
  Phone,
  Lock,
  Camera,
  Building,
  School,
  BookOpen,
  Users,
  Save,
  Loader2,
  ChevronDown,
  Check,
  X,
  Key,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Card, Button, Tag } from '@/components/ui-library';
import { authFetch } from '@/lib/utils/auth-fetch';

interface UserProfile {
  id: string;
  tenant_id: string;
  email: string;
  phone: string;
  nickname: string;
  real_name: string;
  avatar: string;
  identity_type: string;
  identity_number: string;
  organization_id: string;
  user_type: string;
  status: string;
  profile: {
    gender?: string;
    birthday?: string;
    bio?: string;
  };
  settings: Record<string, any>;
  last_login_at: string;
  created_at: string;
  school_name: string;
  organization_name: string;
  organization_type: string;
  parent_organization_name: string;
  parent_organization_type: string;
  roles: Array<{ code: string; name: string }>;
  organizationPath: Array<{
    id: string;
    name: string;
    type: string;
  }>;
  // 学生班级关系
  classRelation?: {
    id: string;
    classId: string;
    enrollmentYear: number;
    enrollmentSemester: number;
    status: string;
    studentNumber: string;
    className: string;
    classCode: string;
    majorName?: string;
    collegeName?: string;
  };
  // 老师班级关系
  classRelations?: Array<{
    id: string;
    classId: string;
    roleType: string;
    semester?: string;
    isPrimary: boolean;
    className: string;
    classCode?: string;
  }>;
  // 老师组织关系
  organizationRelations?: Array<{
    id: string;
    organizationId: string;
    roleType: string;
    isPrimary: boolean;
    organizationName: string;
    organizationType: string;
    organizationCode?: string;
  }>;
}

interface Organization {
  id: string;
  name: string;
  code: string;
  type: string;
  level: number;
  parent_id: string;
  children?: Organization[];
}

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'basic' | 'password' | 'organization'>('basic');

  // 表单状态
  const [nickname, setNickname] = useState('');
  const [realName, setRealName] = useState('');
  const [phone, setPhone] = useState('');
  const [identityNumber, setIdentityNumber] = useState('');
  const [gender, setGender] = useState('');
  const [birthday, setBirthday] = useState('');
  const [bio, setBio] = useState('');

  // 密码修改
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  // 组织选择
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedCollege, setSelectedCollege] = useState('');
  const [selectedMajor, setSelectedMajor] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [colleges, setColleges] = useState<Organization[]>([]);
  const [majors, setMajors] = useState<Organization[]>([]);
  const [classes, setClasses] = useState<Organization[]>([]);

  // 头像上传
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchProfile();
  }, []);

  useEffect(() => {
    if (profile?.tenant_id) {
      fetchOrganizations();
    }
  }, [profile?.tenant_id]);

  const fetchProfile = async () => {
    try {
      const response = await authFetch('/api/auth/me');
      const data = await response.json();

      if (data.user) {
        const userData = data.user;
        setProfile({
          ...userData,
          real_name: userData.realName || userData.real_name,
          identity_type: userData.identityType || userData.identity_type || userData.userType,
          identity_number: userData.identityNumber || userData.identity_number,
          // 映射学校和组织名称字段（API 返回 tenantName，前端使用 school_name）
          school_name: userData.tenantName || userData.school_name || null,
          organization_name: userData.organizationName || userData.organization_name || null,
          organization_type: userData.organizationType || userData.organization_type || null,
          parent_organization_name: userData.parentOrganizationName || userData.parent_organization_name || null,
          parent_organization_type: userData.parentOrganizationType || userData.parent_organization_type || null,
          organizationPath: userData.organizationPath || [],
          // 添加扩展信息
          classRelation: data.classRelation,
          classRelations: data.classRelations,
          organizationRelations: data.organizationRelations,
        });
        setNickname(userData.nickname || '');
        setRealName(userData.realName || userData.real_name || '');
        setPhone(userData.phone || '');
        setIdentityNumber(data.classRelation?.studentNumber || '');
        setGender('');
        setBirthday('');
        setBio('');
      } else {
        console.error('获取用户信息失败:', data.error);
      }
    } catch (error) {
      console.error('获取用户信息失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchOrganizations = async () => {
    try {
      const response = await authFetch(`/api/organizations?tenantId=${profile?.tenant_id}`);
      const data = await response.json();

      if (data.organizations) {
        setOrganizations(data.organizations);
        setColleges(data.organizations.filter((o: Organization) => o.type === 'college') || []);
      }
    } catch (error) {
      console.error('获取组织架构失败:', error);
    }
  };

  // 学院变化时加载专业
  useEffect(() => {
    if (selectedCollege) {
      const collegeMajors = organizations.filter(
        o => o.parent_id === selectedCollege && o.type === 'major'
      );
      setMajors(collegeMajors);
      if (!collegeMajors.find(m => m.id === selectedMajor)) {
        setSelectedMajor('');
        setSelectedClass('');
      }
    }
  }, [selectedCollege, organizations]);

  // 专业变化时加载班级
  useEffect(() => {
    if (selectedMajor) {
      const majorClasses = organizations.filter(
        o => o.parent_id === selectedMajor && o.type === 'class'
      );
      setClasses(majorClasses);
      if (!majorClasses.find(c => c.id === selectedClass)) {
        setSelectedClass('');
      }
    }
  }, [selectedMajor, organizations]);

  // 保存基本信息（暂时禁用，因为没有对应的 API）
  const handleSaveBasic = async () => {
    alert('个人信息更新功能开发中，敬请期待！');
    return;
  };

  // 保存组织信息（暂时禁用，因为没有对应的 API）
  const handleSaveOrganization = async () => {
    alert('组织信息更新功能开发中，敬请期待！');
    return;
  };

  // 修改密码（暂时禁用，因为没有对应的 API）
  const handleChangePassword = async () => {
    alert('密码修改功能开发中，敬请期待！');
    return;
  };

  // 上传头像（暂时禁用，因为没有对应的 API）
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    alert('头像上传功能开发中，敬请期待！');
    return;
  };

  // 获取身份类型名称（带回退逻辑）
  const getIdentityTypeName = (identityType?: string, userType?: string) => {
    // 优先使用 identity_type
    if (identityType === 'teacher') return '教师';
    if (identityType === 'student') return '学生';
    if (identityType === 'staff') return '职工';
    
    // 回退：根据 user_type 推断
    if (userType) {
      if (userType === 'student') return '学生';
      if (['teacher', 'major_admin', 'college_admin'].includes(userType)) return '教师';
      if (['platform_admin', 'tenant_admin'].includes(userType)) return '职工';
    }
    
    return '未知';
  };

  // 获取角色名称
  const getRoleName = (identityType?: string, roles?: Array<{ code: string; name: string }>, userType?: string) => {
    if (roles && roles.length > 0) {
      return roles.map(r => r.name).join('、');
    }
    // 使用身份类型
    switch (identityType) {
      case 'teacher': return '教师';
      case 'student': return '学生';
      case 'staff': return '职工';
    }
    // 回退：使用用户类型
    switch (userType) {
      case 'platform_admin': return '平台管理员';
      case 'tenant_admin': return '学校管理员';
      case 'college_admin': return '学院管理员';
      case 'major_admin': return '专业负责人';
      case 'teacher': return '教师';
      case 'student': return '学生';
    }
    return '用户';
  };

  // 获取角色类型名称（用于班级关系和组织关系）
  const getRoleTypeName = (roleType: string) => {
    switch (roleType) {
      // 班级角色
      case 'head_teacher': return '班主任';
      case 'subject_teacher': return '授课教师';
      case 'counselor': return '辅导员';
      case 'assistant': return '助教';
      // 组织角色
      case 'major_admin': return '专业负责人';
      case 'college_admin': return '学院负责人';
      case 'department_head': return '系主任';
      case 'dean': return '院长';
      default: return roleType;
    }
  };

  // 获取状态标签
  const getStatusTag = (status: string) => {
    switch (status) {
      case 'approved':
        return <Tag variant="success">已认证</Tag>;
      case 'pending':
        return <Tag variant="warning">待审核</Tag>;
      case 'rejected':
        return <Tag variant="error">已拒绝</Tag>;
      default:
        return <Tag variant="default">{status}</Tag>;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-morning-orange animate-spin" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-cream-white flex items-center justify-center">
        <p className="text-warm-wood/60">获取用户信息失败，请重新登录</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream-white p-6">
      <div className="max-w-4xl mx-auto">
        {/* 页面标题 */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-warm-wood flex items-center gap-2">
            <User className="w-7 h-7 text-morning-orange" />
            个人中心
          </h1>
          <p className="text-warm-wood/60 mt-1">管理您的个人信息和账户设置</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 左侧：用户卡片 */}
          <div className="lg:col-span-1">
            <Card className="p-6 text-center">
              {/* 头像 */}
              <div className="relative w-24 h-24 mx-auto mb-4">
                {profile.avatar ? (
                  <img
                    src={profile.avatar}
                    alt="头像"
                    className="w-full h-full rounded-full object-cover border-4 border-morning-orange/20"
                  />
                ) : (
                  <div className="w-full h-full rounded-full bg-morning-orange/10 flex items-center justify-center">
                    <User className="w-12 h-12 text-morning-orange/50" />
                  </div>
                )}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  className="absolute bottom-0 right-0 w-8 h-8 bg-morning-orange text-white rounded-full flex items-center justify-center shadow-lg hover:bg-morning-orange/90 transition-colors"
                >
                  {uploadingAvatar ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </div>

              {/* 基本信息 */}
              <h2 className="text-xl font-bold text-warm-wood">{profile.nickname}</h2>
              <p className="text-warm-wood/60 text-sm mt-1">{profile.real_name || '未设置真实姓名'}</p>
              
              <div className="mt-3 flex items-center justify-center gap-2">
                {getStatusTag(profile.status)}
                <Tag variant="info">{getRoleName(profile.identity_type, profile.roles, profile.user_type)}</Tag>
              </div>

              {/* 学校信息 */}
              <div className="mt-6 pt-4 border-t border-warm-wood/10 text-left">
                <div className="flex items-center gap-2 text-sm text-warm-wood/70 mb-2">
                  <School className="w-4 h-4" />
                  <span>{profile.school_name || '未关联学校'}</span>
                </div>
                {profile.organization_name && (
                  <div className="flex items-center gap-2 text-sm text-warm-wood/70">
                    <Building className="w-4 h-4" />
                    <span>
                      {profile.parent_organization_name && `${profile.parent_organization_name} / `}
                      {profile.organization_name}
                    </span>
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* 右侧：详细信息 */}
          <div className="lg:col-span-2">
            {/* Tab 切换 */}
            <div className="flex gap-2 mb-4">
              <Button
                variant={activeTab === 'basic' ? 'primary' : 'outline'}
                onClick={() => setActiveTab('basic')}
              >
                <User className="w-4 h-4 mr-1" />
                基本信息
              </Button>
              <Button
                variant={activeTab === 'organization' ? 'primary' : 'outline'}
                onClick={() => setActiveTab('organization')}
              >
                <Building className="w-4 h-4 mr-1" />
                组织信息
              </Button>
              <Button
                variant={activeTab === 'password' ? 'primary' : 'outline'}
                onClick={() => setActiveTab('password')}
              >
                <Lock className="w-4 h-4 mr-1" />
                修改密码
              </Button>
            </div>

            {/* 基本信息 Tab */}
            {activeTab === 'basic' && (
              <Card className="p-6">
                <h3 className="text-lg font-bold text-warm-wood mb-4">基本信息</h3>
                
                <div className="space-y-4">
                  {/* 平台昵称 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      平台昵称 *
                    </label>
                    <input
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50"
                      placeholder="请输入昵称"
                    />
                  </div>

                  {/* 真实姓名 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      真实姓名
                    </label>
                    <input
                      type="text"
                      value={realName}
                      onChange={(e) => setRealName(e.target.value)}
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50"
                      placeholder="请输入真实姓名"
                    />
                  </div>

                  {/* 邮箱（只读） */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      <Mail className="w-4 h-4 inline mr-1" />
                      邮箱
                    </label>
                    <input
                      type="email"
                      value={profile.email || ''}
                      disabled
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg bg-warm-wood/5 text-warm-wood/60"
                    />
                    <p className="text-xs text-warm-wood/40 mt-1">邮箱不可修改</p>
                  </div>

                  {/* 手机号 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      <Phone className="w-4 h-4 inline mr-1" />
                      手机号
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50"
                      placeholder="请输入手机号"
                    />
                  </div>

                  {/* 身份类型 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      身份类型
                    </label>
                    <input
                      type="text"
                      value={getIdentityTypeName(profile.identity_type, profile.user_type)}
                      disabled
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg bg-warm-wood/5 text-warm-wood/60"
                    />
                  </div>

                  {/* 工号/学号 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      {profile.identity_type === 'student' || profile.user_type === 'student' ? '学号' : '工号'}
                    </label>
                    <input
                      type="text"
                      value={identityNumber}
                      disabled={profile.identity_type === 'student' || profile.user_type === 'student'} // 学号只读（来自班级关系）
                      className={`w-full px-4 py-2 border border-warm-wood/20 rounded-lg ${profile.identity_type === 'student' || profile.user_type === 'student' ? 'bg-warm-wood/5 text-warm-wood/60' : 'focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50'}`}
                      placeholder={profile.identity_type === 'student' || profile.user_type === 'student' ? '学号由班级分配' : '请输入工号'}
                    />
                    {(profile.identity_type === 'student' || profile.user_type === 'student') && (
                      <p className="text-xs text-warm-wood/40 mt-1">学号由班级分配，不可修改</p>
                    )}
                  </div>

                  {/* 学生班级信息 */}
                  {(profile.identity_type === 'student' || profile.user_type === 'student') && profile.classRelation && (
                    <div>
                      <label className="block text-sm font-medium text-warm-wood mb-1">
                        <Users className="w-4 h-4 inline mr-1" />
                        所属班级
                      </label>
                      <div className="w-full px-4 py-3 border border-warm-wood/20 rounded-lg bg-warm-wood/5">
                        <div className="font-medium text-warm-wood">{profile.classRelation.className}</div>
                        <div className="text-sm text-warm-wood/60 mt-1">
                          {profile.classRelation.classCode && `${profile.classRelation.classCode} · `}
                          {profile.classRelation.enrollmentYear}级 · 第{profile.classRelation.enrollmentSemester}学期
                        </div>
                        {profile.classRelation.majorName && (
                          <div className="text-sm text-warm-wood/60 mt-1">
                            {profile.classRelation.majorName}
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-warm-wood/40 mt-1">班级信息由管理员分配</p>
                    </div>
                  )}

                  {/* 老师班级关系 */}
                  {profile.identity_type !== 'student' && profile.user_type !== 'student' && profile.classRelations && profile.classRelations.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-warm-wood mb-1">
                        <Users className="w-4 h-4 inline mr-1" />
                        授课班级
                      </label>
                      <div className="space-y-2">
                        {profile.classRelations.map((rel) => (
                          <div key={rel.id} className="w-full px-4 py-3 border border-warm-wood/20 rounded-lg bg-warm-wood/5">
                            <div className="flex items-center justify-between">
                              <div className="font-medium text-warm-wood">{rel.className}</div>
                              <Tag variant={rel.isPrimary ? 'success' : 'default'} size="sm">
                                {rel.isPrimary ? '主要' : '次要'}
                              </Tag>
                            </div>
                            <div className="text-sm text-warm-wood/60 mt-1">
                              {getRoleTypeName(rel.roleType)}
                              {rel.semester && ` · ${rel.semester}`}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 老师组织关系 */}
                  {profile.identity_type !== 'student' && profile.user_type !== 'student' && profile.organizationRelations && profile.organizationRelations.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-warm-wood mb-1">
                        <Building className="w-4 h-4 inline mr-1" />
                        管理组织
                      </label>
                      <div className="space-y-2">
                        {profile.organizationRelations.map((rel) => (
                          <div key={rel.id} className="w-full px-4 py-3 border border-warm-wood/20 rounded-lg bg-warm-wood/5">
                            <div className="flex items-center justify-between">
                              <div className="font-medium text-warm-wood">{rel.organizationName}</div>
                              <Tag variant={rel.isPrimary ? 'success' : 'default'} size="sm">
                                {rel.isPrimary ? '主要' : '次要'}
                              </Tag>
                            </div>
                            <div className="text-sm text-warm-wood/60 mt-1">
                              {getRoleTypeName(rel.roleType)}
                              {rel.organizationCode && ` · ${rel.organizationCode}`}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 性别 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      性别
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50"
                    >
                      <option value="">请选择</option>
                      <option value="male">男</option>
                      <option value="female">女</option>
                      <option value="other">其他</option>
                    </select>
                  </div>

                  {/* 生日 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      生日
                    </label>
                    <input
                      type="date"
                      value={birthday}
                      onChange={(e) => setBirthday(e.target.value)}
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50"
                    />
                  </div>

                  {/* 个人简介 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      个人简介
                    </label>
                    <textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      rows={3}
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50 resize-none"
                      placeholder="介绍一下自己吧..."
                    />
                  </div>

                  <div className="pt-4">
                    <Button
                      variant="primary"
                      onClick={handleSaveBasic}
                      disabled={saving}
                    >
                      {saving ? (
                        <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4 mr-1" />
                      )}
                      保存修改
                    </Button>
                  </div>
                </div>
              </Card>
            )}

            {/* 组织信息 Tab */}
            {activeTab === 'organization' && (
              <Card className="p-6">
                <h3 className="text-lg font-bold text-warm-wood mb-4">组织信息</h3>
                
                <div className="space-y-4">
                  {/* 学校（只读） */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      <School className="w-4 h-4 inline mr-1" />
                      所属学校
                    </label>
                    <input
                      type="text"
                      value={profile.school_name || '未关联学校'}
                      disabled
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg bg-warm-wood/5 text-warm-wood/60"
                    />
                    <p className="text-xs text-warm-wood/40 mt-1">学校信息不可修改</p>
                  </div>

                  {/* 学院选择 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      <Building className="w-4 h-4 inline mr-1" />
                      所属学院
                    </label>
                    <select
                      value={selectedCollege}
                      onChange={(e) => setSelectedCollege(e.target.value)}
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50"
                    >
                      <option value="">请选择学院</option>
                      {colleges.map((college) => (
                        <option key={college.id} value={college.id}>
                          {college.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 专业选择 */}
                  {selectedCollege && majors.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-warm-wood mb-1">
                        <BookOpen className="w-4 h-4 inline mr-1" />
                        所属专业
                      </label>
                      <select
                        value={selectedMajor}
                        onChange={(e) => setSelectedMajor(e.target.value)}
                        className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50"
                      >
                        <option value="">请选择专业</option>
                        {majors.map((major) => (
                          <option key={major.id} value={major.id}>
                            {major.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* 班级选择 */}
                  {selectedMajor && classes.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-warm-wood mb-1">
                        <Users className="w-4 h-4 inline mr-1" />
                        所属班级
                      </label>
                      <select
                        value={selectedClass}
                        onChange={(e) => setSelectedClass(e.target.value)}
                        className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50"
                      >
                        <option value="">请选择班级</option>
                        {classes.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="pt-4">
                    <Button
                      variant="primary"
                      onClick={handleSaveOrganization}
                      disabled={saving}
                    >
                      {saving ? (
                        <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4 mr-1" />
                      )}
                      保存修改
                    </Button>
                  </div>
                </div>
              </Card>
            )}

            {/* 修改密码 Tab */}
            {activeTab === 'password' && (
              <Card className="p-6">
                <h3 className="text-lg font-bold text-warm-wood mb-4">修改密码</h3>
                
                <div className="space-y-4">
                  {/* 当前密码 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      当前密码
                    </label>
                    <div className="relative">
                      <input
                        type={showCurrentPassword ? 'text' : 'password'}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full px-4 py-2 pr-10 border border-warm-wood/20 rounded-lg focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50"
                        placeholder="请输入当前密码"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-warm-wood/40 hover:text-warm-wood"
                      >
                        {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* 新密码 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      新密码
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full px-4 py-2 pr-10 border border-warm-wood/20 rounded-lg focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50"
                        placeholder="请输入新密码（至少6位）"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-warm-wood/40 hover:text-warm-wood"
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* 确认新密码 */}
                  <div>
                    <label className="block text-sm font-medium text-warm-wood mb-1">
                      确认新密码
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full px-4 py-2 border border-warm-wood/20 rounded-lg focus:ring-2 focus:ring-morning-orange/50 focus:border-morning-orange/50"
                      placeholder="请再次输入新密码"
                    />
                  </div>

                  {/* 错误提示 */}
                  {passwordError && (
                    <div className="p-3 bg-coral-red/10 border border-coral-red/20 rounded-lg text-coral-red text-sm">
                      {passwordError}
                    </div>
                  )}

                  <div className="pt-4">
                    <Button
                      variant="primary"
                      onClick={handleChangePassword}
                      disabled={saving}
                    >
                      {saving ? (
                        <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                      ) : (
                        <Key className="w-4 h-4 mr-1" />
                      )}
                      修改密码
                    </Button>
                  </div>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
