#!/usr/bin/env python3
"""
角色立绘背景透明化处理脚本（绿幕抠像版）

使用精确的绿色背景抠像：
1. 检测图片四角的背景颜色
2. 精确移除绿色背景（#00FF00）
3. 边缘柔化处理，让抠像效果更自然

优势：
- 不会误删白色衣服（因为只移除绿色）
- AI 更容易生成纯绿色背景
- 专业影视级别的抠像效果
"""

import sys
import os
from PIL import Image, ImageFilter


def detect_background_color(img, sample_size=20):
    """
    检测图片背景颜色（采样四角）
    
    Args:
        img: PIL Image 对象
        sample_size: 采样区域大小（像素）
    
    Returns:
        tuple: (R, G, B) 背景颜色
    """
    width, height = img.size
    pixels = img.load()
    
    # 采样四角的颜色
    corners = [
        (0, 0),  # 左上
        (width - 1, 0),  # 右上
        (0, height - 1),  # 左下
        (width - 1, height - 1),  # 右下
    ]
    
    r_values, g_values, b_values = [], [], []
    
    for corner_x, corner_y in corners:
        # 采样一个小区域，避免单点噪声
        for dx in range(min(sample_size, width)):
            for dy in range(min(sample_size, height)):
                x = min(corner_x + dx, width - 1)
                y = min(corner_y + dy, height - 1)
                r, g, b = pixels[x, y][:3]
                r_values.append(r)
                g_values.append(g)
                b_values.append(b)
    
    # 返回平均颜色
    return (
        sum(r_values) // len(r_values),
        sum(g_values) // len(g_values),
        sum(b_values) // len(b_values)
    )


def color_distance(c1, c2):
    """
    计算两个颜色之间的欧氏距离
    """
    return ((c1[0] - c2[0]) ** 2 + (c1[1] - c2[1]) ** 2 + (c1[2] - c2[2]) ** 2) ** 0.5


def remove_green_background(input_path: str, output_path: str, tolerance: int = 50, feather_edges: bool = True) -> dict:
    """
    移除绿色背景（绿幕抠像）
    
    Args:
        input_path: 输入图片路径 (JPEG)
        output_path: 输出图片路径 (PNG)
        tolerance: 颜色容忍度（0-255），默认 50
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
        
        # 检测背景颜色
        bg_color = detect_background_color(img)
        
        # 纯绿色标准 (#00FF00)
        pure_green = (0, 255, 0)
        
        # 判断背景是否为绿色系
        is_green_bg = (
            bg_color[1] > bg_color[0] and  # G > R
            bg_color[1] > bg_color[2] and  # G > B
            bg_color[1] > 200  # G 值较高
        )
        
        print(f"检测到背景颜色: RGB{bg_color}")
        print(f"是否为绿色背景: {is_green_bg}")
        
        # 获取像素数据
        pixels = img.load()
        width, height = img.size
        
        transparent_count = 0
        semi_transparent_count = 0
        
        # 目标颜色：使用检测到的背景色或纯绿色
        target_color = bg_color if is_green_bg else pure_green
        
        # 遍历所有像素，移除绿色背景
        for y in range(height):
            for x in range(width):
                r, g, b, a = pixels[x, y]
                
                # 计算与目标颜色的距离
                distance = color_distance((r, g, b), target_color)
                
                # 判断是否为绿色背景
                is_green = (
                    g > r and g > b and  # G 通道最大
                    g > 180 and  # G 值较高
                    distance < tolerance * 2.5  # 颜色距离在容忍范围内
                )
                
                if is_green:
                    # 计算透明度（基于颜色距离）
                    if distance < tolerance:
                        # 完全透明
                        pixels[x, y] = (r, g, b, 0)
                        transparent_count += 1
                    else:
                        # 半透明过渡
                        alpha = int((distance - tolerance) / tolerance * 255)
                        alpha = min(max(alpha, 0), 255)
                        pixels[x, y] = (r, g, b, alpha)
                        semi_transparent_count += 1
        
        # 边缘柔化处理
        if feather_edges:
            alpha = img.split()[3]
            alpha_blurred = alpha.filter(ImageFilter.GaussianBlur(radius=1.5))
            img.putalpha(alpha_blurred)
        
        # 确保输出目录存在
        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        
        # 保存为 PNG
        img.save(output_path, 'PNG')
        
        return {
            'success': True,
            'input_path': input_path,
            'output_path': output_path,
            'width': width,
            'height': height,
            'detected_background': bg_color,
            'is_green_background': is_green_bg,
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
        print("Usage: python remove-green-bg.py <input_path> <output_path> [tolerance] [feather]")
        print("Example: python remove-green-bg.py input.jpg output.png 50 true")
        sys.exit(1)
    
    input_path = sys.argv[1]
    output_path = sys.argv[2]
    tolerance = int(sys.argv[3]) if len(sys.argv) > 3 else 50
    feather_edges = sys.argv[4].lower() != 'false' if len(sys.argv) > 4 else True
    
    if not os.path.exists(input_path):
        print(f"Error: Input file not found: {input_path}")
        sys.exit(1)
    
    result = remove_green_background(input_path, output_path, tolerance, feather_edges)
    
    if result['success']:
        print(f"Success! Transparent pixels: {result['transparent_pixels']}/{result['total_pixels']} ({result['transparent_ratio']}%)")
        print(f"Detected background: RGB{result['detected_background']}")
        print(f"Output: {output_path}")
    else:
        print(f"Error: {result['error']}")
        sys.exit(1)


if __name__ == '__main__':
    main()
