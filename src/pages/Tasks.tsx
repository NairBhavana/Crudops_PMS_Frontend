
import { useEffect, useState, useRef } from "react";
import { type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
    Search,
    Plus,
    ClipboardList,
    Clock3,
    CircleCheck,
    ListTodo,
    X,
    CalendarDays,
    Users,
    Play,
    Pause,
    RotateCcw,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ArrowLeft,
    Pencil,
    FilePlus2,
} from "lucide-react";
import "./Tasks.css";
import "./TasksResponsive.css";
import { API_URLS, getAuthHeaders } from "../api";

interface Task {
    id: number;
    project: number | null;
    title: string;
    description: string | null;
    parent_task: number | null;
    assigned_to: number;
    assigned_to_name: string;
    assigned_to_username: string;
    created_by_username: string;
    priority: string;
    due_date: string | null;
    status: string;
    time_limit_minutes: number | null;
    started_at: string | null;
    last_resumed_at?: string | null;
    completed_at: string | null;
    total_work_seconds: number;
    is_paused: boolean;
    is_additional_requirement?: boolean;
}

interface Employee {
    id: number;
    employee_id: string;
    username: string;
    first_name: string;
    last_name: string;
}

interface Project {
    id: number;
    project_name: string;
    team_members: any[];
}

interface TaskNavigationState {
    projectId?: number;
    projectName?: string;
    openForm?: boolean;
}

