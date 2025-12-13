// Popup.js - 彈出窗口邏輯

// 載入顏色設定
function loadColorSettings() {
    chrome.storage.local.get(['colorSettings'], (result) => {
        if (result.colorSettings) {
            const colors = result.colorSettings;
            const root = document.documentElement;

            if (colors.headerBgStart) root.style.setProperty('--header-bg-start', colors.headerBgStart);
            if (colors.headerBgEnd) root.style.setProperty('--header-bg-end', colors.headerBgEnd);
            if (colors.headerText) root.style.setProperty('--header-text', colors.headerText);
            if (colors.btnPrimaryBg) root.style.setProperty('--btn-primary-bg', colors.btnPrimaryBg);
            // 使用按鈕文字顏色，若無則使用 primaryDark 作為後備
            if (colors.btnPrimaryText) {
                root.style.setProperty('--btn-primary-text', colors.btnPrimaryText);
            } else if (colors.primaryDark) {
                root.style.setProperty('--btn-primary-text', colors.primaryDark);
            }
        }
    });
}

// 初始化時載入顏色設定
loadColorSettings();

// 顯示當前日期
function updateCurrentDate() {
    const dateElement = document.getElementById('currentDate');
    const now = new Date();
    const options = { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' };
    dateElement.textContent = now.toLocaleDateString('zh-TW', options);
}

// 加載今日任務
function loadTodayTasks() {
    chrome.storage.local.get(['projects', 'currentProjectId'], (result) => {
        const projects = result.projects || [];
        const currentProjectId = result.currentProjectId;

        let allTasks = [];

        // 收集所有項目的任務
        projects.forEach(project => {
            if (project.tasks) {
                project.tasks.forEach(task => {
                    allTasks.push({ ...task, projectColor: project.color });
                });
            }
        });

        // 篩選今日任務（任務期間包含今天且未完成）
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const todayTasks = allTasks.filter(task => {
            if (task.status === 'completed') return false;

            // 使用台灣時區解析日期
            const parseLocalDate = (dateStr) => {
                const [year, month, day] = dateStr.split('-').map(Number);
                return new Date(year, month - 1, day);
            };

            const startDate = parseLocalDate(task.startDate);
            const endDate = parseLocalDate(task.endDate);

            // 任務期間包含今天（起始 <= 今天 且 截止 >= 今天）
            return startDate <= today && endDate >= today;
        });

        // 按優先級排序
        const priorityOrder = { high: 0, medium: 1, low: 2 };
        todayTasks.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

        displayTasks(todayTasks, 'taskList', 'taskCount', '今天沒有任務');
    });
}

// 加載明日任務
function loadTomorrowTasks() {
    chrome.storage.local.get(['projects', 'currentProjectId'], (result) => {
        const projects = result.projects || [];
        const currentProjectId = result.currentProjectId;

        let allTasks = [];

        // 收集所有項目的任務
        projects.forEach(project => {
            if (project.tasks) {
                project.tasks.forEach(task => {
                    allTasks.push({ ...task, projectColor: project.color });
                });
            }
        });

        // 篩選明日任務（任務期間包含明天且未完成）
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        const tomorrowTasks = allTasks.filter(task => {
            if (task.status === 'completed') return false;

            // 使用台灣時區解析日期
            const parseLocalDate = (dateStr) => {
                const [year, month, day] = dateStr.split('-').map(Number);
                return new Date(year, month - 1, day);
            };

            const startDate = parseLocalDate(task.startDate);
            const endDate = parseLocalDate(task.endDate);

            // 任務期間包含明天（起始 <= 明天 且 截止 >= 明天）
            return startDate <= tomorrow && endDate >= tomorrow;
        });

        // 按優先級排序
        const priorityOrder = { high: 0, medium: 1, low: 2 };
        tomorrowTasks.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

        displayTasks(tomorrowTasks, 'tomorrowTaskList', 'tomorrowTaskCount', '明天沒有任務');
    });
}

// 顯示任務列表
function displayTasks(tasks, taskListId = 'taskList', taskCountId = 'taskCount', emptyMessage = '今天沒有任務') {
    const taskList = document.getElementById(taskListId);
    const taskCount = document.getElementById(taskCountId);

    taskCount.textContent = tasks.length;

    if (tasks.length === 0) {
        taskList.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                    <line x1="16" y1="2" x2="16" y2="6"></line>
                    <line x1="8" y1="2" x2="8" y2="6"></line>
                    <line x1="3" y1="10" x2="21" y2="10"></line>
                    <line x1="8" y1="14" x2="16" y2="14"></line>
                    <line x1="8" y1="18" x2="13" y2="18"></line>
                </svg>
                <div>${emptyMessage}</div>
            </div>
        `;
        return;
    }

    taskList.innerHTML = tasks.map(task => {
        const startDate = new Date(task.startDate);
        const endDate = new Date(task.endDate);
        const startDateStr = `${startDate.getMonth() + 1}/${startDate.getDate()}`;
        const endDateStr = `${endDate.getMonth() + 1}/${endDate.getDate()}`;
        const startTimeStr = task.startTime ? ` ${task.startTime}` : '';
        const endTimeStr = task.endTime ? ` ${task.endTime}` : '';
        const statusClass = `status-${task.priority}`;

        return `
            <div class="task-item">
                <div class="task-status ${statusClass}"></div>
                <div class="task-info">
                    <div class="task-name">${escapeHtml(task.name)}</div>
                    <div class="task-date">${startDateStr}${startTimeStr} ~ ${endDateStr}${endTimeStr}</div>
                </div>
            </div>
        `;
    }).join('');
}

// HTML 轉義
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 轉換24小時制到12小時制
function to12Hour(hour24) {
    const h = parseInt(hour24);
    if (h === 0) return { hour: '12', period: 'AM' };
    if (h < 12) return { hour: String(h).padStart(2, '0'), period: 'AM' };
    if (h === 12) return { hour: '12', period: 'PM' };
    return { hour: String(h - 12).padStart(2, '0'), period: 'PM' };
}

// 轉換12小時制到24小時制
function to24Hour(hour12, period) {
    let h = parseInt(hour12);
    if (period === 'AM') {
        if (h === 12) return '00';
        return String(h).padStart(2, '0');
    } else {
        if (h === 12) return '12';
        return String(h + 12);
    }
}

// 快速新增任務
function setupQuickAdd() {
    const addTaskBtn = document.getElementById('addTaskBtn');
    const quickAddForm = document.getElementById('quickAddForm');
    const saveTaskBtn = document.getElementById('saveTaskBtn');
    const cancelTaskBtn = document.getElementById('cancelTaskBtn');
    const taskNameInput = document.getElementById('taskName');
    const taskNotesInput = document.getElementById('taskNotes');
    const taskStartDateInput = document.getElementById('taskStartDate');
    const taskStartHour = document.getElementById('taskStartHour');
    const taskStartMinute = document.getElementById('taskStartMinute');
    const taskStartPeriod = document.getElementById('taskStartPeriod');
    const taskEndDateInput = document.getElementById('taskEndDate');
    const taskEndHour = document.getElementById('taskEndHour');
    const taskEndMinute = document.getElementById('taskEndMinute');
    const taskEndPeriod = document.getElementById('taskEndPeriod');

    // 設置默認日期為今天，時間為當前時間
    const today = new Date().toISOString().split('T')[0];
    const now = new Date();
    const currentHour12 = to12Hour(now.getHours());
    const currentMinute = Math.floor(now.getMinutes() / 15) * 15; // 四捨五入到最近的15分鐘

    taskStartDateInput.value = today;
    taskStartHour.value = currentHour12.hour;
    taskStartMinute.value = String(currentMinute).padStart(2, '0');
    taskStartPeriod.value = currentHour12.period;
    taskEndDateInput.value = today;
    taskEndHour.value = currentHour12.hour;
    taskEndMinute.value = String(currentMinute).padStart(2, '0');
    taskEndPeriod.value = currentHour12.period;

    addTaskBtn.addEventListener('click', () => {
        quickAddForm.classList.add('show');
        taskNameInput.focus();
    });

    cancelTaskBtn.addEventListener('click', () => {
        quickAddForm.classList.remove('show');
        taskNameInput.value = '';
        taskNotesInput.value = '';
        const resetHour12 = to12Hour(now.getHours());
        const resetMinute = Math.floor(now.getMinutes() / 15) * 15;
        taskStartDateInput.value = today;
        taskStartHour.value = resetHour12.hour;
        taskStartMinute.value = String(resetMinute).padStart(2, '0');
        taskStartPeriod.value = resetHour12.period;
        taskEndDateInput.value = today;
        taskEndHour.value = resetHour12.hour;
        taskEndMinute.value = String(resetMinute).padStart(2, '0');
        taskEndPeriod.value = resetHour12.period;
    });

    saveTaskBtn.addEventListener('click', () => {
        const taskName = taskNameInput.value.trim();
        const taskStartDate = taskStartDateInput.value;
        const taskEndDate = taskEndDateInput.value;

        // 從下拉選單獲取時間並轉換為24小時制
        const startHour24 = to24Hour(taskStartHour.value, taskStartPeriod.value);
        const startTime24 = `${startHour24}:${taskStartMinute.value}`;
        const endHour24 = to24Hour(taskEndHour.value, taskEndPeriod.value);
        const endTime24 = `${endHour24}:${taskEndMinute.value}`;

        if (!taskName) {
            alert('請輸入任務名稱');
            return;
        }

        if (!taskStartDate) {
            alert('請選擇起始日期');
            return;
        }

        if (!taskEndDate) {
            alert('請選擇截止日期');
            return;
        }

        // 驗證結束日期不能早於開始日期
        const startDateTime = new Date(`${taskStartDate} ${startTime24}`);
        const endDateTime = new Date(`${taskEndDate} ${endTime24}`);

        if (endDateTime < startDateTime) {
            alert('截止時間不能早於起始時間');
            return;
        }

        // 儲存任務
        chrome.storage.local.get(['projects', 'currentProjectId'], (result) => {
            const projects = result.projects || [];
            const currentProjectId = result.currentProjectId;

            let targetProject = projects.find(p => p.id === currentProjectId);

            if (!targetProject && projects.length > 0) {
                targetProject = projects[0];
            }

            if (!targetProject) {
                alert('沒有可用的項目，請先創建項目');
                return;
            }

            const newTask = {
                id: 'task-' + Date.now(),
                name: taskName,
                startDate: taskStartDate,
                startTime: startTime24,
                endDate: taskEndDate,
                endTime: endTime24,
                status: 'not-started',
                priority: 'medium',
                notes: taskNotesInput.value.trim(),
                order: targetProject.tasks ? targetProject.tasks.length : 0
            };

            if (!targetProject.tasks) {
                targetProject.tasks = [];
            }

            targetProject.tasks.push(newTask);

            chrome.storage.local.set({ projects }, () => {
                taskNameInput.value = '';
                taskNotesInput.value = '';
                const resetHour12 = to12Hour(now.getHours());
                const resetMinute = Math.floor(now.getMinutes() / 15) * 15;
                taskStartDateInput.value = today;
                taskStartHour.value = resetHour12.hour;
                taskStartMinute.value = String(resetMinute).padStart(2, '0');
                taskStartPeriod.value = resetHour12.period;
                taskEndDateInput.value = today;
                taskEndHour.value = resetHour12.hour;
                taskEndMinute.value = String(resetMinute).padStart(2, '0');
                taskEndPeriod.value = resetHour12.period;
                quickAddForm.classList.remove('show');
                loadTodayTasks();
                loadTomorrowTasks();
            });
        });
    });

    // Enter 鍵儲存
    taskNameInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            saveTaskBtn.click();
        }
    });
}

// 打開完整版
function setupOpenFull() {
    const openFullBtn = document.getElementById('openFullBtn');
    openFullBtn.addEventListener('click', () => {
        chrome.tabs.create({ url: chrome.runtime.getURL('fullpage.html') });
    });
}

// 載入項目列表
function loadProjects() {
    chrome.storage.local.get(['projects', 'currentProjectId'], (result) => {
        const projects = result.projects || [];
        const currentProjectId = result.currentProjectId;
        const projectSelect = document.getElementById('projectSelect');

        if (projects.length === 0) {
            // 如果沒有項目，創建默認項目
            const defaultProject = {
                id: 'project-' + Date.now(),
                name: '我的第一個項目',
                color: '#F5AFAF',
                createdAt: new Date().toISOString(),
                tasks: []
            };
            chrome.storage.local.set({
                projects: [defaultProject],
                currentProjectId: defaultProject.id
            }, () => {
                loadProjects();
            });
            return;
        }

        // 填充項目下拉選單
        projectSelect.innerHTML = projects.map(project => `
            <option value="${project.id}" ${project.id === currentProjectId ? 'selected' : ''}>
                ${escapeHtml(project.name)}
            </option>
        `).join('');
    });
}

// 項目選擇變更
function setupProjectSelector() {
    const projectSelect = document.getElementById('projectSelect');
    projectSelect.addEventListener('change', (e) => {
        chrome.storage.local.set({ currentProjectId: e.target.value }, () => {
            loadTodayTasks();
            loadTomorrowTasks();
        });
    });
}

// 新增項目
function setupAddProject() {
    const addProjectBtn = document.getElementById('addProjectBtn');
    addProjectBtn.addEventListener('click', () => {
        const projectName = prompt('請輸入項目名稱：');
        if (!projectName || !projectName.trim()) return;

        chrome.storage.local.get(['projects'], (result) => {
            const projects = result.projects || [];
            const newProject = {
                id: 'project-' + Date.now(),
                name: projectName.trim(),
                color: '#F5AFAF',
                createdAt: new Date().toISOString(),
                tasks: []
            };

            projects.push(newProject);
            chrome.storage.local.set({
                projects: projects,
                currentProjectId: newProject.id
            }, () => {
                loadProjects();
                loadTodayTasks();
                loadTomorrowTasks();
            });
        });
    });
}

// HTML 轉義（如果還沒有定義）
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    updateCurrentDate();
    loadProjects();
    loadTodayTasks();
    loadTomorrowTasks();
    setupQuickAdd();
    setupOpenFull();
    setupProjectSelector();
    setupAddProject();

    // 每分鐘更新一次日期
    setInterval(updateCurrentDate, 60000);
});
