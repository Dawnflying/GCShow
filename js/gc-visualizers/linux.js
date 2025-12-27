// Linux OOM Killer - 内存不足杀手
// 当系统内存不足时，选择并杀死进程以释放内存

class LinuxOOM extends BaseGC {
    constructor(canvas, ctx) {
        super(canvas, ctx);
        this.processes = [];
        this.totalMemory = 1000; // MB
        this.usedMemory = 0;
        this.phase = 'running'; // running, memory-pressure, oom-killer, reclaim
        this.phaseStep = 0;
        this.oomScore = [];
    }

    init() {
        super.init();
        this.generateProcesses();
        this.updateLegend([
            { color: '#4CAF50', label: '正常进程' },
            { color: '#FF9800', label: '内存压力' },
            { color: '#F44336', label: '被OOM Kill' },
            { color: '#2196F3', label: '系统进程' },
            { color: '#9C27B0', label: 'OOM评分高' }
        ]);

        this.updateExplanation('Linux OOM Killer过程', [
            '正常运行：进程正常分配和使用内存',
            '内存压力：可用内存降低，触发页面回收',
            '内存耗尽：无法分配内存，触发OOM Killer',
            '计算OOM分数：根据内存使用、运行时间等计算',
            '选择牺牲者：选择OOM分数最高的进程',
            '杀死进程：SIGKILL信号，释放内存',
            '内存回收：回收被杀进程的内存'
        ]);
    }

    generateProcesses() {
        this.processes = [];
        this.usedMemory = 0;

        const processTypes = [
            { name: 'systemd', mem: 50, oomAdj: -1000, system: true },
            { name: 'sshd', mem: 30, oomAdj: -1000, system: true },
            { name: 'nginx', mem: 120, oomAdj: -500, system: false },
            { name: 'postgres', mem: 200, oomAdj: 0, system: false },
            { name: 'redis', mem: 150, oomAdj: 0, system: false },
            { name: 'app-server', mem: 180, oomAdj: 200, system: false },
            { name: 'worker-1', mem: 100, oomAdj: 300, system: false },
            { name: 'worker-2', mem: 90, oomAdj: 300, system: false },
            { name: 'chrome', mem: 250, oomAdj: 500, system: false },
            { name: 'vscode', mem: 160, oomAdj: 400, system: false }
        ];

        processTypes.forEach((type, index) => {
            const process = {
                pid: 1000 + index,
                name: type.name,
                memory: type.mem + RandomUtils.int(-20, 20),
                oomAdj: type.oomAdj,
                system: type.system,
                runtime: RandomUtils.int(10, 3600), // 运行时间（秒）
                state: 'running',
                oomScore: 0
            };
            this.processes.push(process);
            this.usedMemory += process.memory;
        });

        this.calculateOOMScores();
        this.updateStatsFromProcesses();
    }

