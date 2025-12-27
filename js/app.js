// 主应用程序

class GCVisualizer {
    constructor() {
        this.canvas = document.getElementById('gc-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.currentGC = null;
        this.gcType = 'parnew';

        this.initCanvas();
        this.initControls();
        this.initGCButtons();
        this.loadGC('parnew');
    }

    initCanvas() {
        // 设置canvas尺寸
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = rect.width;
        this.canvas.height = rect.height;

        // 监听窗口大小变化
        window.addEventListener('resize', () => {
            const rect = this.canvas.getBoundingClientRect();
            this.canvas.width = rect.width;
            this.canvas.height = rect.height;
            if (this.currentGC) {
                this.currentGC.reset();
            }
        });
    }

    initControls() {
        // 播放按钮
        document.getElementById('btn-play').addEventListener('click', () => {
            if (this.currentGC) {
                this.currentGC.start();
            }
        });

        // 暂停按钮
        document.getElementById('btn-pause').addEventListener('click', () => {
            if (this.currentGC) {
                this.currentGC.pause();
            }
        });

        // 重置按钮
        document.getElementById('btn-reset').addEventListener('click', () => {
            if (this.currentGC) {
                this.currentGC.reset();
            }
        });

        // 单步按钮
        document.getElementById('btn-step').addEventListener('click', () => {
            if (this.currentGC) {
                this.currentGC.step();
            }
        });

        // 速度控制
        const speedInput = document.getElementById('speed');
        const speedValue = document.getElementById('speed-value');
        speedInput.addEventListener('input', (e) => {
            const speed = parseFloat(e.target.value);
            speedValue.textContent = speed.toFixed(1) + 'x';
            if (this.currentGC) {
                this.currentGC.setSpeed(speed);
            }
        });
    }

    initGCButtons() {
        const buttons = document.querySelectorAll('.gc-btn');
        buttons.forEach(btn => {
            btn.addEventListener('click', () => {
                // 更新按钮状态
                buttons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                // 加载对应的GC
                const gcType = btn.dataset.gc;
                this.loadGC(gcType);
            });
        });
    }

    loadGC(gcType) {
        // 停止当前GC
        if (this.currentGC) {
            this.currentGC.destroy();
        }

        this.gcType = gcType;

        // 创建新的GC实例
        switch (gcType) {
            case 'parnew':
                this.currentGC = new ParNewGC(this.canvas, this.ctx);
                break;
            case 'cms':
                this.currentGC = new CMSGC(this.canvas, this.ctx);
                break;
            case 'g1':
                this.currentGC = new G1GC(this.canvas, this.ctx);
                break;
            case 'zgc':
                this.currentGC = new ZGC(this.canvas, this.ctx);
                break;
            case 'python':
                this.currentGC = new PythonGC(this.canvas, this.ctx);
                break;
            case 'golang':
                this.currentGC = new GolangGC(this.canvas, this.ctx);
                break;
            case 'linux':
                this.currentGC = new LinuxOOM(this.canvas, this.ctx);
                break;
        }

        // 初始化新的GC
        if (this.currentGC) {
            this.currentGC.init();
        }
    }
}

// 基础GC类
class BaseGC {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.width = canvas.width;
        this.height = canvas.height;
        this.running = false;
        this.timer = null;
        this.speed = 1;
        this.step = 0;

        // 统计信息
        this.stats = {
            used: 0,
            alive: 0,
            collections: 0,
            pause: 0
        };
    }

    init() {
        this.reset();
        this.updateInfo();
        this.draw();
    }

    start() {
        this.running = true;
    }

    pause() {
        this.running = false;
    }

    reset() {
        this.step = 0;
        this.stats = {
            used: 0,
            alive: 0,
            collections: 0,
            pause: 0
        };
        this.updateStats();
    }

    step() {
        // 子类实现
    }

    draw() {
        // 子类实现
    }

    setSpeed(speed) {
        this.speed = speed;
    }

    destroy() {
        this.pause();
        if (this.timer) {
            this.timer.reset();
        }
    }

    updateInfo() {
        // 子类实现 - 更新标题和描述
    }

    updateStats() {
        document.getElementById('stat-used').textContent = this.stats.used + ' MB';
        document.getElementById('stat-alive').textContent = this.stats.alive;
        document.getElementById('stat-collections').textContent = this.stats.collections;
        document.getElementById('stat-pause').textContent = this.stats.pause + ' ms';
    }

    updateLegend(items) {
        const legend = document.getElementById('legend');
        legend.innerHTML = '<h3>图例</h3><div class="legend-items"></div>';
        const container = legend.querySelector('.legend-items');

        items.forEach(item => {
            const div = document.createElement('div');
            div.className = 'legend-item';
            div.innerHTML = `
                <div class="legend-color" style="background: ${item.color}"></div>
                <span>${item.label}</span>
            `;
            container.appendChild(div);
        });
    }

    updateExplanation(title, steps) {
        const explanation = document.getElementById('explanation');
        explanation.innerHTML = `<h3>${title}</h3><ol></ol>`;
        const ol = explanation.querySelector('ol');

        steps.forEach(step => {
            const li = document.createElement('li');
            li.textContent = step;
            ol.appendChild(li);
        });
    }
}

// 启动应用
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new GCVisualizer();
});
