/**
 * 沉浸式场景媒体生成服务
 * 
 * 复用现有实训系统的图片生成能力：
 * - TrainingImageGenerator: 角色立绘生成 + 背景图生成
 * 
 * 文档参考: IMMERSIVE_TRAINING_DESIGN.md
 */

import { createTrainingImageGenerator, type ImageGenerationResult } from '@/lib/training/training-image-service';
import { uploadImageBuffer } from '@/lib/services/image-service';
import { createLogger } from '@/lib/logger';
import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';

const log = createLogger('immersive-media-service');

/**
 * 白底抠像处理 - 移除 AI 生成的纯白背景
 * 
 * 检测策略（三级阈值）：
 * - 核心白色：R >= 245, G >= 245, B >= 245 → 完全透明（alpha = 0）
 * - 近白色边缘：R >= 230, G >= 230, B >= 230 → 半透明（alpha 按距离衰减）
 * - 非白色：保持原样（alpha = 255）
 * 
 * @param inputPath 输入图片路径（AI 生成的白底立绘）
 * @param outputPath 输出图片路径（透明 PNG）
 */
async function removeWhiteBackground(inputPath: string, outputPath: string): Promise<{
  success: boolean;
  error?: string;
  transparentRatio?: number;
}> {
  try {
    const imageBuffer = await fs.readFile(inputPath);
    const image = sharp(imageBuffer);
    const metadata = await image.metadata();
    
    if (!metadata.width || !metadata.height) {
      return { success: false, error: '无法读取图片尺寸' };
    }
    
    log.info('[白底抠像] 开始处理', { width: metadata.width, height: metadata.height });
    
    // 获取像素数据
    const { data, info } = await image
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    
    const { width, height, channels } = info;
    const outputData = Buffer.alloc(width * height * 4);
    
    let whiteCount = 0;
    const total = width * height;
    
    // ⭐ 阈值配置（与 training-image-service.ts 保持一致）
    const CORE_WHITE = 245;
    const EDGE_WHITE = 230;
    const MIN_BRIGHTNESS = 690;
    
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pixelIdx = (y * width + x) * channels;
        const r = data[pixelIdx];
        const g = data[pixelIdx + 1];
        const b = data[pixelIdx + 2];
        const brightness = r + g + b;
        
        if (r >= CORE_WHITE && g >= CORE_WHITE && b >= CORE_WHITE && brightness >= MIN_BRIGHTNESS) {
          // 核心白色 → 完全透明
          whiteCount++;
          outputData[pixelIdx] = r;
          outputData[pixelIdx + 1] = g;
          outputData[pixelIdx + 2] = b;
          outputData[pixelIdx + 3] = 0;
        } else if (r >= EDGE_WHITE && g >= EDGE_WHITE && b >= EDGE_WHITE && brightness >= MIN_BRIGHTNESS - 30) {
          // 近白色边缘 → alpha 衰减
          const distFromCore = Math.max(CORE_WHITE - r, CORE_WHITE - g, CORE_WHITE - b, 0);
          const alpha = Math.min(200, Math.round((distFromCore / (CORE_WHITE - EDGE_WHITE)) * 200));
          outputData[pixelIdx] = r;
          outputData[pixelIdx + 1] = g;
          outputData[pixelIdx + 2] = b;
          outputData[pixelIdx + 3] = alpha;
        } else {
          // 非白色 → 完全不透明
          outputData[pixelIdx] = r;
          outputData[pixelIdx + 1] = g;
          outputData[pixelIdx + 2] = b;
          outputData[pixelIdx + 3] = 255;
        }
      }
    }
    
    const transparentRatio = Math.round((whiteCount / total) * 100);
    
    log.info('[白底抠像] 完成', { 
      whitePercent: `${transparentRatio}%`,
      totalPixels: total,
    });
    
    // 编码为透明 PNG 并保存
    const pngBuffer = await sharp(outputData, {
      raw: { width, height, channels: 4 },
    })
      .png()
      .toBuffer();
    
    await fs.writeFile(outputPath, pngBuffer);
    
    return { success: true, transparentRatio };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : '未知错误',
    };
  }
}

// ==================== 类型定义 ====================

/**
 * 场景背景生成参数
 */
export interface SceneBackgroundParams {
  name: string;
  description: string;
  time?: string;
  location?: string;
  atmosphere?: 'tense' | 'relaxed' | 'neutral';
}

/**
 * 角色立绘生成参数
 */
