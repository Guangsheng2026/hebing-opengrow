/**
 * 实训图片生成服务
 * 
 * 使用 AI 生成（通过 OpenMAIC /api/generate/image API）：
 * - 场景背景图
 * - 角色立绘（自动移除白底背景，输出透明 PNG）
 * - 道具图片
 * - 封面图
 * 
 * 设计原则：复用 OpenMAIC API，避免重复造轮子
 */

import { generateImage as generateImageViaAPI } from './openmaic-service';
import { uploadImageBuffer } from '@/lib/services/image-service';
import { createLogger } from '@/lib/logger';
import fs from 'fs/promises';
import sharp from 'sharp';

const log = createLogger('training-image-service');

/**
 * 白底抠像处理 - RGB 色彩空间白色检测
 * 
 * AI 生成纯白背景立绘后，通过 RGB 阈值检测移除白色像素，输出透明 PNG。
 * 
 * 检测策略（三级阈值）：
 * - 核心白色：R >= 245, G >= 245, B >= 245 → 完全透明（alpha = 0）
 * - 近白色边缘：R >= 230, G >= 230, B >= 230 → 半透明（alpha 按距离衰减）
 * - 非白色：保持原样（alpha = 255）
 * 
 * 优势（相比绿幕 RGB(0,255,0)）：
 * - 白色不会与深色/彩色服装冲突
 * - 绿幕会误删绿色衣服、配饰
 * - AI 生成纯白背景的准确度更高
 * 
 * @param inputBuffer 输入图片 Buffer（AI 生成的白底立绘）
 * @returns 抠像后的透明 PNG Buffer
 */
async function removeWhiteBackground(inputBuffer: Buffer): Promise<Buffer> {
  // 转换为 RGBA 格式
  const image = sharp(inputBuffer);
  const metadata = await image.metadata();
  
  if (!metadata.width || !metadata.height) {
    throw new Error('无法读取图片尺寸');
  }
  
  log.info('[白底抠像] 开始处理', { width: metadata.width, height: metadata.height });
  
  // 获取像素数据
  const { data, info } = await image
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  
  const { width, height, channels } = info;
  
  // 创建输出缓冲区
  const outputData = Buffer.alloc(width * height * 4);
  
  let whiteCount = 0;
  let edgeCount = 0;
  
  // ⭐ 阈值配置
  const CORE_WHITE = 245;      // 核心白色阈值（完全透明）
  const EDGE_WHITE = 230;       // 边缘白色阈值（半透明渐变）
  const MIN_BRIGHTNESS = 690;   // R+G+B 最小亮度（排除灰色）
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x);
      const pixelIdx = idx * channels;
      
      const r = data[pixelIdx];
      const g = data[pixelIdx + 1];
      const b = data[pixelIdx + 2];
      const a = channels > 3 ? data[pixelIdx + 3] : 255;
      
      const brightness = r + g + b;
      
      // ⭐ 三级检测策略
      if (r >= CORE_WHITE && g >= CORE_WHITE && b >= CORE_WHITE && brightness >= MIN_BRIGHTNESS) {
        // 1. 核心白色 → 完全透明
        whiteCount++;
        outputData[pixelIdx] = r;
        outputData[pixelIdx + 1] = g;
        outputData[pixelIdx + 2] = b;
        outputData[pixelIdx + 3] = 0;
      } else if (r >= EDGE_WHITE && g >= EDGE_WHITE && b >= EDGE_WHITE && brightness >= MIN_BRIGHTNESS - 30) {
        // 2. 近白色边缘 → 按 RGB 距离衰减 alpha
        // 距离核心白色越远 → alpha 越高（越不透明）
        edgeCount++;
        const distFromCore = Math.max(
          CORE_WHITE - r,
          CORE_WHITE - g,
          CORE_WHITE - b,
          0
        );
        // distFromCore 范围: 0 ~ (CORE_WHITE - EDGE_WHITE) = 0 ~ 15
        // alpha 范围: 0 ~ 200（不完全透明，保留一点边缘过渡）
        const alpha = Math.min(200, Math.round((distFromCore / (CORE_WHITE - EDGE_WHITE)) * 200));
        outputData[pixelIdx] = r;
        outputData[pixelIdx + 1] = g;
        outputData[pixelIdx + 2] = b;
        outputData[pixelIdx + 3] = alpha;
      } else {
        // 3. 非白色 → 完全不透明
        outputData[pixelIdx] = r;
        outputData[pixelIdx + 1] = g;
        outputData[pixelIdx + 2] = b;
        outputData[pixelIdx + 3] = 255;
      }
    }
  }
  
  log.info('[白底抠像] 检测完成', { 
    whiteCount, 
    edgeCount,
    total: width * height,
    whitePercent: `${((whiteCount / (width * height)) * 100).toFixed(1)}%`,
    edgePercent: `${((edgeCount / (width * height)) * 100).toFixed(1)}%`,
  });
  
  // 使用 sharp 重新编码为透明 PNG
  return sharp(outputData, {
    raw: {
      width,
      height,
      channels: 4,
    },
  })
    .png()
    .toBuffer();
}

