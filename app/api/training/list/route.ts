/**
 * GET /api/training/list
 * 
 * 获取实训场景列表
 * 
 * 参数：
 * - role: 'teacher' | 'student'
 * - userId: 可选，教师查看自己创建的场景
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/storage/database';

export const dynamic = 'force-dynamic';

interface ScenarioItem {
  id: string;
  title: string;
  description: string | null;
  difficulty: string | null;
  status: string;
  access_code: string | null;
  created_at: string;
  config: any | null; // 包含封面图等信息
  publish_scope?: string | null;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const role = searchParams.get('role') || 'student';
    const userId = searchParams.get('userId');
    
    console.log('[Training List API] 请求参数:', { role, userId });
    
    const client = supabaseAdmin;
    
    // 构建查询（包含 config 字段用于获取封面图）
    let query = client
      .from('training_scenarios')
      .select('id, title, description, difficulty, status, access_code, created_at, config, publish_scope, author_id');
    
    // 根据角色添加筛选条件
    if (role === 'teacher' && userId) {
      // 教师查看：只显示自己创建的所有场景（包括草稿）
      
      // 查询基础字段
      const { data: myScenarios, error: myError } = await supabaseAdmin
        .from('training_scenarios')
        .select('id, title, description, difficulty, status, access_code, created_at, author_id, config')
        .eq('author_id', userId);
      
      console.log('[Training List API] 教师自己创建的:', { count: myScenarios?.length, userId });
      
      // 标准化字段名并返回
      const result = (myScenarios || [])
        .map((s: any) => ({
          id: s.id,
          title: s.title,
          description: s.description,
          difficulty: s.difficulty,
          status: s.status,
          accessCode: s.access_code,
          access_code: s.access_code,
          createdAt: s.created_at,
          created_at: s.created_at,
          author_id: s.author_id,
          // 从 config 中提取封面图
          poster_url: s.config?.coverImage?.url || null,
        }))
        .sort((a, b) => 
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      
      console.log('[Training List API] 最终结果:', { total: result.length });
      
      return NextResponse.json({
        success: true,
        scenarios: result,
      });
    } else if (role === 'teacher') {
      // 教师没有 userId，返回空列表（需要登录）
      return NextResponse.json({
        success: true,
        scenarios: [],
      });
    } else if (role === 'student' && userId) {
      // 学生查看场景：
      // 1. 自己创建的
      // 2. 已发布的公共场景
      // 3. 关联到学生所在班级的场景
      
      // 查询自己创建的
      const { data: myScenarios } = await client
        .from('training_scenarios')
        .select('id, title, description, difficulty, status, access_code, created_at, config, publish_scope')
        .eq('author_id', userId);
      
      // 查询已发布的公共场景
      const { data: publicScenarios } = await client
        .from('training_scenarios')
        .select('id, title, description, difficulty, status, access_code, created_at, config, publish_scope')
        .eq('status', 'published')
        .eq('publish_scope', 'public');
      
      // 查询关联到学生所在班级的场景
      // 1. 先获取学生所在的班级
      const { data: studentClasses } = await client
        .from('student_class_relations')
        .select('class_id')
        .eq('student_id', userId);
      
      const classIds = (studentClasses || []).map((c: any) => c.class_id);
      
      let classScenarios: any[] = [];
      
      // 方法1: 通过 class_contents 表查询
      if (classIds.length > 0) {
        // 查询这些班级关联的实训（通过 class_contents 表）
        const { data: classContents } = await client
          .from('class_contents')
          .select('content_id, content_type, teaching_class_id')
          .eq('content_type', 'training')
          .in('teaching_class_id', classIds);
        
        const contentIdsFromClass = (classContents || []).map((c: any) => c.content_id);
        
        if (contentIdsFromClass.length > 0) {
          // 查询这些实训的详情
          const { data: scenariosFromClass } = await client
            .from('training_scenarios')
            .select('id, title, description, difficulty, status, access_code, created_at, config, publish_scope')
            .eq('status', 'published')
            .in('id', contentIdsFromClass);
          
          classScenarios = scenariosFromClass || [];
        }
      }
      
      // 方法2: 通过 training_plaza_publish 表查询班级发布的实训
      if (classIds.length > 0) {
        // 查询发布到这些班级的发布记录
        const { data: plazaPublishRecords } = await client
          .from('training_plaza_publish')
          .select('training_id, target_ids, plaza_type')
          .eq('plaza_type', 'class')
          .eq('status', 'active');
        
        // 筛选出学生所在班级的发布记录
        const relevantPublishes = (plazaPublishRecords || []).filter((p: any) => {
          const targetIds = p.target_ids || [];
          return targetIds.some((id: string) => classIds.includes(id));
        });
        
        if (relevantPublishes.length > 0) {
          const publishedTrainingIds = relevantPublishes.map((p: any) => p.training_id);
          
          // 查询这些实训的详情
          const { data: publishedScenarios } = await client
            .from('training_scenarios')
            .select('id, title, description, difficulty, status, access_code, created_at, config, publish_scope')
            .eq('status', 'published')
            .in('id', publishedTrainingIds);
          
          // 合并，避免重复
          const existingIds = new Set(classScenarios.map(s => s.id));
          for (const s of (publishedScenarios || [])) {
            if (!existingIds.has(s.id)) {
              classScenarios.push(s);
            }
          }
        }
      }
      
      // 合并并去重
      const allScenarios = [
        ...(myScenarios || []),
        ...(publicScenarios || []),
        ...classScenarios,
      ];
      
      const uniqueMap = new Map(allScenarios.map(s => [s.id, s]));
      const scenarios = Array.from(uniqueMap.values()).map((s: ScenarioItem) => ({
        ...s,
        accessCode: s.access_code,
        completed: false,
        score: undefined,
        createdAt: s.created_at,
        // 提取封面图
        coverImage: s.config?.coverImage?.url || null,
        poster_url: s.config?.coverImage?.url || s.config?.posterUrl || null,
        // 来源标记
        source: myScenarios?.some((m: any) => m.id === s.id) ? 'created' : 
                publicScenarios?.some((p: any) => p.id === s.id) ? 'public' : 'class',
      }));
      
      return NextResponse.json({
        success: true,
        scenarios: scenarios.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
      });
    } else {
      // 学生没有 userId，返回已发布的场景
      query = query.eq('status', 'published');
    }
    
    // 执行查询
    const { data, error } = await query.order('created_at', { ascending: false }).limit(50);
    
    if (error) {
      console.error('查询失败:', error);
      // 返回演示数据
      return NextResponse.json({
        success: true,
        scenarios: getDemoScenarios(),
      });
    }
    
    // 处理结果
    const scenarios = (data || []).map((s: ScenarioItem) => ({
      ...s,
      accessCode: s.access_code,
      completed: false,
      score: undefined,
      createdAt: s.created_at,
      // 提取封面图
      coverImage: s.config?.coverImage?.url || null,
      poster_url: s.config?.coverImage?.url || s.config?.posterUrl || null,
    }));
    
    return NextResponse.json({
      success: true,
      scenarios,
    });
    
  } catch (error) {
    console.error('获取场景列表失败:', error);
    
    // 返回演示数据
    return NextResponse.json({
      success: true,
      scenarios: getDemoScenarios(),
    });
  }
}

/**
 * 演示场景数据
 */
function getDemoScenarios() {
  return [
    {
      id: 'customer-complaint',
      title: '客服投诉处理实训',
      description: '学习如何处理客户关于产品宣传争议的投诉，掌握情绪管理和问题解决技巧',
      difficulty: 'medium',
      status: 'published',
      createdAt: new Date().toISOString(),
      completed: false,
    },
    {
      id: 'business-negotiation-demo',
      title: '商务谈判技巧实训',
      description: '模拟商务谈判场景，提升谈判技巧和沟通能力',
      difficulty: 'hard',
      status: 'published',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      completed: false,
    },
  ];
}
