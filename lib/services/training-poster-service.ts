/**
 * 中国电影海报风格封面生成服务
 *
 * 设计理念：
 * - 16:9 横板布局，适配现代流媒体平台
 * - 中国传统美学：朱红、墨黑、金色、黛蓝
 * - 大面积留白与书法字体
 * - 金色印章元素
 * - 水墨晕染效果
 */

import { generateAndUploadImage } from './image-service';

// 中国电影海报风格主题
export type PosterTheme =
  | 'zhonghua_red'    // 中华红（热血、力量）
  | 'ink_black'       // 墨色（深沉、禅意）
  | 'imperial_gold'   // 帝王金（尊贵、辉煌）
  | 'dawn_purple'     // 黛紫（神秘、浪漫）
  | 'bamboo_green'    // 竹绿（清新、自然）
  | 'jade_white';     // 玉白（纯净、雅致）

// 布局风格
export type PosterLayout =
  | 'minimal'         // 极简留白（禅意）
  | 'artistic'        // 艺术水墨（意境）
  | 'dramatic'        // 戏剧张力（冲突）
  | 'modern'          // 现代融合（创新）

// 封面生成配置
export interface PosterConfig {
  scenarioId: string;
  title: string;
  description?: string;
  tagline?: string;
  subtitle?: string;
  difficulty?: string;
  theme?: PosterTheme;
  layout?: PosterLayout;
  hasSeal?: boolean;
  hasWatermark?: boolean;
}

// 主题配色方案
const THEME_COLORS = {
  zhonghua_red: {
    primary: '#C8102E',      // 朱红
    secondary: '#8B0000',    // 深红
    accent: '#FFD700',       // 金色
    background: '#F5E6D3',   // 米白
    text: '#2C1810',         // 深棕
  },
  ink_black: {
    primary: '#1A1A1A',      // 墨黑
    secondary: '#4A4A4A',    // 灰黑
    accent: '#C0C0C0',       // 银色
    background: '#F8F8F8',   // 浅灰
    text: '#2C2C2C',         // 深灰
  },
  imperial_gold: {
    primary: '#D4AF37',      // 帝王金
    secondary: '#B8860B',    // 暗金
    accent: '#8B0000',       // 朱红
    background: '#FFFAF0',   // 象牙白
    text: '#4B3621',         // 深褐
  },
  dawn_purple: {
    primary: '#4B0082',      // 黛紫
    secondary: '#6A5ACD',    // 浅紫
    accent: '#FFD700',       // 金色
    background: '#F0E6FA',   // 淡紫
    text: '#2C1E3A',         // 深紫黑
  },
  bamboo_green: {
    primary: '#2E8B57',      // 竹绿
    secondary: '#3CB371',    // 浅绿
    accent: '#FFD700',       // 金色
    background: '#F0FFF0',   // 蜜色
    text: '#1A3C2A',         // 深绿
  },
  jade_white: {
    primary: '#F5F5F5',      // 玉白
    secondary: '#E8E8E8',    // 浅灰
    accent: '#C8102E',       // 朱红
    background: '#FFFAFA',   // 雪白
    text: '#2C2C2C',         // 深灰
  },
};