/**
 * 处理立绘图片（白底抠像 + 上传）
 */
async function processPortraitImage(
  imageBuffer: Buffer,
  outputPath: string
): Promise<{ success: boolean; buffer?: Buffer; error?: string }> {
  try {
    log.info('[processPortraitImage] 开始处理');
    
    // 执行白底抠像（移除 RGB 255,255,255 白色背景）
    const transparentBuffer = await removeWhiteBackground(imageBuffer);
    
    log.info('[processPortraitImage] 抠像完成', { size: transparentBuffer.length });
    
    // 保存到本地
    await fs.writeFile(outputPath, transparentBuffer);
    
    log.info('[processPortraitImage] 保存成功', { path: outputPath });
    
    return {
      success: true,
      buffer: transparentBuffer,
    };
  } catch (error) {
    log.error('[processPortraitImage] 抠像失败', { 
      error: error instanceof Error ? error.message : 'Unknown' 
    });
    
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown',
    };
  }
}

// ============ 图片生成接口 ============

export interface ImageGenerationResult {
  url?: string;
  ossKey?: string;
  error?: string;
}

export interface CharacterPortraitParams {
  characterName: string;
  characterRole: string;
  age?: number;
  gender?: 'male' | 'female';
  clothing?: string;
  appearance?: string;
  customPrompt?: string;
}

export interface BackgroundImageParams {
  sceneTitle: string;
  sceneDescription: string;
  customPrompt?: string;
}

export interface CharacterForCover {
  name: string;
  roleName?: string;
  personality?: string;
  appearance?: string;
}

export interface CoverGenerationParams {
  scenarioTitle: string;
  scenarioDescription: string;
  characters: string[] | CharacterForCover[];
  style?: string;
  customPrompt?: string;
  scenarioType?: string;
  userRole?: string;
  difficulty?: string;
  learningObjectives?: string[];
  duration?: number;
}

/**
 * 清理立绘提示词中的场景/环境关键词
 */
function cleanPortraitPrompt(prompt: string): string {
  const removePatterns = [
    /background.*/gi,
    /scene.*/gi,
    /environment.*/gi,
    /setting.*/gi,
    /location.*/gi,
    /outdoor.*/gi,
    /indoor.*/gi,
  ];
  
  let cleaned = prompt;
  for (const pattern of removePatterns) {
    cleaned = cleaned.replace(pattern, '');
  }
  
  return cleaned;
}

/**
 * 检查是否明确指定了非中国场景
 */
function hasExplicitNonChinaLocation(prompt: string): boolean {
  const nonChinaPatterns = [
    /american/gi,
    /european/gi,
    /japanese/gi,
    /korean/gi,
    /thailand/gi,
    /usa/gi,
    /new york/gi,
    /paris/gi,
    /london/gi,
    /tokyo/gi,
  ];
  
  return nonChinaPatterns.some(pattern => pattern.test(prompt));
}

/**
 * 为角色立绘提示词添加中国人物特征和硬编码要求
 */
