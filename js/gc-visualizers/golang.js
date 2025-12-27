// Go GC - 三色标记清除
// 并发的三色标记算法，使用写屏障

class GolangGC extends BaseGC {
    constructor(canvas, ctx) {
        super(canvas, ctx);
        this.objects = [];
        this.roots = [];
        this.phase = 'allocate'; // allocate, mark-setup, mark, mark-termination, sweep
        this.phaseStep = 0;
        this.whiteObjects = [];
        this.grayObjects = [];
        this.blackObjects = [];
    }

    init() {
        super.init();
        this.generateObjects();
        this.updateLegend([
            { color: Colors.WHITE, label: '白色 - 未访问' },
            { color: Colors.GRAY, label: '灰色 - 待扫描' },
            { color: Colors.BLACK, label: '黑色 - 已扫描' },
            { color: '#FFE0B2', label: 'GC Root' },
            { color: '#E3F2FD', label: '堆对象' }
        ]);

        this.updateExplanation('Go三色标记GC过程', [
            '分配阶段：创建新对象（白色）',
            '标记准备(STW)：准备GC，扫描栈找到根对象',
            '并发标记：从灰色对象开始扫描',
            '　- 灰色对象：已发现但未扫描',
            '　- 黑色对象：已扫描，引用的对象已加入灰色集合',
            '　- 白色对象：未发现，GC结束后将被清除',
            '标记终止(STW)：完成标记',
            '并发清除：回收白色对象'
        ]);
    }

    generateObjects() {
        this.objects = [];
        this.roots = [];
        this.whiteObjects = [];
        this.grayObjects = [];
        this.blackObjects = [];

        // 创建对象图
        for (let i = 0; i < 50; i++) {
            const obj = new MemoryObject(i, RandomUtils.int(8, 20));
            obj.color = 'white';
            obj.reachable = RandomUtils.chance(0.65);
            obj.references = []; // 引用的其他对象
            this.objects.push(obj);
            this.whiteObjects.push(obj);
        }

        // 创建一些引用关系
        for (let i = 0; i < 30; i++) {
            const from = RandomUtils.choice(this.objects);
            const to = RandomUtils.choice(this.objects);
            if (from !== to && !from.references.includes(to)) {
                from.references.push(to);
                if (from.reachable) {
                    to.reachable = true;
                }
            }
        }

        // 选择根对象
        for (let i = 0; i < 6; i++) {
            const root = this.objects[i];
            this.roots.push(root);
            root.reachable = true;
            root.isRoot = true;
        }

        this.updateStatsFromObjects();
    }

    start() {
        super.start();
        if (!this.timer) {
            this.timer = new AnimationTimer(() => this.step(), 500);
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
                if (this.phaseStep >= 2) {
                    this.phase = 'mark-setup';
                    this.phaseStep = 0;
                }
                break;

            case 'mark-setup':
                // STW - 标记准备
                if (this.phaseStep === 0) {
                    // 将根对象标记为灰色
                    this.roots.forEach(root => {
                        root.color = 'gray';
                        this.whiteObjects = this.whiteObjects.filter(obj => obj !== root);
                        this.grayObjects.push(root);
                    });
                    this.stats.pause = RandomUtils.int(1, 3);
                    this.phaseStep++;
                } else {
                    this.phase = 'mark';
                    this.phaseStep = 0;
                }
                break;

            case 'mark':
                // 并发标记
                if (this.grayObjects.length > 0) {
                    // 取一个灰色对象
                    const obj = this.grayObjects[0];

                    // 扫描它引用的对象
                    obj.references.forEach(ref => {
                        if (ref.color === 'white') {
                            ref.color = 'gray';
                            this.whiteObjects = this.whiteObjects.filter(o => o !== ref);
                            this.grayObjects.push(ref);
                        }
                    });

                    // 将当前对象标记为黑色
                    obj.color = 'black';
                    this.grayObjects.shift();
                    this.blackObjects.push(obj);
                } else {
                    this.phase = 'mark-termination';
                    this.phaseStep = 0;
                    this.stats.collections++;
                }
                break;

            case 'mark-termination':
                // STW - 标记终止
                if (this.phaseStep === 0) {
                    // 确保没有遗漏
                    this.objects.forEach(obj => {
                        if (obj.reachable && obj.color === 'white') {
                            obj.color = 'black';
                            this.whiteObjects = this.whiteObjects.filter(o => o !== obj);
                            this.blackObjects.push(obj);
                        }
                    });
                    this.stats.pause += RandomUtils.int(1, 2);
                    this.phaseStep++;
                } else {
                    this.phase = 'sweep';
                    this.phaseStep = 0;
                }
                break;

            case 'sweep':
                // 并发清除
                if (this.whiteObjects.length > 0) {
                    // 逐步清除白色对象
                    const toRemove = this.whiteObjects.slice(0, 3);
                    toRemove.forEach(obj => {
                        obj.sweeping = true;
                    });

                    this.phaseStep++;
                    if (this.phaseStep >= 2) {
                        this.objects = this.objects.filter(obj => obj.color !== 'white');
                        this.whiteObjects = [];
                        this.phase = 'done';
                        this.phaseStep = 0;
                    }
                } else {
                    this.phase = 'done';
                    this.phaseStep = 0;
                }
                break;

            case 'done':
                this.phaseStep++;
                if (this.phaseStep >= 2) {
                    // 重置颜色
                    this.objects.forEach(obj => {
                        obj.color = 'white';
                        obj.sweeping = false;
                    });
                    this.whiteObjects = [...this.objects];
                    this.grayObjects = [];
                    this.blackObjects = [];

                    // 添加新对象
                    for (let i = 0; i < RandomUtils.int(5, 10); i++) {
                        const obj = new MemoryObject(this.objects.length + i, RandomUtils.int(8, 20));
                        obj.color = 'white';
                        obj.reachable = RandomUtils.chance(0.3);
                        obj.references = [];
                        this.objects.push(obj);
                        this.whiteObjects.push(obj);
                    }

                    this.phase = 'allocate';
                    this.phaseStep = 0;
                }
                break;
        }

        this.updateStatsFromObjects();
        this.draw();
    }

