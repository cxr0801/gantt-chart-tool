const { useState, useEffect, useRef, useCallback } = React;

// 主應用組件
function App() {
    const [projects, setProjects] = useState([]);
    const [currentProjectId, setCurrentProjectId] = useState(null);
    const [selectedTaskId, setSelectedTaskId] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [viewDate, setViewDate] = useState(new Date());
    const [showTaskModal, setShowTaskModal] = useState(false);
    const [showProjectModal, setShowProjectModal] = useState(false);
    const [editingTask, setEditingTask] = useState(null);
    const [showShortcuts, setShowShortcuts] = useState(false);

    // 加載數據
    useEffect(() => {
        loadData();
    }, []);

    const loadData = () => {
        chrome.storage.local.get(['projects', 'currentProjectId'], (result) => {
            if (result.projects && result.projects.length > 0) {
                setProjects(result.projects);
                setCurrentProjectId(result.currentProjectId || result.projects[0].id);
            } else {
                // 創建默認項目
                const defaultProject = {
                    id: 'project-' + Date.now(),
                    name: '我的第一個項目',
                    color: '#667EEA',
                    createdAt: new Date().toISOString(),
                    tasks: []
                };
                setProjects([defaultProject]);
                setCurrentProjectId(defaultProject.id);
                saveData([defaultProject], defaultProject.id);
            }
        });
    };

    const saveData = (updatedProjects, updatedCurrentProjectId) => {
        chrome.storage.local.set({
            projects: updatedProjects || projects,
            currentProjectId: updatedCurrentProjectId || currentProjectId
        });
    };

    // 獲取當前項目
    const currentProject = projects.find(p => p.id === currentProjectId);

    // 任務操作
    const addTask = (taskData) => {
        if (!currentProject) return;

        // 檢查任務數量限制
        if (currentProject.tasks.length >= 20) {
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
            order: currentProject.tasks.length
        };

        const updatedProjects = projects.map(p => {
            if (p.id === currentProjectId) {
                return { ...p, tasks: [...p.tasks, newTask] };
            }
            return p;
        });

        setProjects(updatedProjects);
        saveData(updatedProjects);
        setShowTaskModal(false);
    };

    const updateTask = (taskId, updates) => {
        const updatedProjects = projects.map(p => {
            if (p.id === currentProjectId) {
                return {
                    ...p,
                    tasks: p.tasks.map(t => t.id === taskId ? { ...t, ...updates } : t)
                };
            }
            return p;
        });

        setProjects(updatedProjects);
        saveData(updatedProjects);
    };

    const deleteTask = (taskId) => {
        if (!confirm('確定要刪除這個任務嗎？')) return;

        const updatedProjects = projects.map(p => {
            if (p.id === currentProjectId) {
                return {
                    ...p,
                    tasks: p.tasks.filter(t => t.id !== taskId)
                };
            }
            return p;
        });

        setProjects(updatedProjects);
        saveData(updatedProjects);
        setSelectedTaskId(null);
    };

    const editTask = (task) => {
        setEditingTask(task);
        setShowTaskModal(true);
    };

    const saveEditedTask = (taskData) => {
        if (editingTask) {
            updateTask(editingTask.id, taskData);
            setEditingTask(null);
            setShowTaskModal(false);
        } else {
            addTask(taskData);
        }
    };

    // 項目操作
    const addProject = (projectData) => {
        // 檢查項目數量限制
        if (projects.length >= 10) {
            alert('最多只能創建 10 個項目');
            return;
        }

        const newProject = {
            id: 'project-' + Date.now(),
            name: projectData.name,
            color: projectData.color || '#667EEA',
            createdAt: new Date().toISOString(),
            tasks: []
        };

        const updatedProjects = [...projects, newProject];
        setProjects(updatedProjects);
        setCurrentProjectId(newProject.id);
        saveData(updatedProjects, newProject.id);
        setShowProjectModal(false);
    };

    const updateProject = (projectId, updates) => {
        const updatedProjects = projects.map(p =>
            p.id === projectId ? { ...p, ...updates } : p
        );
        setProjects(updatedProjects);
        saveData(updatedProjects);
    };

    const deleteProject = (projectId) => {
        if (projects.length === 1) {
            alert('至少需要保留一個項目');
            return;
        }

        if (!confirm('確定要刪除這個項目嗎？所有任務也會被刪除。')) return;

        const updatedProjects = projects.filter(p => p.id !== projectId);
        setProjects(updatedProjects);

        if (currentProjectId === projectId) {
            setCurrentProjectId(updatedProjects[0].id);
            saveData(updatedProjects, updatedProjects[0].id);
        } else {
            saveData(updatedProjects);
        }
        setShowProjectModal(false);
    };

    // 快捷鍵處理
    useEffect(() => {
        const handleKeyPress = (e) => {
            // A - 添加任務
            if (e.key === 'a' && !e.ctrlKey && !e.metaKey && !isInputFocused()) {
                e.preventDefault();
                setEditingTask(null);
                setShowTaskModal(true);
            }
            // T - 編輯任務
            else if (e.key === 't' && !e.ctrlKey && !e.metaKey && !isInputFocused()) {
                e.preventDefault();
                if (selectedTaskId) {
                    const task = currentProject?.tasks.find(t => t.id === selectedTaskId);
                    if (task) editTask(task);
                }
            }
            // Ctrl+D - 刪除任務
            else if (e.key === 'd' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                if (selectedTaskId) {
                    deleteTask(selectedTaskId);
                }
            }
            // P - 編輯項目
            else if (e.key === 'p' && !e.ctrlKey && !e.metaKey && !isInputFocused()) {
                e.preventDefault();
                setShowProjectModal(true);
            }
            // N - 新項目
            else if (e.key === 'n' && !e.ctrlKey && !e.metaKey && !isInputFocused()) {
                e.preventDefault();
                if (projects.length < 10) {
                    setShowProjectModal(true);
                }
            }
            // Tab - 下一個任務
            else if (e.key === 'Tab' && !e.shiftKey && !isInputFocused()) {
                e.preventDefault();
                selectNextTask(1);
            }
            // Shift+Tab - 上一個任務
            else if (e.key === 'Tab' && e.shiftKey && !isInputFocused()) {
                e.preventDefault();
                selectNextTask(-1);
            }
            // Escape - 關閉對話框
            else if (e.key === 'Escape') {
                setShowTaskModal(false);
                setShowProjectModal(false);
                setShowShortcuts(false);
            }
            // ? - 顯示快捷鍵
            else if (e.key === '?' && !isInputFocused()) {
                setShowShortcuts(!showShortcuts);
            }
        };

        window.addEventListener('keydown', handleKeyPress);
        return () => window.removeEventListener('keydown', handleKeyPress);
    }, [selectedTaskId, projects, currentProjectId, showShortcuts]);

    const isInputFocused = () => {
        const activeElement = document.activeElement;
        return activeElement.tagName === 'INPUT' ||
               activeElement.tagName === 'TEXTAREA' ||
               activeElement.tagName === 'SELECT';
    };

    const selectNextTask = (direction) => {
        if (!currentProject || !currentProject.tasks.length) return;

        const tasks = currentProject.tasks;
        const currentIndex = tasks.findIndex(t => t.id === selectedTaskId);

        let nextIndex;
        if (currentIndex === -1) {
            nextIndex = direction > 0 ? 0 : tasks.length - 1;
        } else {
            nextIndex = (currentIndex + direction + tasks.length) % tasks.length;
        }

        setSelectedTaskId(tasks[nextIndex].id);
    };

    // 過濾任務
    const filteredTasks = currentProject?.tasks.filter(task =>
        task.name.toLowerCase().includes(searchQuery.toLowerCase())
    ) || [];

    return (
        <div className="app-container">
            <Header
                viewDate={viewDate}
                setViewDate={setViewDate}
                onAddTask={() => { setEditingTask(null); setShowTaskModal(true); }}
                onShowShortcuts={() => setShowShortcuts(!showShortcuts)}
            />

            <div className="main-content">
                <Sidebar
                    projects={projects}
                    currentProjectId={currentProjectId}
                    setCurrentProjectId={(id) => {
                        setCurrentProjectId(id);
                        saveData(projects, id);
                    }}
                    tasks={filteredTasks}
                    selectedTaskId={selectedTaskId}
                    setSelectedTaskId={setSelectedTaskId}
                    onEditTask={editTask}
                    onDeleteTask={deleteTask}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    onAddProject={() => setShowProjectModal(true)}
                />

                <GanttChart
                    tasks={filteredTasks}
                    viewDate={viewDate}
                    onUpdateTask={updateTask}
                    selectedTaskId={selectedTaskId}
                    setSelectedTaskId={setSelectedTaskId}
                />
            </div>

            {showTaskModal && (
                <TaskModal
                    task={editingTask}
                    onSave={saveEditedTask}
                    onClose={() => {
                        setShowTaskModal(false);
                        setEditingTask(null);
                    }}
                />
            )}

            {showProjectModal && (
                <ProjectModal
                    projects={projects}
                    currentProject={currentProject}
                    onSave={addProject}
                    onUpdate={updateProject}
                    onDelete={deleteProject}
                    onClose={() => setShowProjectModal(false)}
                />
            )}

            {showShortcuts && (
                <ShortcutsPanel onClose={() => setShowShortcuts(false)} />
            )}
        </div>
    );
}

