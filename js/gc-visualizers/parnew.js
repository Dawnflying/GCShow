// ParNew GC - 新生代并行回收器
// 使用复制算法: Eden + Survivor0 + Survivor1

class ParNewGC extends BaseGC {
    constructor(canvas, ctx) {
        super(canvas, ctx);
        this.objects = [];
        this.edenObjects = [];
        this.survivor0Objects = [];
        this.survivor1Objects = [];
        this.fromSurvivor = 0; // 0 or 1
        this.phase = 'allocate'; // allocate, marking, copying, done
        this.phaseStep = 0;
    }

    init() {
        super.init();
        this.generateObjects();
        this.updateLegend([
            { color: Colors.EDEN, label: 'Eden区' },
            { color: Colors.SURVIVOR, label: 'Survivor区' },
            { color: Colors.ALIVE, label: '存活对象' },
            { color: Colors.DEAD, label: '死亡对象' },
            { color: Colors.COPYING, label: '复制中' }
        ]);

        this.updateExplanation('ParNew GC回收过程', [
            '初始化：在Eden区分配新对象',
            '触发GC：Eden区满时触发Minor GC',
            '标记存活：标记所有可达对象',
            '复制存活：将存活对象复制到Survivor区',
            '清理Eden：清空Eden区和From Survivor区',
            '完成：等待下次分配'
        ]);
    }

    generateObjects() {
        this.edenObjects = [];
        this.survivor0Objects = [];
        this.survivor1Objects = [];

        // 在Eden区生成对象
        for (let i = 0; i < 30; i++) {
            const obj = new MemoryObject(i, RandomUtils.int(5, 20));
            obj.reachable = RandomUtils.chance(0.3); // 30%存活率
            this.edenObjects.push(obj);
        }

        // 在From Survivor区生成一些对象
        for (let i = 0; i < 5; i++) {
            const obj = new MemoryObject(100 + i, RandomUtils.int(5, 15));
            obj.age = RandomUtils.int(1, 3);
            obj.reachable = true;
            if (this.fromSurvivor === 0) {
                this.survivor0Objects.push(obj);
            } else {
                this.survivor1Objects.push(obj);
            }
        }

        this.updateStatsFromObjects();
    }

    start() {
        super.start();
        if (!this.timer) {
            this.timer = new AnimationTimer(() => this.step(), 800);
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
            case 'allocate':
                this.phaseStep++;
                if (this.phaseStep >= 3) {
                    this.phase = 'marking';
                    this.phaseStep = 0;
                    this.stats.collections++;
                }
                break;

            case 'marking':
                // 标记存活对象
                if (this.phaseStep < this.edenObjects.length) {
                    const obj = this.edenObjects[this.phaseStep];
                    obj.marked = obj.reachable;
                    this.phaseStep++;
                } else {
                    this.phase = 'copying';
                    this.phaseStep = 0;
                }
                break;

            case 'copying':
                // 复制存活对象到To Survivor
                const toSurvivor = this.fromSurvivor === 0 ? 1 : 0;
                const toArray = toSurvivor === 0 ? this.survivor0Objects : this.survivor1Objects;
                const fromArray = this.fromSurvivor === 0 ? this.survivor0Objects : this.survivor1Objects;

                if (this.phaseStep === 0) {
                    // 清空To Survivor
                    if (toSurvivor === 0) {
                        this.survivor0Objects = [];
                    } else {
                        this.survivor1Objects = [];
                    }

                    // 复制Eden中的存活对象
                    this.edenObjects.forEach(obj => {
                        if (obj.marked) {
                            obj.age = 1;
                            toArray.push(obj);
                        }
                    });

                    // 复制From Survivor中的对象
                    fromArray.forEach(obj => {
                        obj.age++;
                        toArray.push(obj);
                    });

                    this.phaseStep++;
                } else {
                    // 清空Eden和From Survivor
                    this.edenObjects = [];
                    if (this.fromSurvivor === 0) {
                        this.survivor0Objects = [];
                    } else {
                        this.survivor1Objects = [];
                    }

                    // 交换From/To
                    this.fromSurvivor = toSurvivor;

                    this.phase = 'done';
                    this.phaseStep = 0;
                    this.stats.pause = RandomUtils.int(1, 5);
                }
                break;

            case 'done':
                this.phaseStep++;
                if (this.phaseStep >= 2) {
                    // 重新分配对象
                    this.generateObjects();
                    this.phase = 'allocate';
                    this.phaseStep = 0;
                }
                break;
        }

        this.updateStatsFromObjects();
        this.draw();
    }

