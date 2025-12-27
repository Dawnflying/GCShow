// CMS GC - Concurrent Mark Sweep
// 老年代并发标记清除回收器

class CMSGC extends BaseGC {
    constructor(canvas, ctx) {
        super(canvas, ctx);
        this.objects = [];
        this.phase = 'initial-mark'; // initial-mark, concurrent-mark, remark, concurrent-sweep, done
        this.phaseStep = 0;
        this.gcRoots = [];
        this.markedCount = 0;
    }

    init() {
        super.init();
        this.generateObjects();
        this.updateLegend([
            { color: Colors.ALIVE, label: '存活对象' },
            { color: Colors.DEAD, label: '死亡对象' },
            { color: Colors.MARKED, label: '已标记' },
            { color: Colors.CONCURRENT, label: '并发处理中' },
            { color: Colors.GC_ACTIVE, label: 'STW阶段' }
        ]);

        this.updateExplanation('CMS GC回收过程', [
            '初始标记(STW)：标记GC Roots直接引用的对象',
            '并发标记：从GC Roots开始遍历整个对象图',
            '重新标记(STW)：修正并发标记期间的变化',
            '并发清除：清除未标记的对象',
            '重置：准备下一次GC'
        ]);
    }

    generateObjects() {
        this.objects = [];
        this.gcRoots = [];

        // 生成对象图
        for (let i = 0; i < 60; i++) {
            const obj = new MemoryObject(i, RandomUtils.int(10, 30));
            obj.reachable = RandomUtils.chance(0.7); // 70%可达
            this.objects.push(obj);
        }

        // 选择一些对象作为GC Roots
        for (let i = 0; i < 8; i++) {
            if (this.objects[i]) {
                this.gcRoots.push(this.objects[i]);
                this.objects[i].reachable = true;
            }
        }

        this.updateStatsFromObjects();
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
            case 'initial-mark':
                // STW - 标记GC Roots
                if (this.phaseStep < this.gcRoots.length) {
                    this.gcRoots[this.phaseStep].marked = true;
                    this.phaseStep++;
                } else {
                    this.phase = 'concurrent-mark';
                    this.phaseStep = 0;
                    this.markedCount = this.gcRoots.length;
                    this.stats.pause = RandomUtils.int(1, 3);
                }
                break;

            case 'concurrent-mark':
                // 并发标记
                if (this.phaseStep < this.objects.length) {
                    const obj = this.objects[this.phaseStep];
                    if (obj.reachable && !obj.marked) {
                        obj.marked = true;
                        this.markedCount++;
                    }
                    this.phaseStep++;
                } else {
                    this.phase = 'remark';
                    this.phaseStep = 0;
                }
                break;

            case 'remark':
                // STW - 重新标记
                if (this.phaseStep === 0) {
                    // 模拟修正
                    this.objects.forEach(obj => {
                        if (obj.reachable) {
                            obj.marked = true;
                        }
                    });
                    this.phaseStep++;
                    this.stats.pause += RandomUtils.int(1, 2);
                } else {
                    this.phase = 'concurrent-sweep';
                    this.phaseStep = 0;
                    this.stats.collections++;
                }
                break;

            case 'concurrent-sweep':
                // 并发清除
                if (this.phaseStep < this.objects.length) {
                    const obj = this.objects[this.phaseStep];
                    if (!obj.marked) {
                        // 标记为待清除
                        obj.sweeping = true;
                    }
                    this.phaseStep++;
                } else {
                    // 实际清除
                    this.objects = this.objects.filter(obj => obj.marked);
                    this.phase = 'done';
                    this.phaseStep = 0;
                }
                break;

            case 'done':
                this.phaseStep++;
                if (this.phaseStep >= 3) {
                    // 重置并生成新对象
                    this.objects.forEach(obj => obj.marked = false);

                    // 添加新对象
                    const newObjCount = RandomUtils.int(10, 20);
                    for (let i = 0; i < newObjCount; i++) {
                        const obj = new MemoryObject(this.objects.length + i, RandomUtils.int(10, 30));
                        obj.reachable = RandomUtils.chance(0.5);
                        this.objects.push(obj);
                    }

                    this.phase = 'initial-mark';
                    this.phaseStep = 0;
                }
                break;
        }

