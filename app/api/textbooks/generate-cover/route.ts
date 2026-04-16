import { NextRequest, NextResponse } from 'next/server';
import { generateImageFromRequest } from '@/lib/services/image-service';
import { getSupabaseClient } from '@/storage/database';
import { createLogger } from '@/lib/logger';

const log = createLogger('GenerateCover');

export const maxDuration = 120;

/**
 * POST /api/textbooks/generate-cover
 * 根据教材名称生成专业教材封面
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { textbook_id, title, author } = body;

    if (!textbook_id || !title) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    // 构建专业的教材封面生成提示词
    const prompt = buildCoverPrompt(title, author);

    log.info(`Generating cover for textbook: ${title}`);

    // 使用 Coze 内置图片生成（从请求中提取 headers）
    const result = await generateImageFromRequest(request, {
      prompt,
      aspectRatio: '4:3',
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    // 更新教材封面 URL
    const supabase = getSupabaseClient();
    await supabase
      .from('textbooks')
      .update({ cover_url: result.url })
      .eq('id', textbook_id);

    return NextResponse.json({
      success: true,
      cover_url: result.url,
      cover_key: result.key,
    });
  } catch (error) {
    log.error('生成封面失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '生成失败' },
      { status: 500 }
    );
  }
}

/**
 * 构建教材封面生成提示词
 * 
 * 核心原则：
 * 1. 统一的立体感和书籍质感
 * 2. 避免AI生成错误文字
 * 3. 专业出版级别的视觉质量
 */
function buildCoverPrompt(title: string, author?: string): string {
  // 根据教材名称推断学科类型和配色方案
  const subjectStyle = inferSubjectStyle(title);
  
  return `A photorealistic 3D rendered hardcover textbook cover, professional university press publication quality.

【ESSENTIAL 3D BOOK EFFECTS - MUST HAVE】:
- Realistic hardcover book with visible spine and slight perspective angle (15-20 degrees)
- Soft ambient lighting creating natural shadows and depth
- Premium matte paper texture with subtle grain
- Slight edge wear and realistic book corners
- Drop shadow underneath suggesting the book is lying on a surface
- The book should look like a REAL physical textbook you can touch and feel

【LAYOUT COMPOSITION】:
- UPPER 1/3: Book title "${title}" in elegant, bold Chinese typography (do NOT generate any other Chinese text)
- MIDDLE: ${subjectStyle.icon} - abstract artistic representation
- LOWER 1/4: Simple geometric placeholder for publisher info (use dots or lines, NO text)
- RIGHT BOTTOM CORNER: Simple barcode placeholder (vertical lines only)

【COLOR PALETTE】:
- Primary: ${subjectStyle.colors}
- Accent: subtle gradient highlights for premium feel
- Background: clean off-white or cream with subtle texture

【VISUAL STYLE】:
- ${subjectStyle.style}
- Modern minimalist design with refined elegance
- Professional publishing house quality (think Tsinghua University Press, Higher Education Press)
- Balanced composition with clear visual hierarchy
- Subtle emboss/deboss effect on title area

【DESIGN PRINCIPLES】:
- NO AI-generated gibberish text - only visual design elements
- Clean, uncluttered layout with breathing room
- Subject-appropriate visual metaphor that is elegant, not literal
- Timeless academic aesthetic that will not look dated
- MUST use Chinese modern style, no Western/foreign visual elements
- No foreign flags, no foreign landmarks, no foreign architecture
- No English text except the book title if needed

Generate a stunning, professional Chinese textbook cover that would proudly sit on a Chinese university bookstore shelf. The focus is on 3D realism, material quality, and sophisticated Chinese academic design - making it look like a photograph of an actual published Chinese book.`;
}

/**
 * 根据教材名称推断学科风格
 * 每个学科都有精心设计的视觉语言，确保高质量输出
 * 注意：只使用颜色名称，不要包含十六进制代码
 */
function inferSubjectStyle(title: string): {
  style: string;
  colors: string;
  icon: string;
} {
  const titleLower = title.toLowerCase();
  
  // 计算机科学
  if (/计算机|程序|算法|数据|软件|网络|人工智能|ai|机器学习|编程|代码/i.test(title)) {
    return {
      style: 'Futuristic tech aesthetic, holographic elements, clean digital lines, data flow visualization',
      colors: 'deep navy blue, electric cyan, silver accents, pure white highlights',
      icon: 'abstract circuit pathways forming elegant patterns, interconnected nodes with soft glow',
    };
  }
  
  // 数学
  if (/数学|微积分|线性代数|概率|统计|几何|代数/i.test(title)) {
    return {
      style: 'Pure mathematical elegance, golden ratio proportions, precise geometric harmony, minimalist sophistication',
      colors: 'classic navy blue, warm gold, ivory white, charcoal gray accents',
      icon: 'elegant geometric tessellation, golden spiral, interlocking mathematical shapes',
    };
  }
  
  // 物理/力学
  if (/物理|力学|量子|电学|光学|热学/i.test(title)) {
    return {
      style: 'Scientific precision with artistic flow, energy wave dynamics, elegant force diagrams, physics visual poetry',
      colors: 'deep space blue, aurora teal, silver white, subtle purple undertones',
      icon: 'graceful wave interference patterns, orbital trajectories, abstract force field lines',
    };
  }
  
  // 化学
  if (/化学|有机|无机|分子|化学/i.test(title)) {
    return {
      style: 'Molecular elegance, crystalline structures, organic flowing bonds, scientific beauty',
      colors: 'emerald green, sapphire blue, pearl white, subtle amber accents',
      icon: 'elegant hexagonal honeycomb lattice, interconnected molecular geometry with depth',
    };
  }
  
  // 生物医学
  if (/生物|医学|细胞|基因|解剖|药理/i.test(title)) {
    return {
      style: 'Organic life science aesthetic, natural flowing forms, biological elegance, healing serenity',
      colors: 'forest green, ocean teal, warm cream, rose gold accents',
      icon: 'elegant double helix spiral, organic cellular patterns, flowing life energy lines',
    };
  }
  
  // 经济管理
  if (/经济|管理|金融|会计|营销|商业|投资/i.test(title)) {
    return {
      style: 'Professional corporate elegance, refined business aesthetic, growth and prosperity symbolism',
      colors: 'classic navy blue, antique gold, pristine white, charcoal gray',
      icon: 'ascending growth curves, connected network nodes forming elegant constellation, bar chart silhouette',
    };
  }
  
  // 文学艺术设计
  if (/文学|艺术|设计|音乐|美术|语言|历史|哲学/i.test(title)) {
    return {
      style: 'Refined cultural sophistication, artistic brush work, elegant chaos to order, creative expression',
      colors: 'terracotta, sage green, antique cream, burgundy accent',
      icon: 'artistic brush strokes forming abstract shapes, elegant calligraphic lines, cultural motifs',
    };
  }
  
  // 工程技术
  if (/工程|机械|电子|建筑|材料|土木/i.test(title)) {
    return {
      style: 'Precision engineering aesthetic, industrial elegance, technical blueprint beauty, structural integrity',
      colors: 'engineering blue, safety orange, steel gray, white',
      icon: 'isometric engineering diagram, gear constellation, structural framework lines',
    };
  }
  
  // 默认通用风格 - 高质量学术风格
  return {
    style: 'Timeless academic elegance, balanced proportions, scholarly sophistication, intellectual depth',
    colors: 'oxford blue, antique gold, ivory white, slate gray',
    icon: 'abstract book tree, knowledge constellation, elegant geometric harmony',
  };
}