// 主题提示词模板
const THEME_PROMPTS = {
  zhonghua_red: `Chinese movie poster style, bold and powerful visual impact.
Main color: traditional Chinese vermillion red (#C8102E).
Design elements: large red background area with subtle traditional patterns,
calligraphy-style Chinese text, golden seal stamp with red wax texture,
dynamic brush strokes, dramatic lighting creating depth and contrast.
Layout: 16:9 horizontal format, modern reinterpretation of classic Chinese film posters.
Cinematic quality, high visual impact, minimal text with maximum visual expression.`,
  
  ink_black: `Chinese ink painting aesthetic, serene and profound.
Main color: deep ink black (#1A1A1A) with subtle grey gradients.
Design elements: minimalist composition with generous white space,
calligraphy typography, subtle ink wash effects, traditional seal stamp,
quiet and contemplative mood, Zen-like simplicity.
Layout: 16:9 horizontal format, modern minimalist Chinese aesthetics.
Elegant restraint, high contrast between black and white elements.`,
  
  imperial_gold: `Regal and magnificent, imperial Chinese court style.
Main color: luxurious imperial gold (#D4AF37) with deep gold gradients.
Design elements: ornate golden patterns, traditional Chinese architectural motifs,
rich textures, royal seal stamp with gold and vermilion,
grand and prestigious atmosphere, museum-quality composition.
Layout: 16:9 horizontal format, celebratory and majestic.
Exquisite detail, opulent visual presentation.`,
  
  dawn_purple: `Mysterious and romantic, Chinese traditional purple aesthetic.
Main color: deep dawn purple (#4B0082) with soft purple gradients.
Design elements: ethereal mist effects, soft watercolor washes,
traditional cloud patterns, moon and bamboo elements,
dreamy and poetic atmosphere, elegant composition.
Layout: 16:9 horizontal format, romantic and mystical.
Soft lighting, gentle color transitions.`,
  
  bamboo_green: `Fresh and natural, Chinese bamboo forest aesthetic.
Main color: vibrant bamboo green (#2E8B57) with natural gradients.
Design elements: bamboo forest silhouette, gentle morning mist,
traditional landscape painting style, nature-inspired textures,
fresh and revitalizing atmosphere, peaceful composition.
Layout: 16:9 horizontal format, harmony with nature.
Organic feel, natural color palette.`,
  
  jade_white: `Pure and refined, Chinese jade and porcelain aesthetic.
Main color: pristine jade white (#F5F5F5) with subtle grey undertones.
Design elements: porcelain textures, delicate traditional patterns,
minimal composition with white space, single red accent color,
pure and elegant atmosphere, sophisticated simplicity.
Layout: 16:9 horizontal format, refined and minimalist.
Clean lines, subtle textures.`,
};

// 布局提示词增强
const LAYOUT_ENHANCEMENTS = {
  minimal: `
Emphasis on negative space and simplicity.
Main title: large calligraphy typography, centered or upper third.
Subtitle: smaller, elegant typography below main title.
Visual: single powerful image or abstract composition.
Balance: asymmetrical composition with dynamic tension.
Reference: Wong Kar-wai film poster aesthetics.`,
  
  artistic: `
Artistic watercolor and ink painting style.
Main title: integrated with visual elements, organic placement.
Subtitle: flowing typography following visual curves.
Visual: layered with multiple elements, depth and texture.
Balance: rich and complex composition with clear focal point.
Reference: Zhang Yimou film poster aesthetics.`,
  
  dramatic: `
High contrast and dramatic visual impact.
Main title: bold and commanding, strong typography.
Subtitle: concise and impactful.
Visual: dynamic movement, strong diagonal composition.
Balance: tension and energy, theatrical presentation.
Reference: Chen Kaige film poster aesthetics.`,
  
  modern: `
Contemporary fusion of traditional and modern elements.
Main title: modern typography with traditional calligraphy elements.
Subtitle: clean and legible.
Visual: blend of traditional motifs with modern graphics.
Balance: balanced composition, innovative layout.
Reference: Ang Lee film poster aesthetics.`,
};

/**
 * 构建海报生成提示词
 */
