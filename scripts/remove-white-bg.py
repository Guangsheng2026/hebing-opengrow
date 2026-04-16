#!/usr/bin/env python3
"""
角色立绘背景透明化处理脚本

将 JPEG 图片的白色背景转换为透明 PNG
支持阈值调节，避免将接近白色的内容也变透明
新增：边缘柔化处理，让抠像效果更自然
"""

import sys
import os
from PIL import Image, ImageFilter


def remove_white_background(input_path: str, output_path: str, threshold: int = 220, feather_edges: bool = True) -> dict:
    """
    将白色背景转换为透明，并可选边缘柔化
    
    Args:
        input_path: 输入图片路径 (JPEG)
        output_path: 输出图片路径 (PNG)
        threshold: 白色阈值 (0-255)，默认 220（比之前的 240 更宽容）
        feather_edges: 是否对边缘进行柔化处理
    
    Returns:
        dict: 处理结果
    """
    try:
        # 打开图片
        img = Image.open(input_path)
        
        # 转换为 RGBA 模式
        if img.mode != 'RGBA':
            img = img.convert('RGBA')
        
        # 获取像素数据
        pixels = img.load()
        width, height = img.size
        
        transparent_count = 0
        semi_transparent_count = 0
        
        # 遍历所有像素，移除白色背景
        for y in range(height):
            for x in range(width):
                r, g, b, a = pixels[x, y]
                
                # ⭐ 改进的白色检测逻辑：
                # 1. 计算平均亮度和颜色方差
                avg = (r + g + b) / 3
                color_variance = max(abs(r - avg), abs(g - avg), abs(b - avg))
                
                # 条件1: 平均亮度高于阈值 (整体是浅色)
                # 条件2: 颜色方差小于 15 (颜色接近灰白色，不是彩色)
                # ⭐ 这样可以避免把浅肤色也变透明
                if avg >= threshold and color_variance < 15:
                    # 检查是否需要半透明过渡
                    if avg >= threshold + 10:
                        # 非常接近白色 → 完全透明
                        pixels[x, y] = (r, g, b, 0)
                        transparent_count += 1
                    else:
                        # 接近白色但有一定灰度 → 半透明过渡
                        # 根据亮度计算透明度，让边缘更自然
                        alpha = int((avg - threshold) / 10 * 255)
                        pixels[x, y] = (r, g, b, min(alpha, 255))
                        semi_transparent_count += 1
        
        # ⭐ 边缘柔化处理
        if feather_edges:
            # 创建 alpha 通道遮罩
            alpha = img.split()[3]
            
            # 对 alpha 通道应用高斯模糊，实现边缘柔化
            # 模糊半径 2 像素，让边缘过渡更自然
            alpha_blurred = alpha.filter(ImageFilter.GaussianBlur(radius=2))
            
            # 将模糊后的 alpha 通道合并回图片
            img.putalpha(alpha_blurred)
        
        # 确保输出目录存在
        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        
        # 保存为 PNG
        img.save(output_path, 'PNG')
        
        # 返回处理结果
        return {
            'success': True,
            'input_path': input_path,
            'output_path': output_path,
            'width': width,
            'height': height,
            'transparent_pixels': transparent_count,
            'semi_transparent_pixels': semi_transparent_count,
            'total_pixels': width * height,
            'transparent_ratio': round(transparent_count / (width * height) * 100, 2),
            'feather_edges': feather_edges
        }
        
    except Exception as e:
        return {
            'success': False,
            'error': str(e),
            'input_path': input_path
        }


def main():
    """命令行入口"""
    if len(sys.argv) < 3:
        print("Usage: python remove-white-bg.py <input_path> <output_path> [threshold] [feather]")
        print("Example: python remove-white-bg.py input.jpg output.png 220 true")
        sys.exit(1)
    
    input_path = sys.argv[1]
    output_path = sys.argv[2]
    threshold = int(sys.argv[3]) if len(sys.argv) > 3 else 220
    feather_edges = sys.argv[4].lower() != 'false' if len(sys.argv) > 4 else True
    
    # 验证输入文件
    if not os.path.exists(input_path):
        print(f"Error: Input file not found: {input_path}")
        sys.exit(1)
    
    # 执行处理
    result = remove_white_background(input_path, output_path, threshold, feather_edges)
    
    if result['success']:
        print(f"Success! Transparent pixels: {result['transparent_pixels']}/{result['total_pixels']} ({result['transparent_ratio']}%)")
        print(f"Semi-transparent pixels: {result['semi_transparent_pixels']}")
        print(f"Feather edges: {result['feather_edges']}")
        print(f"Output: {output_path}")
    else:
        print(f"Error: {result['error']}")
        sys.exit(1)


if __name__ == '__main__':
    main()
