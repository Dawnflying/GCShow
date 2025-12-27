// 工具函数库

class CanvasUtils {
    /**
     * 绘制矩形对象
     */
    static drawRect(ctx, x, y, width, height, color, label = '') {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, width, height);
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, width, height);

        if (label) {
            ctx.fillStyle = '#000';
            ctx.font = '12px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, x + width / 2, y + height / 2);
        }
    }

    /**
     * 绘制圆形对象
     */
    static drawCircle(ctx, x, y, radius, color, label = '') {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1;
        ctx.stroke();

        if (label) {
            ctx.fillStyle = '#000';
            ctx.font = '12px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, x, y);
        }
    }

    /**
     * 绘制箭头
     */
    static drawArrow(ctx, fromX, fromY, toX, toY, color = '#333') {
        const headLen = 10;
        const angle = Math.atan2(toY - fromY, toX - fromX);

        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 2;

        // 绘制线
        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(toX, toY);
        ctx.stroke();

        // 绘制箭头
        ctx.beginPath();
        ctx.moveTo(toX, toY);
        ctx.lineTo(
            toX - headLen * Math.cos(angle - Math.PI / 6),
            toY - headLen * Math.sin(angle - Math.PI / 6)
        );
        ctx.lineTo(
            toX - headLen * Math.cos(angle + Math.PI / 6),
            toY - headLen * Math.sin(angle + Math.PI / 6)
        );
        ctx.closePath();
        ctx.fill();
    }

    /**
     * 绘制文本
     */
    static drawText(ctx, text, x, y, options = {}) {
        const {
            font = '14px Arial',
            color = '#000',
            align = 'left',
            baseline = 'top'
        } = options;

        ctx.font = font;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = baseline;
        ctx.fillText(text, x, y);
    }

    /**
     * 清空画布
     */
    static clear(ctx, width, height) {
        ctx.clearRect(0, 0, width, height);
    }
}

class AnimationTimer {
    constructor(callback, delay = 1000) {
        this.callback = callback;
        this.delay = delay;
        this.timerId = null;
        this.running = false;
        this.speed = 1;
    }

    start() {
        if (!this.running) {
            this.running = true;
            this.tick();
        }
    }

    tick() {
        if (!this.running) return;

        this.callback();
        this.timerId = setTimeout(() => this.tick(), this.delay / this.speed);
    }

    pause() {
        this.running = false;
        if (this.timerId) {
            clearTimeout(this.timerId);
            this.timerId = null;
        }
    }

    setSpeed(speed) {
        this.speed = speed;
    }

    reset() {
        this.pause();
    }
}

class MemoryObject {
    constructor(id, size, generation = 0) {
        this.id = id;
        this.size = size;
        this.generation = generation;
        this.marked = false;
        this.reachable = true;
        this.refCount = 0;
        this.age = 0;
    }
}

/**
 * 颜色定义
 */
const Colors = {
    // 对象状态
    ALIVE: '#4CAF50',      // 存活对象 - 绿色
    DEAD: '#9E9E9E',       // 死亡对象 - 灰色
    MARKED: '#2196F3',     // 已标记 - 蓝色
    COPYING: '#FF9800',    // 复制中 - 橙色
    YOUNG: '#8BC34A',      // 年轻代 - 浅绿
    OLD: '#FFC107',        // 老年代 - 黄色

    // 内存区域
    EDEN: '#E8F5E9',       // Eden区 - 浅绿
    SURVIVOR: '#FFF9C4',   // Survivor区 - 浅黄
    OLD_GEN: '#FFE0B2',    // 老年代 - 浅橙
    METASPACE: '#E1F5FE',  // 元空间 - 浅蓝

    // GC状态
    GC_ACTIVE: '#F44336',  // GC进行中 - 红色
    CONCURRENT: '#9C27B0', // 并发阶段 - 紫色

    // Go三色标记
    WHITE: '#FFFFFF',      // 白色 - 未访问
    GRAY: '#9E9E9E',       // 灰色 - 已访问未扫描
    BLACK: '#000000',      // 黑色 - 已扫描

    // 其他
    BACKGROUND: '#F5F5F5', // 背景色
    BORDER: '#333333',     // 边框色
    TEXT: '#000000'        // 文本色
};

/**
 * 随机工具
 */
class RandomUtils {
    static int(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    static float(min, max) {
        return Math.random() * (max - min) + min;
    }

    static chance(probability) {
        return Math.random() < probability;
    }

    static choice(array) {
        return array[Math.floor(Math.random() * array.length)];
    }
}
