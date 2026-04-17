/**
 * 班级内容管理 API
 * GET: 获取班级内容列表
 * POST: 发布内容到班级
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient, clearSupabaseClient } from '@/storage/database';
import { getAuthFromRequest } from '@/lib/major/auth-helpers';
import { ContentType } from '@/lib/modules/class/types';
import fs from 'fs';

interface RouteParams {
  params: Promise<{ id: string }>;
}

// 写入调试日志到文件
function logDebug(message: string, data?: any) {
  const timestamp = new Date().toISOString();
  const logLine = `[${timestamp}] [contents API] ${message} ${data ? JSON.stringify(data) : ''}\n`;
  fs.appendFileSync('/app/work/logs/bypass/contents-debug.log', logLine);
  console.log(logLine);
}

export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  logDebug('========== GET 请求开始 ==========');
  
  try {
    // 清除 Supabase 客户端缓存
    clearSupabaseClient();
    
    // 输出数据库连接信息
    const supabaseUrl = process.env.COZE_SUPABASE_URL;
    logDebug('Supabase URL', { url: supabaseUrl });
    
    const auth = await getAuthFromRequest(request);
    logDebug('认证结果', { success: auth.success, userId: auth.userId, error: auth.error });
    
    if (!auth.success) {
      logDebug('认证失败');
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id: classId } = await params;
    logDebug('classId 和 userId', { classId, userId: auth.userId });
    
    // 直接查询数据库
    const client = getSupabaseClient();
    
    // 1. 检查权限
    const { data: teacherRecord, error: teacherError } = await client
      .from('class_teachers')
      .select('role')
      .eq('class_id', classId)
      .eq('teacher_id', auth.userId)
      .eq('status', 'active')
      .maybeSingle();
    
    logDebug('teacherRecord 查询结果', { teacherRecord, teacherError });
    
    if (!teacherRecord) {
      logDebug('没有权限，返回空数组');
      return NextResponse.json({ items: [], total: 0, error: '没有权限' });
    }
    
    // 2. 查询班级内容
    const { data: contents, count, error: contentsError } = await client
      .from('class_contents')
      .select('*', { count: 'exact' })
      .eq('class_id', classId)
      .eq('status', 'active')
      .order('created_at', { ascending: false });
    
    logDebug('class_contents 查询结果', { 
      contentsCount: contents?.length, 
      count, 
      error: contentsError,
      firstItem: contents?.[0]
    });
    
    if (contentsError) {
      logDebug('查询出错', contentsError);
      return NextResponse.json({ items: [], total: 0, error: contentsError.message });
    }
    
    if (!contents || contents.length === 0) {
      logDebug('没有内容，返回空数组');
      return NextResponse.json({ items: [], total: 0 });
    }
    
    // 3. 获取各类型内容详情
    const textbookIds = contents.filter(c => c.content_type === 'textbook').map(c => c.content_id);
    const trainingIds = contents.filter(c => c.content_type === 'training').map(c => c.content_id);
    const classroomIds = contents.filter(c => c.content_type === 'classroom').map(c => c.content_id);
    const assignmentIds = contents.filter(c => c.content_type === 'assignment').map(c => c.content_id);
    let contentDetails: Record<string, any> = {};
    
    logDebug('准备查询内容详情', { textbookIds, trainingIds, classroomIds, assignmentIds });
    
    // 查询教材详情
    if (textbookIds.length > 0) {
      const { data: textbooks, error: textbookError } = await client
        .from('textbooks')
        .select('id, title, description, cover_url')
        .in('id', textbookIds);
      
      logDebug('教材查询结果', { textbooks, textbookError });
      
      textbooks?.forEach(t => {
        contentDetails[`textbook_${t.id}`] = t;
      });
    }
    
    // 查询实训详情
    if (trainingIds.length > 0) {
      const { data: trainings, error: trainingError } = await client
        .from('training_scenarios')
        .select('id, title, description, cover_image')
        .in('id', trainingIds);
      
      logDebug('实训查询结果', { trainings, trainingError });
      
      trainings?.forEach(t => {
        contentDetails[`training_${t.id}`] = t;
      });
    }

    // 查询互动课堂详情
    if (classroomIds.length > 0) {
      const { data: classrooms, error: classroomError } = await client
        .from('classrooms')
        .select('id, title, description')
        .in('id', classroomIds);
      
      logDebug('课堂查询结果', { classrooms, classroomError });
      
      classrooms?.forEach(c => {
        contentDetails[`classroom_${c.id}`] = c;
      });
    }

    // 查询作业/考试详情
    if (assignmentIds.length > 0) {
      const { data: assignments, error: assignmentError } = await client
        .from('assignments')
        .select('id, title, description')
        .in('id', assignmentIds);
      
      logDebug('作业查询结果', { assignments, assignmentError });
      
      assignments?.forEach(a => {
        contentDetails[`assignment_${a.id}`] = a;
      });
    }
    
    // 4. 合并数据 — 兜底使用 class_contents 自身的 title
    const items = contents.map(item => {
      const detail = contentDetails[`${item.content_type}_${item.content_id}`];
      return {
        ...item,
        content_detail: detail || null,
        // 确保总有 title：优先用关联表标题，其次用 class_contents 自身标题
        display_title: detail?.title || item.title || null,
      };
    });
    
    logDebug('返回结果', { itemsCount: items.length, total: count });
    return NextResponse.json({ items, total: count || 0 });
  } catch (error) {
    logDebug('异常', { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取失败' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth.success) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id: classId } = await params;
    const body = await request.json();

    const { content_type, content_id, deadline, is_required, sort_order } = body;

    if (!content_type || !content_id) {
      return NextResponse.json(
        { error: '缺少必要参数' },
        { status: 400 }
      );
    }

    const service = getClassService();
    const content = await service.publishContent(classId, auth.userId, {
      content_type,
      content_id,
      title: body.title,
      description: body.description,
    });

    return NextResponse.json({ success: true, data: content });
  } catch (error) {
    console.error('发布内容失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '发布失败' },
      { status: 500 }
    );
  }
}
