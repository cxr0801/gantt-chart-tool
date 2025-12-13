// 甘特圖排程表 - 純 JavaScript 版本
// 不依賴外部庫，完全離線運行

class GanttApp {
    constructor() {
        this.projects = [];
        this.currentProjectId = null;
        this.selectedTaskId = null;
        this.searchQuery = '';
        this.viewDate = new Date();
        this.draggedTask = null;
        this.dragOffset = { x: 0, startDate: null };

        this.init();
    }

    async init() {
        await this.loadData();
        await this.loadColorSettings();
        this.render();
        this.attachEventListeners();
    }

    // ===== 顏色設定管理 =====
    async loadColorSettings() {
        return new Promise((resolve) => {
            chrome.storage.local.get(['colorSettings'], (result) => {
                if (result.colorSettings) {
                    this.applyColorSettings(result.colorSettings);
                }
                resolve();
            });
        });
    }

    applyColorSettings(colors) {
        const root = document.documentElement;

        if (colors.primaryColor) root.style.setProperty('--primary-color', colors.primaryColor);
        if (colors.primaryLight) root.style.setProperty('--primary-light', colors.primaryLight);
        if (colors.primaryDark) root.style.setProperty('--primary-dark', colors.primaryDark);
        if (colors.sidebarBg) root.style.setProperty('--sidebar-bg', colors.sidebarBg);
        if (colors.ganttBg) root.style.setProperty('--gantt-bg', colors.ganttBg);
        if (colors.headerBgStart) root.style.setProperty('--header-bg-start', colors.headerBgStart);
        if (colors.headerBgEnd) root.style.setProperty('--header-bg-end', colors.headerBgEnd);
        if (colors.headerText) root.style.setProperty('--header-text', colors.headerText);
        if (colors.btnPrimaryBg) root.style.setProperty('--btn-primary-bg', colors.btnPrimaryBg);
        if (colors.btnPrimaryText) root.style.setProperty('--btn-primary-text', colors.btnPrimaryText);
    }

    saveColorSettings(colors) {
        chrome.storage.local.set({ colorSettings: colors });
        this.applyColorSettings(colors);
    }

    resetColorSettings() {
        const defaultColors = {
            primaryColor: '#F5AFAF',
            primaryLight: '#F9DFDF',
            primaryDark: '#C67C7C',
            sidebarBg: '#FFFFFF',
            ganttBg: '#FFFFFF',
            headerBgStart: '#F9DFDF',
            headerBgEnd: '#F5AFAF',
            headerText: '#4A2C2A',
            btnPrimaryBg: '#FFFFFF',
            btnPrimaryText: '#4A2C2A'  // 改用深色以提高對比度
        };
        this.saveColorSettings(defaultColors);
    }

    // ===== 數據管理 =====
    async loadData() {
        return new Promise((resolve) => {
            chrome.storage.local.get(['projects', 'currentProjectId'], (result) => {
                if (result.projects && result.projects.length > 0) {
                    this.projects = result.projects;
                    this.currentProjectId = result.currentProjectId || result.projects[0].id;
                } else {
                    // 創建默認項目
                    const defaultProject = {
                        id: 'project-' + Date.now(),
                        name: '我的第一個項目',
                        color: '#F5AFAF',
                        createdAt: new Date().toISOString(),
                        tasks: []
                    };
                    this.projects = [defaultProject];
                    this.currentProjectId = defaultProject.id;
                    this.saveData();
                }
                resolve();
            });
        });
    }

    saveData() {
        chrome.storage.local.set({
            projects: this.projects,
            currentProjectId: this.currentProjectId
        });
    }

    getCurrentProject() {
        return this.projects.find(p => p.id === this.currentProjectId);
    }

    getFilteredTasks() {
        const project = this.getCurrentProject();
        if (!project || !project.tasks) return [];

        return project.tasks.filter(task =>
            task.name.toLowerCase().includes(this.searchQuery.toLowerCase())
        );
    }

    updateTaskList() {
        const tasks = this.getFilteredTasks();
        const taskListContainer = document.querySelector('.task-list-container');
        if (taskListContainer) {
            taskListContainer.innerHTML = this.renderTaskList(tasks);
            // 重新綁定側邊欄的所有事件（包括任務相關事件）
            this.attachSidebarEventListeners();
        }
    }