    updateStatsFromObjects() {
        this.stats.alive = this.objects.filter(o => o.color !== 'white' || o.reachable).length;
        this.stats.used = Math.round(this.objects.reduce((sum, o) => sum + o.size, 0) / 10);
        this.updateStats();
    }

    draw() {
        CanvasUtils.clear(this.ctx, this.width, this.height);

        // 绘制阶段信息
        let phaseText = '';
        let phaseColor = '#667eea';
        switch (this.phase) {
            case 'allocate':
                phaseText = '对象分配';
                break;
            case 'mark-setup':
                phaseText = '标记准备 (STW)';
                phaseColor = Colors.GC_ACTIVE;
                break;
            case 'mark':
                phaseText = `并发标记 (灰色:${this.grayObjects.length}, 黑色:${this.blackObjects.length})`;
                phaseColor = Colors.CONCURRENT;
                break;
            case 'mark-termination':
                phaseText = '标记终止 (STW)';
                phaseColor = Colors.GC_ACTIVE;
                break;
            case 'sweep':
                phaseText = `并发清除 (白色:${this.whiteObjects.length})`;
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

        // 绘制堆区域
        const heapX = 20;
        const heapY = 50;
        const heapWidth = this.width - 40;
        const heapHeight = this.height - 70;

        this.ctx.fillStyle = '#E3F2FD';
        this.ctx.fillRect(heapX, heapY, heapWidth, heapHeight);
        this.ctx.strokeStyle = '#333';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(heapX, heapY, heapWidth, heapHeight);

        // 绘制对象
        const objSize = 28;
        const cols = Math.floor(heapWidth / (objSize + 5));

        this.objects.forEach((obj, index) => {
            const col = index % cols;
            const row = Math.floor(index / cols);
            const x = heapX + col * (objSize + 5) + 10;
            const y = heapY + row * (objSize + 5) + 10;

            let color;
            if (obj.sweeping) {
                color = Colors.GC_ACTIVE;
            } else {
                switch (obj.color) {
                    case 'white':
                        color = Colors.WHITE;
                        break;
                    case 'gray':
                        color = Colors.GRAY;
                        break;
                    case 'black':
                        color = Colors.BLACK;
                        break;
                }
            }

            CanvasUtils.drawCircle(this.ctx, x + objSize / 2, y + objSize / 2, objSize / 2, color);

            // 绘制边框
            this.ctx.strokeStyle = obj.isRoot ? '#FF9800' : '#333';
            this.ctx.lineWidth = obj.isRoot ? 3 : 1;
            this.ctx.beginPath();
            this.ctx.arc(x + objSize / 2, y + objSize / 2, objSize / 2, 0, Math.PI * 2);
            this.ctx.stroke();

            // 绘制Root标记
            if (obj.isRoot) {
                this.ctx.fillStyle = obj.color === 'black' ? '#fff' : '#000';
                this.ctx.font = 'bold 12px Arial';
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'middle';
                this.ctx.fillText('R', x + objSize / 2, y + objSize / 2);
            }

            // 绘制引用关系（仅显示部分以避免混乱）
            if (this.phase === 'mark' && obj.color === 'gray' && obj.references.length > 0) {
                obj.references.slice(0, 2).forEach(ref => {
                    const refIndex = this.objects.indexOf(ref);
                    if (refIndex >= 0) {
                        const refCol = refIndex % cols;
                        const refRow = Math.floor(refIndex / cols);
                        const refX = heapX + refCol * (objSize + 5) + 10;
                        const refY = heapY + refRow * (objSize + 5) + 10;

                        CanvasUtils.drawArrow(
                            this.ctx,
                            x + objSize / 2, y + objSize / 2,
                            refX + objSize / 2, refY + objSize / 2,
                            '#2196F3'
                        );
                    }
                });
            }
        });
    }

    updateInfo() {
        document.getElementById('gc-title').textContent = 'Go GC - 三色标记清除';
        document.getElementById('gc-description').textContent =
            'Go使用并发的三色标记清除算法。对象分为白色(未访问)、灰色(已发现待扫描)、黑色(已扫描)。GC从根对象开始，将其标记为灰色，然后并发地扫描灰色对象的引用，将它们变黑。最后清除所有白色对象。使用写屏障保证并发安全。';
    }

    reset() {
        super.reset();
        this.phase = 'allocate';
        this.phaseStep = 0;
        this.generateObjects();
        this.draw();
    }
}
