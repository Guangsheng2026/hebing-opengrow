/**
 * 排课自动校验 API
 * POST /api/majors/[id]/schedule/validate - 校验排课方案
 * POST /api/majors/[id]/schedule/optimize - 优化排课方案
 */

import { NextRequest, NextResponse } from 'next/server';
import { courseService, validationService } from '@/lib/major/services';
import type { Course, CoursePrerequisite, ValidationResult } from '@/lib/major/types';
import { getMajorDbPool } from '@/lib/major/services';
import { STANDARD_INDICATORS } from '@/lib/major/constants';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/majors/[id]/schedule/validate
 * 校验排课方案
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: majorId } = await params;
    const body = await request.json();
    const { tenantId, courses: inputCourses, rules } = body;

    if (!tenantId) {
      return NextResponse.json({ error: '缺少租户ID' }, { status: 400 });
    }

    // 获取课程列表（如果未提供则从数据库获取）
    let courses: Course[] = inputCourses;
    if (!courses || courses.length === 0) {
      courses = await courseService.listByMajor(majorId);
    }

    // 获取先修关系
    const pool = getMajorDbPool();
    const prereqsResult = await pool.query(
      `SELECT * FROM course_prerequisites WHERE tenant_id = $1`,
      [tenantId]
    );
    const prerequisites: CoursePrerequisite[] = prereqsResult.rows;

    // 执行多项校验
    const validationResults: ValidationResult[] = [];

    // 1. 学分分布校验
    const creditValidation = validationService.validateCreditDistribution(courses);
    validationResults.push(creditValidation);

    // 2. 先修关系校验
    const prereqValidation = validationService.validatePrerequisites(courses, prerequisites);
    validationResults.push(prereqValidation);

    // 3. 学期学分分布校验
    const semesterValidation = validationService.validateSemesterCredits(courses);
    validationResults.push(semesterValidation);

    // 4. 自定义规则校验
    if (rules) {
      const customValidation = validateCustomRules(courses, rules);
      validationResults.push(customValidation);
    }

    // 5. OBE 合规性校验
    const obeValidation = await validateOBECompliance(majorId, tenantId, courses);
    validationResults.push(obeValidation);

    // 合并所有校验结果
    const allErrors = validationResults.flatMap(r => r.errors);
    const allWarnings = validationResults.flatMap(r => r.warnings);

    // 生成校验报告
    const report = {
      isValid: allErrors.length === 0,
      totalErrors: allErrors.length,
      totalWarnings: allWarnings.length,
      errors: allErrors,
      warnings: allWarnings,
      details: {
        creditValidation: validationResults[0],
        prereqValidation: validationResults[1],
        semesterValidation: validationResults[2],
        customValidation: validationResults[3] || null,
        obeValidation: validationResults[validationResults.length - 1],
      },
      statistics: {
        totalCourses: courses.length,
        totalCredit: courses.reduce((sum, c) => sum + c.credit, 0),
        totalHour: courses.reduce((sum, c) => sum + c.hour, 0),
        creditByType: getCreditByType(courses),
        creditBySemester: getCreditBySemester(courses),
      },
      suggestions: generateSuggestions(allErrors, allWarnings),
    };

    return NextResponse.json({
      success: true,
      data: report,
    });
  } catch (error) {
    console.error('校验排课方案失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '校验失败' },
      { status: 500 }
    );
  }
}

/**
 * 自定义规则校验
 */