function enhancePortraitPrompt(params: CharacterPortraitParams): string {
  // 直接从 params 构建，不走 buildPortraitPrompt → clean → overwrite 的坑
  
  // ⭐ 性别必须明确
  const genderWord = params.gender === 'female' ? 'female' : 'male';
  
  // 构建基础提示词
  const baseParts: string[] = [];
  if (params.age) {
    baseParts.push(`${params.age}-year-old`);
  }
  baseParts.push(`Chinese ${genderWord}`);
  
  // 服装
  if (params.clothing) {
    baseParts.push(`wearing ${params.clothing}`);
  } else {
    const defaultClothing: Record<string, string> = {
      evaluator: 'professional dark blue suit, light blue shirt',
      collaborator: 'smart casual, light gray polo shirt',
      stakeholder: 'formal dark navy suit, light beige shirt',
      expert: 'professional attire, light blue shirt',
      mentor: 'business casual, beige shirt',
      opponent: 'sharp dark charcoal suit',
    };
    baseParts.push(`wearing ${defaultClothing[params.characterRole] || 'professional attire in dark colors'}`);
  }
  
  // 外貌特征
  if (params.appearance) {
    baseParts.push(params.appearance);
  }
  
  // 自定义提示词
  if (params.customPrompt) {
    // 清理场景相关词汇
    let cleaned = params.customPrompt.replace(/background|scene|environment|setting|location|outdoor|indoor/gi, '');
    // ⭐ 移除中文字符（防止 AI 在图片上生成中文文字）
    // 很多图片生成模型会根据 prompt 中的中文描述在图片上添加文字
    cleaned = cleaned.replace(/[\u4e00-\u9fa5]/g, '');
    // 移除可能触发文字生成的关键词
    cleaned = cleaned.replace(/portrait|肖像|标签|label|text|名字|name/gi, '');
    if (cleaned.trim()) {
      baseParts.push(cleaned.trim());
    }
  }
  
  // ⭐ 纯白色背景，用于抠像
  // 白色背景比绿色更优：不会与深色/彩色服装冲突
  // AI 生成纯白背景后，代码通过 RGB 阈值检测移除白色像素
  baseParts.push('9:16 vertical format, half-body portrait from below waist to top of head, complete hair visible');
  baseParts.push('EXACT background: RGB(255, 255, 255), pure white #FFFFFF, solid color, no gradients, no shadows');
  baseParts.push('eye-level shot, front-facing, directly facing camera, head positioned at top one-third of frame');
  baseParts.push('photorealistic, detailed face, sharp focus, studio lighting');
  baseParts.push('professional pose, torso and above visible, complete hairstyle');
  baseParts.push('IMPORTANT: Background must be PURE WHITE RGB(255,255,255), solid color #FFFFFF');
  baseParts.push('Character must NOT wear white or very light gray clothing, use dark or colorful clothes');
  // ⭐ 禁止生成文字（防止 AI 在图片上添加标签/说明文字/外国文字）
  baseParts.push('NO TEXT, NO LABELS, NO WRITING, NO CAPTIONS, NO CHINESE CHARACTERS, NO ENGLISH TEXT, NO NUMBERS, NO SIGNS, clean portrait only');
  
  return baseParts.join(', ');
}

/**
 * 创建实训图片生成器
 */
export function createTrainingImageGenerator(customHeaders?: Record<string, string>) {
  return new TrainingImageGenerator(customHeaders || {});
}

class TrainingImageGenerator {
  private customHeaders: Record<string, string>;

  constructor(customHeaders: Record<string, string>) {
    this.customHeaders = customHeaders;
  }

