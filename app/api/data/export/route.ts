import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';

const log = createLogger('DataExportAPI');

// 导出数据
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const type = searchParams.get('type') || 'all';
    const tenantId = searchParams.get('tenantId');
    const userId = searchParams.get('userId');

    const client = getSupabaseClient();

    const result: any = {
      version: '1.0',
      exportTime: new Date().toISOString(),
      data: {},
    };

    // 导出租户数据
    if (tenantId || type === 'all' || type === 'tenants') {
      const { data: tenants } = await client.from('tenants').select('*');
      if (tenantId) {
        result.data.tenants = tenants?.filter((t: any) => t.id === tenantId);
      } else {
        result.data.tenants = tenants;
      }
    }

    // 导出组织架构
    if (tenantId || type === 'all' || type === 'organizations') {
      let query = client.from('organizations').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      const { data: organizations } = await query;
      result.data.organizations = organizations;
    }

    // 导出用户账号
    if (type === 'all' || type === 'users') {
      let query = client.from('user_accounts').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      if (userId) query = query.eq('id', userId);
      const { data: userAccounts } = await query;
      result.data.userAccounts = userAccounts;
    }

    // 导出用户角色
    if (type === 'all' || type === 'users') {
      let query = client.from('user_roles').select('*');
      const { data: userRoles } = await query;
      result.data.userRoles = userRoles;
    }

    // 导出旧版用户表
    if (type === 'all' || type === 'users') {
      let query = client.from('users').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      if (userId) query = query.eq('id', userId);
      const { data: users } = await query;
      result.data.users = users;
    }

    // 导出教材
    if (tenantId || type === 'all' || type === 'textbooks') {
      let query = client.from('textbooks').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      const { data: textbooks } = await query;
      result.data.textbooks = textbooks;
    }

    // 导出章节
    if (tenantId || type === 'all' || type === 'chapters') {
      let query = client.from('chapters').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      const { data: chapters } = await query;
      result.data.chapters = chapters;
    }

    // 导出作业
    if (tenantId || type === 'all' || type === 'assignments') {
      let query = client.from('assignments').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      const { data: assignments } = await query;
      result.data.assignments = assignments;
    }

    // 导出提交
    if (type === 'all' || type === 'submissions') {
      const { data: submissions } = await client.from('submissions').select('*');
      result.data.submissions = submissions;
    }

    // 导出班级
    if (tenantId || type === 'all' || type === 'classes') {
      let query = client.from('teaching_classes').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      const { data: classes } = await query;
      result.data.teachingClasses = classes;
    }

    // 导出开放麦会话
    if (tenantId || type === 'all' || type === 'open-mic') {
      let query = client.from('open_mic_sessions').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      const { data: sessions } = await query;
      result.data.openMicSessions = sessions;
    }

    // 导出开放麦参与者
    if (type === 'all' || type === 'open-mic') {
      const { data: participants } = await client.from('open_mic_participants').select('*');
      result.data.openMicParticipants = participants;
    }

    // 导出开放麦对话
    if (type === 'all' || type === 'open-mic') {
      const { data: dialogues } = await client.from('open_mic_dialogues').select('*');
      result.data.openMicDialogues = dialogues;
    }

    // 导出开放麦纪要
    if (type === 'all' || type === 'open-mic') {
      const { data: summaries } = await client.from('open_mic_summaries').select('*');
      result.data.openMicSummaries = summaries;
    }

    // 导出开放麦报告
    if (type === 'all' || type === 'open-mic') {
      const { data: reports } = await client.from('open_mic_reports').select('*');
      result.data.openMicReports = reports;
    }

    // 导出用户书架
    if (type === 'all' || type === 'bookshelf') {
      const { data: bookshelf } = await client.from('user_bookshelf').select('*');
      result.data.userBookshelf = bookshelf;
    }

    // 导出资源
    if (tenantId || type === 'all' || type === 'resources') {
      let query = client.from('resources').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      const { data: resources } = await query;
      result.data.resources = resources;
    }

    log.info('Data export completed', { type, tenantId, userId });

    return NextResponse.json({
      success: true,
      result,
    });
  } catch (error) {
    log.error('Data export failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : '导出失败',
      },
      { status: 500 }
    );
  }
}

// 导入数据
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { data, config } = body;
    const mode = config?.mode || 'merge'; // merge | replace | skip

    const client = getSupabaseClient();

    // 按照依赖顺序导入
    const importOrder = [
      'tenants',
      'organizations',
      'userAccounts',
      'roles',
      'userRoles',
      'users',
      'textbooks',
      'chapters',
      'assignments',
      'submissions',
      'teachingClasses',
      'classTeachers',
      'classStudents',
      'openMicSessions',
      'openMicParticipants',
      'openMicDialogues',
      'openMicSummaries',
      'openMicReports',
      'userBookshelf',
      'resources',
    ];

    const results: any = {};

    for (const tableName of importOrder) {
      const tableData = data[tableName];
      if (!tableData || tableData.length === 0) continue;

      try {
        if (mode === 'replace') {
          // 删除现有数据
          await client.from(tableName).delete().neq('id', '00000000-0000-0000-0000-000000000000');
        }

        let imported = 0;
        let skipped = 0;

        for (const record of tableData) {
          if (mode === 'skip') {
            // 检查是否已存在
            const { data: existing } = await client.from(tableName).select('id').eq('id', record.id).limit(1);
            if (existing && existing.length > 0) {
              skipped++;
              continue;
            }
          }

          const { error } = await client.from(tableName).upsert(record, { onConflict: 'id' });
          if (error) {
            log.warn(`Failed to insert record into ${tableName}:`, error);
          } else {
            imported++;
          }
        }

        results[tableName] = {
          total: tableData.length,
          imported,
          skipped,
        };
      } catch (error) {
        log.error(`Failed to import ${tableName}:`, error);
        results[tableName] = {
          total: tableData.length,
          error: error instanceof Error ? error.message : '导入失败',
        };
      }
    }

    log.info('Data import completed', { mode, results });

    return NextResponse.json({
      success: true,
      message: '数据导入成功',
      results,
    });
  } catch (error) {
    log.error('Data import failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : '导入失败',
      },
      { status: 500 }
    );
  }
}