function validateCustomRules(
  courses: Course[],
  rules: {
    minCreditPerSemester?: number;
    maxCreditPerSemester?: number;
    practiceInLastYear?: boolean;
  }
): ValidationResult {
  const errors: Array<{ code: string; message: string; target?: string }> = [];
  const warnings: Array<{ code: string; message: string; suggestion?: string }> = [];

  // 统计每学期学分
  const creditBySemester: Record<number, number> = {};
  for (const course of courses) {
    if (!creditBySemester[course.semester]) {
      creditBySemester[course.semester] = 0;
    }
    creditBySemester[course.semester] += course.credit;
  }

  // 检查每学期学分范围
  if (rules.minCreditPerSemester || rules.maxCreditPerSemester) {
    for (const [sem, credit] of Object.entries(creditBySemester)) {
      const semester = parseInt(sem);
      if (rules.minCreditPerSemester && credit < rules.minCreditPerSemester) {
        warnings.push({
          code: 'SEMESTER_CREDIT_LOW',
          message: `第 ${semester} 学期学分 ${credit} 低于最低要求 ${rules.minCreditPerSemester}`,
        });
      }
      if (rules.maxCreditPerSemester && credit > rules.maxCreditPerSemester) {
        warnings.push({
          code: 'SEMESTER_CREDIT_HIGH',
          message: `第 ${semester} 学期学分 ${credit} 超过最高限制 ${rules.maxCreditPerSemester}`,
        });
      }
    }
  }

  // 检查实践课程是否集中在最后一年
  if (rules.practiceInLastYear) {
    const practiceCourses = courses.filter(c => c.type === '实践教学');
    const earlyPractices = practiceCourses.filter(c => c.semester <= 6);
    if (earlyPractices.length > 0) {
      warnings.push({
        code: 'PRACTICE_EARLY',
        message: `有 ${earlyPractices.length} 门实践课程安排在前三年，建议集中在最后一年`,
      });
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * OBE 合规性校验
 */
async function validateOBECompliance(
  majorId: string,
  tenantId: string,
  courses: Course[]
): Promise<ValidationResult> {
  const pool = getMajorDbPool();
  const errors: Array<{ code: string; message: string; target?: string }> = [];
  const warnings: Array<{ code: string; message: string; suggestion?: string }> = [];

  // 1. 检查指标点是否被课程支撑（使用固定常量）
  // 查询已有支撑的指标点
  const supportedResult = await pool.query(
    `SELECT DISTINCT cis.indicator_id
     FROM course_indicator_supports cis
     WHERE cis.tenant_id = $1`,
    [tenantId]
  );
  
  const supportedIds = new Set(supportedResult.rows.map(r => r.indicator_id));
  
  // 从常量中找出未支撑的指标点
  for (const indicator of STANDARD_INDICATORS) {
    if (!supportedIds.has(indicator.id)) {
      warnings.push({
        code: 'INDICATOR_NOT_SUPPORTED',
        message: `指标点 ${indicator.code}（${indicator.name}）未被任何课程支撑`,
        suggestion: '请添加课程对该指标点的支撑关系',
      });
    }
  }

  // 2. 检查课程目标是否关联指标点
  const coursesWithoutObjectives = courses.filter(async (course) => {
    const objResult = await pool.query(
      `SELECT COUNT(*) as count FROM course_objectives WHERE course_id = $1`,
      [course.id]
    );
    return parseInt(objResult.rows[0].count) === 0;
  });

  for (const course of coursesWithoutObjectives) {
    warnings.push({
      code: 'COURSE_NO_OBJECTIVES',
      message: `课程「${course.name}」未设置课程目标`,
      suggestion: '请为课程设置课程目标并关联指标点',
    });
  }

  // 3. 检查考核方式总和是否为 100%
  const assessmentsResult = await pool.query(
    `SELECT course_id, SUM(ratio) as total_ratio
     FROM assessment_methods
     WHERE tenant_id = $1
     GROUP BY course_id
     HAVING SUM(ratio) != 100`,
    [tenantId]
  );

  for (const row of assessmentsResult.rows) {
    warnings.push({
      code: 'ASSESSMENT_RATIO_ERROR',
      message: `课程考核方式占比总和为 ${row.total_ratio}%，应为 100%`,
      suggestion: `请检查课程 ${row.course_id} 的考核方式设置`,
    });
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * 统计各类型学分
 */
function getCreditByType(courses: Course[]): Record<string, number> {
  const creditByType: Record<string, number> = {};
  for (const course of courses) {
    if (!creditByType[course.type]) {
      creditByType[course.type] = 0;
    }
    creditByType[course.type] += course.credit;
  }
  return creditByType;
}

/**
 * 统计各学期学分
 */
function getCreditBySemester(courses: Course[]): Record<number, number> {
  const creditBySemester: Record<number, number> = {};
  for (const course of courses) {
    if (!creditBySemester[course.semester]) {
      creditBySemester[course.semester] = 0;
    }
    creditBySemester[course.semester] += course.credit;
  }
  return creditBySemester;
}

/**
 * 生成改进建议
 */
function generateSuggestions(
  errors: Array<{ code: string; message: string }>,
  warnings: Array<{ code: string; message: string; suggestion?: string }>
): string[] {
  const suggestions: string[] = [];

  // 根据错误类型生成建议
  const errorCodes = new Set(errors.map(e => e.code));

  if (errorCodes.has('PREREQUISITE_ORDER_ERROR')) {
    suggestions.push('建议调整课程学期安排，确保先修课程在前置课程之前开设');
  }
  if (errorCodes.has('PREREQUISITE_CYCLE')) {
    suggestions.push('存在先修课循环依赖，请重新梳理课程间的逻辑关系');
  }
  if (errorCodes.has('PRACTICE_CREDIT_INSUFFICIENT')) {
    suggestions.push('实践教学学分不足，建议增加实践课程或实训环节');
  }

  // 根据警告生成建议
  for (const warning of warnings) {
    if (warning.suggestion && !suggestions.includes(warning.suggestion)) {
      suggestions.push(warning.suggestion);
    }
  }

  // 默认建议
  if (suggestions.length === 0 && warnings.length > 0) {
    suggestions.push('建议仔细检查警告项，优化课程设置');
  }

  return suggestions;
}
