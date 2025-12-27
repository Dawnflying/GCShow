// ZGC - Z Garbage Collector
// 可扩展低延迟垃圾回收器，使用着色指针

class ZGC extends BaseGC {
    constructor(canvas, ctx) {
        super(canvas, ctx);
        this.pages = [];
        this.phase = 'mark-start'; // mark-start, concurrent-mark, relocate-start, concurrent-relocate, done
        this.phaseStep = 0;
        this.coloredPointers = new Map(); // 模拟着色指针
    }

    init() {
        super.init();
        this.generatePages();
        this.updateLegend([
            { color: '#E3F2FD', label: '空闲页' },
            { color: '#90CAF9', label: '已分配页' },
            { color: Colors.MARKED, label: '标记中' },
            { color: Colors.COPYING, label: '重定位中' },
            { color: Colors.ALIVE, label: '存活对象' },
            { color: Colors.DEAD, label: '死亡对象' }
        ]);

        this.updateExplanation('ZGC回收过程', [
            '标记开始：STW，标记GC Roots（极短暂）',
            '并发标记：遍历对象图，使用着色指针标记',
            '重定位开始：STW，选择要重定位的页（极短暂）',
            '并发重定位：将存活对象移动到新页',
            '重定位映射：更新引用，完成GC'
        ]);
    }

    generatePages() {
        this.pages = [];
        const pageCount = 12;

        for (let i = 0; i < pageCount; i++) {
            const page = {
                id: i,
                allocated: i < 8,
                objects: [],
                relocating: false,
                newPage: false
            };

            if (page.allocated) {
                const objCount = RandomUtils.int(4, 8);
                for (let j = 0; j < objCount; j++) {
                    const obj = new MemoryObject(i * 10 + j, RandomUtils.int(10, 25));
                    obj.reachable = RandomUtils.chance(0.6);
                    obj.color = 'remapped'; // remapped, marked0, marked1
                    page.objects.push(obj);
                }
            }

            this.pages.push(page);
        }

        this.updateStatsFromPages();
    }

    start() {
        super.start();
        if (!this.timer) {
            this.timer = new AnimationTimer(() => this.step(), 600);
        }
        this.timer.setSpeed(this.speed);
        this.timer.start();
    }

    pause() {
        super.pause();
        if (this.timer) {
            this.timer.pause();
        }
    }

    setSpeed(speed) {
        super.setSpeed(speed);
        if (this.timer) {
            this.timer.setSpeed(speed);
        }
    }

    step() {
        if (!this.running) return;

        switch (this.phase) {
            case 'mark-start':
                // STW - 极短暂
                if (this.phaseStep === 0) {
                    this.currentMarkColor = this.currentMarkColor === 'marked0' ? 'marked1' : 'marked0';
                    this.stats.pause = RandomUtils.int(0, 1); // ZGC的STW极短
                    this.phaseStep++;
                } else {
                    this.phase = 'concurrent-mark';
                    this.phaseStep = 0;
                }
                break;

            case 'concurrent-mark':
                // 并发标记
                if (this.phaseStep < this.pages.length) {
                    const page = this.pages[this.phaseStep];
                    if (page.allocated) {
                        page.objects.forEach(obj => {
                            if (obj.reachable) {
                                obj.color = this.currentMarkColor || 'marked0';
                                obj.marked = true;
                            }
                        });
                    }
                    this.phaseStep++;
                } else {
                    this.phase = 'relocate-start';
                    this.phaseStep = 0;
                    this.stats.collections++;
                }
                break;

            case 'relocate-start':
                // STW - 选择重定位集
                if (this.phaseStep === 0) {
                    this.pages.forEach(page => {
                        if (page.allocated) {
                            const deadObjects = page.objects.filter(obj => !obj.marked).length;
                            const totalObjects = page.objects.length;
                            // 如果垃圾对象超过40%，选择重定位
                            page.relocating = totalObjects > 0 && (deadObjects / totalObjects) > 0.4;
                        }
                    });
                    this.stats.pause += RandomUtils.int(0, 1);
                    this.phaseStep++;
                } else {
                    this.phase = 'concurrent-relocate';
                    this.phaseStep = 0;
                    this.relocatingPages = this.pages.filter(p => p.relocating);
                    this.relocateIndex = 0;
                }
                break;

            case 'concurrent-relocate':
                // 并发重定位
                if (this.relocateIndex < this.relocatingPages.length) {
                    const page = this.relocatingPages[this.relocateIndex];
                    const liveObjects = page.objects.filter(obj => obj.marked);

                    if (liveObjects.length > 0) {
                        // 找一个空闲页
                        const newPage = this.pages.find(p => !p.allocated);
                        if (newPage) {
                            newPage.allocated = true;
                            newPage.objects = liveObjects.map(obj => ({
                                ...obj,
                                color: 'remapped'
                            }));
                            newPage.newPage = true;
                        }
                    }

                    // 释放旧页
                    page.allocated = false;
                    page.objects = [];
                    page.relocating = false;

                    this.relocateIndex++;
                } else {
                    this.phase = 'done';
                    this.phaseStep = 0;
                }
                break;

            case 'done':
                this.phaseStep++;
                if (this.phaseStep >= 2) {
                    // 清理标记，准备下一轮
                    this.pages.forEach(page => {
                        page.newPage = false;
                        page.objects.forEach(obj => {
                            obj.marked = false;
                        });
                    });

                    // 添加新对象
                    const freePage = this.pages.find(p => !p.allocated);
                    if (freePage) {
                        freePage.allocated = true;
                        for (let i = 0; i < RandomUtils.int(5, 8); i++) {
                            const obj = new MemoryObject(freePage.id * 10 + i, RandomUtils.int(10, 25));
                            obj.reachable = RandomUtils.chance(0.7);
                            obj.color = 'remapped';
                            freePage.objects.push(obj);
                        }
                    }

                    this.phase = 'mark-start';
                    this.phaseStep = 0;
                }
                break;
        }

        this.updateStatsFromPages();
        this.draw();
    }

