import { NextRequest, NextResponse } from 'next/server';
import { generateUUID } from '@/lib/core';
import { executeSql } from '@/storage/database';

// 执行SQL查询（使用 Supabase client）
async function exec_sql(query: string, params: any[] = []): Promise<any[]> {
  const result = await executeSql(query, params);
  return result.rows;
}

interface StudentClassRelation {
  id: string;
  student_id: string;
  class_id: string;
  enrollment_year: number;
  enrollment_semester: number;
  status: string;
  student_number?: string;
  metadata: any;
  created_at: string;
  updated_at: string;
}

interface ClassInfo {
  id: string;
  name: string;
  code: string;
  type: string;
  level: number;
  parent_id: string;
}

interface StudentClassInfo extends StudentClassRelation {
  className: string;
  majorName?: string;
  collegeName?: string;
}

/**
 * GET /api/students/:studentId/class - 获取学生所属班级
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;

    // 查询学生班级关系
    const query = `
      SELECT 
        scr.id,
        scr.student_id,
        scr.class_id,
        scr.enrollment_year,
        scr.enrollment_semester,
        scr.status,
        scr.student_number,
        scr.metadata,
        scr.created_at,
        scr.updated_at,
        c.name as class_name,
        m.name as major_name,
        col.name as college_name
      FROM student_class_relations scr
      JOIN organizations c ON scr.class_id = c.id
      LEFT JOIN organizations m ON c.parent_id = m.id
      LEFT JOIN organizations col ON m.parent_id = col.id
      WHERE scr.student_id = $1
    `;

    const result = await exec_sql(query, [studentId]);

    if (result.length === 0) {
      return NextResponse.json({ error: '学生未分配班级' }, { status: 404 });
    }

    const data = result[0];

    return NextResponse.json({
      success: true,
      data: {
        id: data.id,
        studentId: data.student_id,
        classId: data.class_id,
        enrollmentYear: data.enrollment_year,
        enrollmentSemester: data.enrollment_semester,
        status: data.status,
        studentNumber: data.student_number,
        metadata: data.metadata,
        className: data.class_name,
        majorName: data.major_name,
        collegeName: data.college_name,
      },
    });
  } catch (error) {
    console.error('获取学生班级失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '获取学生班级失败' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/students/:studentId/class - 分配学生到班级
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;
    const body = await request.json();

    const { classId, enrollmentYear, enrollmentSemester = 1, studentNumber } = body;

    if (!classId || !enrollmentYear) {
      return NextResponse.json(
        { error: '缺少必要参数：classId 和 enrollmentYear' },
        { status: 400 }
      );
    }

    // 检查学生是否已分配班级
    const checkQuery = `
      SELECT id FROM student_class_relations 
      WHERE student_id = $1
    `;
    const checkResult = await exec_sql(checkQuery, [studentId]);

    if (checkResult.length > 0) {
      return NextResponse.json(
        { error: '学生已分配班级，请使用 PUT 方法修改' },
        { status: 400 }
      );
    }

    // 插入新记录
    const id = generateUUID();
    const insertParams = [id, studentId, classId, enrollmentYear, enrollmentSemester, studentNumber || null];
    
    const insertQuery = `
      INSERT INTO student_class_relations (
        id, student_id, class_id, enrollment_year,
        enrollment_semester, status, student_number,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, 'active', $6, NOW(), NOW())
      RETURNING *
    `;

    const insertResult = await exec_sql(insertQuery, insertParams);

    return NextResponse.json({
      success: true,
      message: '学生分配班级成功',
      data: insertResult[0],
    });
  } catch (error) {
    console.error('分配学生到班级失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '分配学生到班级失败' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/students/:studentId/class - 修改学生班级（转专业）
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;
    const body = await request.json();

    const { classId, enrollmentYear, enrollmentSemester, studentNumber, status } = body;

    if (!classId || !enrollmentYear) {
      return NextResponse.json(
        { error: '缺少必要参数：classId 和 enrollmentYear' },
        { status: 400 }
      );
    }

    // 检查是否存在旧记录
    const checkQuery = `
      SELECT id FROM student_class_relations 
      WHERE student_id = $1
    `;
    const checkResult = await exec_sql(checkQuery, [studentId]);

    if (checkResult.length === 0) {
      // 不存在，插入新记录
      const id = generateUUID();
      const insertQuery = `
        INSERT INTO student_class_relations (
          id, student_id, class_id, enrollment_year, 
          enrollment_semester, status, student_number,
          created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, 'active', $6, NOW(), NOW())
        RETURNING *
      `;

      const insertResult = await exec_sql(insertQuery, [
        id,
        studentId,
        classId,
        enrollmentYear,
        enrollmentSemester || 1,
        studentNumber || null,
      ]);

      return NextResponse.json({
        success: true,
        message: '学生分配班级成功',
        data: insertResult[0],
      });
    } else {
      // 存在，更新记录
      const updateQuery = `
        UPDATE student_class_relations
        SET 
          class_id = $1,
          enrollment_year = $2,
          enrollment_semester = COALESCE($3, enrollment_semester),
          status = COALESCE($4, status),
          student_number = COALESCE($5, student_number),
          updated_at = NOW()
        WHERE student_id = $6
        RETURNING *
      `;

      const updateResult = await exec_sql(updateQuery, [
        classId,
        enrollmentYear,
        enrollmentSemester || null,
        status || null,
        studentNumber || null,
        studentId,
      ]);

      return NextResponse.json({
        success: true,
        message: '学生班级修改成功',
        data: updateResult[0],
      });
    }
  } catch (error) {
    console.error('修改学生班级失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '修改学生班级失败' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/students/:studentId/class - 移除学生班级关系
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;

    const deleteQuery = `
      DELETE FROM student_class_relations 
      WHERE student_id = $1
      RETURNING *
    `;

    const deleteResult = await exec_sql(deleteQuery, [studentId]);

    if (deleteResult.length === 0) {
      return NextResponse.json({ error: '学生未分配班级' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: '学生班级关系已删除',
      data: deleteResult[0],
    });
  } catch (error) {
    console.error('删除学生班级关系失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '删除学生班级关系失败' },
      { status: 500 }
    );
  }
}