// 頂部欄組件
function Header({ viewDate, setViewDate, onAddTask, onShowShortcuts }) {
    return (
        <header className="app-header">
            <div className="app-title">
                <div className="app-icon">📊</div>
                <span>甘特圖排程表</span>
            </div>

            <div className="header-actions">
                <div className="date-picker-wrapper">
                    <span>📅</span>
                    <input
                        type="date"
                        className="date-picker"
                        value={viewDate.toISOString().split('T')[0]}
                        onChange={(e) => setViewDate(new Date(e.target.value))}
                    />
                </div>

                <button className="btn btn-secondary" onClick={onShowShortcuts}>
                    ⌨️ 快捷鍵
                </button>

                <button className="btn btn-primary" onClick={onAddTask}>
                    + 新增任務
                </button>
            </div>
        </header>
    );
}

// 側邊欄組件
function Sidebar({
    projects,
    currentProjectId,
    setCurrentProjectId,
    tasks,
    selectedTaskId,
    setSelectedTaskId,
    onEditTask,
    onDeleteTask,
    searchQuery,
    setSearchQuery,
    onAddProject
}) {
    const currentProject = projects.find(p => p.id === currentProjectId);

    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <div className="project-selector">
                    <select
                        className="project-select"
                        value={currentProjectId || ''}
                        onChange={(e) => setCurrentProjectId(e.target.value)}
                    >
                        {projects.map(project => (
                            <option key={project.id} value={project.id}>
                                {project.name}
                            </option>
                        ))}
                    </select>
                    <button className="btn-icon" onClick={onAddProject} title="新增項目 (N)">
                        ➕
                    </button>
                </div>

                {currentProject && currentProject.tasks.length >= 15 && (
                    <div className="limit-warning">
                        ⚠️ 任務數量: {currentProject.tasks.length}/20
                    </div>
                )}

                <div className="search-box">
                    <span className="search-icon">🔍</span>
                    <input
                        type="text"
                        className="search-input"
                        placeholder="搜索任務..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
            </div>

            <div className="task-list-container">
                <div className="task-table">
                    <div className="task-table-header">
                        <div>排序</div>
                        <div>任務名稱</div>
                        <div>截止日期</div>
                        <div>刪除</div>
                    </div>

                    {tasks.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-state-icon">📋</div>
                            <div>
                                {searchQuery ? '沒有找到匹配的任務' : '還沒有任務，按 A 鍵新增'}
                            </div>
                        </div>
                    ) : (
                        tasks.map((task) => (
                            <div
                                key={task.id}
                                className={`task-row ${selectedTaskId === task.id ? 'selected' : ''}`}
                                onClick={() => setSelectedTaskId(task.id)}
                                onDoubleClick={() => onEditTask(task)}
                            >
                                <div className={`task-priority priority-${task.priority}`}>
                                    {task.priority === 'high' ? 'H' : task.priority === 'medium' ? 'M' : 'L'}
                                </div>
                                <div className="task-name">{task.name}</div>
                                <div className="task-date">
                                    {new Date(task.endDate).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })}
                                </div>
                                <button
                                    className="task-delete"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onDeleteTask(task.id);
                                    }}
                                    title="刪除 (Ctrl+D)"
                                >
                                    🗑️
                                </button>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </aside>
    );
}