export interface CharacterPortraitParams {
  characterId: string;
  characterName: string;
  role: string;
  appearance?: string;
  clothing?: string;
  age?: number;
  gender?: 'male' | 'female';
  customPrompt?: string;
}

/**
 * 场景媒体生成结果
 */
export interface SceneMediaResult {
  success: boolean;
  background?: {
    url: string;
    ossKey?: string;
  };
  portraits?: Record<string, {
    url: string;
    ossKey?: string;
    characterId: string;
  }>;
  error?: string;
}

/**
 * 抠像结果
 */
export interface PortraitMattingResult {
  success: boolean;
  url?: string;
  ossKey?: string;
  transparentRatio?: number;
  error?: string;
}

// ==================== 核心服务 ====================

/**
 * 沉浸式场景媒体服务
 * 
 * 复用 TrainingImageGenerator 生成：
 * 1. 场景背景图（16:9）
 * 2. 角色立绘（9:16，自动抠像）
 */
export class ImmersiveMediaService {
  private imageGenerator: ReturnType<typeof createTrainingImageGenerator>;
  
  constructor(customHeaders?: Record<string, string>) {
    this.imageGenerator = createTrainingImageGenerator(customHeaders);
  }

  /**
   * 生成场景背景图
   * 
   * 流程：
   * 1. 根据场景描述构建提示词
   * 2. 调用 OpenMAIC API 生成 16:9 图片
   * 3. 上传到 OSS
   */
  async generateBackground(params: SceneBackgroundParams): Promise<{
    url: string;
    ossKey?: string;
  }> {
    log.info('[生成背景图] 开始', { name: params.name });

    try {
      // 构建提示词
      const prompt = this.buildBackgroundPrompt(params);
      
      // 调用图片生成器
      const result = await this.imageGenerator.generateBackgroundImage(
        params.name,
        prompt
      );

      if (!result.url) {
        throw new Error('背景图生成失败');
      }

      log.info('[生成背景图] 完成', { url: result.url });

      return {
        url: result.url,
        ossKey: result.ossKey,
      };
    } catch (error) {
      log.error('[生成背景图] 失败', { 
        name: params.name, 
        error: error instanceof Error ? error.message : 'Unknown' 
      });
      
      // 返回默认背景图
      return {
        url: '/images/training/default-bg.jpg',
      };
    }
  }