  /**
   * 生成角色立绘
   */
  async generateCharacterPortrait(params: CharacterPortraitParams): Promise<ImageGenerationResult> {
    log.info('[生成角色立绘] 开始', { 
      name: params.characterName, 
      role: params.characterRole,
      age: params.age,
      gender: params.gender 
    });
    
    const tmpDir = '/tmp/portrait-processing';
    const tmpId = `portrait-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const inputPath = `${tmpDir}/${tmpId}-raw.png`;
    const outputPath = `${tmpDir}/${tmpId}-transparent.png`;
    
    try {
      // 1. 构建完整的立绘提示词
      const fullPrompt = buildPortraitPrompt(params);
      
      // 2. 强制添加中国人物特征（除非明确指定了其他国家）
      const enhancedPrompt = enhancePortraitPrompt(params);
      
      log.info('[生成角色立绘] 使用提示词', { prompt: enhancedPrompt.slice(0, 150) });
      
      // 3. 调用 OpenMAIC API 生成图片（9:16 竖版半身立绘）
      const result = await generateImageViaAPI(
        {
          prompt: enhancedPrompt,
          aspectRatio: '9:16',
        },
        this.customHeaders
      );
      
      if (!result.success || (!result.url && !result.base64)) {
        throw new Error(result.error || '生成图片失败');
      }
      
      let imageUrl = result.url;
      
      // 4. 获取图片数据
      let imageBuffer: Buffer;
      if (result.base64) {
        imageBuffer = Buffer.from(result.base64, 'base64');
      } else if (result.url) {
        const response = await fetch(result.url);
        if (!response.ok) {
          throw new Error(`下载图片失败: ${response.status}`);
        }
        imageBuffer = Buffer.from(await response.arrayBuffer());
      } else {
        throw new Error('未获取到图片数据');
      }
      
      log.info('[生成角色立绘] 图片生成成功', { size: imageBuffer.length });
      
      // 5. 保存原图到临时文件
      await fs.mkdir(tmpDir, { recursive: true });
      await fs.writeFile(inputPath, imageBuffer);
      
      // 6. 执行白底抠像（RGB 255,255,255 → 透明）
      const portraitResult = await processPortraitImage(imageBuffer, outputPath);
      
      if (!portraitResult.success) {
        log.warn('[生成角色立绘] 抠像失败，使用原图', { 
          characterName: params.characterName,
          error: portraitResult.error,
        });
      } else {
        log.info('[生成角色立绘] 白底抠像成功');
      }
      
      // 7. 使用抠像后的图片（如果有）
      const finalBuffer = portraitResult.buffer || imageBuffer;
      
      // 8. 上传透明 PNG 到 OSS
      const uploadResult = await uploadImageBuffer(
        finalBuffer,
        `training/portraits/${tmpId}.png`,
        'image/png'
      );
      
      if (!uploadResult.success || !uploadResult.url) {
        throw new Error(uploadResult.error || '上传 PNG 失败');
      }
      
      log.info('[生成角色立绘] PNG 上传成功', { characterName: params.characterName, url: uploadResult.url });
      
      // 9. 清理临时文件
      await fs.unlink(inputPath).catch(() => {});
      await fs.unlink(outputPath).catch(() => {});
      
      return {
        url: uploadResult.url,
        ossKey: uploadResult.key,
      };
      
    } catch (error) {
      // 清理临时文件
      await fs.unlink(inputPath).catch(() => {});
      await fs.unlink(outputPath).catch(() => {});
      
      log.error('[生成角色立绘] 失败', { 
        characterName: params.characterName, 
        error: error instanceof Error ? error.message : 'Unknown' 
      });
      
      return {
        url: '/images/training/default-portrait.png',
      };
    }
  }

  /**
   * 生成场景背景图
   */
  async generateBackgroundImage(params: BackgroundImageParams): Promise<ImageGenerationResult> {
    log.info('[生成背景图] 开始', { title: params.sceneTitle });
    
    const tmpDir = '/tmp/background-processing';
    const tmpId = `bg-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    
    try {
      // 构建提示词
      const prompt = buildBackgroundPrompt(params);
      
      log.info('[生成背景图] 使用提示词', { prompt: prompt.slice(0, 200) });
      
      // 生成 16:9 横版背景
      const result = await generateImageViaAPI(
        {
          prompt,
          aspectRatio: '16:9',
        },
        this.customHeaders
      );
      
      if (!result.success || (!result.url && !result.base64)) {
        throw new Error(result.error || '生成图片失败');
      }
      
      // 获取图片数据
      let imageBuffer: Buffer;
      if (result.base64) {
        imageBuffer = Buffer.from(result.base64, 'base64');
      } else if (result.url) {
        const response = await fetch(result.url);
        if (!response.ok) {
          throw new Error(`下载图片失败: ${response.status}`);
        }
        imageBuffer = Buffer.from(await response.arrayBuffer());
      } else {
        throw new Error('未获取到图片数据');
      }
      
      log.info('[生成背景图] 图片生成成功', { size: imageBuffer.length });
      
      // 上传到 OSS
      const uploadResult = await uploadImageBuffer(
        imageBuffer,
        `training/backgrounds/${tmpId}.png`,
        'image/png'
      );
      
      if (!uploadResult.success || !uploadResult.url) {
        throw new Error(uploadResult.error || '上传图片失败');
      }
      
      log.info('[生成背景图] 上传成功', { url: uploadResult.url });
      
      return {
        url: uploadResult.url,
        ossKey: uploadResult.key,
      };
      
    } catch (error) {
      log.error('[生成背景图] 失败', { 
        title: params.sceneTitle,
        error: error instanceof Error ? error.message : 'Unknown' 
      });
      
      return {
        url: '/images/training/default-background.png',
      };
    }
  }