// 甘特圖組件
function GanttChart({ tasks, viewDate, onUpdateTask, selectedTaskId, setSelectedTaskId }) {
    const [draggedTask, setDraggedTask] = useState(null);
    const [dragOffset, setDragOffset] = useState({ x: 0, startDate: null });
    const chartRef = useRef(null);

    // 生成日期範圍（前後各顯示 30 天）
    const generateDateRange = () => {
        const dates = [];
        const start = new Date(viewDate);
        start.setDate(start.getDate() - 15);

        for (let i = 0; i < 60; i++) {
            const date = new Date(start);
            date.setDate(date.getDate() + i);
            dates.push(date);
        }

        return dates;
    };

    const dateRange = generateDateRange();

    // 計算任務條的位置
    const getTaskPosition = (task) => {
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
    };

    // 拖放處理
    const handleMouseDown = (e, task) => {
        e.preventDefault();
        setDraggedTask(task);
        const pos = getTaskPosition(task);
        setDragOffset({
            x: e.clientX - pos.left,
            startDate: new Date(task.startDate)
        });
    };

    const handleMouseMove = useCallback((e) => {
        if (!draggedTask) return;

        const chart = chartRef.current;
        if (!chart) return;

        const rect = chart.getBoundingClientRect();
        const x = e.clientX - rect.left - dragOffset.x;
        const daysDiff = Math.round(x / 60);

        const newStartDate = new Date(dateRange[0]);
        newStartDate.setDate(newStartDate.getDate() + daysDiff);

        const originalStart = new Date(dragOffset.startDate);
        const originalEnd = new Date(draggedTask.endDate);
        const duration = Math.floor((originalEnd - originalStart) / (1000 * 60 * 60 * 24));

        const newEndDate = new Date(newStartDate);
        newEndDate.setDate(newEndDate.getDate() + duration);

        onUpdateTask(draggedTask.id, {
            startDate: newStartDate.toISOString().split('T')[0],
            endDate: newEndDate.toISOString().split('T')[0]
        });
    }, [draggedTask, dragOffset, dateRange, onUpdateTask]);

    const handleMouseUp = useCallback(() => {
        setDraggedTask(null);
    }, []);

    useEffect(() => {
        if (draggedTask) {
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);

            return () => {
                window.removeEventListener('mousemove', handleMouseMove);
                window.removeEventListener('mouseup', handleMouseUp);
            };
        }
    }, [draggedTask, handleMouseMove, handleMouseUp]);

    return (
        <div className="gantt-container">
            <div className="gantt-header">
                <h2 className="gantt-title">甘特圖視圖</h2>
            </div>

            <div className="gantt-chart" ref={chartRef}>
                <div className="gantt-timeline">
                    {dateRange.map((date, index) => {
                        const isToday = date.toDateString() === new Date().toDateString();
                        return (
                            <div key={index} className={`timeline-cell ${isToday ? 'today' : ''}`}>
                                <div className="timeline-date">{date.getDate()}</div>
                                <div className="timeline-month">
                                    {date.toLocaleDateString('zh-TW', { month: 'short' })}
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="gantt-grid">
                    {tasks.map((task, index) => {
                        const pos = getTaskPosition(task);
                        const isSelected = selectedTaskId === task.id;
                        const isDragging = draggedTask?.id === task.id;

                        return (
                            <div key={task.id} className="task-bar-container">
                                <div
                                    className={`task-bar ${isDragging ? 'dragging' : ''} ${isSelected ? 'selected' : ''}`}
                                    style={{
                                        left: `${pos.left}px`,
                                        width: `${pos.width}px`
                                    }}
                                    onMouseDown={(e) => handleMouseDown(e, task)}
                                    onClick={() => setSelectedTaskId(task.id)}
                                >
                                    <div className="task-bar-content">
                                        {task.name}
                                    </div>
                                </div>
                            </div>
                        );
                    })}

                    {tasks.length === 0 && (
                        <div className="empty-state">
                            <div className="empty-state-icon">📊</div>
                            <div>還沒有任務，按 A 鍵新增第一個任務</div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

// 任務對話框
function TaskModal({ task, onSave, onClose }) {
    const [formData, setFormData] = useState({
        name: task?.name || '',
        startDate: task?.startDate || new Date().toISOString().split('T')[0],
        endDate: task?.endDate || new Date().toISOString().split('T')[0],
        status: task?.status || 'not-started',
        priority: task?.priority || 'medium'
    });

    const handleSubmit = (e) => {
        e.preventDefault();

        if (!formData.name.trim()) {
            alert('請輸入任務名稱');
            return;
        }

        if (formData.name.length > 100) {
            alert('任務名稱不能超過 100 個字符');
            return;
        }

        if (new Date(formData.startDate) > new Date(formData.endDate)) {
            alert('開始日期不能晚於截止日期');
            return;
        }

        onSave(formData);
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">{task ? '編輯任務' : '新增任務'}</h2>
                    <button className="modal-close" onClick={onClose}>×</button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label className="form-label">任務名稱 *</label>
                        <input
                            type="text"
                            className="form-input"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            placeholder="輸入任務名稱..."
                            maxLength="100"
                            autoFocus
                        />
                    </div>

                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">開始日期 *</label>
                            <input
                                type="date"
                                className="form-input"
                                value={formData.startDate}
                                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                            />
                        </div>

                        <div className="form-group">
                            <label className="form-label">截止日期 *</label>
                            <input
                                type="date"
                                className="form-input"
                                value={formData.endDate}
                                onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">狀態</label>
                            <select
                                className="form-select"
                                value={formData.status}
                                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                            >
                                <option value="not-started">未開始</option>
                                <option value="in-progress">進行中</option>
                                <option value="completed">已完成</option>
                            </select>
                        </div>

                        <div className="form-group">
                            <label className="form-label">優先級</label>
                            <select
                                className="form-select"
                                value={formData.priority}
                                onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                            >
                                <option value="high">高</option>
                                <option value="medium">中</option>
                                <option value="low">低</option>
                            </select>
                        </div>
                    </div>

                    <div className="modal-actions">
                        <button type="button" className="btn btn-secondary" onClick={onClose}>
                            取消
                        </button>
                        <button type="submit" className="btn btn-primary">
                            {task ? '保存' : '新增'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// 項目對話框
function ProjectModal({ projects, currentProject, onSave, onUpdate, onDelete, onClose }) {
    const [isEditing, setIsEditing] = useState(!!currentProject);
    const [formData, setFormData] = useState({
        name: currentProject?.name || '',
        color: currentProject?.color || '#667EEA'
    });

    const handleSubmit = (e) => {
        e.preventDefault();

        if (!formData.name.trim()) {
            alert('請輸入項目名稱');
            return;
        }

        if (isEditing && currentProject) {
            onUpdate(currentProject.id, formData);
            onClose();
        } else {
            onSave(formData);
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">
                        {isEditing ? '編輯項目' : '新增項目'}
                    </h2>
                    <button className="modal-close" onClick={onClose}>×</button>
                </div>

                {isEditing && (
                    <div style={{ marginBottom: '15px' }}>
                        <button
                            type="button"
                            style={{
                                padding: '8px 16px',
                                background: '#F3F4F6',
                                border: 'none',
                                borderRadius: '6px',
                                fontSize: '13px',
                                cursor: 'pointer'
                            }}
                            onClick={() => {
                                setIsEditing(false);
                                setFormData({ name: '', color: '#667EEA' });
                            }}
                        >
                            + 創建新項目
                        </button>
                    </div>
                )}

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label className="form-label">項目名稱 *</label>
                        <input
                            type="text"
                            className="form-input"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            placeholder="輸入項目名稱..."
                            maxLength="50"
                            autoFocus
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">項目顏色</label>
                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                            {['#667EEA', '#764BA2', '#F59E0B', '#10B981', '#EF4444', '#8B5CF6'].map(color => (
                                <div
                                    key={color}
                                    onClick={() => setFormData({ ...formData, color })}
                                    style={{
                                        width: '40px',
                                        height: '40px',
                                        borderRadius: '8px',
                                        background: color,
                                        cursor: 'pointer',
                                        border: formData.color === color ? '3px solid #1F2937' : '2px solid #E5E7EB'
                                    }}
                                />
                            ))}
                        </div>
                    </div>

                    <div className="modal-actions">
                        {isEditing && currentProject && projects.length > 1 && (
                            <button
                                type="button"
                                className="btn"
                                style={{ background: '#FEE2E2', color: '#DC2626' }}
                                onClick={() => onDelete(currentProject.id)}
                            >
                                刪除項目
                            </button>
                        )}
                        <button type="button" className="btn btn-secondary" onClick={onClose}>
                            取消
                        </button>
                        <button type="submit" className="btn btn-primary">
                            {isEditing ? '保存' : '新增'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// 快捷鍵面板
function ShortcutsPanel({ onClose }) {
    const shortcuts = [
        { key: 'A', desc: '新增任務' },
        { key: 'T', desc: '編輯選中的任務' },
        { key: 'Ctrl+D', desc: '刪除選中的任務' },
        { key: 'P', desc: '編輯項目' },
        { key: 'N', desc: '新增項目' },
        { key: 'Tab', desc: '選擇下一個任務' },
        { key: 'Shift+Tab', desc: '選擇上一個任務' },
        { key: 'Esc', desc: '關閉對話框' },
        { key: '?', desc: '顯示/隱藏快捷鍵' }
    ];

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">⌨️ 快捷鍵</h2>
                    <button className="modal-close" onClick={onClose}>×</button>
                </div>

                <div>
                    {shortcuts.map((shortcut, index) => (
                        <div key={index} className="shortcut-item">
                            <span className="shortcut-key">{shortcut.key}</span>
                            <span>{shortcut.desc}</span>
                        </div>
                    ))}
                </div>

                <div className="modal-actions">
                    <button className="btn btn-primary" onClick={onClose}>
                        關閉
                    </button>
                </div>
            </div>
        </div>
    );
}

// 渲染應用
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