  /**
   * 生成角色立绘
   * 
   * 流程（根据 IMMERSIVE_TRAINING_DESIGN.md）：
   * 1. AI 生成竖版白色背景图片（9:16）
   * 2. Python Pillow 抠像（白色 → 透明）
   * 3. 上传透明 PNG 到 OSS
   */
  async generateCharacterPortrait(params: CharacterPortraitParams): Promise<PortraitMattingResult> {
    log.info('[生成角色立绘] 开始', { 
      characterId: params.characterId,
      name: params.characterName 
    });

    const tmpDir = '/tmp/immersive-portraits';
    const tmpId = `portrait-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const inputPath = `${tmpDir}/${tmpId}.jpg`;
    const outputPath = `${tmpDir}/${tmpId}.png`;

    try {
      // 1. 生成角色立绘（白色背景 JPEG）
      const imageResult = await this.imageGenerator.generateCharacterPortrait({
        characterName: params.characterName,
        characterRole: params.role,
        age: params.age,
        appearance: params.appearance,
        clothing: params.clothing,
        gender: params.gender,
        customPrompt: params.customPrompt,
      });

      // 如果是远程 URL，需要下载到本地
      let localImagePath = inputPath;
      if (imageResult.url && imageResult.url.startsWith('http')) {
        await fs.mkdir(tmpDir, { recursive: true });
        const response = await fetch(imageResult.url);
        if (response.ok) {
          const buffer = Buffer.from(await response.arrayBuffer());
          await fs.writeFile(inputPath, buffer);
        } else {
          throw new Error(`下载图片失败: ${response.status}`);
        }
      } else if (imageResult.url?.startsWith('/')) {
        // 本地文件
        localImagePath = path.join(process.env.COZE_WORKSPACE_PATH || '/workspace/projects', imageResult.url);
      } else {
        throw new Error('无效的图片 URL');
      }

      // 2. 抠像处理（白色背景 → 透明）
      log.info('[生成角色立绘] 执行抠像', { inputPath: localImagePath });
      const mattingResult = await removeWhiteBackground(localImagePath, outputPath);
      
      if (!mattingResult.success) {
        throw new Error(mattingResult.error || '抠像失败');
      }

      log.info('[生成角色立绘] 抠像完成', { 
        transparentRatio: `${mattingResult.transparentRatio}%` 
      });

      // 3. 上传透明 PNG 到 OSS
      const pngBuffer = await fs.readFile(outputPath);
      const ossPath = `immersive/portraits/${params.characterId}.png`;
      
      const uploadResult = await uploadImageBuffer(
        pngBuffer,
        ossPath,
        'image/png'
      );

      if (!uploadResult.success || !uploadResult.url) {
        throw new Error(uploadResult.error || '上传失败');
      }

      log.info('[生成角色立绘] 上传成功', { 
        characterId: params.characterId, 
        url: uploadResult.url 
      });

      // 4. 清理临时文件
      await this.cleanupTempFiles([inputPath, outputPath]);

      return {
        success: true,
        url: uploadResult.url,
        ossKey: uploadResult.key,
        transparentRatio: mattingResult.transparentRatio,
      };
    } catch (error) {
      log.error('[生成角色立绘] 失败', { 
        characterId: params.characterId,
        error: error instanceof Error ? error.message : 'Unknown' 
      });
      
      // 清理临时文件
      await this.cleanupTempFiles([inputPath, outputPath]);
      
      // 返回默认立绘
      return {
        success: false,
        url: '/images/training/default-portrait.png',
        error: error instanceof Error ? error.message : 'Unknown',
      };
    }
  }

  /**
   * 批量生成场景媒体
   * 
   * 同时生成背景图和所有角色立绘
   */
  async generateSceneMedia(params: {
    background: SceneBackgroundParams;
    characters: CharacterPortraitParams[];
  }): Promise<SceneMediaResult> {
    log.info('[批量生成场景媒体] 开始', {
      backgroundName: params.background.name,
      charactersCount: params.characters.length,
    });

    try {
      // 并行生成背景图和角色立绘
      const [backgroundResult, ...portraitResults] = await Promise.all([
        this.generateBackground(params.background),
        ...params.characters.map(char => this.generateCharacterPortrait(char)),
      ]);

      // 组装角色立绘结果
      const portraits: Record<string, {
        url: string;
        ossKey?: string;
        characterId: string;
      }> = {};

      params.characters.forEach((char, index) => {
        const result = portraitResults[index];
        portraits[char.characterId] = {
          url: result.url || '',
          ossKey: result.ossKey,
          characterId: char.characterId,
        };
      });

      log.info('[批量生成场景媒体] 完成', {
        backgroundSuccess: !backgroundResult.url.includes('default'),
        portraitsSuccess: Object.values(portraits).filter(p => !p.url.includes('default')).length,
      });

      return {
        success: true,
        background: backgroundResult,
        portraits,
      };
    } catch (error) {
      log.error('[批量生成场景媒体] 失败', { 
        error: error instanceof Error ? error.message : 'Unknown' 
      });
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown',
      };
    }
  }

  /**
   * 构建背景图提示词
   */
  private buildBackgroundPrompt(params: SceneBackgroundParams): string {
    const parts: string[] = [];

    // 场景名称
    if (params.name) {
      parts.push(params.name);
    }

    // 描述
    if (params.description) {
      parts.push(params.description);
    }

    // 时间
    if (params.time) {
      parts.push(params.time);
    }

    // 地点
    if (params.location) {
      parts.push(params.location);
    }

    // 氛围
    if (params.atmosphere) {
      const atmosphereMap: Record<string, string> = {
        tense: '紧张氛围, professional setting',
        relaxed: '轻松氛围, casual environment',
        neutral: '中性氛围, balanced lighting',
      };
      parts.push(atmosphereMap[params.atmosphere] || '');
    }

    // 通用要求
    parts.push('wide angle view, high quality, 4K, professional environment, Chinese style');

    return parts.join(', ');
  }

  /**
   * 清理临时文件
   */
  private async cleanupTempFiles(paths: string[]): Promise<void> {
    for (const filePath of paths) {
      try {
        await fs.unlink(filePath);
      } catch {
        // 忽略删除错误
      }
    }
  }
}

/**
 * 创建沉浸式媒体服务实例
 */
export function createImmersiveMediaService(customHeaders?: Record<string, string>): ImmersiveMediaService {
  return new ImmersiveMediaService(customHeaders);
}
