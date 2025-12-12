#!/usr/bin/env python3
"""
生成甘特圖擴充套件的圖標文件
需要 PIL (Pillow) 庫: pip install pillow
"""

try:
    from PIL import Image, ImageDraw
    import os
except ImportError:
    print("錯誤：需要安裝 Pillow 庫")
    print("請運行：pip install pillow")
    exit(1)

def generate_icon(size):
    """生成指定尺寸的圖標"""
    # 創建圖像
    img = Image.new('RGB', (size, size), color='white')
    draw = ImageDraw.Draw(img)

    # 繪製漸變背景（簡化版，使用單色）
    # 真正的漸變需要更複雜的代碼，這裡用中間色代替
    bg_color = (107, 109, 182)  # #667EEA 和 #764BA2 的混合
    draw.rectangle([0, 0, size, size], fill=bg_color)

    # 繪製甘特圖條形
    bar_height = int(size * 0.15)
    margin = int(size * 0.2)

    # 第一條 - 40% 寬度
    draw.rectangle(
        [margin, margin, margin + int(size * 0.4), margin + bar_height],
        fill='white'
    )

    # 第二條 - 50% 寬度
    draw.rectangle(
        [margin, margin + int(bar_height * 1.5),
         margin + int(size * 0.5), margin + int(bar_height * 2.5)],
        fill='white'
    )

    # 第三條 - 30% 寬度
    draw.rectangle(
        [margin, margin + int(bar_height * 3),
         margin + int(size * 0.3), margin + int(bar_height * 4)],
        fill='white'
    )

    # 保存圖像
    output_path = f'icons/icon{size}.png'
    img.save(output_path, 'PNG')
    print(f'✓ 已生成: {output_path}')

def main():
    """主函數"""
    # 確保 icons 目錄存在
    os.makedirs('icons', exist_ok=True)

    print('開始生成圖標...\n')

    # 生成三個尺寸的圖標
    sizes = [16, 48, 128]
    for size in sizes:
        try:
            generate_icon(size)
        except Exception as e:
            print(f'✗ 生成 {size}x{size} 圖標時出錯: {e}')

    print('\n所有圖標生成完成！')
    print('現在可以在 Chrome 中載入此擴充套件了。')

if __name__ == '__main__':
    main()