    calculateOOMScores() {
        this.processes.forEach(proc => {
            if (proc.system) {
                proc.oomScore = -1000;
            } else {
                // OOM分数 = (内存使用比例 * 1000) + oomAdj - (运行时间加成)
                const memRatio = proc.memory / this.totalMemory;
                const runtimeBonus = Math.min(proc.runtime / 3600 * 100, 300); // 最多减300分
                proc.oomScore = Math.floor(memRatio * 1000 + proc.oomAdj - runtimeBonus);
            }
        });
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
            case 'running':
                // 模拟内存增长
                this.phaseStep++;
                if (this.phaseStep >= 2) {
                    // 增加一些进程的内存使用
                    this.processes.forEach(proc => {
                        if (!proc.system && RandomUtils.chance(0.5)) {
                            const increase = RandomUtils.int(10, 30);
                            proc.memory += increase;
                            this.usedMemory += increase;
                        }
                    });

                    // 检查内存压力
                    if (this.usedMemory > this.totalMemory * 0.8) {
                        this.phase = 'memory-pressure';
                        this.phaseStep = 0;
                    } else {
                        this.phaseStep = 0;
                    }
                }
                break;

            case 'memory-pressure':
                // 内存压力，尝试回收
                this.phaseStep++;
                if (this.phaseStep >= 2) {
                    // 回收一些内存
                    const reclaimAmount = RandomUtils.int(20, 50);
                    this.usedMemory -= reclaimAmount;

                    // 如果仍然不够，触发OOM
                    if (this.usedMemory > this.totalMemory * 0.95) {
                        this.phase = 'oom-killer';
                        this.phaseStep = 0;
                        this.calculateOOMScores();
                    } else {
                        this.phase = 'running';
                        this.phaseStep = 0;
                    }
                }
                break;

            case 'oom-killer':
                if (this.phaseStep === 0) {
                    // 标记高分进程
                    this.processes.forEach(proc => {
                        if (proc.oomScore > 300) {
                            proc.state = 'high-oom';
                        }
                    });
                    this.phaseStep++;
                } else if (this.phaseStep === 1) {
                    // 选择最高分的进程
                    const victim = this.processes
                        .filter(p => !p.system)
                        .reduce((max, proc) => proc.oomScore > max.oomScore ? proc : max);

                    if (victim) {
                        victim.state = 'killed';
                        this.stats.collections++; // 使用collections字段记录kill次数
                        this.phaseStep++;
                    }
                } else {
                    this.phase = 'reclaim';
                    this.phaseStep = 0;
                }
                break;

            case 'reclaim':
                // 回收被杀进程的内存
                const killed = this.processes.filter(p => p.state === 'killed');
                killed.forEach(proc => {
                    this.usedMemory -= proc.memory;
                });

                // 移除被杀的进程
                this.processes = this.processes.filter(p => p.state !== 'killed');

                // 重置状态
                this.processes.forEach(proc => {
                    proc.state = 'running';
                    proc.runtime += 60; // 增加运行时间
                });

                this.phase = 'running';
                this.phaseStep = 0;
                break;
        }

