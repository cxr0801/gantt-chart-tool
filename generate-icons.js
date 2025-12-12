// 使用 Node.js 生成圖標（如果有 Node.js 環境）
// 或者在瀏覽器中打開 icons/generate-icons.html 生成

const fs = require('fs');
const { createCanvas } = require('canvas');

function generateIcon(size) {
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');

    // 背景漸變
    const gradient = ctx.createLinearGradient(0, 0, size, size);
    gradient.addColorStop(0, '#667EEA');
    gradient.addColorStop(1, '#764BA2');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    // 繪製甘特圖圖標
    ctx.fillStyle = 'white';
    const barHeight = size * 0.15;
    const margin = size * 0.2;

    // 第一條
    ctx.fillRect(margin, margin, size * 0.4, barHeight);
    // 第二條
    ctx.fillRect(margin, margin + barHeight * 1.5, size * 0.5, barHeight);
    // 第三條
    ctx.fillRect(margin, margin + barHeight * 3, size * 0.3, barHeight);

    // 保存文件
    const buffer = canvas.toBuffer('image/png');
    fs.writeFileSync(`icons/icon${size}.png`, buffer);
    console.log(`Generated icon${size}.png`);
}

// 如果直接運行此腳本
if (require.main === module) {
    try {
        [16, 48, 128].forEach(size => generateIcon(size));
        console.log('所有圖標生成完成！');
    } catch (error) {
        console.error('生成圖標時出錯:', error.message);
        console.log('\n如果沒有安裝 canvas 模塊，請運行: npm install canvas');
        console.log('或者在瀏覽器中打開 icons/generate-icons.html 生成圖標');
    }
}
