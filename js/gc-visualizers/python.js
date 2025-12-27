// Python GC - 引用计数 + 分代回收
// 主要使用引用计数，辅以分代回收处理循环引用

class PythonGC extends BaseGC {
    constructor(canvas, ctx) {
        super(canvas, ctx);
        this.objects = [];
        this.generation0 = []; // 新生代
        this.generation1 = []; // 中生代
        this.generation2 = []; // 老生代
        this.phase = 'refcount'; // refcount, gen0-collect, gen1-collect, gen2-collect
        this.phaseStep = 0;
        this.circularRefs = [];
    }

    init() {
        super.init();
        this.generateObjects();
        this.updateLegend([
            { color: '#E8F5E9', label: '第0代(新生代)' },
            { color: '#FFF9C4', label: '第1代(中生代)' },
            { color: '#FFE0B2', label: '第2代(老生代)' },
            { color: Colors.ALIVE, label: '引用计数>0' },
            { color: Colors.DEAD, label: '引用计数=0' },
            { color: '#FF5722', label: '循环引用' }
        ]);

        this.updateExplanation('Python GC回收过程', [
            '引用计数：对象被引用时+1，解引用时-1',
            '立即回收：引用计数为0的对象立即被回收',
            '第0代收集：收集新创建的对象，处理循环引用',
            '第1代收集：收集存活较久的对象',
            '第2代收集：收集老对象，频率最低',
            '循环检测：使用标记-清除检测循环引用'
        ]);
    }

    generateObjects() {
        this.generation0 = [];
        this.generation1 = [];
        this.generation2 = [];
        this.circularRefs = [];

        // 生成第0代对象
        for (let i = 0; i < 25; i++) {
            const obj = new MemoryObject(i, RandomUtils.int(5, 15), 0);
            obj.refCount = RandomUtils.int(0, 3);
            this.generation0.push(obj);
        }

        // 生成第1代对象
        for (let i = 0; i < 12; i++) {
            const obj = new MemoryObject(100 + i, RandomUtils.int(8, 18), 1);
            obj.refCount = RandomUtils.int(1, 4);
            this.generation1.push(obj);
        }

        // 生成第2代对象
        for (let i = 0; i < 8; i++) {
            const obj = new MemoryObject(200 + i, RandomUtils.int(10, 25), 2);
            obj.refCount = RandomUtils.int(1, 5);
            this.generation2.push(obj);
        }

        // 创建一些循环引用
        if (this.generation0.length >= 2) {
            this.circularRefs.push([this.generation0[0], this.generation0[1]]);
            this.generation0[0].circular = true;
            this.generation0[1].circular = true;
        }

        this.updateStatsFromObjects();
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
            case 'refcount':
                // 模拟引用计数变化
                this.phaseStep++;
                if (this.phaseStep >= 3) {
                    // 随机修改一些引用计数
                    [...this.generation0, ...this.generation1, ...this.generation2].forEach(obj => {
                        if (!obj.circular && RandomUtils.chance(0.3)) {
                            obj.refCount = Math.max(0, obj.refCount + RandomUtils.int(-1, 1));
                        }
                    });

                    // 回收引用计数为0的对象
                    this.generation0 = this.generation0.filter(obj => obj.refCount > 0 || obj.circular);
                    this.generation1 = this.generation1.filter(obj => obj.refCount > 0);
                    this.generation2 = this.generation2.filter(obj => obj.refCount > 0);

                    this.phase = 'gen0-collect';
                    this.phaseStep = 0;
                }
                break;

            case 'gen0-collect':
                if (this.phaseStep === 0) {
                    // 标记循环引用
                    this.circularRefs.forEach(pair => {
                        pair.forEach(obj => obj.marked = true);
                    });
                    this.phaseStep++;
                } else if (this.phaseStep === 1) {
                    // 清除循环引用
                    this.generation0 = this.generation0.filter(obj => !obj.circular || obj.refCount > 2);
                    this.circularRefs = [];

                    // 将存活的对象提升到第1代
                    const survivors = this.generation0.filter(() => RandomUtils.chance(0.3));
                    survivors.forEach(obj => {
                        obj.generation = 1;
                        obj.age++;
                    });
                    this.generation1.push(...survivors);
                    this.generation0 = this.generation0.filter(obj => !survivors.includes(obj));

                    this.stats.collections++;
                    this.stats.pause = RandomUtils.int(0, 2);
                    this.phaseStep++;
                } else {
                    this.phase = 'gen1-collect';
                    this.phaseStep = 0;
                }
                break;

            case 'gen1-collect':
                if (this.phaseStep === 0) {
                    // 收集第1代
                    this.generation1 = this.generation1.filter(obj => obj.refCount > 1);

                    // 提升到第2代
                    const survivors = this.generation1.filter(() => RandomUtils.chance(0.4));
                    survivors.forEach(obj => {
                        obj.generation = 2;
                        obj.age++;
                    });
                    this.generation2.push(...survivors);
                    this.generation1 = this.generation1.filter(obj => !survivors.includes(obj));

                    this.stats.pause += RandomUtils.int(1, 3);
                    this.phaseStep++;
                } else {
                    this.phase = 'gen2-collect';
                    this.phaseStep = 0;
                }
                break;

            case 'gen2-collect':
                if (this.phaseStep === 0) {
                    // 收集第2代（频率最低）
                    this.generation2 = this.generation2.filter(obj => obj.refCount > 0);
                    this.stats.pause += RandomUtils.int(2, 5);
                    this.phaseStep++;
                } else {
                    // 添加新对象
                    for (let i = 0; i < RandomUtils.int(8, 15); i++) {
                        const obj = new MemoryObject(this.generation0.length + i, RandomUtils.int(5, 15), 0);
                        obj.refCount = RandomUtils.int(0, 3);
                        this.generation0.push(obj);
                    }

                    // 重新创建循环引用
                    if (this.generation0.length >= 2) {
                        this.circularRefs.push([this.generation0[0], this.generation0[1]]);
                        this.generation0[0].circular = true;
                        this.generation0[1].circular = true;
                    }

                    this.phase = 'refcount';
                    this.phaseStep = 0;
                }
                break;
        }