function buildPosterPrompt(config: PosterConfig): string {
  const theme = config.theme || 'zhonghua_red';
  const layout = config.layout || 'dramatic';

  // 基础主题提示词
  let prompt = THEME_PROMPTS[theme];

  // 添加布局增强
  prompt += '\n\n' + LAYOUT_ENHANCEMENTS[layout];

  // 添加具体内容
  prompt += `
  
=== CONTENT ===
Main Title: "${config.title}"
${config.subtitle ? `Subtitle: "${config.subtitle}"` : ''}
${config.tagline ? `Tagline: "${config.tagline}"` : ''}
Description: ${config.description || 'Educational training scenario'}
${config.difficulty ? `Difficulty: ${config.difficulty}` : ''}

=== COMPOSITION ===
- 16:9 aspect ratio (1920x1080 recommended)
- Main title should be prominent and readable
- Text should be in Chinese calligraphy style (or elegant serif)
- Include visual elements that reflect the training theme
- ${config.hasSeal ? 'Add a traditional Chinese seal stamp (方印) in the corner' : ''}
- ${config.hasWatermark ? 'Add subtle watermark: "格物·OpenGrow" in the corner' : ''}

=== COLOR PALETTE ===
- Primary: ${THEME_COLORS[theme].primary}
- Secondary: ${THEME_COLORS[theme].secondary}
- Accent: ${THEME_COLORS[theme].accent}
- Background: ${THEME_COLORS[theme].background}
- Text: ${THEME_COLORS[theme].text}

=== STYLE ===
Chinese movie poster aesthetic, cinematic quality,
professional design, high-resolution, print-ready,
no photograph, digital art, sophisticated color grading,
subtle textures, elegant typography.`;

  return prompt;
}

/**
 * 生成中国电影海报风格封面
 */
export async function generateTrainingPoster(
  config: PosterConfig
): Promise<{
  success: boolean;
  posterUrl?: string;
  thumbnailUrl?: string;
  error?: string;
}> {
  try {
    // 构建提示词
    const prompt = buildPosterPrompt(config);

    // 生成图片
    const result = await generateAndUploadImage(
      {
        prompt,
        aspectRatio: '16:9',
      },
      'training-posters/'
    );

    if (!result.success) {
      return {
        success: false,
        error: result.error || '图片生成失败',
      };
    }

    // 生成缩略图（可选，可以复用同一URL）
    const thumbnailUrl = result.url; // 可以调整尺寸

    return {
      success: true,
      posterUrl: result.url,
      thumbnailUrl,
    };
  } catch (error) {
    console.error('生成训练封面失败:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '未知错误',
    };
  }
}

/**
 * 批量生成封面（用于封面预览选择）
 */
export async function generatePosterVariants(
  config: Omit<PosterConfig, 'theme' | 'layout'>
): Promise<{
  success: boolean;
  variants?: Array<{
    theme: PosterTheme;
    layout: PosterLayout;
    posterUrl: string;
  }>;
  error?: string;
}> {
  const themes: PosterTheme[] = ['zhonghua_red', 'ink_black', 'imperial_gold', 'dawn_purple', 'bamboo_green', 'jade_white'];
  const layouts: PosterLayout[] = ['minimal', 'dramatic', 'artistic'];

  const variants: Array<{
    theme: PosterTheme;
    layout: PosterLayout;
    posterUrl: string;
  }> = [];

  // 生成 6 个不同主题的封面（每个主题一个布局）
  for (const theme of themes) {
    const result = await generateTrainingPoster({
      ...config,
      theme,
      layout: 'dramatic', // 默认使用戏剧性布局
    });

    if (result.success && result.posterUrl) {
      variants.push({
        theme,
        layout: 'dramatic',
        posterUrl: result.posterUrl,
      });
    }
  }

  return {
    success: variants.length > 0,
    variants,
    error: variants.length === 0 ? '生成失败' : undefined,
  };
}

/**
 * 获取主题颜色配置
 */
export function getThemeColors(theme: PosterTheme) {
  return THEME_COLORS[theme];
}

/**
 * 验证海报配置
 */
export function validatePosterConfig(config: PosterConfig): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!config.title || config.title.trim().length === 0) {
    errors.push('标题不能为空');
  }

  if (config.title && config.title.length > 50) {
    errors.push('标题不能超过50个字符');
  }

  if (config.subtitle && config.subtitle.length > 100) {
    errors.push('副标题不能超过100个字符');
  }

  if (config.tagline && config.tagline.length > 100) {
    errors.push('宣传语不能超过100个字符');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
