// G1 GC - Garbage First
// 分区回收器，将堆分成多个Region

class G1GC extends BaseGC {
    constructor(canvas, ctx) {
        super(canvas, ctx);
        this.regions = [];
        this.regionSize = 8; // 每个region的对象数
        this.phase = 'young-gc'; // young-gc, concurrent-mark, mixed-gc, cleanup
        this.phaseStep = 0;
    }

    init() {
        super.init();
        this.generateRegions();
        this.updateLegend([
            { color: Colors.YOUNG, label: 'Young Region' },
            { color: Colors.OLD, label: 'Old Region' },
            { color: Colors.ALIVE, label: '存活对象' },
            { color: Colors.DEAD, label: '死亡对象' },
            { color: Colors.MARKED, label: '已标记' },
            { color: '#E8F5E9', label: 'Free Region' }
        ]);

        this.updateExplanation('G1 GC回收过程', [
            'Young GC：回收年轻代Region',
            '并发标记：标记整个堆的存活对象',
            'Mixed GC：同时回收年轻代和部分老年代',
            '清理：清理完全空闲的Region',
            '循环：重复以上过程'
        ]);
    }

    generateRegions() {
        this.regions = [];
        const regionCount = 16;

        for (let i = 0; i < regionCount; i++) {
            const region = {
                id: i,
                type: i < 6 ? 'young' : (i < 12 ? 'old' : 'free'),
                objects: [],
                liveBytes: 0,
                totalBytes: 0,
                marked: false
            };

            if (region.type !== 'free') {
                for (let j = 0; j < this.regionSize; j++) {
                    const obj = new MemoryObject(i * this.regionSize + j, RandomUtils.int(5, 20));
                    obj.reachable = region.type === 'young' ? RandomUtils.chance(0.3) : RandomUtils.chance(0.8);
                    region.objects.push(obj);
                    region.totalBytes += obj.size;
                    if (obj.reachable) {
                        region.liveBytes += obj.size;
                    }
                }
            }

            this.regions.push(region);
        }

        this.updateStatsFromRegions();
    }

    start() {
        super.start();
        if (!this.timer) {
            this.timer = new AnimationTimer(() => this.step(), 700);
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
            case 'young-gc':
                this.doYoungGC();
                break;

            case 'concurrent-mark':
                this.doConcurrentMark();
                break;

            case 'mixed-gc':
                this.doMixedGC();
                break;

            case 'cleanup':
                this.doCleanup();
                break;
        }

        this.updateStatsFromRegions();
        this.draw();
    }

    doYoungGC() {
        if (this.phaseStep === 0) {
            // 标记年轻代存活对象
            this.regions.forEach(region => {
                if (region.type === 'young') {
                    region.objects.forEach(obj => {
                        obj.marked = obj.reachable;
                    });
                }
            });
            this.phaseStep++;
        } else if (this.phaseStep === 1) {
            // 移动存活对象到老年代
            this.regions.forEach(region => {
                if (region.type === 'young') {
                    const survivors = region.objects.filter(obj => obj.marked);
                    const oldRegion = this.regions.find(r => r.type === 'free');
                    if (oldRegion) {
                        oldRegion.type = 'old';
                        oldRegion.objects = survivors;
                        oldRegion.liveBytes = survivors.reduce((sum, obj) => sum + obj.size, 0);
                        oldRegion.totalBytes = oldRegion.liveBytes;
                    }
                    region.objects = [];
                    region.type = 'free';
                    region.liveBytes = 0;
                    region.totalBytes = 0;
                }
            });
            this.phaseStep++;
        } else {
            // 重新分配年轻代
            const freeRegions = this.regions.filter(r => r.type === 'free').slice(0, 3);
            freeRegions.forEach(region => {
                region.type = 'young';
                region.objects = [];
                for (let i = 0; i < this.regionSize; i++) {
                    const obj = new MemoryObject(region.id * this.regionSize + i, RandomUtils.int(5, 20));
                    obj.reachable = RandomUtils.chance(0.3);
                    region.objects.push(obj);
                    region.totalBytes += obj.size;
                    if (obj.reachable) {
                        region.liveBytes += obj.size;
                    }
                }
            });

            this.stats.collections++;
            this.stats.pause = RandomUtils.int(5, 15);
            this.phase = 'concurrent-mark';
            this.phaseStep = 0;
        }
    }

    doConcurrentMark() {
        if (this.phaseStep < this.regions.length) {
            const region = this.regions[this.phaseStep];
            if (region.type !== 'free') {
                region.marked = true;
                region.objects.forEach(obj => {
                    obj.marked = obj.reachable;
                });
            }
            this.phaseStep++;
        } else {
            this.phase = 'mixed-gc';
            this.phaseStep = 0;
        }
    }