        this.updateStatsFromObjects();
        this.draw();
    }

    updateStatsFromObjects() {
        this.stats.alive = this.objects.filter(o => o.marked || o.reachable).length;
        this.stats.used = Math.round(this.objects.reduce((sum, o) => sum + o.size, 0) / 10);
        this.updateStats();
    }

    draw() {
        CanvasUtils.clear(this.ctx, this.width, this.height);

        // 绘制标题
        let phaseText = '';
        let isSTW = false;
        switch (this.phase) {
            case 'initial-mark':
                phaseText = '初始标记 (STW)';
                isSTW = true;
                break;
            case 'concurrent-mark':
                phaseText = `并发标记 (${this.phaseStep}/${this.objects.length})`;
                break;
            case 'remark':
                phaseText = '重新标记 (STW)';
                isSTW = true;
                break;
            case 'concurrent-sweep':
                phaseText = `并发清除 (${this.phaseStep}/${this.objects.length})`;
                break;
            case 'done':
                phaseText = 'GC完成';
                break;
        }

        CanvasUtils.drawText(this.ctx, `阶段: ${phaseText}`, 10, 10, {
            font: 'bold 16px Arial',
            color: isSTW ? Colors.GC_ACTIVE : Colors.CONCURRENT
        });

        // 绘制老年代区域
        const regionX = 20;
        const regionY = 50;
        const regionWidth = this.width - 40;
        const regionHeight = this.height - 70;

        // 背景
        this.ctx.fillStyle = Colors.OLD_GEN;
        this.ctx.fillRect(regionX, regionY, regionWidth, regionHeight);
        this.ctx.strokeStyle = '#333';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(regionX, regionY, regionWidth, regionHeight);

        // 绘制对象
        const cols = Math.floor(regionWidth / 40);
        this.objects.forEach((obj, index) => {
            const col = index % cols;
            const row = Math.floor(index / cols);
            const x = regionX + col * 40 + 10;
            const y = regionY + row * 40 + 10;

            let color;
            if (obj.sweeping) {
                color = Colors.GC_ACTIVE;
            } else if (obj.marked) {
                color = Colors.MARKED;
            } else if (obj.reachable) {
                color = Colors.ALIVE;
            } else {
                color = Colors.DEAD;
            }

            const size = Math.min(obj.size, 30);
            const isRoot = this.gcRoots.includes(obj);

            CanvasUtils.drawCircle(this.ctx, x + size / 2, y + size / 2, size / 2, color,
                isRoot ? 'R' : '');

            // 绘制根引用标记
            if (isRoot) {
                this.ctx.strokeStyle = Colors.GC_ACTIVE;
                this.ctx.lineWidth = 3;
                this.ctx.beginPath();
                this.ctx.arc(x + size / 2, y + size / 2, size / 2 + 3, 0, Math.PI * 2);
                this.ctx.stroke();
            }
        });

        // 绘制统计信息
        const statsY = regionY + regionHeight + 20;
        CanvasUtils.drawText(this.ctx, `已标记: ${this.markedCount} | 总对象: ${this.objects.length}`,
            regionX, statsY, { font: '14px Arial', color: '#666' });
    }

    updateInfo() {
        document.getElementById('gc-title').textContent = 'CMS GC - 并发标记清除';
        document.getElementById('gc-description').textContent =
            'CMS (Concurrent Mark Sweep) 是一个以最小停顿时间为目标的老年代垃圾收集器。它分为4个阶段：初始标记(STW)、并发标记、重新标记(STW)、并发清除，大部分工作与应用程序并发执行。';
    }

    reset() {
        super.reset();
        this.phase = 'initial-mark';
        this.phaseStep = 0;
        this.markedCount = 0;
        this.generateObjects();
        this.draw();
    }
}