    updateStatsFromObjects() {
        const allObjects = [...this.edenObjects, ...this.survivor0Objects, ...this.survivor1Objects];
        this.stats.alive = allObjects.filter(o => o.marked || o.age > 0).length;
        this.stats.used = Math.round(allObjects.reduce((sum, o) => sum + o.size, 0) / 10);
        this.updateStats();
    }

    draw() {
        CanvasUtils.clear(this.ctx, this.width, this.height);

        const regionWidth = this.width / 3 - 20;
        const regionHeight = this.height - 100;
        const startY = 50;

        // 绘制Eden区
        this.drawRegion(10, startY, regionWidth, regionHeight, 'Eden', Colors.EDEN, this.edenObjects);

        // 绘制Survivor0区
        const s0Active = this.fromSurvivor === 1;
        this.drawRegion(regionWidth + 20, startY, regionWidth, regionHeight,
            s0Active ? 'Survivor0 (To)' : 'Survivor0 (From)',
            Colors.SURVIVOR, this.survivor0Objects);

        // 绘制Survivor1区
        const s1Active = this.fromSurvivor === 0;
        this.drawRegion(regionWidth * 2 + 30, startY, regionWidth, regionHeight,
            s1Active ? 'Survivor1 (To)' : 'Survivor1 (From)',
            Colors.SURVIVOR, this.survivor1Objects);

        // 绘制状态文本
        let statusText = '';
        switch (this.phase) {
            case 'allocate':
                statusText = '阶段: 对象分配中...';
                break;
            case 'marking':
                statusText = `阶段: 标记存活对象 (${this.phaseStep}/${this.edenObjects.length})`;
                break;
            case 'copying':
                statusText = '阶段: 复制存活对象到Survivor区';
                break;
            case 'done':
                statusText = '阶段: GC完成，等待下次分配';
                break;
        }

        CanvasUtils.drawText(this.ctx, statusText, 10, 10, {
            font: 'bold 16px Arial',
            color: '#667eea'
        });
    }

    drawRegion(x, y, width, height, title, bgColor, objects) {
        // 绘制背景
        this.ctx.fillStyle = bgColor;
        this.ctx.fillRect(x, y, width, height);
        this.ctx.strokeStyle = '#333';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(x, y, width, height);

        // 绘制标题
        CanvasUtils.drawText(this.ctx, title, x + width / 2, y - 25, {
            font: 'bold 14px Arial',
            align: 'center'
        });

        // 绘制对象
        const cols = Math.floor(width / 35);
        objects.forEach((obj, index) => {
            const col = index % cols;
            const row = Math.floor(index / cols);
            const objX = x + col * 35 + 10;
            const objY = y + row * 35 + 10;

            let color;
            if (this.phase === 'copying' && obj.marked) {
                color = Colors.COPYING;
            } else if (obj.marked || obj.age > 0) {
                color = Colors.ALIVE;
            } else {
                color = Colors.DEAD;
            }

            const size = Math.min(obj.size, 25);
            CanvasUtils.drawRect(this.ctx, objX, objY, size, size, color, obj.age > 0 ? obj.age.toString() : '');
        });
    }

    updateInfo() {
        document.getElementById('gc-title').textContent = 'ParNew GC - 新生代并行回收器';
        document.getElementById('gc-description').textContent =
            'ParNew是一个年轻代垃圾收集器，使用复制算法，多线程并行收集。它将年轻代分为Eden和两个Survivor区，存活对象在GC时被复制到另一个Survivor区。';
    }

    reset() {
        super.reset();
        this.phase = 'allocate';
        this.phaseStep = 0;
        this.fromSurvivor = 0;
        this.generateObjects();
        this.draw();
    }
}
