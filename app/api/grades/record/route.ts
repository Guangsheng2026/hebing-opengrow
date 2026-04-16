/**
 * 统一成绩写入API
 * 
 * 接收各模块的评估数据，写入成绩系统
 */

import { NextRequest, NextResponse } from 'next/server';
import { gradeRecorder, type UnifiedGradeRecord } from '@/lib/services/grade-recorder';
import { getCurrentUserId } from '@/lib/auth/auth-utils';
import { createLogger } from '@/lib/logger';

const log = createLogger('GradeRecordAPI');

/**
 * POST /api/grades/record
 * 
 * 统一成绩写入接口
 * 
 * 请求体：
 * {
 *   studentId: string,           // 学生ID（教师操作时必填）
 *   courseId?: string,           // 课程ID
 *   courseName?: string,          // 课程名称
 *   activityType: 'classroom' | 'homework' | 'quiz' | 'exam' | 'training' | 'textbook',
 *   activityId: string,           // 活动唯一标识
 *   activityName: string,         // 活动名称
 *   rawScore: number,             // 原始得分
 *   maxScore: number,             // 满分
 *   capabilityScores?: {...},     // 能力维度得分
 *   evaluationDetails?: {...},   // 评估详情
 *   activityDate?: string,        // 活动日期
 *   semester?: string,            // 学期
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const body = await request.json();
    
    // 验证必填字段
    if (!body.studentId || !body.activityType || !body.activityId || !body.activityName) {
      return NextResponse.json({
        success: false,
        error: '缺少必填字段：studentId, activityType, activityId, activityName',
      }, { status: 400 });
    }

    if (typeof body.rawScore !== 'number' || typeof body.maxScore !== 'number') {
      return NextResponse.json({
        success: false,
        error: 'rawScore 和 maxScore 必须为数字',
      }, { status: 400 });
    }

    // 构建记录数据
    const recordData: UnifiedGradeRecord = {
      studentId: body.studentId,
      studentName: body.studentName,
      courseId: body.courseId,
      courseName: body.courseName,
      activityType: body.activityType,
      activityId: body.activityId,
      activityName: body.activityName,
      rawScore: body.rawScore,
      maxScore: body.maxScore,
      capabilityScores: body.capabilityScores,
      evaluationDetails: body.evaluationDetails,
      activityDate: body.activityDate,
      semester: body.semester,
      tenantId: body.tenantId,
    };

    log.info('[GradeRecordAPI] 收到成绩记录请求', {
      studentId: body.studentId,
      activityType: body.activityType,
      rawScore: body.rawScore,
    });

    // 写入成绩
    const result = await gradeRecorder.record(recordData);

    if (result.success) {
      return NextResponse.json({
        success: true,
        scoreId: result.scoreId,
        processRecordId: result.processRecordId,
        message: '成绩记录成功',
      });
    } else {
      return NextResponse.json({
        success: false,
        error: result.error,
      }, { status: 500 });
    }
  } catch (error) {
    log.error('[GradeRecordAPI] 异常', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : '未知错误',
    }, { status: 500 });
  }
}

/**
 * POST /api/grades/record/batch
 * 
 * 批量成绩写入接口
 */
export async function PUT(request: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const body = await request.json();
    
    if (!Array.isArray(body.records)) {
      return NextResponse.json({
        success: false,
        error: 'records 必须为数组',
      }, { status: 400 });
    }

    log.info('[GradeRecordAPI] 收到批量成绩记录请求', {
      count: body.records.length,
    });

    // 批量写入
    const results = await gradeRecorder.batchRecord(body.records);

    const successCount = results.filter(r => r.success).length;
    const failCount = results.filter(r => !r.success).length;

    return NextResponse.json({
      success: true,
      total: results.length,
      successCount,
      failCount,
      results,
    });
  } catch (error) {
    log.error('[GradeRecordAPI] 批量记录异常', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : '未知错误',
    }, { status: 500 });
  }
}