    updateStatsFromPages() {
        let totalObjects = 0;
        let totalBytes = 0;

        this.pages.forEach(page => {
            const liveObjects = page.objects.filter(o => o.reachable || o.marked);
            totalObjects += liveObjects.length;
            totalBytes += liveObjects.reduce((sum, o) => sum + o.size, 0);
        });

        this.stats.alive = totalObjects;
        this.stats.used = Math.round(totalBytes / 10);
        this.updateStats();
    }

    draw() {
        CanvasUtils.clear(this.ctx, this.width, this.height);

        // 绘制阶段信息
        let phaseText = '';
        let phaseColor = '#667eea';
        switch (this.phase) {
            case 'mark-start':
                phaseText = '标记开始 (STW - <1ms)';
                phaseColor = Colors.GC_ACTIVE;
                break;
            case 'concurrent-mark':
                phaseText = `并发标记 (${this.phaseStep}/${this.pages.length})`;
                phaseColor = Colors.CONCURRENT;
                break;
            case 'relocate-start':
                phaseText = '重定位开始 (STW - <1ms)';
                phaseColor = Colors.GC_ACTIVE;
                break;
            case 'concurrent-relocate':
                phaseText = `并发重定位 (${this.relocateIndex}/${this.relocatingPages?.length || 0})`;
                phaseColor = Colors.CONCURRENT;
                break;
            case 'done':
                phaseText = 'GC完成';
                break;
        }

        CanvasUtils.drawText(this.ctx, `阶段: ${phaseText}`, 10, 10, {
            font: 'bold 16px Arial',
            color: phaseColor
        });

        // 绘制页面网格
        const cols = 4;
        const rows = 3;
        const pageWidth = (this.width - 60) / cols;
        const pageHeight = (this.height - 100) / rows;
        const startX = 30;
        const startY = 50;

        this.pages.forEach((page, index) => {
            const col = index % cols;
            const row = Math.floor(index / cols);
            const x = startX + col * pageWidth;
            const y = startY + row * pageHeight;

            this.drawPage(page, x, y, pageWidth - 10, pageHeight - 10);
        });
    }

    drawPage(page, x, y, width, height) {
        // 确定页面背景色
        let bgColor = '#E3F2FD'; // 空闲页
        let borderColor = '#333';
        let borderWidth = 1;

        if (page.allocated) {
            bgColor = '#90CAF9';
        }
        if (page.relocating) {
            borderColor = Colors.COPYING;
            borderWidth = 3;
        }
        if (page.newPage) {
            borderColor = Colors.ALIVE;
            borderWidth = 3;
        }

        // 绘制页面背景
        this.ctx.fillStyle = bgColor;
        this.ctx.fillRect(x, y, width, height);
        this.ctx.strokeStyle = borderColor;
        this.ctx.lineWidth = borderWidth;
        this.ctx.strokeRect(x, y, width, height);

        // 绘制页面标签
        let label = `Page ${page.id}`;
        if (page.relocating) label += ' [R]';
        if (page.newPage) label += ' [NEW]';

        CanvasUtils.drawText(this.ctx, label, x + 5, y + 5, {
            font: 'bold 11px Arial',
            color: '#333'
        });

        // 绘制对象
        const objSize = 18;
        const cols = Math.floor((width - 10) / (objSize + 3));

        page.objects.forEach((obj, index) => {
            const col = index % cols;
            const row = Math.floor(index / cols);
            const objX = x + col * (objSize + 3) + 5;
            const objY = y + row * (objSize + 3) + 25;

            let color;
            if (obj.color === 'marked0' || obj.color === 'marked1') {
                color = Colors.MARKED;
            } else if (obj.color === 'remapped') {
                color = Colors.ALIVE;
            } else {
                color = Colors.DEAD;
            }

            if (!obj.reachable && !obj.marked) {
                color = Colors.DEAD;
            }

            CanvasUtils.drawCircle(this.ctx, objX + objSize / 2, objY + objSize / 2, objSize / 2, color);

            // 绘制着色指针标记
            if (obj.color === 'marked0' || obj.color === 'marked1') {
                this.ctx.fillStyle = '#fff';
                this.ctx.font = 'bold 10px Arial';
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'middle';
                this.ctx.fillText(obj.color === 'marked0' ? '0' : '1', objX + objSize / 2, objY + objSize / 2);
            }
        });
    }

    updateInfo() {
        document.getElementById('gc-title').textContent = 'ZGC - 可扩展低延迟回收器';
        document.getElementById('gc-description').textContent =
            'ZGC是一个可扩展的低延迟垃圾回收器，目标是将STW停顿时间限制在10ms以下。使用着色指针技术和加载屏障，支持TB级堆，大部分工作并发执行。通过页面重定位实现内存整理。';
    }

    reset() {
        super.reset();
        this.phase = 'mark-start';
        this.phaseStep = 0;
        this.currentMarkColor = 'marked0';
        this.generatePages();
        this.draw();
    }
}