    attachSidebarEventListeners() {
        // 任務點擊
        document.querySelectorAll('.task-row').forEach(row => {
            row.addEventListener('click', () => {
                this.selectedTaskId = row.dataset.taskId;
                this.showTaskModal(this.getCurrentProject().tasks.find(t => t.id === row.dataset.taskId));
            });
        });

        // 任務刪除
        document.querySelectorAll('.task-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.deleteTask(btn.dataset.taskId);
            });
        });
    }

    // ===== 渲染 =====
    render() {
        const root = document.getElementById('app-root');
        root.innerHTML = `
            <div class="app-container">
                ${this.renderHeader()}
                <div class="main-content">
                    ${this.renderSidebar()}
                    ${this.renderGanttChart()}
                </div>
            </div>
            <div id="modal-container"></div>
        `;
    }

    renderHeader() {
        const dateStr = this.viewDate.toISOString().split('T')[0];
        return `
            <header class="app-header">
                <div class="app-title">
                    <div class="app-icon">📊</div>
                    <span>甘特圖排程表</span>
                </div>
                <div class="header-actions">
                    <div class="date-picker-wrapper">
                        <span>📅</span>
                        <input type="date" class="date-picker" value="${dateStr}" id="viewDatePicker">
                    </div>
                    <button class="btn btn-secondary" id="exportExcelBtn">📥 Excel</button>
                    <button class="btn btn-secondary" id="exportCSVBtn">📊 CSV</button>
                    <button class="btn btn-secondary" id="colorSettingsBtn">🎨 配色</button>
                    <button class="btn btn-secondary" id="showShortcutsBtn">⌨️ 快捷鍵</button>
                    <button class="btn btn-primary" id="addTaskBtn">+ 新增任務</button>
                </div>
            </header>
        `;
    }

    renderSidebar() {
        const project = this.getCurrentProject();
        const tasks = this.getFilteredTasks();
        const taskCount = project && project.tasks ? project.tasks.length : 0;

        return `
            <aside class="sidebar">
                <div class="sidebar-header">
                    <div class="project-selector">
                        <select class="project-select" id="projectSelect">
                            ${this.projects.map(p => `
                                <option value="${p.id}" ${p.id === this.currentProjectId ? 'selected' : ''}>
                                    ${this.escapeHtml(p.name)}
                                </option>
                            `).join('')}
                        </select>
                        <button class="btn-icon" id="addProjectBtn" title="新增項目 (N)">➕</button>
                        <button class="btn-icon btn-delete" id="deleteProjectBtn" title="刪除項目">🗑️</button>
                    </div>
                    ${taskCount >= 15 ? `
                        <div class="limit-warning">
                            ⚠️ 任務數量: ${taskCount}/20
                        </div>
                    ` : ''}
                </div>
                <div class="task-list-container">
                    ${this.renderTaskList(tasks)}
                </div>
            </aside>
        `;
    }

    renderTaskList(tasks) {
        if (tasks.length === 0) {
            return `
                <div class="empty-state">
                    <div class="empty-state-icon">📋</div>
                    <div>${this.searchQuery ? '沒有找到匹配的任務' : '還沒有任務，按 A 鍵新增'}</div>
                </div>
            `;
        }

        return `
            <div class="task-table">
                <div class="task-table-header">
                    <div>排序</div>
                    <div>任務名稱</div>
                    <div>截止日期</div>
                    <div>刪除</div>
                </div>
                ${tasks.map(task => this.renderTaskRow(task)).join('')}
            </div>
        `;
    }

    renderTaskRow(task) {
        const endDate = new Date(task.endDate);
        const dateStr = `${endDate.getMonth() + 1}/${endDate.getDate()}`;
        const isSelected = this.selectedTaskId === task.id;

        return `
            <div class="task-row ${isSelected ? 'selected' : ''}" data-task-id="${task.id}">
                <div class="task-priority priority-${task.priority}">
                    ${task.priority === 'high' ? 'H' : task.priority === 'medium' ? 'M' : 'L'}
                </div>
                <div class="task-name">${this.escapeHtml(task.name)}</div>
                <div class="task-date">${dateStr}</div>
                <button class="task-delete" data-task-id="${task.id}" title="刪除 (Ctrl+D)">🗑️</button>
            </div>
        `;
    }

    renderGanttChart() {
        const tasks = this.getFilteredTasks();
        const dateRange = this.generateDateRange();

        return `
            <div class="gantt-container">
                <div class="gantt-header">
                    <h2 class="gantt-title">甘特圖視圖</h2>
                </div>
                <div class="gantt-chart" id="ganttChart">
                    ${this.renderTimeline(dateRange)}
                    ${this.renderGanttGrid(tasks, dateRange)}
                </div>
            </div>
        `;
    }

    renderTimeline(dateRange) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const weekdays = ['日', '一', '二', '三', '四', '五', '六'];

        return `
            <div class="gantt-timeline">
                ${dateRange.map(date => {
                    const dayOfWeek = date.getDay();
                    const isToday = date.toDateString() === today.toDateString();
                    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6; // Sunday or Saturday
                    const weekday = weekdays[dayOfWeek];

                    let cellClass = 'timeline-cell';
                    if (isToday) cellClass += ' today';
                    if (isWeekend) cellClass += ' weekend';

                    return `
                        <div class="${cellClass}">
                            <div class="timeline-weekday">${weekday}</div>
                            <div class="timeline-date">${date.getDate()}</div>
                            <div class="timeline-month">${date.toLocaleDateString('zh-TW', { month: 'short' })}</div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    renderGanttGrid(tasks, dateRange) {
        return `
            <div class="gantt-grid">
                ${tasks.map((task, index) => this.renderTaskBar(task, dateRange)).join('')}
                ${tasks.length === 0 ? `
                    <div class="empty-state">
                        <div class="empty-state-icon">📊</div>
                        <div>還沒有任務，按 A 鍵新增第一個任務</div>
                    </div>
                ` : ''}
            </div>
        `;
    }

    renderTaskBar(task, dateRange) {
        const pos = this.getTaskPosition(task, dateRange);
        const isSelected = this.selectedTaskId === task.id;
        const project = this.getCurrentProject();
        const projectColor = project ? project.color : '#F5AFAF';

        // 創建漸層色（從原色到較深的色調）
        const darkerColor = this.darkenColor(projectColor, 20);
        const gradient = `linear-gradient(135deg, ${projectColor} 0%, ${darkerColor} 100%)`;

        // 格式化日期時間顯示
        const formatDateTime = (date, time) => {
            const d = new Date(date);
            const dateStr = `${d.getFullYear()}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getDate().toString().padStart(2, '0')}`;
            return time ? `${dateStr} ${time}` : dateStr;
        };

        return `
            <div class="task-bar-container">
                <div class="task-bar ${isSelected ? 'selected' : ''}"
                     data-task-id="${task.id}"
                     data-task-name="${this.escapeHtml(task.name)}"
                     data-task-start="${formatDateTime(task.startDate, task.startTime)}"
                     data-task-end="${formatDateTime(task.endDate, task.endTime)}"
                     data-task-notes="${this.escapeHtml(task.notes || '')}"
                     style="left: ${pos.left}px; width: ${pos.width}px; background: ${gradient};">
                    <div class="task-bar-content">${this.escapeHtml(task.name)}</div>
                </div>
            </div>
        `;
    }

    // ===== 日期計算 =====
    generateDateRange() {
        const dates = [];
        const start = new Date(this.viewDate);
        start.setDate(start.getDate() - 15);

        for (let i = 0; i < 60; i++) {
            const date = new Date(start);
            date.setDate(date.getDate() + i);
            dates.push(date);
        }

        return dates;
    }

    getTaskPosition(task, dateRange) {
        // 使用台灣時區解析日期 (UTC+8)
        const parseLocalDate = (dateStr) => {
            const [year, month, day] = dateStr.split('-').map(Number);
            return new Date(year, month - 1, day);
        };

        const startDate = parseLocalDate(task.startDate);
        const endDate = parseLocalDate(task.endDate);
        const rangeStart = new Date(dateRange[0]);
        rangeStart.setHours(0, 0, 0, 0);

        const startDiff = Math.round((startDate - rangeStart) / (1000 * 60 * 60 * 24));
        const duration = Math.round((endDate - startDate) / (1000 * 60 * 60 * 24)) + 1;

        return {
            left: startDiff * 60,
            width: duration * 60
        };
    }


    // ===== 事件監聽 =====
    attachEventListeners() {
        // 項目切換
        const projectSelect = document.getElementById('projectSelect');
        if (projectSelect) {
            projectSelect.addEventListener('change', (e) => {
                this.currentProjectId = e.target.value;
                this.selectedTaskId = null;
                this.saveData();
                this.render();
                this.attachEventListeners();
            });
        }

        // 日期選擇器
        const datePicker = document.getElementById('viewDatePicker');
        if (datePicker) {
            datePicker.addEventListener('change', (e) => {
                this.viewDate = new Date(e.target.value);
                this.render();
                this.attachEventListeners();
            });
        }

        // 新增任務按鈕
        const addTaskBtn = document.getElementById('addTaskBtn');
        if (addTaskBtn) {
            addTaskBtn.addEventListener('click', () => this.showTaskModal());
        }

        // 新增項目按鈕
        const addProjectBtn = document.getElementById('addProjectBtn');
        if (addProjectBtn) {
            addProjectBtn.addEventListener('click', () => this.showProjectModal());
        }

        // 刪除項目按鈕
        const deleteProjectBtn = document.getElementById('deleteProjectBtn');
        if (deleteProjectBtn) {
            deleteProjectBtn.addEventListener('click', () => {
                if (confirm('確定要刪除當前項目嗎？所有任務也會被刪除。')) {
                    this.deleteProject(this.currentProjectId);
                }
            });
        }

        // 匯出 Excel 按鈕
        const exportExcelBtn = document.getElementById('exportExcelBtn');
        if (exportExcelBtn) {
            exportExcelBtn.addEventListener('click', () => this.exportToExcel());
        }

        // 匯出 CSV 按鈕
        const exportCSVBtn = document.getElementById('exportCSVBtn');
        if (exportCSVBtn) {
            exportCSVBtn.addEventListener('click', () => this.exportToCSV());
        }

        // 顏色設定按鈕
        const colorSettingsBtn = document.getElementById('colorSettingsBtn');
        if (colorSettingsBtn) {
            colorSettingsBtn.addEventListener('click', () => this.showColorSettingsModal());
        }

        // 快捷鍵按鈕
        const shortcutsBtn = document.getElementById('showShortcutsBtn');
        if (shortcutsBtn) {
            shortcutsBtn.addEventListener('click', () => this.showShortcutsModal());
        }

        // 任務列表項點擊
        document.querySelectorAll('.task-row').forEach(row => {
            row.addEventListener('click', (e) => {
                if (!e.target.classList.contains('task-delete')) {
                    this.selectedTaskId = row.dataset.taskId;
                    this.render();
                    this.attachEventListeners();
                }
            });

            row.addEventListener('dblclick', (e) => {
                if (!e.target.classList.contains('task-delete')) {
                    const task = this.getFilteredTasks().find(t => t.id === row.dataset.taskId);
                    if (task) this.showTaskModal(task);
                }
            });
        });

        // 任務刪除按鈕
        document.querySelectorAll('.task-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.deleteTask(btn.dataset.taskId);
            });
        });

        // 甘特圖任務條
        document.querySelectorAll('.task-bar').forEach(bar => {
            bar.addEventListener('click', (e) => {
                this.selectedTaskId = bar.dataset.taskId;
                this.render();
                this.attachEventListeners();
            });

            // Hover 提示視窗
            bar.addEventListener('mouseenter', (e) => {
                this.showTaskTooltip(e, bar);
            });

            bar.addEventListener('mouseleave', () => {
                this.hideTaskTooltip();
            });
        });

        // 鍵盤快捷鍵
        this.attachKeyboardListeners();
    }

    showTaskTooltip(event, bar) {
        // 移除舊的 tooltip（如果存在）
        this.hideTaskTooltip();

        // 創建 tooltip 元素
        const tooltip = document.createElement('div');
        tooltip.id = 'task-tooltip';
        tooltip.className = 'task-tooltip';

        // 取得任務資料
        const taskName = bar.dataset.taskName;
        const taskStart = bar.dataset.taskStart;
        const taskEnd = bar.dataset.taskEnd;
        const taskNotes = bar.dataset.taskNotes;

        // 建立 tooltip 內容
        tooltip.innerHTML = `
            <div class="tooltip-row">
                <strong>📋 任務名稱：</strong>${taskName}
            </div>
            <div class="tooltip-row">
                <strong>📅 起始：</strong>${taskStart}
            </div>
            <div class="tooltip-row">
                <strong>🏁 截止：</strong>${taskEnd}
            </div>
            ${taskNotes ? `
                <div class="tooltip-row tooltip-notes">
                    <strong>📝 備註：</strong>
                    <div class="notes-content">${taskNotes}</div>
                </div>
            ` : ''}
        `;

        // 添加到 body
        document.body.appendChild(tooltip);

        // 定位 tooltip（在滑鼠上方）
        const rect = bar.getBoundingClientRect();
        const tooltipRect = tooltip.getBoundingClientRect();

        let left = rect.left + (rect.width / 2) - (tooltipRect.width / 2);
        let top = rect.top - tooltipRect.height - 10;

        // 防止 tooltip 超出視窗邊界
        if (left < 10) left = 10;
        if (left + tooltipRect.width > window.innerWidth - 10) {
            left = window.innerWidth - tooltipRect.width - 10;
        }
        if (top < 10) {
            // 如果上方空間不足，顯示在下方
            top = rect.bottom + 10;
        }

        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;

        // 添加淡入效果
        setTimeout(() => tooltip.classList.add('show'), 10);
    }

    hideTaskTooltip() {
        const tooltip = document.getElementById('task-tooltip');
        if (tooltip) {
            tooltip.remove();
        }
    }

    attachKeyboardListeners() {
        document.addEventListener('keydown', (e) => {
            if (this.isInputFocused()) return;

            if (e.key === 'a' && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                this.showTaskModal();
            } else if (e.key === 't' && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                if (this.selectedTaskId) {
                    const task = this.getFilteredTasks().find(t => t.id === this.selectedTaskId);
                    if (task) this.showTaskModal(task);
                }
            } else if (e.key === 'd' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                if (this.selectedTaskId) {
                    this.deleteTask(this.selectedTaskId);
                }
            } else if (e.key === 'n' && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                this.showProjectModal();
            } else if (e.key === 'p' && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                this.showProjectModal(this.getCurrentProject());
            } else if (e.key === '?') {
                e.preventDefault();
                this.showShortcutsModal();
            }
        });
    }

    isInputFocused() {
        const active = document.activeElement;
        return active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT';
    }

    // ===== 拖放功能 =====
    startDrag(e, task, bar, onDragStart) {
        const dateRange = this.generateDateRange();
        const pos = this.getTaskPosition(task, dateRange);

        this.draggedTask = task;
        this.draggedBar = bar;
        this.dragOffset = {
            x: e.clientX - pos.left,
            startDate: new Date(task.startDate)
        };
        this.newDates = null; // 儲存拖動後的新日期
        let hasMoved = false;

        bar.classList.add('dragging');

        const handleMouseMove = (e) => {
            if (!hasMoved && onDragStart) {
                onDragStart();
                hasMoved = true;
            }
            this.handleDrag(e, dateRange);
        };

        const handleMouseUp = () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);

            // 儲存最終位置
            if (this.newDates && this.draggedTask) {
                this.updateTask(this.draggedTask.id, {
                    startDate: this.newDates.startDate,
                    endDate: this.newDates.endDate
                });
            }

            bar.classList.remove('dragging');
            this.draggedTask = null;
            this.draggedBar = null;
            this.newDates = null;
            this.render();
            this.attachEventListeners();
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    }

    handleDrag(e, dateRange) {
        if (!this.draggedTask || !this.draggedBar) return;

        const chart = document.getElementById('ganttChart');
        if (!chart) return;

        const rect = chart.getBoundingClientRect();
        const x = e.clientX - rect.left - this.dragOffset.x;
        const daysDiff = Math.round(x / 60);

        const newStartDate = new Date(dateRange[0]);
        newStartDate.setDate(newStartDate.getDate() + daysDiff);

        const originalStart = new Date(this.dragOffset.startDate);
        const originalEnd = new Date(this.draggedTask.endDate);
        const duration = Math.floor((originalEnd - originalStart) / (1000 * 60 * 60 * 24));

        const newEndDate = new Date(newStartDate);
        newEndDate.setDate(newEndDate.getDate() + duration);

        // 儲存新日期，但不立即儲存到資料庫
        this.newDates = {
            startDate: newStartDate.toISOString().split('T')[0],
            endDate: newEndDate.toISOString().split('T')[0]
        };

        // 即時更新任務條的視覺位置
        const newLeft = Math.max(0, x);
        this.draggedBar.style.left = newLeft + 'px';
    }

    // ===== 任務操作 =====
    addTask(taskData) {
        const project = this.getCurrentProject();
        if (!project) return;

        if (project.tasks.length >= 20) {
            alert('每個項目最多只能有 20 個任務');
            return;
        }

        const newTask = {
            id: 'task-' + Date.now(),
            name: taskData.name,
            startDate: taskData.startDate,
            startTime: taskData.startTime,
            endDate: taskData.endDate,
            endTime: taskData.endTime,
            status: taskData.status || 'not-started',
            priority: taskData.priority || 'medium',
            notes: taskData.notes || '',
            order: project.tasks.length
        };

        project.tasks.push(newTask);
        this.saveData();
        this.render();
        this.attachEventListeners();
    }

    updateTask(taskId, updates) {
        const project = this.getCurrentProject();
        if (!project) return;

        const taskIndex = project.tasks.findIndex(t => t.id === taskId);
        if (taskIndex !== -1) {
            project.tasks[taskIndex] = { ...project.tasks[taskIndex], ...updates };
            this.saveData();
        }
    }

    deleteTask(taskId) {
        if (!confirm('確定要刪除這個任務嗎？')) return;

        const project = this.getCurrentProject();
        if (!project) return;

        project.tasks = project.tasks.filter(t => t.id !== taskId);
        this.selectedTaskId = null;
        this.saveData();
        this.render();
        this.attachEventListeners();
    }

    // ===== 項目操作 =====
    addProject(projectData) {
        if (this.projects.length >= 10) {
            alert('最多只能創建 10 個項目');
            return;
        }

        const newProject = {
            id: 'project-' + Date.now(),
            name: projectData.name,
            color: projectData.color || '#F5AFAF',
            createdAt: new Date().toISOString(),
            tasks: []
        };

        this.projects.push(newProject);
        this.currentProjectId = newProject.id;
        this.saveData();
        this.render();
        this.attachEventListeners();
    }

    updateProject(projectId, updates) {
        const projectIndex = this.projects.findIndex(p => p.id === projectId);
        if (projectIndex !== -1) {
            this.projects[projectIndex] = { ...this.projects[projectIndex], ...updates };
            this.saveData();
            this.render();
            this.attachEventListeners();
        }
    }

    deleteProject(projectId) {
        if (this.projects.length === 1) {
            alert('至少需要保留一個項目');
            return;
        }

        this.projects = this.projects.filter(p => p.id !== projectId);
        if (this.currentProjectId === projectId) {
            this.currentProjectId = this.projects[0].id;
        }
        this.saveData();
        this.render();
        this.attachEventListeners();
    }

    // ===== 匯出功能 =====
    exportToExcel() {
        const project = this.getCurrentProject();
        if (!project || !project.tasks || project.tasks.length === 0) {
            alert('目前專案沒有任務可以匯出');
            return;
        }

        // 準備 Excel 資料
        const excelData = [];

        // 表頭
        excelData.push([
            '任務名稱',
            '開始日期',
            '開始時間',
            '截止日期',
            '截止時間',
            '優先級',
            '狀態'
        ]);

        // 任務資料
        project.tasks.forEach(task => {
            const priorityMap = {
                'high': '高',
                'medium': '中',
                'low': '低'
            };

            const statusMap = {
                'not-started': '未開始',
                'in-progress': '進行中',
                'completed': '已完成'
            };

            excelData.push([
                task.name,
                task.startDate || '',
                task.startTime || '',
                task.endDate || '',
                task.endTime || '',
                priorityMap[task.priority] || task.priority,
                statusMap[task.status] || task.status
            ]);
        });

        // 使用 SheetJS 創建工作簿
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(excelData);

        // 設定欄位寬度
        ws['!cols'] = [
            { wch: 30 }, // 任務名稱
            { wch: 12 }, // 開始日期
            { wch: 10 }, // 開始時間
            { wch: 12 }, // 截止日期
            { wch: 10 }, // 截止時間
            { wch: 8 },  // 優先級
            { wch: 10 }  // 狀態
        ];

        // 將工作表添加到工作簿
        XLSX.utils.book_append_sheet(wb, ws, project.name);

        // 生成檔案名稱（使用專案名稱和當前日期）
        const today = new Date();
        const dateStr = today.toISOString().split('T')[0];
        const fileName = `${project.name}_${dateStr}.xlsx`;

        // 下載檔案
        XLSX.writeFile(wb, fileName);
    }

    exportToCSV() {
        const project = this.getCurrentProject();
        if (!project || !project.tasks || project.tasks.length === 0) {
            alert('目前專案沒有任務可以匯出');
            return;
        }

        // 準備 CSV 資料
        const csvRows = [];

        // 表頭
        csvRows.push([
            '任務名稱',
            '開始日期',
            '開始時間',
            '截止日期',
            '截止時間',
            '優先級',
            '狀態'
        ]);

        // 任務資料
        project.tasks.forEach(task => {
            const priorityMap = {
                'high': '高',
                'medium': '中',
                'low': '低'
            };

            const statusMap = {
                'not-started': '未開始',
                'in-progress': '進行中',
                'completed': '已完成'
            };

            csvRows.push([
                task.name,
                task.startDate || '',
                task.startTime || '',
                task.endDate || '',
                task.endTime || '',
                priorityMap[task.priority] || task.priority,
                statusMap[task.status] || task.status
            ]);
        });

        // 將資料轉換為 CSV 格式
        const csvContent = csvRows.map(row => {
            return row.map(cell => {
                // 處理包含逗號、引號或換行的欄位
                const cellStr = String(cell);
                if (cellStr.includes(',') || cellStr.includes('"') || cellStr.includes('\n')) {
                    return '"' + cellStr.replace(/"/g, '""') + '"';
                }
                return cellStr;
            }).join(',');
        }).join('\n');

        // 加入 BOM 以支援 UTF-8 編碼（讓 Excel 和 Google Sheets 正確顯示中文）
        const BOM = '\uFEFF';
        const csvWithBOM = BOM + csvContent;

        // 建立 Blob 並下載
        const blob = new Blob([csvWithBOM], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);

        // 生成檔案名稱
        const today = new Date();
        const dateStr = today.toISOString().split('T')[0];
        const fileName = `${project.name}_${dateStr}.csv`;

        link.setAttribute('href', url);
        link.setAttribute('download', fileName);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    // ===== 時間處理輔助函數 =====
    to12Hour(hour24) {
        const h = parseInt(hour24);
        if (h === 0) return { hour: '12', period: 'AM' };
        if (h < 12) return { hour: String(h).padStart(2, '0'), period: 'AM' };
        if (h === 12) return { hour: '12', period: 'PM' };
        return { hour: String(h - 12).padStart(2, '0'), period: 'PM' };
    }

    to24Hour(hour12, period) {
        let h = parseInt(hour12);
        if (period === 'AM') {
            if (h === 12) return '00';
            return String(h).padStart(2, '0');
        } else {
            if (h === 12) return '12';
            return String(h + 12);
        }
    }

    generateHourOptions(time24) {
        const current = time24 ? this.to12Hour(time24.split(':')[0]) : { hour: '09', period: 'AM' };
        let options = '';
        for (let i = 1; i <= 12; i++) {
            const value = String(i).padStart(2, '0');
            const selected = value === current.hour ? 'selected' : '';
            options += `<option value="${value}" ${selected}>${value}</option>`;
        }
        return options;
    }

    generateMinuteOptions(time24) {
        const current = time24 ? time24.split(':')[1] : '00';
        const minutes = ['00', '15', '30', '45'];
        return minutes.map(m => {
            const selected = m === current ? 'selected' : '';
            return `<option value="${m}" ${selected}>${m}</option>`;
        }).join('');
    }

    generatePeriodOptions(time24) {
        const current = time24 ? this.to12Hour(time24.split(':')[0]).period : 'AM';
        return `
            <option value="AM" ${current === 'AM' ? 'selected' : ''}>上午</option>
            <option value="PM" ${current === 'PM' ? 'selected' : ''}>下午</option>
        `;
    }

    // ===== 對話框 =====
    showTaskModal(task = null) {
        const modal = document.getElementById('modal-container');
        const today = new Date().toISOString().split('T')[0];

        modal.innerHTML = `
            <div class="modal-overlay">
                <div class="modal">
                    <div class="modal-header">
                        <h2 class="modal-title">${task ? '編輯任務' : '新增任務'}</h2>
                        <button class="modal-close" id="closeModal">×</button>
                    </div>
                    <form id="taskForm">
                        <div class="form-group">
                            <label class="form-label">任務名稱 *</label>
                            <input type="text" class="form-input" id="taskName"
                                   value="${task ? this.escapeHtml(task.name) : ''}"
                                   placeholder="輸入任務名稱..." maxlength="100" required>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label class="form-label">起始日期 *</label>
                                <input type="date" class="form-input" id="taskStartDate"
                                       value="${task ? task.startDate : today}" required>
                            </div>
                            <div class="form-group">
                                <label class="form-label">截止日期 *</label>
                                <input type="date" class="form-input" id="taskEndDate"
                                       value="${task ? task.endDate : today}" required>
                            </div>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label class="form-label">起始時間</label>
                                <div class="time-picker">
                                    <select class="time-select" id="taskStartHour">
                                        ${this.generateHourOptions(task?.startTime)}
                                    </select>
                                    <span>:</span>
                                    <select class="time-select" id="taskStartMinute">
                                        ${this.generateMinuteOptions(task?.startTime)}
                                    </select>
                                    <select class="time-select" id="taskStartPeriod">
                                        ${this.generatePeriodOptions(task?.startTime)}
                                    </select>
                                </div>
                            </div>
                            <div class="form-group">
                                <label class="form-label">截止時間</label>
                                <div class="time-picker">
                                    <select class="time-select" id="taskEndHour">
                                        ${this.generateHourOptions(task?.endTime)}
                                    </select>
                                    <span>:</span>
                                    <select class="time-select" id="taskEndMinute">
                                        ${this.generateMinuteOptions(task?.endTime)}
                                    </select>
                                    <select class="time-select" id="taskEndPeriod">
                                        ${this.generatePeriodOptions(task?.endTime)}
                                    </select>
                                </div>
                            </div>
                        </div>
                        <div class="form-group">
                            <label class="form-label">優先級</label>
                            <select class="form-select" id="taskPriority">
                                <option value="high" ${task?.priority === 'high' ? 'selected' : ''}>高</option>
                                <option value="medium" ${task?.priority === 'medium' || !task ? 'selected' : ''}>中</option>
                                <option value="low" ${task?.priority === 'low' ? 'selected' : ''}>低</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label class="form-label">備註</label>
                            <textarea class="form-input" id="taskNotes"
                                      placeholder="輸入任務備註..."
                                      rows="3"
                                      maxlength="500"
                                      style="resize: vertical; min-height: 80px;">${task?.notes || ''}</textarea>
                        </div>
                        <div class="modal-actions">
                            <button type="button" class="btn btn-secondary" id="cancelTask">取消</button>
                            <button type="submit" class="btn btn-primary">${task ? '儲存' : '新增'}</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        document.getElementById('closeModal').addEventListener('click', () => this.closeModal());
        document.getElementById('cancelTask').addEventListener('click', () => this.closeModal());
        document.querySelector('.modal-overlay').addEventListener('click', (e) => {
            if (e.target.classList.contains('modal-overlay')) this.closeModal();
        });

        document.getElementById('taskForm').addEventListener('submit', (e) => {
            e.preventDefault();

            // 獲取時間並轉換為24小時制
            const startHour24 = this.to24Hour(
                document.getElementById('taskStartHour').value,
                document.getElementById('taskStartPeriod').value
            );
            const startTime24 = `${startHour24}:${document.getElementById('taskStartMinute').value}`;

            const endHour24 = this.to24Hour(
                document.getElementById('taskEndHour').value,
                document.getElementById('taskEndPeriod').value
            );
            const endTime24 = `${endHour24}:${document.getElementById('taskEndMinute').value}`;

            const formData = {
                name: document.getElementById('taskName').value.trim(),
                startDate: document.getElementById('taskStartDate').value,
                startTime: startTime24,
                endDate: document.getElementById('taskEndDate').value,
                endTime: endTime24,
                status: 'not-started',
                priority: document.getElementById('taskPriority').value,
                notes: document.getElementById('taskNotes').value.trim()
            };

            if (!formData.name) {
                alert('請輸入任務名稱');
                return;
            }

            // 驗證結束日期時間不能早於開始日期時間
            const startDateTime = new Date(`${formData.startDate} ${formData.startTime}`);
            const endDateTime = new Date(`${formData.endDate} ${formData.endTime}`);

            if (endDateTime < startDateTime) {
                alert('截止時間不能早於起始時間');
                return;
            }

            if (task) {
                this.updateTask(task.id, formData);
            } else {
                this.addTask(formData);
            }

            this.closeModal();
        });

        document.getElementById('taskName').focus();
    }

    showProjectModal(project = null) {
        const modal = document.getElementById('modal-container');

        modal.innerHTML = `
            <div class="modal-overlay">
                <div class="modal">
                    <div class="modal-header">
                        <h2 class="modal-title">${project ? '編輯項目' : '新增項目'}</h2>
                        <button class="modal-close" id="closeModal">×</button>
                    </div>
                    <form id="projectForm">
                        <div class="form-group">
                            <label class="form-label">項目名稱 *</label>
                            <input type="text" class="form-input" id="projectName"
                                   value="${project ? this.escapeHtml(project.name) : ''}"
                                   placeholder="輸入項目名稱..." maxlength="50" required>
                        </div>
                        <div class="form-group">
                            <label class="form-label">項目顏色</label>
                            <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 15px;">
                                ${['#F5AFAF', '#F9DFDF', '#FBEFEF', '#F59E0B', '#10B981', '#EF4444'].map(color => `
                                    <div class="color-option" data-color="${color}"
                                         style="width: 40px; height: 40px; border-radius: 8px; background: ${color};
                                                cursor: pointer; border: ${project?.color === color || (!project && color === '#F5AFAF') ? '3px solid #1F2937' : '2px solid #E5E7EB'}">
                                    </div>
                                `).join('')}
                            </div>
                            <div style="display: flex; gap: 10px; align-items: stretch;">
                                <input type="color" class="form-input" id="projectColorPicker"
                                       value="${project ? project.color : '#F5AFAF'}"
                                       style="height: 50px; width: 80px; flex-shrink: 0;">
                                <input type="text" class="form-input color-code-input" id="projectColorCode"
                                       value="${project ? project.color.toUpperCase() : '#F5AFAF'}"
                                       placeholder="#000000" maxlength="7"
                                       style="height: 50px; flex: 1; font-family: monospace; text-transform: uppercase;">
                                <button type="button" class="btn-eyedropper" id="projectColorEyedropper"
                                        style="padding: 10px; border: 1px solid #D1D5DB; background: white;
                                               border-radius: 8px; cursor: pointer; transition: all 0.2s;
                                               height: 50px; min-width: 50px; display: flex; align-items: center; justify-content: center;"
                                        title="使用吸管工具選取顏色">
                                    <img src="icons/svgviewer-output.svg" alt="吸管" style="width: 20px; height: 20px; opacity: 0.7;">
                                </button>
                            </div>
                            <input type="hidden" id="projectColor" value="${project ? project.color : '#F5AFAF'}">
                        </div>
                        <div class="modal-actions">
                            ${project && this.projects.length > 1 ? `
                                <button type="button" class="btn" id="deleteProject"
                                        style="background: #FEE2E2; color: #DC2626;">刪除項目</button>
                            ` : ''}
                            <button type="button" class="btn btn-secondary" id="cancelProject">取消</button>
                            <button type="submit" class="btn btn-primary">${project ? '儲存' : '新增'}</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        // 顏色選擇（預設色塊）
        document.querySelectorAll('.color-option').forEach(option => {
            option.addEventListener('click', () => {
                const color = option.dataset.color;
                document.querySelectorAll('.color-option').forEach(o => {
                    o.style.border = '2px solid #E5E7EB';
                });
                option.style.border = '3px solid #1F2937';
                document.getElementById('projectColor').value = color;
                document.getElementById('projectColorPicker').value = color;
                document.getElementById('projectColorCode').value = color.toUpperCase();
            });
        });

        // 顏色選擇器和色碼輸入框同步
        const colorPicker = document.getElementById('projectColorPicker');
        const colorCode = document.getElementById('projectColorCode');
        const projectColorHidden = document.getElementById('projectColor');

        // 顏色選擇器改變時
        colorPicker.addEventListener('input', () => {
            const color = colorPicker.value;
            colorCode.value = color.toUpperCase();
            projectColorHidden.value = color;
            updatePresetSelection(color);
        });

        // 色碼輸入框改變時
        colorCode.addEventListener('input', () => {
            let value = colorCode.value.trim();
            // 自動添加 # 號
            if (value && !value.startsWith('#')) {
                value = '#' + value;
                colorCode.value = value;
            }
            // 驗證色碼格式
            if (/^#[0-9A-Fa-f]{6}$/.test(value)) {
                colorPicker.value = value;
                projectColorHidden.value = value;
                updatePresetSelection(value);
            }
        });

        // 失焦時驗證
        colorCode.addEventListener('blur', () => {
            let value = colorCode.value.trim();
            if (!value.startsWith('#')) {
                value = '#' + value;
            }
            if (!/^#[0-9A-Fa-f]{6}$/.test(value)) {
                colorCode.value = colorPicker.value.toUpperCase();
            } else {
                colorCode.value = value.toUpperCase();
            }
        });

        // 更新預設色塊選中狀態
        function updatePresetSelection(color) {
            document.querySelectorAll('.color-option').forEach(option => {
                if (option.dataset.color.toUpperCase() === color.toUpperCase()) {
                    option.style.border = '3px solid #1F2937';
                } else {
                    option.style.border = '2px solid #E5E7EB';
                }
            });
        }

        // 吸管工具
        const eyedropperBtn = document.getElementById('projectColorEyedropper');
        eyedropperBtn.addEventListener('click', async () => {
            const color = await this.pickColorWithEyeDropper();
            if (color) {
                colorPicker.value = color;
                colorCode.value = color.toUpperCase();
                projectColorHidden.value = color;
                updatePresetSelection(color);
            }
        });

        // 吸管按鈕 Hover 效果
        eyedropperBtn.addEventListener('mouseenter', () => {
            eyedropperBtn.style.background = '#F3F4F6';
            eyedropperBtn.style.transform = 'scale(1.05)';
            const img = eyedropperBtn.querySelector('img');
            if (img) img.style.opacity = '1';
        });
        eyedropperBtn.addEventListener('mouseleave', () => {
            eyedropperBtn.style.background = 'white';
            eyedropperBtn.style.transform = 'scale(1)';
            const img = eyedropperBtn.querySelector('img');
            if (img) img.style.opacity = '0.7';
        });

        document.getElementById('closeModal').addEventListener('click', () => this.closeModal());
        document.getElementById('cancelProject').addEventListener('click', () => this.closeModal());

        if (project && this.projects.length > 1) {
            document.getElementById('deleteProject').addEventListener('click', () => {
                if (confirm('確定要刪除這個項目嗎？所有任務也會被刪除。')) {
                    this.deleteProject(project.id);
                    this.closeModal();
                }
            });
        }

        document.querySelector('.modal-overlay').addEventListener('click', (e) => {
            if (e.target.classList.contains('modal-overlay')) this.closeModal();
        });

        document.getElementById('projectForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const formData = {
                name: document.getElementById('projectName').value.trim(),
                color: document.getElementById('projectColor').value
            };

            if (!formData.name) {
                alert('請輸入項目名稱');
                return;
            }

            if (project) {
                this.updateProject(project.id, formData);
            } else {
                this.addProject(formData);
            }

            this.closeModal();
        });

        document.getElementById('projectName').focus();
    }

    showColorSettingsModal() {
        const modal = document.getElementById('modal-container');

        // 獲取當前顏色設定和自動配色設定
        const root = document.documentElement;
        const getCurrentColor = (varName) => {
            return getComputedStyle(root).getPropertyValue(varName).trim() || '';
        };

        // 從 storage 獲取自動配色設定
        chrome.storage.local.get(['autoColorScheme'], (result) => {
            const autoColorEnabled = result.autoColorScheme || false;
            this.renderColorSettingsModal(getCurrentColor, autoColorEnabled);
        });
    }

    renderColorSettingsModal(getCurrentColor, autoColorEnabled) {
        const modal = document.getElementById('modal-container');

        // 建立顏色選擇器 HTML（包含吸管按鈕和色碼輸入框）
        const createColorPicker = (id, label, defaultValue) => `
            <div class="form-group">
                <label class="form-label">${label}</label>
                <div style="display: flex; gap: 10px; align-items: stretch;">
                    <input type="color" class="form-input" id="${id}"
                           value="${defaultValue}" style="height: 50px; width: 80px; flex-shrink: 0;">
                    <input type="text" class="form-input color-code-input" id="${id}-code"
                           value="${defaultValue}" placeholder="#000000" maxlength="7"
                           style="height: 50px; flex: 1; font-family: monospace; text-transform: uppercase;">
                    <button type="button" class="btn-eyedropper" data-target="${id}"
                            style="padding: 10px; border: 1px solid #D1D5DB; background: white;
                                   border-radius: 8px; cursor: pointer; transition: all 0.2s;
                                   height: 50px; min-width: 50px; display: flex; align-items: center; justify-content: center;"
                            title="使用吸管工具選取顏色">
                        <img src="icons/svgviewer-output.svg" alt="吸管" style="width: 20px; height: 20px; opacity: 0.7;">
                    </button>
                </div>
            </div>
        `;

        modal.innerHTML = `
            <div class="modal-overlay">
                <div class="modal" style="min-width: 500px; max-width: 600px;">
                    <div class="modal-header">
                        <h2 class="modal-title">🎨 顏色設定</h2>
                        <button class="modal-close" id="closeModal">×</button>
                    </div>
                    <div style="max-height: 500px; overflow-y: auto; padding-right: 10px;">
                        <div class="form-group" style="background: #F9FAFB; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
                            <label style="display: flex; align-items: center; cursor: pointer; font-size: 14px; color: #374151;">
                                <input type="checkbox" id="autoColorScheme" ${autoColorEnabled ? 'checked' : ''}
                                       style="margin-right: 10px; width: 18px; height: 18px; cursor: pointer;">
                                <span style="font-weight: 600;">啟用自動配色</span>
                            </label>
                            <p style="margin: 8px 0 0 28px; font-size: 12px; color: #6B7280;">
                                當您更改任一顏色時，系統將自動運用色環理論生成協調的配色方案
                            </p>
                        </div>
                        ${createColorPicker('headerBgStart', 'Header 背景色（起始）', getCurrentColor('--header-bg-start'))}
                        ${createColorPicker('headerBgEnd', 'Header 背景色（結束）', getCurrentColor('--header-bg-end'))}
                        ${createColorPicker('headerText', 'Header 文字顏色', getCurrentColor('--header-text'))}
                        ${createColorPicker('btnPrimaryBg', '按鈕背景色', getCurrentColor('--btn-primary-bg'))}
                        ${createColorPicker('btnPrimaryText', '按鈕文字顏色', getCurrentColor('--btn-primary-text'))}
                        ${createColorPicker('sidebarBg', '側邊欄背景色', getCurrentColor('--sidebar-bg'))}
                        ${createColorPicker('ganttBg', '甘特圖背景色', getCurrentColor('--gantt-bg'))}
                    </div>
                    <div class="modal-actions">
                        <button type="button" class="btn" id="resetColors"
                                style="background: #FEE2E2; color: #DC2626;">重置為預設</button>
                        <button type="button" class="btn btn-secondary" id="cancelColors">取消</button>
                        <button type="button" class="btn btn-primary" id="saveColors">儲存</button>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('closeModal').addEventListener('click', () => this.closeModal());
        document.getElementById('cancelColors').addEventListener('click', () => this.closeModal());

        // 追蹤最後修改的顏色
        let lastChangedColor = getCurrentColor('--header-bg-end');
        // 防止自動配色觸發循環的標記
        let isApplyingAutoColor = false;

        // 綁定顏色選擇器和色碼輸入框的同步
        const syncColorInputs = (colorInputId) => {
            const colorInput = document.getElementById(colorInputId);
            const codeInput = document.getElementById(colorInputId + '-code');

            // 顏色選擇器改變時更新色碼輸入框
            colorInput.addEventListener('input', () => {
                codeInput.value = colorInput.value.toUpperCase();
                // 記錄最後修改的顏色
                lastChangedColor = colorInput.value;

                // 如果自動配色已啟用且不在自動配色過程中，立即觸發配色生成
                const autoCheckbox = document.getElementById('autoColorScheme');
                if (!isApplyingAutoColor && autoCheckbox && autoCheckbox.checked && /^#[0-9A-Fa-f]{6}$/.test(lastChangedColor)) {
                    applyAutoColorScheme(lastChangedColor);
                }
            });

            // 色碼輸入框改變時更新顏色選擇器
            codeInput.addEventListener('input', () => {
                let value = codeInput.value.trim();
                // 自動添加 # 號
                if (value && !value.startsWith('#')) {
                    value = '#' + value;
                    codeInput.value = value;
                }
                // 驗證色碼格式
                if (/^#[0-9A-Fa-f]{6}$/.test(value)) {
                    colorInput.value = value;
                    // 記錄最後修改的顏色
                    lastChangedColor = value;

                    // 如果自動配色已啟用且不在自動配色過程中，立即觸發配色生成
                    const autoCheckbox = document.getElementById('autoColorScheme');
                    if (!isApplyingAutoColor && autoCheckbox && autoCheckbox.checked) {
                        applyAutoColorScheme(value);
                    }
                }
            });

            // 失焦時驗證並修正
            codeInput.addEventListener('blur', () => {
                let value = codeInput.value.trim();
                if (!value.startsWith('#')) {
                    value = '#' + value;
                }
                if (!/^#[0-9A-Fa-f]{6}$/.test(value)) {
                    // 如果格式不正確，恢復為顏色選擇器的值
                    codeInput.value = colorInput.value.toUpperCase();
                } else {
                    codeInput.value = value.toUpperCase();
                }
            });
        };

        // 為所有顏色選擇器綁定同步
        ['headerBgStart', 'headerBgEnd', 'headerText', 'btnPrimaryBg', 'btnPrimaryText', 'sidebarBg', 'ganttBg'].forEach(id => {
            syncColorInputs(id);
        });

        // 自動配色邏輯
        const applyAutoColorScheme = (baseColor) => {
            // 設置標記，防止觸發循環
            isApplyingAutoColor = true;

            const scheme = this.generateColorScheme(baseColor);

            // 更新所有顏色選擇器
            const updateColorInput = (id, value) => {
                const input = document.getElementById(id);
                const codeInput = document.getElementById(id + '-code');
                if (input && codeInput) {
                    input.value = value;
                    codeInput.value = value.toUpperCase();
                }
            };

            updateColorInput('headerBgStart', scheme.headerBgStart);
            updateColorInput('headerBgEnd', scheme.headerBgEnd);
            updateColorInput('headerText', scheme.headerText);
            updateColorInput('btnPrimaryBg', scheme.btnPrimaryBg);
            updateColorInput('btnPrimaryText', scheme.btnPrimaryText);
            // 不更新 sidebarBg 和 ganttBg，保留用戶手動設定的值

            // 清除標記
            isApplyingAutoColor = false;
        };

        // 監聽自動配色勾選框的變化
        const autoCheckbox = document.getElementById('autoColorScheme');
        autoCheckbox.addEventListener('change', () => {
            if (autoCheckbox.checked) {
                // 當勾選時，使用最後修改的顏色作為基準生成配色方案
                if (/^#[0-9A-Fa-f]{6}$/.test(lastChangedColor)) {
                    applyAutoColorScheme(lastChangedColor);
                }
            }
        });

        // 綁定所有吸管按鈕
        document.querySelectorAll('.btn-eyedropper').forEach(btn => {
            btn.addEventListener('click', async () => {
                const targetId = btn.getAttribute('data-target');
                const color = await this.pickColorWithEyeDropper();
                if (color) {
                    const colorInput = document.getElementById(targetId);
                    const codeInput = document.getElementById(targetId + '-code');
                    colorInput.value = color;
                    codeInput.value = color.toUpperCase();

                    // 手動觸發 input 事件以啟動自動配色
                    const event = new Event('input', { bubbles: true });
                    colorInput.dispatchEvent(event);
                }
            });

            // Hover 效果
            btn.addEventListener('mouseenter', () => {
                btn.style.background = '#F3F4F6';
                btn.style.transform = 'scale(1.05)';
                const img = btn.querySelector('img');
                if (img) img.style.opacity = '1';
            });
            btn.addEventListener('mouseleave', () => {
                btn.style.background = 'white';
                btn.style.transform = 'scale(1)';
                const img = btn.querySelector('img');
                if (img) img.style.opacity = '0.7';
            });
        });

        document.getElementById('resetColors').addEventListener('click', () => {
            if (confirm('確定要重置為預設顏色嗎？')) {
                this.resetColorSettings();
                this.closeModal();
            }
        });

        document.getElementById('saveColors').addEventListener('click', () => {
            // 使用 headerBgEnd 作為主題色的基礎
            const baseColor = document.getElementById('headerBgEnd').value;
            const colors = {
                primaryColor: baseColor,
                primaryLight: this.lightenColor(baseColor, 20),
                primaryDark: this.darkenColor(baseColor, 20),
                headerBgStart: document.getElementById('headerBgStart').value,
                headerBgEnd: baseColor,
                headerText: document.getElementById('headerText').value,
                btnPrimaryBg: document.getElementById('btnPrimaryBg').value,
                btnPrimaryText: document.getElementById('btnPrimaryText').value,
                sidebarBg: document.getElementById('sidebarBg').value,
                ganttBg: document.getElementById('ganttBg').value
            };
            this.saveColorSettings(colors);

            // 儲存自動配色設定
            const autoColorEnabled = document.getElementById('autoColorScheme').checked;
            chrome.storage.local.set({ autoColorScheme: autoColorEnabled });

            this.closeModal();
        });

        document.querySelector('.modal-overlay').addEventListener('click', (e) => {
            if (e.target.classList.contains('modal-overlay')) this.closeModal();
        });
    }

    // 使用 EyeDropper API 選取顏色
    async pickColorWithEyeDropper() {
        // 檢查瀏覽器是否支援 EyeDropper API
        if (!window.EyeDropper) {
            alert('您的瀏覽器不支援吸管工具功能。\n請使用 Chrome 95+ 或其他支援 EyeDropper API 的瀏覽器。');
            return null;
        }

        try {
            const eyeDropper = new EyeDropper();
            const result = await eyeDropper.open();
            return result.sRGBHex;
        } catch (error) {
            // 用戶取消選擇
            if (error.name !== 'AbortError') {
                console.error('吸管工具錯誤:', error);
            }
            return null;
        }
    }

    showShortcutsModal() {
        const modal = document.getElementById('modal-container');
        const shortcuts = [
            { key: 'A', desc: '新增任務' },
            { key: 'T', desc: '編輯選中的任務' },
            { key: 'Ctrl+D', desc: '刪除選中的任務' },
            { key: 'P', desc: '編輯項目' },
            { key: 'N', desc: '新增項目' },
            { key: 'Esc', desc: '關閉對話框' },
            { key: '?', desc: '顯示/隱藏快捷鍵' }
        ];

        modal.innerHTML = `
            <div class="modal-overlay">
                <div class="modal">
                    <div class="modal-header">
                        <h2 class="modal-title">⌨️ 快捷鍵</h2>
                        <button class="modal-close" id="closeModal">×</button>
                    </div>
                    <div>
                        ${shortcuts.map(s => `
                            <div class="shortcut-item">
                                <span class="shortcut-key">${s.key}</span>
                                <span>${s.desc}</span>
                            </div>
                        `).join('')}
                    </div>
                    <div class="modal-actions">
                        <button class="btn btn-primary" id="closeShortcuts">關閉</button>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('closeModal').addEventListener('click', () => this.closeModal());
        document.getElementById('closeShortcuts').addEventListener('click', () => this.closeModal());
        document.querySelector('.modal-overlay').addEventListener('click', (e) => {
            if (e.target.classList.contains('modal-overlay')) this.closeModal();
        });
    }

    closeModal() {
        document.getElementById('modal-container').innerHTML = '';
        this.render();
        this.attachEventListeners();
    }

    // ===== 工具函數 =====
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // RGB 轉 HSL
    rgbToHsl(r, g, b) {
        r /= 255;
        g /= 255;
        b /= 255;

        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        let h, s, l = (max + min) / 2;

        if (max === min) {
            h = s = 0;
        } else {
            const d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

            switch (max) {
                case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
                case g: h = ((b - r) / d + 2) / 6; break;
                case b: h = ((r - g) / d + 4) / 6; break;
            }
        }

        return [h * 360, s * 100, l * 100];
    }

    // HSL 轉 RGB
    hslToRgb(h, s, l) {
        h /= 360;
        s /= 100;
        l /= 100;

        let r, g, b;

        if (s === 0) {
            r = g = b = l;
        } else {
            const hue2rgb = (p, q, t) => {
                if (t < 0) t += 1;
                if (t > 1) t -= 1;
                if (t < 1/6) return p + (q - p) * 6 * t;
                if (t < 1/2) return q;
                if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
                return p;
            };

            const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
            const p = 2 * l - q;

            r = hue2rgb(p, q, h + 1/3);
            g = hue2rgb(p, q, h);
            b = hue2rgb(p, q, h - 1/3);
        }

        return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
    }

    // Hex 轉 RGB
    hexToRgb(hex) {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16)
        } : null;
    }

    // RGB 轉 Hex
    rgbToHex(r, g, b) {
        const toHex = (n) => {
            const hex = Math.round(n).toString(16);
            return hex.length === 1 ? '0' + hex : hex;
        };
        return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    }

    // 色環旋轉（返回新的 Hex 顏色）
    rotateHue(hexColor, degrees) {
        const rgb = this.hexToRgb(hexColor);
        const [h, s, l] = this.rgbToHsl(rgb.r, rgb.g, rgb.b);
        const newH = (h + degrees + 360) % 360;
        const [r, g, b] = this.hslToRgb(newH, s, l);
        return this.rgbToHex(r, g, b);
    }

    // 調整亮度
    adjustLightness(hexColor, amount) {
        const rgb = this.hexToRgb(hexColor);
        const [h, s, l] = this.rgbToHsl(rgb.r, rgb.g, rgb.b);

        let newL;
        if (amount > 0) {
            // 變亮：使用剩餘空間的比例，避免過亮變成白色
            const remaining = 100 - l;
            const percentage = Math.min(amount / 100, 0.8); // 最多使用 80% 的剩餘空間
            newL = l + (remaining * percentage);
        } else {
            // 變暗：直接減少
            newL = l + amount;
        }

        newL = Math.max(0, Math.min(100, newL));
        const [r, g, b] = this.hslToRgb(h, s, newL);
        return this.rgbToHex(r, g, b);
    }

    // 計算對比色（用於文字顏色）
    getContrastColor(hexColor) {
        const rgb = this.hexToRgb(hexColor);
        // 使用 YIQ 公式計算亮度
        const yiq = ((rgb.r * 299) + (rgb.g * 587) + (rgb.b * 114)) / 1000;
        return yiq >= 128 ? '#000000' : '#FFFFFF';
    }

    // 生成環形配色方案
    generateColorScheme(baseColor) {
        // 使用類似色配色（色環上相鄰的顏色）
        const btnBg = this.adjustLightness(baseColor, 40); // 很亮的版本
        return {
            headerBgStart: this.adjustLightness(this.rotateHue(baseColor, -15), 10), // 稍微往左旋轉，變亮
            headerBgEnd: baseColor,
            headerText: this.getContrastColor(baseColor),
            btnPrimaryBg: btnBg,
            btnPrimaryText: this.getContrastColor(btnBg) // 按鈕文字使用與按鈕背景對比的顏色
            // 注意：不自動生成 sidebarBg 和 ganttBg，保留用戶手動設定的值
        };
    }

    // 將顏色變暗
    darkenColor(color, percent) {
        // 移除 # 符號
        const hex = color.replace('#', '');

        // 轉換為 RGB
        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);

        // 減少亮度
        const darkenR = Math.max(0, Math.floor(r * (100 - percent) / 100));
        const darkenG = Math.max(0, Math.floor(g * (100 - percent) / 100));
        const darkenB = Math.max(0, Math.floor(b * (100 - percent) / 100));

        // 轉回十六進位
        const toHex = (n) => {
            const hex = n.toString(16);
            return hex.length === 1 ? '0' + hex : hex;
        };

        return `#${toHex(darkenR)}${toHex(darkenG)}${toHex(darkenB)}`;
    }

    // 將顏色變亮
    lightenColor(color, percent) {
        // 移除 # 符號
        const hex = color.replace('#', '');

        // 轉換為 RGB
        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);

        // 增加亮度
        const lightenR = Math.min(255, Math.floor(r + (255 - r) * (percent / 100)));
        const lightenG = Math.min(255, Math.floor(g + (255 - g) * (percent / 100)));
        const lightenB = Math.min(255, Math.floor(b + (255 - b) * (percent / 100)));

        // 轉回十六進位
        const toHex = (n) => {
            const hex = n.toString(16);
            return hex.length === 1 ? '0' + hex : hex;
        };

        return `#${toHex(lightenR)}${toHex(lightenG)}${toHex(lightenB)}`;
    }
}

// 初始化應用
document.addEventListener('DOMContentLoaded', () => {
    new GanttApp();
});
