import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { searchUserKnowledge } from '@/lib/knowledge/user-knowledge-service';
import { getMajorDbPool } from '@/lib/major/services';
import { getQuickModelId } from '@/lib/server/model-config-service';

// 教学风格描述
const TEACHING_STYLE_DESC: Record<string, string> = {
  traditional: '传统教学模式，系统讲解知识点，循序渐进，每章包含概念定义、定理证明、例题讲解',
  project_based: '项目化教学，以实际项目为主线串联知识点，强调动手实践，每章围绕一个完整项目展开',
  inquiry_based: '探究式教学，以问题驱动学习，引导读者主动思考，每章从问题出发，逐步探索解决方案',
  flipped: '翻转课堂模式，基础知识前置，课堂内容聚焦讨论和深度理解，每章包含预习材料和思考题',
};

// 语言风格描述
const LANGUAGE_STYLE_DESC: Record<string, string> = {
  formal: '正式严谨的学术化表达，术语准确，逻辑严密',
  friendly: '亲切友好的交流式表达，像朋友一样娓娓道来，通俗易懂',
  humorous: '幽默风趣的表达，适当使用比喻、调侃，让学习更有趣',
  storytelling: '故事化的表达，用故事和案例串联知识点，增强代入感',
};

// AI 生成大纲接口
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      textbook_id,
      topic,
      target_audience,
      teaching_goals,
      chapter_count = 8,
      depth = 3,
      teaching_style = 'traditional',
      language_style = 'friendly',
      writing_requirements,
      // 知识库相关参数
      use_knowledge = false,
      user_id,
      book_ids,
      // 课程相关参数（新增）
      course_id,
      major_id,
    } = body;

    if (!textbook_id || !topic) {
      return NextResponse.json({ error: '缺少教材ID或主题' }, { status: 400 });
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    
    // 使用统一模型配置服务获取模型 ID
    const modelId = await getQuickModelId('llm');

    // 获取课程大纲（如果指定了课程）
    let syllabusContext = '';
    if (course_id && major_id) {
      console.log(`[GenerateOutline] 加载课程大纲，课程: ${course_id}`);

      try {
        const pool = getMajorDbPool();

        // 获取课程信息
        const courseResult = await pool.query(
          'SELECT * FROM courses WHERE id = $1',
          [course_id]
        );
        const course = courseResult.rows[0];

        if (course) {
          // 获取课程目标
          const objectivesResult = await pool.query(
            'SELECT * FROM course_objectives WHERE course_id = $1 AND tenant_id = $2 ORDER BY order_index',
            [course_id, major_id]
          );

          // 获取教学章节
          const chaptersResult = await pool.query(
            'SELECT * FROM teaching_chapters WHERE course_id = $1 AND tenant_id = $2 ORDER BY order_index',
            [course_id, major_id]
          );

          // 获取课程大纲基本信息
          const syllabusResult = await pool.query(
            'SELECT * FROM course_syllabus WHERE course_id = $1 AND tenant_id = $2',
            [course_id, major_id]
          );
          const syllabus = syllabusResult.rows[0];

          // 构建课程大纲上下文
          if (objectivesResult.rows.length > 0 || chaptersResult.rows.length > 0) {
            syllabusContext += `\n## 课程：${course.name} (${course.code})\n`;

            if (objectivesResult.rows.length > 0) {
              syllabusContext += `\n### 课程目标\n`;
              objectivesResult.rows.forEach((obj, i) => {
                syllabusContext += `${i + 1}. ${obj.content}\n`;
              });
            }

            if (chaptersResult.rows.length > 0) {
              syllabusContext += `\n### 教学章节\n`;
              chaptersResult.rows.forEach((chapter, i) => {
                syllabusContext += `${i + 1}. ${chapter.name} (${chapter.hour}学时)\n`;
              });
            }

            if (syllabus) {
              if (syllabus.teaching_methods) {
                syllabusContext += `\n### 教学方法\n${syllabus.teaching_methods}\n`;
              }
              if (syllabus.textbook) {
                syllabusContext += `\n### 课程教材\n${syllabus.textbook}\n`;
              }
              if (syllabus.references) {
                const refs = Array.isArray(syllabus.references)
                  ? syllabus.references
                  : JSON.parse(syllabus.references || '[]');
                if (refs.length > 0) {
                  syllabusContext += `\n### 参考资料\n`;
                  refs.forEach((ref: string, i: number) => {
                    syllabusContext += `${i + 1}. ${ref}\n`;
                  });
                }
              }
            }

            console.log(`[GenerateOutline] 课程大纲加载成功`);
          }
        }
      } catch (error) {
        console.error('[GenerateOutline] 加载课程大纲失败:', error);
        // 不阻断生成流程，继续执行
      }
    }

    // 知识库搜索（如果启用）
    let knowledgeContext = '';
    if (use_knowledge && user_id) {
      console.log(`[GenerateOutline] 启用知识库搜索，用户: ${user_id}`);

      const searchResult = await searchUserKnowledge({
        userId: user_id,
        query: `${topic} ${target_audience || ''} ${teaching_goals || ''}`,
        topK: 5,
        minScore: 0.3,
        customHeaders,
        bookIds: book_ids, // 可选：限定搜索特定书籍
      });

      if (searchResult.success && searchResult.context) {
        knowledgeContext = searchResult.context;
        console.log(`[GenerateOutline] 知识库搜索成功，找到相关内容`);
      }
    }

    // 构建写作要求字符串
    let requirementsStr = '';
    if (writing_requirements) {
      const reqs: string[] = [];
      if (writing_requirements.use_examples) reqs.push('每个概念都配具体实例');
      if (writing_requirements.use_stories) reqs.push('用故事引入和串联知识点');
      if (writing_requirements.use_analogies) reqs.push('用生活类比解释抽象概念');
      if (writing_requirements.avoid_jargon) reqs.push('避免术语堆砌，用通俗语言');
      if (writing_requirements.interactive_questions) reqs.push('在关键处设置思考题');
      if (writing_requirements.real_world_connections) reqs.push('展示知识在现实中的应用');
      if (reqs.length > 0) {
        requirementsStr = `\n写作要求：${reqs.join('，')}`;
      }
    }

    // 构建 prompt - 融入教学风格和语言风格
    let prompt = `请为以下教材生成目录大纲，以JSON格式输出。

教材主题：${topic}
适用对象：${target_audience || '大学本科生'}
教学目标：${teaching_goals || '系统学习该领域知识'}
章节数量：约${chapter_count}章
目录深度：${depth === 1 ? '只到章' : depth === 2 ? '章和节两级' : '章、节、知识点三级'}

教学风格：${TEACHING_STYLE_DESC[teaching_style] || TEACHING_STYLE_DESC.traditional}
语言风格：${LANGUAGE_STYLE_DESC[language_style] || LANGUAGE_STYLE_DESC.friendly}${requirementsStr}
`;

    // 如果有课程大纲，添加到 prompt 中
    if (syllabusContext) {
      prompt += `
## 参考课程大纲
${syllabusContext}

### 重要：课程大纲优先级规则

1. **章节结构参考**：
   - 课程大纲中的教学章节是本次课程的官方安排，教材章节应与之对应
   - 每个教学章节可以扩展为教材中的一章或多章
   - 章节标题应参考教学章节的命名，保持一致性

2. **课程目标对齐**：
   - 教材内容必须覆盖所有课程目标
   - 在章节设计时，明确标注每个章节支撑的课程目标

3. **内容深度扩展**：
   - 在保持章节结构的基础上，对每个教学主题进行深度扩展
   - 添加实例、案例、练习等内容，丰富教材内容

请基于上述课程大纲设计教材大纲，确保教材与课程设置紧密对齐。
`;
    }

    // 如果有知识库内容，添加到 prompt 中，并明确优先级
    if (knowledgeContext) {
      prompt += `
## 参考知识库内容
以下是您书架上相关书籍的内容，包含该领域的专业知识体系：

${knowledgeContext}

### 重要：知识库内容优先级规则

1. **章节数量冲突处理**：
   - 如果知识库中已有明确的章节划分，优先采用知识库的结构
   - 如果知识库结构少于用户指定的 ${chapter_count} 章，可以适当细分扩展
   - 如果知识库结构多于用户指定的章节数，请合理合并相关章节
   
2. **内容结构对齐**：
   - 知识库中的核心概念、知识点必须体现在大纲中
   - 章节标题应参考知识库中的命名，保持专业性和一致性
   - 知识点之间的逻辑关系应与知识库保持一致

3. **灵活调整原则**：
   - 在遵循知识库框架的基础上，可结合用户的教学目标进行优化
   - 添加实践案例、应用场景等内容时，确保与知识库内容相符

请基于上述知识库内容设计大纲，确保教材内容与专业知识体系一致。
`;
    }

    prompt += `
输出格式示例：
{
  "outline": [
    {
      "title": "第一章 函数与极限",
      "level": 1,
      "children": [
        {
          "title": "1.1 函数",
          "level": 2,
          "children": [
            {"title": "1.1.1 函数的概念", "level": 3},
            {"title": "1.1.2 函数的特性", "level": 3}
          ]
        }
      ]
    }
  ]
}

要求：
1. 标题要符合${language_style === 'humorous' || language_style === 'storytelling' ? '生动有趣的风格，可以使用吸引人的标题' : '专业准确的学术风格'}
2. ${teaching_style === 'project_based' ? '每章标题应体现项目主题' : '章节划分要符合知识体系'}
3. 编号连续，层级清晰
4. 只输出JSON，不要其他内容`;

    // 使用 Coze SDK (customHeaders 已在上面声明)
    const config = new Config();
    const client = new LLMClient(config, customHeaders);

    const messages = [{ role: 'user' as const, content: prompt }];
    
    // 使用 invoke 获取完整响应
    const response = await client.invoke(messages, {
      model: modelId,
      temperature: 0.7,
    });

    const content = response.content;
    console.log('AI Response:', content.substring(0, 500));
    
    // 提取 JSON - 多种方式尝试
    let outline;
    
    // 方式1: 尝试直接解析
    try {
      outline = JSON.parse(content);
    } catch (e) {
      // 方式2: 提取 JSON 块
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          outline = JSON.parse(jsonMatch[0]);
        } catch (e2) {
          // 方式3: 提取 ```json ``` 代码块
          const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
          if (codeBlockMatch) {
            outline = JSON.parse(codeBlockMatch[1].trim());
          }
        }
      }
    }

    if (!outline) {
      console.error('Failed to parse outline from response:', content);
      return NextResponse.json({ 
        error: 'AI返回格式解析失败，请重试',
        rawContent: content.substring(0, 1000)
      }, { status: 500 });
    }

    // 保存大纲到数据库
    const client_db = getSupabaseClient();
    
    // 【关键修复】生成新目录前，先删除该教材的所有旧章节（type='content'）
    // 保留封面和目录（type='cover'/'toc'）
    const { error: deleteError } = await client_db
      .from('chapters')
      .delete()
      .eq('textbook_id', textbook_id)
      .eq('type', 'content');
    
    if (deleteError) {
      console.error('清理旧章节失败:', deleteError);
      // 继续执行，不中断
    } else {
      console.log('已清理旧章节');
    }
    
    const createdChapters: { id: string; title: string; level: number; parent_id: string | null }[] = [];
    const titleSet = new Set<string>(); // 用于检测标题重复
    
    let orderIndex = 2; // 从2开始，因为0是封面，1是目录
    
    const saveOutline = async (items: any[], parentId: string | null = null, level: number = 1) => {
      for (const item of items) {
        const title = item.title.trim();
        
        // 【关键修复】检测标题重复
        if (titleSet.has(title)) {
          console.warn(`⚠️ 发现重复标题，跳过: ${title}`);
          continue;
        }
        titleSet.add(title);
        
        console.log('Inserting chapter:', title, 'level:', item.level || level, 'parent:', parentId);
        
        const { data: chapter, error } = await client_db
          .from('chapters')
          .insert({
            textbook_id,
            title: title,
            type: 'content',
            level: item.level || level,
            parent_id: parentId,
            order_index: orderIndex++,
          })
          .select('id, title, level, parent_id')
          .single();
        
        if (error) {
          console.error('Database insert error:', JSON.stringify(error));
          continue;
        }
        
        if (chapter) {
          createdChapters.push(chapter);
          
          if (item.children && item.children.length > 0) {
            await saveOutline(item.children, chapter.id, level + 1);
          }
        }
      }
    };

    const outlineData = outline.outline || outline;
    console.log('Outline data to save:', JSON.stringify(outlineData).substring(0, 500));
    await saveOutline(outlineData);

    // 【关键修复】生成后验证唯一性
    const { data: allChapters } = await client_db
      .from('chapters')
      .select('title')
      .eq('textbook_id', textbook_id)
      .eq('type', 'content');
    
    const titleCounts = new Map<string, number>();
    (allChapters || []).forEach(ch => {
      titleCounts.set(ch.title, (titleCounts.get(ch.title) || 0) + 1);
    });
    
    const duplicates = Array.from(titleCounts.entries()).filter(([_, count]) => count > 1);
    if (duplicates.length > 0) {
      console.error('⚠️ 生成后仍存在重复章节:', duplicates);
    }

    return NextResponse.json({ 
      success: true, 
      chapters: createdChapters,
      message: `已生成 ${createdChapters.length} 个章节`,
      unique: duplicates.length === 0
    });

  } catch (error) {
    console.error('生成大纲失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}
