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
        this.render();
        this.attachEventListeners();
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

        return `
            <div class="task-bar-container">
                <div class="task-bar ${isSelected ? 'selected' : ''}"
                     data-task-id="${task.id}"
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
        });

        // 鍵盤快捷鍵
        this.attachKeyboardListeners();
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

            // 保存最終位置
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

        // 儲存新日期，但不立即保存到資料庫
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
            endDate: taskData.endDate,
            status: taskData.status || 'not-started',
            priority: taskData.priority || 'medium',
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
                        <div class="modal-actions">
                            <button type="button" class="btn btn-secondary" id="cancelTask">取消</button>
                            <button type="submit" class="btn btn-primary">${task ? '保存' : '新增'}</button>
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
                priority: document.getElementById('taskPriority').value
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
                            <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                                ${['#F5AFAF', '#F9DFDF', '#FBEFEF', '#F59E0B', '#10B981', '#EF4444'].map(color => `
                                    <div class="color-option" data-color="${color}"
                                         style="width: 40px; height: 40px; border-radius: 8px; background: ${color};
                                                cursor: pointer; border: ${project?.color === color || (!project && color === '#F5AFAF') ? '3px solid #1F2937' : '2px solid #E5E7EB'}">
                                    </div>
                                `).join('')}
                            </div>
                            <input type="hidden" id="projectColor" value="${project ? project.color : '#F5AFAF'}">
                        </div>
                        <div class="modal-actions">
                            ${project && this.projects.length > 1 ? `
                                <button type="button" class="btn" id="deleteProject"
                                        style="background: #FEE2E2; color: #DC2626;">刪除項目</button>
                            ` : ''}
                            <button type="button" class="btn btn-secondary" id="cancelProject">取消</button>
                            <button type="submit" class="btn btn-primary">${project ? '保存' : '新增'}</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        // 顏色選擇
        document.querySelectorAll('.color-option').forEach(option => {
            option.addEventListener('click', () => {
                document.querySelectorAll('.color-option').forEach(o => {
                    o.style.border = '2px solid #E5E7EB';
                });
                option.style.border = '3px solid #1F2937';
                document.getElementById('projectColor').value = option.dataset.color;
            });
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
}

// 初始化應用
document.addEventListener('DOMContentLoaded', () => {
    new GanttApp();
});