        this.updateStatsFromProcesses();
        this.draw();
    }

    updateStatsFromProcesses() {
        this.stats.alive = this.processes.length;
        this.stats.used = Math.round(this.usedMemory);
        // collections用于记录kill次数
        this.updateStats();

        // 更新自定义统计
        const memPercent = Math.round((this.usedMemory / this.totalMemory) * 100);
        document.getElementById('stat-pause').textContent = memPercent + '%';
        document.querySelector('[for="stat-pause"] .stat-label')?.textContent ||
            (document.querySelector('#stat-pause').previousElementSibling.textContent = '内存使用率:');
    }

    draw() {
        CanvasUtils.clear(this.ctx, this.width, this.height);

        // 绘制阶段信息
        let phaseText = '';
        let phaseColor = '#667eea';
        switch (this.phase) {
            case 'running':
                phaseText = '系统正常运行';
                phaseColor = '#4CAF50';
                break;
            case 'memory-pressure':
                phaseText = '内存压力 - 尝试回收';
                phaseColor = '#FF9800';
                break;
            case 'oom-killer':
                phaseText = '内存耗尽 - OOM Killer激活';
                phaseColor = '#F44336';
                break;
            case 'reclaim':
                phaseText = '回收内存';
                phaseColor = '#2196F3';
                break;
        }

        CanvasUtils.drawText(this.ctx, `状态: ${phaseText}`, 10, 10, {
            font: 'bold 16px Arial',
            color: phaseColor
        });

        // 绘制内存条
        const memBarX = 20;
        const memBarY = 40;
        const memBarWidth = this.width - 40;
        const memBarHeight = 30;

        // 背景
        this.ctx.fillStyle = '#E0E0E0';
        this.ctx.fillRect(memBarX, memBarY, memBarWidth, memBarHeight);

        // 已用内存
        const usedWidth = (this.usedMemory / this.totalMemory) * memBarWidth;
        let memColor;
        const usedPercent = this.usedMemory / this.totalMemory;
        if (usedPercent < 0.7) {
            memColor = '#4CAF50';
        } else if (usedPercent < 0.9) {
            memColor = '#FF9800';
        } else {
            memColor = '#F44336';
        }

        this.ctx.fillStyle = memColor;
        this.ctx.fillRect(memBarX, memBarY, usedWidth, memBarHeight);

        // 边框
        this.ctx.strokeStyle = '#333';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(memBarX, memBarY, memBarWidth, memBarHeight);

        // 内存文本
        CanvasUtils.drawText(this.ctx,
            `内存: ${this.usedMemory.toFixed(0)} / ${this.totalMemory} MB (${(usedPercent * 100).toFixed(1)}%)`,
            memBarX + memBarWidth / 2, memBarY + memBarHeight / 2, {
                font: 'bold 14px Arial',
                align: 'center',
                baseline: 'middle',
                color: '#000'
            });

        // 绘制进程列表
        const procStartY = 90;
        const procHeight = (this.height - procStartY - 20) / this.processes.length;

        this.processes.forEach((proc, index) => {
            const y = procStartY + index * procHeight;
            this.drawProcess(proc, 20, y, this.width - 40, procHeight - 5);
        });
    }

    drawProcess(proc, x, y, width, height) {
        // 确定颜色
        let bgColor;
        if (proc.state === 'killed') {
            bgColor = '#F44336';
        } else if (proc.state === 'high-oom') {
            bgColor = '#9C27B0';
        } else if (proc.system) {
            bgColor = '#2196F3';
        } else if (this.phase === 'memory-pressure') {
            bgColor = '#FF9800';
        } else {
            bgColor = '#4CAF50';
        }

        // 绘制进程条
        this.ctx.fillStyle = bgColor;
        this.ctx.fillRect(x, y, width, height);
        this.ctx.strokeStyle = '#333';
        this.ctx.lineWidth = 1;
        this.ctx.strokeRect(x, y, width, height);

        // 绘制内存使用条
        const memWidth = (proc.memory / this.totalMemory) * width;
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        this.ctx.fillRect(x, y, memWidth, height);

        // 绘制进程信息
        const fontSize = Math.min(12, height - 4);
        CanvasUtils.drawText(this.ctx,
            `PID:${proc.pid} ${proc.name} | ${proc.memory}MB | OOM分数:${proc.oomScore}`,
            x + 5, y + height / 2, {
                font: `${fontSize}px Arial`,
                baseline: 'middle',
                color: '#fff'
            });

        // 如果被杀，显示标记
        if (proc.state === 'killed') {
            CanvasUtils.drawText(this.ctx, '✖ KILLED', x + width - 70, y + height / 2, {
                font: 'bold 14px Arial',
                baseline: 'middle',
                color: '#fff'
            });
        }
    }

    updateInfo() {
        document.getElementById('gc-title').textContent = 'Linux OOM Killer - 内存不足杀手';
        document.getElementById('gc-description').textContent =
            'Linux OOM Killer是内核的一种内存管理机制。当系统内存严重不足且无法通过页面回收释放内存时，它会根据OOM分数选择并杀死进程。OOM分数综合考虑进程的内存使用量、运行时间、优先级等因素。系统进程和重要进程通常被保护。';
    }

    reset() {
        super.reset();
        this.phase = 'running';
        this.phaseStep = 0;
        this.generateProcesses();
        this.draw();

        // 恢复标签
        setTimeout(() => {
            const pauseLabel = document.querySelector('#stat-pause').previousElementSibling;
            if (pauseLabel) {
                pauseLabel.textContent = '暂停时间:';
            }
        }, 100);
    }

    destroy() {
        super.destroy();
        // 恢复原始标签
        const pauseLabel = document.querySelector('#stat-pause').previousElementSibling;
        if (pauseLabel) {
            pauseLabel.textContent = '暂停时间:';
        }
    }
}