function Tasks() {
    const role = (localStorage.getItem("role") || "")
        .trim()
        .toUpperCase();

    const isStaff = role === "EMPLOYEE" || role === "MANAGER";

    const location = useLocation();
    const navigate = useNavigate();

    const navigationState =
        location.state as TaskNavigationState | null;

    const projectId = navigationState?.projectId;
    const projectName = navigationState?.projectName;
    const openFormFromNavigation = navigationState?.openForm === true;

    const [tasks, setTasks] = useState<Task[]>([]);
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [projectEmployees, setProjectEmployees] = useState<Employee[]>([]);

    const [showForm, setShowForm] = useState(openFormFromNavigation);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [processingTaskId, setProcessingTaskId] = useState<number | null>(null);

    const [editingTask, setEditingTask] = useState<Task | null>(null);

    const [search, setSearch] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const tasksPerPage = 10;
    const [currentTime, setCurrentTime] = useState(Date.now());

    const refreshInProgress = useRef(false);

    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [taskLevel, setTaskLevel] = useState<"PARENT" | "SUBTASK">("PARENT");
    const [parentTask, setParentTask] = useState("");
    const [assignedTo, setAssignedTo] = useState("");
    const [priority, setPriority] = useState("MEDIUM");
    const [dueDate, setDueDate] = useState("");
    const [timeLimitHours, setTimeLimitHours] = useState("");

    const [isAdditionalRequirement, setIsAdditionalRequirement] =
        useState(false);

    const employeeOptions = projectId ? projectEmployees : employees;

    // Normalize backend status values before displaying timer controls.
    const getNormalizedStatus = (status?: string) => {
        const normalized = (status || "")
            .trim()
            .toUpperCase()
            .replace(/[\s-]+/g, "_");

        if (["TODO", "TO_DO", "PENDING", "NOT_STARTED"].includes(normalized)) {
            return "TODO";
        }

        if (["IN_PROGRESS", "INPROGRESS", "ONGOING"].includes(normalized)) {
            return "IN_PROGRESS";
        }

        if (["COMPLETED", "COMPLETE", "DONE"].includes(normalized)) {
            return "COMPLETED";
        }

        return normalized;
    };

    const handleBack = () => {
        if (projectId) {
            navigate("/projects");
        } else {
            navigate(-1);
        }
    };

    const resetForm = () => {
        setTitle("");
        setDescription("");
        setTaskLevel("PARENT");
        setParentTask("");
        setAssignedTo("");
        setPriority("MEDIUM");
        setDueDate("");
        setTimeLimitHours("");
        setIsAdditionalRequirement(false);
        setEditingTask(null);
    };

    const handleCloseForm = () => {
        resetForm();
        setShowForm(false);

        if (projectId) {
            navigate(`/projects/${projectId}`);
        }
    };

    // Fetch tasks without showing the loading screen during automatic refresh.
    const fetchTasks = async (showLoader = true) => {
        if (refreshInProgress.current) {
            return;
        }

        refreshInProgress.current = true;

        try {
            if (showLoader) {
                setLoading(true);
            }

            const endpoint = isStaff
                ? API_URLS.MY_TASKS
                : API_URLS.TASKS;

            const response = await fetch(endpoint, {
                headers: getAuthHeaders(),
            });

            if (!response.ok) {
                throw new Error("Failed to load tasks");
            }

            const data = await response.json();

            setTasks(Array.isArray(data) ? data : data.results || []);
        } catch (error) {
            console.error("Error loading tasks:", error);
        } finally {
            refreshInProgress.current = false;

            if (showLoader) {
                setLoading(false);
            }
        }
    };

    const fetchEmployees = async () => {
        try {
            const response = await fetch(API_URLS.EMPLOYEES, {
                headers: getAuthHeaders(),
            });

            if (!response.ok) {
                throw new Error("Failed to load employees");
            }

            const data = await response.json();

            setEmployees(
                Array.isArray(data)
                    ? data
                    : data.employees || data.results || []
            );
        } catch (error) {
            console.error("Error loading employees:", error);
        }
    };

    const fetchProjectTeamMembers = async () => {
        if (!projectId) {
            setProjectEmployees([]);
            return;
        }

        try {
            const response = await fetch(API_URLS.PROJECTS, {
                headers: getAuthHeaders(),
            });

            if (!response.ok) {
                throw new Error("Failed to load projects");
            }

            const data = await response.json();

            const projects: Project[] = Array.isArray(data)
                ? data
                : data.results || [];

            const project = projects.find(
                (item) => Number(item.id) === Number(projectId)
            );

            if (!project) {
                setProjectEmployees([]);
                return;
            }

            const rawMembers: any[] = project.team_members || [];

            const teamMembers = employees.filter((employee) =>
                rawMembers.some((member: any) => {
                    if (member !== null && typeof member === "object") {
                        return (
                            Number(member.id) === Number(employee.id) ||
                            (member.employee_id &&
                                member.employee_id === employee.employee_id)
                        );
                    }

                    return (
                        Number(member) === Number(employee.id) ||
                        String(member) === String(employee.employee_id)
                    );
                })
            );

            setProjectEmployees(teamMembers);
        } catch (error) {
            console.error("Error loading project team:", error);
            setProjectEmployees([]);
        }
    };

    // Initial loading and automatic backend synchronization every 30 seconds.
    useEffect(() => {
        fetchTasks();
        fetchEmployees();
        setShowForm(openFormFromNavigation);

        const refreshInterval = window.setInterval(() => {
            // Do not refresh while the browser tab is hidden.
            if (document.visibilityState === "visible") {
                fetchTasks(false);
            }
        }, 30000);

        // Refresh immediately when the user returns to the Tasks tab.
        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                fetchTasks(false);
            }
        };

        document.addEventListener(
            "visibilitychange",
            handleVisibilityChange
        );

        return () => {
            window.clearInterval(refreshInterval);

            document.removeEventListener(
                "visibilitychange",
                handleVisibilityChange
            );
        };

        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectId, openFormFromNavigation]);

    // Update the visible timer every second.
    useEffect(() => {
        const timer = window.setInterval(() => {
            setCurrentTime(Date.now());
        }, 1000);

        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        if (projectId && employees.length > 0) {
            fetchProjectTeamMembers();
        } else if (!projectId) {
            setProjectEmployees([]);
        }

        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectId, employees]);

    const handleEditTask = (task: Task) => {
        setEditingTask(task);

        setTitle(task.title || "");
        setDescription(task.description || "");
        setTaskLevel(task.parent_task === null ? "PARENT" : "SUBTASK");
        setParentTask(task.parent_task ? String(task.parent_task) : "");
        setAssignedTo(String(task.assigned_to || ""));
        setPriority(task.priority || "MEDIUM");
        setDueDate(task.due_date || "");
        setTimeLimitHours(
            task.time_limit_minutes !== null &&
                task.time_limit_minutes !== undefined
                ? String(task.time_limit_minutes / 60)
                : ""
        );
        setIsAdditionalRequirement(
            Boolean(task.is_additional_requirement)
        );

        setShowForm(true);
    };

    const handleCreateTask = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        if (!title.trim() || !assignedTo) {
            alert("Please enter task title and select an employee.");
            return;
        }

        if (taskLevel === "SUBTASK" && !parentTask) {
            alert("Please select a Parent Task for the Subtask.");
            return;
        }

        if (isAdditionalRequirement && !projectId) {
            alert("An additional requirement task must belong to a project.");
            return;
        }

        try {
            setSaving(true);

            const requestBody = {
                project: projectId ? Number(projectId) : null,
                title: title.trim(),
                description,
                parent_task:
                    taskLevel === "SUBTASK" && parentTask
                        ? Number(parentTask)
                        : null,
                assigned_to: Number(assignedTo),
                priority,
                due_date: dueDate || null,
                time_limit_minutes: timeLimitHours
                    ? Number(timeLimitHours) * 60
                    : null,
                is_additional_requirement: isAdditionalRequirement,
            };

            const response = await fetch(
                editingTask
                    ? API_URLS.TASK_DETAIL(editingTask.id)
                    : API_URLS.TASKS,
                {
                    method: editingTask ? "PUT" : "POST",
                    headers: getAuthHeaders(),
                    body: JSON.stringify(requestBody),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                console.error("Task save error:", data);
                alert(
                    typeof data === "object"
                        ? JSON.stringify(data)
                        : "Unable to save task."
                );
                return;
            }

            alert(
                editingTask
                    ? "Task updated successfully."
                    : "Task created successfully."
            );

            resetForm();
            setShowForm(false);

            await fetchTasks();

            if (projectId && !editingTask) {
                navigate(`/projects/${projectId}`);
            }
        } catch (error) {
            console.error("Error saving task:", error);
            alert("Unable to save task.");
        } finally {
            setSaving(false);
        }
    };

    const handleTaskAction = async (
        taskId: number,
        action: "start" | "pause" | "resume" | "complete",
        successMessage: string
    ) => {
        if (processingTaskId !== null) return;

        try {
            setProcessingTaskId(taskId);

            const response = await fetch(
                `${API_URLS.TASKS}${taskId}/${action}/`,
                {
                    method: "POST",
                    headers: getAuthHeaders(),
                }
            );

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                alert(
                    data.detail ||
                    data.message ||
                    `Unable to ${action} task.`
                );
                return;
            }

            await fetchTasks();
            alert(successMessage);
        } catch (error) {
            console.error(`Error trying to ${action} task:`, error);
            alert(`Unable to ${action} task.`);
        } finally {
            setProcessingTaskId(null);
        }
    };

    const handleStartTask = (taskId: number) =>
        handleTaskAction(taskId, "start", "Task started successfully.");

    const handlePauseTask = (taskId: number) =>
        handleTaskAction(taskId, "pause", "Task paused successfully.");

    const handleResumeTask = (taskId: number) =>
        handleTaskAction(taskId, "resume", "Task resumed successfully.");

    const handleCompleteTask = (taskId: number) =>
        handleTaskAction(taskId, "complete", "Task stopped and completed successfully.");

    const formatWorkTime = (seconds: number) => {
        const safeSeconds = Math.max(0, seconds || 0);
        const hours = Math.floor(safeSeconds / 3600);
        const minutes = Math.floor((safeSeconds % 3600) / 60);
        const remainingSeconds = safeSeconds % 60;

        return (
            `${String(hours).padStart(2, "0")}:` +
            `${String(minutes).padStart(2, "0")}:` +
            `${String(remainingSeconds).padStart(2, "0")}`
        );
    };

    const getDisplayWorkSeconds = (task: Task) => {
        let seconds = task.total_work_seconds || 0;

        const segmentStart = task.last_resumed_at || task.started_at;

        if (
            getNormalizedStatus(task.status) === "IN_PROGRESS" &&
            !task.is_paused &&
            segmentStart
        ) {
            const startedTime = new Date(segmentStart).getTime();
            const elapsedSeconds = Math.floor(
                (currentTime - startedTime) / 1000
            );

            seconds += Math.max(0, elapsedSeconds);
        }

        return seconds;
    };

    const formatAllottedTime = (minutes: number | null) => {
        if (minutes === null || minutes === undefined) {
            return "Not allotted";
        }

        const hours = minutes / 60;

        return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} ${hours === 1 ? "hour" : "hours"}`;
    };

    const renderTimeTaken = (task: Task) => {
        const status = getNormalizedStatus(task.status);

        if (status === "TODO") {
            return <span className="tasks-worked-empty">Not started</span>;
        }

        const workedSeconds = getDisplayWorkSeconds(task);
        const isRunning = status === "IN_PROGRESS" && !task.is_paused;
        const isPaused = status === "IN_PROGRESS" && task.is_paused;

        const allottedSeconds = task.time_limit_minutes
            ? task.time_limit_minutes * 60
            : null;

        const isOverLimit =
            allottedSeconds !== null && workedSeconds > allottedSeconds;

        const stateClass = isRunning
            ? "running"
            : isPaused
                ? "paused"
                : "done";

        const stateLabel = isRunning
            ? "Running"
            : isPaused
                ? "Paused"
                : "Completed";

        return (
            <div className="tasks-worked-cell">
                <strong
                    className={`tasks-worked-value ${isOverLimit ? "over-limit" : ""}`}
                >
                    {formatWorkTime(workedSeconds)}
                </strong>

                <span className={`tasks-worked-state ${stateClass}`}>
                    {stateLabel}
                </span>

                {isOverLimit && (
                    <span className="tasks-worked-over">Over time limit</span>
                )}
            </div>
        );
    };

    const projectTasks = projectId
        ? tasks.filter(
            (task) => Number(task.project) === Number(projectId)
        )
        : tasks;

    const filteredTasks = projectTasks.filter((task) => {
        const searchText = search.toLowerCase();

        return (
            task.title?.toLowerCase().includes(searchText) ||
            task.description?.toLowerCase().includes(searchText) ||
            task.assigned_to_name?.toLowerCase().includes(searchText) ||
            task.assigned_to_username?.toLowerCase().includes(searchText) ||
            task.priority?.toLowerCase().includes(searchText) ||
            task.status?.toLowerCase().includes(searchText)
        );
    });

    const totalPages = Math.ceil(filteredTasks.length / tasksPerPage);
    const startIndex = (currentPage - 1) * tasksPerPage;

    const currentTasks = filteredTasks.slice(
        startIndex,
        startIndex + tasksPerPage
    );

    const parentTaskOptions = projectTasks.filter(
        (task) => task.parent_task === null
    );

    const totalTaskCount = projectTasks.length;

    const completedTaskCount = projectTasks.filter(
        (task) => getNormalizedStatus(task.status) === "COMPLETED"
    ).length;

    const inProgressTaskCount = projectTasks.filter(
        (task) => getNormalizedStatus(task.status) === "IN_PROGRESS"
    ).length;

    const todoTaskCount = projectTasks.filter(
        (task) => getNormalizedStatus(task.status) === "TODO"
    ).length;

    const getPriorityClass = (value: string) =>
        value?.toLowerCase().replace(/\s+/g, "-") || "medium";

    const getStatusClass = (value: string) =>
        getNormalizedStatus(value).toLowerCase() || "todo";

    const getStatusLabel = (value: string) => {
        switch (getNormalizedStatus(value)) {
            case "IN_PROGRESS":
                return "In Progress";
            case "COMPLETED":
                return "Completed";
            case "TODO":
                return "To Do";
            default:
                return value?.replace(/_/g, " ") || "Unknown";
        }
    };

    const renderTimerActions = (task: Task) => {
        const status = getNormalizedStatus(task.status);
        const isProcessing = processingTaskId === task.id;

        if (status === "COMPLETED") {
            return (
                <span className="timer-completed-label">
                    <CheckCircle2 size={14} />
                    Completed
                </span>
            );
        }

        if (status === "TODO") {
            return (
                <button
                    type="button"
                    className="timer-start"
                    disabled={isProcessing || processingTaskId !== null}
                    onClick={() => handleStartTask(task.id)}
                >
                    <Play size={14} />
                    {isProcessing ? "Starting..." : "Start"}
                </button>
            );
        }

        if (status === "IN_PROGRESS" && task.is_paused) {
            return (
                <div className="tasks-timer-actions">
                    <button
                        type="button"
                        className="timer-start"
                        disabled={isProcessing || processingTaskId !== null}
                        onClick={() => handleResumeTask(task.id)}
                    >
                        <RotateCcw size={14} />
                        {isProcessing ? "Resuming..." : "Resume"}
                    </button>

                    <button
                        type="button"
                        className="timer-complete"
                        disabled={isProcessing || processingTaskId !== null}
                        onClick={() => handleCompleteTask(task.id)}
                    >
                        <CheckCircle2 size={14} />
                        Stop
                    </button>
                </div>
            );
        }

        if (status === "IN_PROGRESS") {
            return (
                <div className="tasks-timer-actions">
                    <button
                        type="button"
                        className="timer-pause"
                        disabled={isProcessing || processingTaskId !== null}
                        onClick={() => handlePauseTask(task.id)}
                    >
                        <Pause size={14} />
                        {isProcessing ? "Pausing..." : "Pause"}
                    </button>

                    <button
                        type="button"
                        className="timer-complete"
                        disabled={isProcessing || processingTaskId !== null}
                        onClick={() => handleCompleteTask(task.id)}
                    >
                        <CheckCircle2 size={14} />
                        Stop
                    </button>
                </div>
            );
        }

        return (
            <span className="tasks-worked-empty">
                Status: {getStatusLabel(task.status)}
            </span>
        );
    };

    return (
        <div className="tasks-page tasks-responsive">
            <div className="tasks-content">
                <div className="tasks-page-header">
                    <div className="tasks-heading">
                        <button
                            type="button"
                            className="tasks-back-button"
                            onClick={handleBack}
                            aria-label="Back"
                        >
                            <ArrowLeft size={21} />
                        </button>

                        <div className="tasks-heading-icon">
                            <ClipboardList size={23} />
                        </div>

                        <div>
                            <span className="tasks-eyebrow">WORKSPACE</span>
                            <h1>
                                {projectId
                                    ? projectName || "Project Tasks"
                                    : "Tasks"}
                            </h1>
                            <p>
                                {projectId
                                    ? "Track and manage tasks for this project."
                                    : "Organize work, track progress and manage your team's tasks."}
                            </p>
                        </div>
                    </div>

                    {!isStaff && (
                        <button
                            type="button"
                            className="tasks-add-button"
                            onClick={() => {
                                resetForm();
                                setShowForm(true);
                            }}
                        >
                            <Plus size={18} />
                            Add Task
                        </button>
                    )}
                </div>

                <div className="tasks-summary-grid">
                    <div className="tasks-summary-card">
                        <div className="tasks-summary-icon total">
                            <ClipboardList size={20} />
                        </div>
                        <div>
                            <span>Total Tasks</span>
                            <strong>{totalTaskCount}</strong>
                        </div>
                    </div>

                    <div className="tasks-summary-card">
                        <div className="tasks-summary-icon progress">
                            <Clock3 size={20} />
                        </div>
                        <div>
                            <span>In Progress</span>
                            <strong>{inProgressTaskCount}</strong>
                        </div>
                    </div>

                    <div className="tasks-summary-card">
                        <div className="tasks-summary-icon completed">
                            <CircleCheck size={20} />
                        </div>
                        <div>
                            <span>Completed</span>
                            <strong>{completedTaskCount}</strong>
                        </div>
                    </div>

                    <div className="tasks-summary-card">
                        <div className="tasks-summary-icon todo">
                            <ListTodo size={20} />
                        </div>
                        <div>
                            <span>To Do</span>
                            <strong>{todoTaskCount}</strong>
                        </div>
                    </div>
                </div>

                <section className="tasks-table-card">
                    <div className="tasks-table-header">
                        <div className="tasks-table-title">
                            <h2>Task List</h2>
                            <p>
                                {filteredTasks.length}{" "}
                                {filteredTasks.length === 1 ? "task" : "tasks"} found
                            </p>
                        </div>

                        <div className="tasks-search-wrapper">
                            <Search size={17} />
                            <input
                                type="text"
                                placeholder="Search tasks..."
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setCurrentPage(1);
                                }}
                            />

                            {search && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch("");
                                        setCurrentPage(1);
                                    }}
                                    aria-label="Clear search"
                                >
                                    <X size={15} />
                                </button>
                            )}
                        </div>
                    </div>

                    {loading ? (
                        <div className="tasks-loading">
                            <div className="tasks-spinner" />
                            <span>Loading tasks...</span>
                        </div>
                    ) : (
                        <>
                            <div className="tasks-table-scroll">
                                <table className="tasks-table">
                                    <thead>
                                        <tr>
                                            <th>Task Details</th>
                                            <th>Assigned To</th>
                                            <th>Priority</th>
                                            <th>Due Date</th>
                                            <th>Status</th>
                                            <th>Allotted Time</th>
                                            <th>Time Taken</th>
                                            {isStaff && <th>Timer Actions</th>}
                                            {!isStaff && <th>Action</th>}
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {filteredTasks.length === 0 ? (
                                            <tr>
                                                <td colSpan={8}>
                                                    <div className="tasks-no-results">
                                                        <div>
                                                            <ClipboardList size={25} />
                                                        </div>
                                                        <strong>No tasks found</strong>
                                                        <span>
                                                            Try changing your search or add a new task.
                                                        </span>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : (
                                            currentTasks.map((task) => (
                                                <tr key={task.id}>
                                                    <td
                                                        className="tasks-details-cell"
                                                        data-label="Task"
                                                    >
                                                        <strong>{task.title}</strong>
                                                        <span>
                                                            {task.description || "No description"}
                                                        </span>

                                                        {task.is_additional_requirement && (
                                                            <span
                                                                style={{
                                                                    display: "inline-flex",
                                                                    alignItems: "center",
                                                                    gap: "5px",
                                                                    marginTop: "6px",
                                                                    color: "#7c3aed",
                                                                    fontSize: "11px",
                                                                    fontWeight: 600,
                                                                }}
                                                            >
                                                                <FilePlus2 size={13} />
                                                                Additional Requirement
                                                            </span>
                                                        )}
                                                    </td>

                                                    <td data-label="Assigned To">
                                                        <div className="tasks-assignee">
                                                            <div className="tasks-avatar">
                                                                {(task.assigned_to_name ||
                                                                    task.assigned_to_username ||
                                                                    "U")
                                                                    .charAt(0)
                                                                    .toUpperCase()}
                                                            </div>
                                                            <span>
                                                                {task.assigned_to_name ||
                                                                    task.assigned_to_username ||
                                                                    "-"}
                                                            </span>
                                                        </div>
                                                    </td>

                                                    <td data-label="Priority">
                                                        <span
                                                            className={`tasks-priority ${getPriorityClass(task.priority)}`}
                                                        >
                                                            {task.priority}
                                                        </span>
                                                    </td>

                                                    <td data-label="Due Date">
                                                        <div className="tasks-date">
                                                            <CalendarDays size={14} />
                                                            {task.due_date || "—"}
                                                        </div>
                                                    </td>

                                                    <td data-label="Status">
                                                        <span
                                                            className={`tasks-status ${getStatusClass(task.status)}`}
                                                        >
                                                            {getStatusLabel(task.status)}
                                                        </span>
                                                    </td>

                                                    <td
                                                        className="tasks-timer-td"
                                                        data-label="Allotted Time"
                                                    >
                                                        <div className="tasks-timer-cell">
                                                            <strong className="tasks-timer-value">
                                                                {formatAllottedTime(task.time_limit_minutes)}
                                                            </strong>
                                                        </div>
                                                    </td>

                                                    <td
                                                        className="tasks-worked-td"
                                                        data-label="Time Taken"
                                                    >
                                                        {renderTimeTaken(task)}
                                                    </td>

                                                    {isStaff && (
                                                        <td
                                                            className="tasks-timer-action-cell"
                                                            data-label="Timer Actions"
                                                        >
                                                            {renderTimerActions(task)}
                                                        </td>
                                                    )}

                                                    {!isStaff && (
                                                        <td data-label="Action">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleEditTask(task)
                                                                }
                                                                title="Edit Task"
                                                                aria-label={`Edit ${task.title}`}
                                                                style={{
                                                                    display: "inline-flex",
                                                                    alignItems: "center",
                                                                    justifyContent: "center",
                                                                    gap: "6px",
                                                                    padding: "8px 12px",
                                                                    border: "1px solid #dbe3f0",
                                                                    borderRadius: "8px",
                                                                    background: "#ffffff",
                                                                    color: "#334155",
                                                                    fontSize: "12px",
                                                                    fontWeight: 600,
                                                                    cursor: "pointer",
                                                                }}
                                                            >
                                                                <Pencil size={14} />
                                                                Edit
                                                            </button>
                                                        </td>
                                                    )}
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            {totalPages > 1 && (
                                <div className="tasks-pagination">
                                    <span>
                                        Showing {startIndex + 1}–
                                        {Math.min(
                                            startIndex + tasksPerPage,
                                            filteredTasks.length
                                        )}{" "}
                                        of {filteredTasks.length}
                                    </span>

                                    <div>
                                        <button
                                            type="button"
                                            disabled={currentPage === 1}
                                            onClick={() =>
                                                setCurrentPage((page) => page - 1)
                                            }
                                            aria-label="Previous page"
                                        >
                                            <ChevronLeft size={16} />
                                        </button>

                                        {Array.from(
                                            { length: totalPages },
                                            (_, index) => index + 1
                                        ).map((page) => (
                                            <button
                                                type="button"
                                                key={page}
                                                className={
                                                    currentPage === page
                                                        ? "active"
                                                        : ""
                                                }
                                                onClick={() => setCurrentPage(page)}
                                            >
                                                {page}
                                            </button>
                                        ))}

                                        <button
                                            type="button"
                                            disabled={currentPage === totalPages}
                                            onClick={() =>
                                                setCurrentPage((page) => page + 1)
                                            }
                                            aria-label="Next page"
                                        >
                                            <ChevronRight size={16} />
                                        </button>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </section>

                {showForm && (
                    <div
                        className="task-form-container"
                        onMouseDown={(event) => {
                            if (event.target === event.currentTarget) {
                                handleCloseForm();
                            }
                        }}
                    >
                        <form
                            className="task-form"
                            onSubmit={handleCreateTask}
                            onMouseDown={(event) => event.stopPropagation()}
                        >
                            <div className="task-form-header">
                                <div className="task-form-heading-icon">
                                    {editingTask ? (
                                        <Pencil size={20} />
                                    ) : (
                                        <Plus size={20} />
                                    )}
                                </div>

                                <div>
                                    <h3>
                                        {editingTask ? "Edit Task" : "Add New Task"}
                                    </h3>
                                    <p>
                                        {editingTask
                                            ? "Update the task details below."
                                            : "Enter the details to create a task."}
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    className="close-button"
                                    aria-label="Close task form"
                                    title="Close"
                                    onClick={handleCloseForm}
                                >
                                    <X size={19} />
                                </button>
                            </div>

                            <div className="task-form-body">
                                {projectId && (
                                    <div className="form-group">
                                        <label>Project</label>
                                        <input
                                            type="text"
                                            value={projectName || ""}
                                            readOnly
                                        />
                                    </div>
                                )}

                                <div className="form-group">
                                    <label>
                                        Task Title <span>*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={title}
                                        onChange={(e) => setTitle(e.target.value)}
                                        placeholder="Enter task title"
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label>Description</label>
                                    <textarea
                                        value={description}
                                        onChange={(e) =>
                                            setDescription(e.target.value)
                                        }
                                        placeholder="Describe what needs to be done..."
                                        rows={4}
                                    />
                                </div>

                                {projectId && (
                                    <div
                                        className={`additional-requirement-option ${
                                            isAdditionalRequirement ? "selected" : ""
                                        }`}
                                        onClick={() =>
                                            setIsAdditionalRequirement(
                                                (previous) => !previous
                                            )
                                        }
                                        role="checkbox"
                                        aria-checked={isAdditionalRequirement}
                                        tabIndex={0}
                                        onKeyDown={(event) => {
                                            if (
                                                event.key === "Enter" ||
                                                event.key === " "
                                            ) {
                                                event.preventDefault();
                                                setIsAdditionalRequirement(
                                                    (previous) => !previous
                                                );
                                            }
                                        }}
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "13px",
                                            padding: "15px",
                                            margin: "4px 0 18px",
                                            border: isAdditionalRequirement
                                                ? "1.5px solid #8b5cf6"
                                                : "1px solid #e2e8f0",
                                            borderRadius: "12px",
                                            background: isAdditionalRequirement
                                                ? "#f5f3ff"
                                                : "#ffffff",
                                            cursor: "pointer",
                                            transition: "all 0.2s ease",
                                        }}
                                    >
                                        <div
                                            style={{
                                                width: "22px",
                                                height: "22px",
                                                minWidth: "22px",
                                                borderRadius: "6px",
                                                border: isAdditionalRequirement
                                                    ? "2px solid #7c3aed"
                                                    : "2px solid #cbd5e1",
                                                background: isAdditionalRequirement
                                                    ? "#7c3aed"
                                                    : "#ffffff",
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                color: "#ffffff",
                                            }}
                                        >
                                            {isAdditionalRequirement && (
                                                <CheckCircle2 size={15} strokeWidth={3} />
                                            )}
                                        </div>

                                        <div style={{ flex: 1 }}>
                                            <div
                                                style={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: "7px",
                                                    color: "#1e293b",
                                                    fontSize: "14px",
                                                    fontWeight: 700,
                                                }}
                                            >
                                                <FilePlus2
                                                    size={17}
                                                    color="#7c3aed"
                                                />
                                                Additional Requirement
                                            </div>

                                            <p
                                                style={{
                                                    margin: "4px 0 0",
                                                    color: "#64748b",
                                                    fontSize: "12px",
                                                    lineHeight: 1.5,
                                                }}
                                            >
                                                Mark this task if it is outside
                                                the original project scope. It
                                                will also appear in the Accounts
                                                section for invoice and payment
                                                management.
                                            </p>
                                        </div>

                                        <span
                                            style={{
                                                fontSize: "11px",
                                                fontWeight: 700,
                                                color: isAdditionalRequirement
                                                    ? "#7c3aed"
                                                    : "#94a3b8",
                                            }}
                                        >
                                            {isAdditionalRequirement
                                                ? "SELECTED"
                                                : "OPTIONAL"}
                                        </span>
                                    </div>
                                )}

                                <div className="form-group">
                                    <label>Task Level</label>

                                    <div className="task-level-options">
                                        <label className="task-level-radio">
                                            <input
                                                type="radio"
                                                name="taskLevel"
                                                checked={taskLevel === "PARENT"}
                                                onChange={() => {
                                                    setTaskLevel("PARENT");
                                                    setParentTask("");
                                                }}
                                            />
                                            <span>Parent Task</span>
                                        </label>

                                        <label className="task-level-radio">
                                            <input
                                                type="radio"
                                                name="taskLevel"
                                                checked={taskLevel === "SUBTASK"}
                                                onChange={() =>
                                                    setTaskLevel("SUBTASK")
                                                }
                                            />
                                            <span>Subtask</span>
                                        </label>
                                    </div>
                                </div>

                                {taskLevel === "SUBTASK" && (
                                    <div className="form-group">
                                        <label>Parent Task</label>

                                        <select
                                            value={parentTask}
                                            onChange={(e) =>
                                                setParentTask(e.target.value)
                                            }
                                        >
                                            <option value="">
                                                Select Parent Task
                                            </option>

                                            {parentTaskOptions.map((task) => (
                                                <option
                                                    key={task.id}
                                                    value={task.id}
                                                >
                                                    {task.id} - {task.title}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                <div className="form-group">
                                    <label>
                                        Assign Employee <span>*</span>
                                    </label>

                                    <select
                                        className="employee-select"
                                        value={assignedTo}
                                        onChange={(e) =>
                                            setAssignedTo(e.target.value)
                                        }
                                        required
                                    >
                                        <option value="">
                                            Select Employee
                                        </option>

                                        {employeeOptions.map((employee) => (
                                            <option
                                                key={employee.id}
                                                value={employee.id}
                                            >
                                                {employee.first_name}{" "}
                                                {employee.last_name} (
                                                {employee.username})
                                            </option>
                                        ))}
                                    </select>

                                    {employeeOptions.length === 0 && (
                                        <small className="employee-help">
                                            {projectId
                                                ? "No team members found for this project. Add team members to the project first."
                                                : "No employees found."}
                                        </small>
                                    )}

                                    {assignedTo && (
                                        <div className="selected-employees">
                                            {(() => {
                                                const employee =
                                                    employeeOptions.find(
                                                        (item) =>
                                                            item.id === Number(assignedTo)
                                                    );

                                                if (!employee) return null;

                                                return (
                                                    <div className="selected-employee">
                                                        <Users size={14} />
                                                        <span>
                                                            {employee.first_name}{" "}
                                                            {employee.last_name} (
                                                            {employee.username})
                                                        </span>

                                                        <button
                                                            type="button"
                                                            className="remove-employee-btn"
                                                            onClick={() =>
                                                                setAssignedTo("")
                                                            }
                                                        >
                                                            <X size={14} />
                                                        </button>
                                                    </div>
                                                );
                                            })()}
                                        </div>
                                    )}
                                </div>

                                <div className="form-row">
                                    <div className="form-group">
                                        <label>Priority</label>
                                        <select
                                            value={priority}
                                            onChange={(e) =>
                                                setPriority(e.target.value)
                                            }
                                        >
                                            <option value="LOW">Low</option>
                                            <option value="MEDIUM">Medium</option>
                                            <option value="HIGH">High</option>
                                            <option value="URGENT">Urgent</option>
                                        </select>
                                    </div>

                                    <div className="form-group">
                                        <label>Due Date</label>
                                        <input
                                            type="date"
                                            value={dueDate}
                                            onChange={(e) =>
                                                setDueDate(e.target.value)
                                            }
                                        />
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label>Time Limit (Hours)</label>
                                    <input
                                        type="number"
                                        min="0.5"
                                        step="0.5"
                                        value={timeLimitHours}
                                        onChange={(e) =>
                                            setTimeLimitHours(e.target.value)
                                        }
                                        placeholder="Example: 2"
                                    />
                                    <small>
                                        Enter the time limit in hours (e.g. 2 = 2 hours).
                                    </small>
                                </div>
                            </div>

                            <div className="task-form-actions">
                                <button
                                    type="button"
                                    className="cancel-task-btn"
                                    onClick={handleCloseForm}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="create-task-btn"
                                    disabled={saving}
                                >
                                    {editingTask ? (
                                        <Pencil size={16} />
                                    ) : (
                                        <Plus size={16} />
                                    )}
                                    {saving
                                        ? "Saving..."
                                        : editingTask
                                            ? "Save Changes"
                                            : "Create Task"}
                                </button>
                            </div>
                        </form>
                    </div>
                )}
            </div>
        </div>
    );
}

export default Tasks;
