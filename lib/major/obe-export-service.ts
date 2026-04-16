/**
 * OBE 配置导出服务
 * 
 * 将专业建设信息导出为 Markdown 文档，用于导入知识库
 */

import { getSupabaseClient } from '@/storage/database';
import { STANDARD_GRADUATE_REQUIREMENTS, STANDARD_INDICATORS } from './constants';

export interface OBEExportOptions {
  majorId: string;
  includeSections?: {
    goals?: boolean;        // 培养目标
    requirements?: boolean; // 毕业要求
    courses?: boolean;      // 课程体系
    supports?: boolean;     // 支撑关系
    syllabus?: boolean;     // 教学大纲
  };
}

export interface OBEExportResult {
  success: boolean;
  content?: string;
  title?: string;
  error?: string;
}

/**
 * 导出专业 OBE 配置为 Markdown 文档
 */
export async function exportOBEToMarkdown(
  options: OBEExportOptions
): Promise<OBEExportResult> {
  const { majorId, includeSections = {} } = options;
  
  // 默认包含所有部分
  const sections = {
    goals: includeSections.goals !== false,
    requirements: includeSections.requirements !== false,
    courses: includeSections.courses !== false,
    supports: includeSections.supports !== false,
    syllabus: includeSections.syllabus !== false,
  };

  try {
    const client = getSupabaseClient();
    console.log('[OBE Export] 开始导出专业:', majorId);
    
    // 获取专业信息
    const { data: majorData, error: majorError } = await client
      .from('majors')
      .select('id, name, code, level, description')
      .eq('id', majorId)
      .single();
    
    if (majorError || !majorData) {
      console.error('[OBE Export] 专业查询失败:', majorError);
      return { success: false, error: '专业不存在' };
    }
    
    const major = majorData;
    let markdown = '';
    
    // 标题
    markdown += `# 专业建设信息：${major.name}\n\n`;
    markdown += `> 专业代码：${major.code || '未设置'}  \n`;
    markdown += `> 专业层次：${major.level || '未设置'}  \n\n`;
    
    if (major.description) {
      markdown += `**专业简介**：${major.description}\n\n`;
    }
    
    markdown += `---\n\n`;
    
    // 一、培养目标
    if (sections.goals) {
      const { data: goalsData } = await client
        .from('training_goals')
        .select('id, content, order_index')
        .eq('major_id', majorId)
        .eq('is_active', true)
        .order('order_index');
      
      if (goalsData && goalsData.length > 0) {
        markdown += `## 一、培养目标\n\n`;
        goalsData.forEach((goal: any, index: number) => {
          markdown += `${index + 1}. ${goal.content}\n`;
        });
        markdown += `\n---\n\n`;
      }
    }
    
    // 二、毕业要求及指标点（使用固定常量）
    if (sections.requirements) {
      markdown += `## 二、毕业要求\n\n`;
      
      for (const gr of STANDARD_GRADUATE_REQUIREMENTS) {
        markdown += `### 毕业要求 ${gr.code}：${gr.name}\n`;
        if (gr.description) {
          markdown += `${gr.description}\n\n`;
        }
        
        // 使用常量获取指标点
        const indicators = STANDARD_INDICATORS.filter(ind => ind.grId === gr.id);
        
        if (indicators.length > 0) {
          markdown += `**指标点：**\n\n`;
          indicators.forEach(ind => {
            markdown += `- **指标点 ${ind.code}**：${ind.name}`;
            if (ind.description) {
              markdown += ` - ${ind.description}`;
            }
            markdown += `\n`;
          });
        }
        markdown += `\n`;
      }
      markdown += `---\n\n`;
    }
    
    // 三、课程体系
    if (sections.courses) {
      const { data: coursesData } = await client
        .from('courses')
        .select('id, code, name, credits, total_hours, type, nature')
        .eq('major_id', majorId)
        .order('type')
        .order('code');
      
      if (coursesData && coursesData.length > 0) {
        markdown += `## 三、课程体系\n\n`;
        markdown += `| 课程编号 | 课程名称 | 学分 | 学时 | 课程类型 | 课程性质 |\n`;
        markdown += `|---------|---------|------|------|---------|----------|\n`;
        
        coursesData.forEach((course: any) => {
          markdown += `| ${course.code || '-'} | ${course.name} | ${course.credits || 0} | ${course.total_hours || 0} | ${course.type || '-'} | ${course.nature || '-'} |\n`;
        });
        markdown += `\n---\n\n`;
      }
    }
    
    // 四、课程目标及支撑关系
    if (sections.supports) {
      // 获取所有课程
      const { data: coursesData } = await client
        .from('courses')
        .select('id, code, name, credits')
        .eq('major_id', majorId)
        .order('name');
      
      if (coursesData && coursesData.length > 0) {
        markdown += `## 四、课程目标及支撑关系\n\n`;
        
        for (const course of coursesData) {
          // 获取课程目标
          const { data: objectivesData } = await client
            .from('course_objectives')
            .select('id, content, order_index, weight')
            .eq('course_id', course.id)
            .order('order_index');
          
          if (objectivesData && objectivesData.length > 0) {
            markdown += `### ${course.name}${course.code ? ` (${course.code})` : ''}\n\n`;
            markdown += `**学分**：${course.credits || 0}\n\n`;
            markdown += `**课程目标：**\n\n`;
            
            objectivesData.forEach((obj: any, index: number) => {
              markdown += `${index + 1}. ${obj.content}`;
              if (obj.weight) {
                markdown += ` （权重：${(obj.weight * 100).toFixed(0)}%）`;
              }
              markdown += `\n`;
            });
            
            // 获取支撑关系
            const objectiveIds = objectivesData.map(o => o.id);
            const { data: supportsData } = await client
              .from('course_indicator_supports')
              .select(`
                level,
                weight,
                indicator_id,
                objective_id
              `)
              .in('objective_id', objectiveIds);
            
            if (supportsData && supportsData.length > 0) {
              // 获取指标点信息
              const indicatorIds = [...new Set(supportsData.map((s: any) => s.indicator_id))];
              const { data: indicatorsData } = await client
                .from('indicators')
                .select('id, code, name, gr_id')
                .in('id', indicatorIds);
              
              const indicatorMap = new Map((indicatorsData || []).map((ind: any) => [ind.id, ind]));
              
              // 获取毕业要求信息
              const grIds = [...new Set((indicatorsData || []).map((i: any) => i.gr_id))];
              const { data: grsData } = await client
                .from('graduate_requirements')
                .select('id, code, name')
                .in('id', grIds);
              
              const grMap = new Map((grsData || []).map((gr: any) => [gr.id, gr]));
              
              markdown += `\n**支撑指标点：**\n\n`;
              supportsData.forEach((support: any) => {
                const ind = indicatorMap.get(support.indicator_id);
                if (ind) {
                  const gr = grMap.get(ind.gr_id);
                  const levelMap: Record<string, string> = {
                    'H': '高',
                    'M': '中',
                    'L': '低'
                  };
                  markdown += `- 指标点 ${ind.code}（${ind.name}）：支撑程度 ${levelMap[support.level] || support.level || '中'}`;
                  if (support.weight) {
                    markdown += `，权重 ${(support.weight * 100).toFixed(0)}%`;
                  }
                  markdown += `\n`;
                }
              });
            }
            
            markdown += `\n`;
          }
        }
        markdown += `---\n\n`;
      }
    }
    
    // 五、教学大纲（如果有）
    if (sections.syllabus) {
      const { data: syllabusData } = await client
        .from('syllabus')
        .select(`
          course_introduction,
          teaching_objectives,
          assessment_methods,
          textbooks,
          bibliography,
          course_id,
          courses(id, code, name)
        `)
        .eq('courses.major_id', majorId);
      
      if (syllabusData && syllabusData.length > 0) {
        markdown += `## 五、教学大纲摘要\n\n`;
        
        for (const syllabus of syllabusData) {
          const course = syllabus.courses as any;
          if (course) {
            markdown += `### ${course.name}\n\n`;
            
            if (syllabus.course_introduction) {
              markdown += `**课程简介**：${syllabus.course_introduction}\n\n`;
            }
            
            if (syllabus.teaching_objectives) {
              markdown += `**教学目标**：${syllabus.teaching_objectives}\n\n`;
            }
            
            if (syllabus.textbooks) {
              markdown += `**教材**：${syllabus.textbooks}\n\n`;
            }
          }
        }
        markdown += `---\n\n`;
      }
    }
    
    console.log('[OBE Export] Markdown 生成成功，长度:', markdown.length);
    
    return {
      success: true,
      content: markdown,
      title: `${major.name} - OBE专业配置`,
    };
    
  } catch (error) {
    console.error('[OBE Export] 导出异常:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '导出失败',
    };
  }
}