  /**
   * 生成封面图
   */
  async generateCoverImage(params: CoverGenerationParams): Promise<ImageGenerationResult> {
    log.info('[生成封面图] 开始', { title: params.scenarioTitle });
    
    const tmpDir = '/tmp/cover-processing';
    const tmpId = `cover-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    
    try {
      // 构建提示词
      const prompt = buildCoverPrompt(params);
      
      log.info('[生成封面图] 使用提示词', { prompt: prompt.slice(0, 200) });
      
      // 生成 16:9 横版封面
      const result = await generateImageViaAPI(
        {
          prompt,
          aspectRatio: '16:9',
        },
        this.customHeaders
      );
      
      if (!result.success || (!result.url && !result.base64)) {
        throw new Error(result.error || '生成图片失败');
      }
      
      // 获取图片数据
      let imageBuffer: Buffer;
      if (result.base64) {
        imageBuffer = Buffer.from(result.base64, 'base64');
      } else if (result.url) {
        const response = await fetch(result.url);
        if (!response.ok) {
          throw new Error(`下载图片失败: ${response.status}`);
        }
        imageBuffer = Buffer.from(await response.arrayBuffer());
      } else {
        throw new Error('未获取到图片数据');
      }
      
      log.info('[生成封面图] 图片生成成功', { size: imageBuffer.length });
      
      // 上传到 OSS
      const uploadResult = await uploadImageBuffer(
        imageBuffer,
        `training/covers/${tmpId}.png`,
        'image/png'
      );
      
      if (!uploadResult.success || !uploadResult.url) {
        throw new Error(uploadResult.error || '上传图片失败');
      }
      
      log.info('[生成封面图] 上传成功', { url: uploadResult.url });
      
      return {
        url: uploadResult.url,
        ossKey: uploadResult.key,
      };
      
    } catch (error) {
      log.error('[生成封面图] 失败', { 
        title: params.scenarioTitle,
        error: error instanceof Error ? error.message : 'Unknown' 
      });
      
      return {
        url: '/images/training/default-cover.png',
      };
    }
  }
}

/**
 * 构建角色立绘提示词
 * 
 * ⭐ 纯白色背景（RGB 255,255,255）用于抠像
 * 白色背景优势：不会与深色/彩色服装冲突，比绿幕更安全
 * 使用 RGB 阈值检测：R >= 240, G >= 240, B >= 240
 * 
 * @param params 角色立绘参数
 */
function buildPortraitPrompt(params: CharacterPortraitParams): string {
  const parts: string[] = [];
  
  // ⭐ 性别必须明确包含（即使没有 age）
  if (params.gender) {
    const genderWord = params.gender === 'female' ? 'female' : 'male';
    if (params.age) {
      parts.push(`${params.age}-year-old`);
    }
    parts.push(`Chinese ${genderWord}`);
  } else if (params.age) {
    // 兼容旧逻辑
    parts.push(`${params.age}-year-old Chinese person`);
  }
  
  // 服装（避免绿色/白色）
  if (params.clothing) {
    parts.push(`wearing ${params.clothing}`);
  } else {
    const defaultClothing: Record<string, string> = {
      evaluator: 'professional dark blue suit, light blue shirt',
      collaborator: 'smart casual, light gray polo shirt',
      stakeholder: 'formal dark navy suit, light beige shirt',
      expert: 'professional attire, light blue shirt',
      mentor: 'business casual, beige shirt',
      opponent: 'sharp dark charcoal suit',
    };
    parts.push(`wearing ${defaultClothing[params.characterRole] || 'professional attire in dark colors'}`);
  }
  
  // 外貌特征
  if (params.appearance) {
    parts.push(params.appearance);
  }
  
  // ⭐ 纯白色背景，用于抠像
  // 白色检测：R > 240, G > 240, B > 240
  // 明确指定 RGB 值帮助 AI 生成纯色背景
  parts.push('9:16 vertical format, half-body portrait from below waist to top of head, complete hair visible');
  parts.push('EXACT background: RGB(255, 255, 255), pure white, solid color, no gradients, no shadows');
  parts.push('eye-level shot, front-facing, directly facing camera, head positioned at top one-third of frame');
  parts.push('photorealistic, detailed face, sharp focus, professional studio lighting');
  parts.push('torso and above visible, complete hairstyle, professional pose');
  parts.push('IMPORTANT: Background must be PURE WHITE RGB(255,255,255), solid color #FFFFFF');
  parts.push('Character must NOT wear white or very light gray clothing, use dark or colorful clothes');
  
  // 如果有自定义提示词
  if (params.customPrompt) {
    parts.push(params.customPrompt);
  }
  
  return parts.join(', ');
}

/**
 * 构建场景背景提示词
 */
function buildBackgroundPrompt(params: BackgroundImageParams): string {
  const parts: string[] = [];
  
  parts.push('indoor scene, interior design');
  parts.push(params.sceneDescription);
  
  // 避免人物
  parts.push('no people, no characters, no human figures');
  
  // ⭐ 强制中国现代场景元素
  parts.push('Chinese modern setting, Chinese city environment');
  parts.push('no Western architecture, no foreign landmarks, no foreign text');
  parts.push('no English text on walls, signs, or documents');
  
  // 如果有自定义提示词
  if (params.customPrompt) {
    parts.push(params.customPrompt);
  }
  
  return parts.join(', ');
}

/**
 * 构建封面图提示词
 */
function buildCoverPrompt(params: CoverGenerationParams): string {
  const parts: string[] = [];
  
  // 标题
  parts.push(`scenario: ${params.scenarioTitle}`);
  
  // 描述
  parts.push(params.scenarioDescription);
  
  // 角色
  if (params.characters.length > 0) {
    parts.push(`characters: ${params.characters.join(', ')}`);
  }
  
  // 风格
  parts.push('movie poster style, cinematic composition');
  parts.push('film poster, dramatic lighting');
  parts.push('16:9 wide banner format');
  parts.push('Chinese cinema aesthetic');
  
  // ⭐ 强制中国元素
  parts.push('Chinese modern setting, Asian faces only, Chinese people');
  parts.push('no Western people, no foreign locations, no foreign landmarks');
  parts.push('no English text on walls, signs, or documents');
  parts.push('no foreign flags, no foreign architecture');
  
  // 如果有自定义提示词
  if (params.customPrompt) {
    parts.push(params.customPrompt);
  }
  
  return parts.join(', ');
}

// ============ 独立导出函数（保持向后兼容）============

/**
 * 生成角色立绘（独立函数）
 */
export async function generateCharacterPortraitImage(
  params: CharacterPortraitParams,
  customHeaders?: Record<string, string>
): Promise<ImageGenerationResult> {
  const generator = createTrainingImageGenerator(customHeaders);
  return generator.generateCharacterPortrait(params);
}

/**
 * 生成场景背景图（独立函数）
 */
export async function generateBackgroundImageFunc(
  params: BackgroundImageParams,
  customHeaders?: Record<string, string>
): Promise<ImageGenerationResult> {
  const generator = createTrainingImageGenerator(customHeaders);
  return generator.generateBackgroundImage(params);
}

/**
 * 生成封面图（独立函数）
 */
export async function generateCoverImage(
  params: CoverGenerationParams,
  customHeaders?: Record<string, string>
): Promise<ImageGenerationResult> {
  const generator = createTrainingImageGenerator(customHeaders);
  return generator.generateCoverImage(params);
}