        this.updateStatsFromObjects();
        this.draw();
    }

    updateStatsFromObjects() {
        const allObjects = [...this.generation0, ...this.generation1, ...this.generation2];
        this.stats.alive = allObjects.filter(o => o.refCount > 0).length;
        this.stats.used = Math.round(allObjects.reduce((sum, o) => sum + o.size, 0) / 10);
        this.updateStats();
    }

    draw() {
        CanvasUtils.clear(this.ctx, this.width, this.height);

        // 绘制阶段信息
        let phaseText = '';
        switch (this.phase) {
            case 'refcount':
                phaseText = '引用计数管理';
                break;
            case 'gen0-collect':
                phaseText = '第0代收集（新生代）';
                break;
            case 'gen1-collect':
                phaseText = '第1代收集（中生代）';
                break;
            case 'gen2-collect':
                phaseText = '第2代收集（老生代）';
                break;
        }

        CanvasUtils.drawText(this.ctx, `阶段: ${phaseText}`, 10, 10, {
            font: 'bold 16px Arial',
            color: '#667eea'
        });

        // 绘制三个代
        const genHeight = (this.height - 100) / 3;
        const genWidth = this.width - 40;

        this.drawGeneration(20, 50, genWidth, genHeight - 10, '第0代 (新生代)', '#E8F5E9', this.generation0);
        this.drawGeneration(20, 50 + genHeight, genWidth, genHeight - 10, '第1代 (中生代)', '#FFF9C4', this.generation1);
        this.drawGeneration(20, 50 + genHeight * 2, genWidth, genHeight - 10, '第2代 (老生代)', '#FFE0B2', this.generation2);
    }

    drawGeneration(x, y, width, height, title, bgColor, objects) {
        // 绘制背景
        this.ctx.fillStyle = bgColor;
        this.ctx.fillRect(x, y, width, height);
        this.ctx.strokeStyle = '#333';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(x, y, width, height);

        // 绘制标题
        CanvasUtils.drawText(this.ctx, `${title} (${objects.length}个对象)`, x + 10, y + 5, {
            font: 'bold 13px Arial',
            color: '#333'
        });

        // 绘制对象
        const objSize = 25;
        const cols = Math.floor((width - 20) / (objSize + 5));

        objects.forEach((obj, index) => {
            const col = index % cols;
            const row = Math.floor(index / cols);
            const objX = x + col * (objSize + 5) + 10;
            const objY = y + row * (objSize + 5) + 30;

            let color;
            if (obj.circular) {
                color = '#FF5722'; // 循环引用
            } else if (obj.refCount > 0) {
                color = Colors.ALIVE;
            } else {
                color = Colors.DEAD;
            }

            CanvasUtils.drawCircle(this.ctx, objX + objSize / 2, objY + objSize / 2, objSize / 2, color);

            // 显示引用计数
            this.ctx.fillStyle = obj.circular ? '#fff' : '#000';
            this.ctx.font = 'bold 11px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(obj.refCount.toString(), objX + objSize / 2, objY + objSize / 2);

            // 循环引用标记
            if (obj.circular) {
                this.ctx.strokeStyle = '#fff';
                this.ctx.lineWidth = 2;
                this.ctx.beginPath();
                this.ctx.arc(objX + objSize / 2, objY + objSize / 2, objSize / 2 + 2, 0, Math.PI * 2);
                this.ctx.stroke();
            }
        });
    }

    updateInfo() {
        document.getElementById('gc-title').textContent = 'Python GC - 引用计数 + 分代回收';
        document.getElementById('gc-description').textContent =
            'Python使用引用计数作为主要的内存管理方式，当对象引用计数为0时立即回收。为了处理循环引用问题，Python还实现了分代回收机制，将对象分为3代，新对象在第0代，存活久的对象提升到更老的代。';
    }

    reset() {
        super.reset();
        this.phase = 'refcount';
        this.phaseStep = 0;
        this.generateObjects();
        this.draw();
    }
}