    doMixedGC() {
        if (this.phaseStep === 0) {
            // 选择垃圾最多的老年代Region
            const oldRegions = this.regions.filter(r => r.type === 'old');
            oldRegions.sort((a, b) => {
                const aGarbage = a.totalBytes - a.liveBytes;
                const bGarbage = b.totalBytes - b.liveBytes;
                return bGarbage - aGarbage;
            });

            // 回收前2个垃圾最多的Region
            oldRegions.slice(0, 2).forEach(region => {
                region.objects = region.objects.filter(obj => obj.marked);
                region.liveBytes = region.objects.reduce((sum, obj) => sum + obj.size, 0);
                region.totalBytes = region.liveBytes;

                if (region.objects.length === 0) {
                    region.type = 'free';
                }
            });

            this.stats.collections++;
            this.stats.pause += RandomUtils.int(3, 8);
            this.phaseStep++;
        } else {
            this.phase = 'cleanup';
            this.phaseStep = 0;
        }
    }

    doCleanup() {
        this.phaseStep++;
        if (this.phaseStep >= 2) {
            this.regions.forEach(region => {
                region.marked = false;
                region.objects.forEach(obj => obj.marked = false);
            });

            this.phase = 'young-gc';
            this.phaseStep = 0;
        }
    }

    updateStatsFromRegions() {
        let totalObjects = 0;
        let totalBytes = 0;

        this.regions.forEach(region => {
            totalObjects += region.objects.filter(o => o.reachable || o.marked).length;
            totalBytes += region.liveBytes;
        });

        this.stats.alive = totalObjects;
        this.stats.used = Math.round(totalBytes / 10);
        this.updateStats();
    }

    draw() {
        CanvasUtils.clear(this.ctx, this.width, this.height);

        // 绘制阶段信息
        let phaseText = '';
        switch (this.phase) {
            case 'young-gc':
                phaseText = 'Young GC - 回收年轻代';
                break;
            case 'concurrent-mark':
                phaseText = `并发标记 - (${this.phaseStep}/${this.regions.length})`;
                break;
            case 'mixed-gc':
                phaseText = 'Mixed GC - 混合回收';
                break;
            case 'cleanup':
                phaseText = '清理阶段';
                break;
        }

        CanvasUtils.drawText(this.ctx, `阶段: ${phaseText}`, 10, 10, {
            font: 'bold 16px Arial',
            color: '#667eea'
        });

        // 绘制Region网格
        const cols = 4;
        const rows = 4;
        const regionWidth = (this.width - 60) / cols;
        const regionHeight = (this.height - 100) / rows;
        const startX = 30;
        const startY = 50;

        this.regions.forEach((region, index) => {
            const col = index % cols;
            const row = Math.floor(index / cols);
            const x = startX + col * regionWidth;
            const y = startY + row * regionHeight;

            this.drawRegion(region, x, y, regionWidth - 10, regionHeight - 10);
        });
    }

    drawRegion(region, x, y, width, height) {
        // 确定Region背景色
        let bgColor;
        switch (region.type) {
            case 'young':
                bgColor = Colors.YOUNG;
                break;
            case 'old':
                bgColor = Colors.OLD;
                break;
            case 'free':
                bgColor = '#E8F5E9';
                break;
        }

        // 绘制Region背景
        this.ctx.fillStyle = bgColor;
        this.ctx.fillRect(x, y, width, height);
        this.ctx.strokeStyle = region.marked ? Colors.MARKED : '#333';
        this.ctx.lineWidth = region.marked ? 3 : 1;
        this.ctx.strokeRect(x, y, width, height);

        // 绘制Region标签
        CanvasUtils.drawText(this.ctx, `R${region.id}`, x + 5, y + 5, {
            font: 'bold 12px Arial',
            color: '#666'
        });

        // 绘制对象
        const objSize = 15;
        const cols = Math.floor((width - 10) / (objSize + 2));

        region.objects.forEach((obj, index) => {
            const col = index % cols;
            const row = Math.floor(index / cols);
            const objX = x + col * (objSize + 2) + 5;
            const objY = y + row * (objSize + 2) + 25;

            let color = obj.marked ? Colors.MARKED : (obj.reachable ? Colors.ALIVE : Colors.DEAD);
            CanvasUtils.drawRect(this.ctx, objX, objY, objSize, objSize, color);
        });

        // 显示存活率
        if (region.type !== 'free') {
            const liveness = region.totalBytes > 0 ? Math.round((region.liveBytes / region.totalBytes) * 100) : 0;
            CanvasUtils.drawText(this.ctx, `${liveness}%`, x + width - 30, y + 5, {
                font: '11px Arial',
                color: '#666'
            });
        }
    }

    updateInfo() {
        document.getElementById('gc-title').textContent = 'G1 GC - Garbage First';
        document.getElementById('gc-description').textContent =
            'G1 GC将堆划分为多个大小相等的Region，可以是Eden、Survivor或Old区。它优先回收垃圾最多的Region（Garbage First），实现可预测的停顿时间。支持Young GC和Mixed GC两种模式。';
    }

    reset() {
        super.reset();
        this.phase = 'young-gc';
        this.phaseStep = 0;
        this.generateRegions();
        this.draw();
    }
}
