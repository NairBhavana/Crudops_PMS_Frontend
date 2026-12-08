
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    ArrowLeft,
    RefreshCw,
    FolderKanban,
    ClipboardList,
    Coins,
    Search,
    CircleAlert,
} from "lucide-react";

import { API_URLS, getAuthHeaders } from "../api";
import "./EmployeeCoinDetails.css";

// Set to false when you want to display actual API projects and tasks.
const DEMO_MODE = true;

interface EmployeeUser {
    first_name?: string;
    last_name?: string;
    full_name?: string;
    name?: string;
    username?: string;
    employee_name?: string;
}

interface Employee {
    id: number;
    first_name?: string;
    last_name?: string;
    full_name?: string;
    name?: string;
    employee_name?: string;
    username?: string;
    employee_id?: string;
    role?: string;
    user?: EmployeeUser;
    user_details?: EmployeeUser;
    profile?: EmployeeUser;
}

interface Project {
    id: number;
    project_name?: string;
    name?: string;
    title?: string;
    status?: string;
    team_members?: Array<number | string | { id?: number | string }>;
}

interface Task {
    id: number;
    title?: string;
    project?: number | string | {
        id?: number;
        project_name?: string;
        name?: string;
        title?: string;
    } | null;
    assigned_to: number;
    assigned_to_name?: string;
    assigned_to_username?: string;
    status: string;
    priority?: string;
    parent_task: number | null;
    coin_reward?: number;
    coin_eligible?: boolean;
    completed_at?: string;
    due_date?: string;
    updated_at?: string;
}

interface ProjectGroup {
    project: Project;
    tasks: Task[];
}

// --------------------------------------------------
// DUMMY DATA FOR FRONTEND PREVIEW
// --------------------------------------------------

function getDemoProjects(employeeId: number): Project[] {
    return [
        {
            id: 101,
            project_name: "Employee Management System",
            status: "IN_PROGRESS",
            team_members: [employeeId],
        },
        {
            id: 102,
            project_name: "Website Redesign",
            status: "IN_PROGRESS",
            team_members: [employeeId],
        },
        {
            id: 103,
            project_name: "Mobile Application Development",
            status: "IN_PROGRESS",
            team_members: [employeeId],
        },
        {
            id: 104,
            project_name: "Internal Documentation",
            status: "IN_PROGRESS",
            team_members: [employeeId],
        },
    ];
}

function getDemoTasks(employeeId: number): Task[] {
    return [
        // Project 101
        {
            id: 1001,
            title: "Create employee dashboard",
            project: 101,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 25,
        },
        {
            id: 1002,
            title: "Design employee profile page",
            project: 101,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 10,
        },
        {
            id: 1003,
            title: "Fix login validation",
            project: 101,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 1,
        },
        {
            id: 1004,
            title: "Update employee search",
            project: 101,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 5,
        },
        {
            id: 1005,
            title: "Add profile image upload",
            project: 101,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 1,
        },

        // Project 102
        {
            id: 1006,
            title: "Design landing page",
            project: 102,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 50,
        },
        {
            id: 1007,
            title: "Create navigation menu",
            project: 102,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 10,
        },
        {
            id: 1008,
            title: "Update footer section",
            project: 102,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 1,
        },

        // Project 103
        {
            id: 1009,
            title: "Build registration screen",
            project: 103,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 25,
        },
        {
            id: 1010,
            title: "Implement API integration",
            project: 103,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 1,
        },

        // Project 104 has only default-reward tasks.
        // They will not be displayed individually.
        {
            id: 1011,
            title: "Prepare project documentation",
            project: 104,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 1,
        },
        {
            id: 1012,
            title: "Review technical notes",
            project: 104,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 1,
        },

        // Unlinked task example
        {
            id: 1013,
            title: "Complete code review",
            project: null,
            assigned_to: employeeId,
            status: "COMPLETED",
            parent_task: null,
            coin_reward: 15,
        },
    ];
}

function getArray<T>(data: unknown): T[] {
    if (Array.isArray(data)) return data as T[];

    if (data && typeof data === "object") {
        const result = data as Record<string, unknown>;

        for (const key of ["results", "data", "employees", "projects", "tasks"]) {
            if (Array.isArray(result[key])) {
                return result[key] as T[];
            }
        }
    }

    return [];
}

function getEmployeeFromResponse(
    data: unknown,
    employeeId: number
): Employee | null {
    if (!data || typeof data !== "object") return null;

    if (Array.isArray(data)) {
        const matchingEmployee = data.find(
            (item) =>
                item &&
                typeof item === "object" &&
                Number((item as Record<string, unknown>).id) === employeeId
        );

        return matchingEmployee
            ? (matchingEmployee as Employee)
            : null;
    }

    const result = data as Record<string, unknown>;

    if (result.id !== undefined) {
        if (Number(result.id) !== employeeId) return null;
        return result as unknown as Employee;
    }

    for (const key of [
        "employee",
        "data",
        "result",
        "employee_details",
        "profile",
    ]) {
        const nested = result[key];

        if (nested && typeof nested === "object") {
            const employee = getEmployeeFromResponse(nested, employeeId);
            if (employee) return employee;
        }
    }

    return null;
}

function getProjectId(value: Task["project"]): number | null {
    if (value === null || value === undefined) return null;

    if (typeof value === "object") {
        const id = Number(value.id);
        return Number.isFinite(id) && id > 0 ? id : null;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function getProjectName(project: Project): string {
    return (
        project.project_name ||
        project.name ||
        project.title ||
        `Project #${project.id}`
    );
}

function getTeamMemberIds(project: Project): number[] {
    if (!Array.isArray(project.team_members)) return [];

    return project.team_members
        .map((member) => {
            if (typeof member === "object" && member !== null) {
                return Number(member.id);
            }

            return Number(member);
        })
        .filter((id) => Number.isFinite(id) && id > 0);
}

function getEmployeeName(employee: Employee): string {
    const relatedUser =
        employee.user ||
        employee.user_details ||
        employee.profile;

    const firstName =
        employee.first_name ||
        relatedUser?.first_name ||
        "";

    const lastName =
        employee.last_name ||
        relatedUser?.last_name ||
        "";

    const combinedName = `${firstName} ${lastName}`.trim();

    const name =
        employee.full_name ||
        employee.employee_name ||
        employee.name ||
        relatedUser?.full_name ||
        relatedUser?.employee_name ||
        relatedUser?.name ||
        combinedName ||
        employee.username ||
        relatedUser?.username;

    return name?.trim() || `Employee ${employee.id}`;
}

function EmployeeCoinDetails() {
    const { employeeId: employeeIdParam } = useParams<{
        employeeId: string;
    }>();

    const navigate = useNavigate();
    const employeeId = Number(employeeIdParam);

    const [employee, setEmployee] = useState<Employee | null>(null);
    const [projects, setProjects] = useState<Project[]>([]);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [searchTerm, setSearchTerm] = useState("");

    const loadDetails = useCallback(async (isRefresh = false) => {
        if (!Number.isSafeInteger(employeeId) || employeeId <= 0) {
            setError("Invalid employee ID.");
            setLoading(false);
            return;
        }

        try {
            if (isRefresh) {
                setRefreshing(true);
            } else {
                setLoading(true);
            }

            setError("");

            const employeeResponse = await fetch(
                API_URLS.EMPLOYEE_DETAIL(employeeId),
                {
                    headers: getAuthHeaders(),
                }
            );

            const employeeData = await employeeResponse.json();

            if (!employeeResponse.ok) {
                throw new Error(
                    employeeData.error || "Unable to load employee details."
                );
            }

            const employeeRecord = getEmployeeFromResponse(
                employeeData,
                employeeId
            );

            if (!employeeRecord) {
                throw new Error("Employee record not found.");
            }

            setEmployee(employeeRecord);

            if (DEMO_MODE) {
                setProjects(getDemoProjects(employeeId));
                setTasks(getDemoTasks(employeeId));
            } else {
                const [projectResponse, taskResponse] = await Promise.all([
                    fetch(API_URLS.PROJECTS, {
                        headers: getAuthHeaders(),
                    }),
                    fetch(API_URLS.TASKS, {
                        headers: getAuthHeaders(),
                    }),
                ]);

                const [projectData, taskData] = await Promise.all([
                    projectResponse.json(),
                    taskResponse.json(),
                ]);

                if (!projectResponse.ok) {
                    throw new Error(
                        projectData.error || "Unable to load projects."
                    );
                }

                if (!taskResponse.ok) {
                    throw new Error(
                        taskData.error || "Unable to load tasks."
                    );
                }

                setProjects(getArray<Project>(projectData));
                setTasks(getArray<Task>(taskData));
            }
        } catch (err) {
            console.error("Employee coin details error:", err);

            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load employee details."
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [employeeId]);

    useEffect(() => {
        loadDetails();
    }, [loadDetails]);

    const employeeTasks = useMemo(
        () =>
            tasks.filter(
                (task) => Number(task.assigned_to) === employeeId
            ),
        [tasks, employeeId]
    );

    const projectGroups = useMemo<ProjectGroup[]>(() => {
        const taskProjectIds = new Set(
            employeeTasks
                .map((task) => getProjectId(task.project))
                .filter((id): id is number => id !== null)
        );

        const membershipProjectIds = new Set(
            projects
                .filter((project) =>
                    getTeamMemberIds(project).includes(employeeId)
                )
                .map((project) => Number(project.id))
        );

        const employeeProjectIds = new Set([
            ...taskProjectIds,
            ...membershipProjectIds,
        ]);

        return projects
            .filter((project) =>
                employeeProjectIds.has(Number(project.id))
            )
            .map((project) => ({
                project,
                tasks: employeeTasks.filter(
                    (task) =>
                        getProjectId(task.project) === Number(project.id)
                ),
            }))
            .sort((a, b) =>
                getProjectName(a.project).localeCompare(
                    getProjectName(b.project)
                )
            );
    }, [projects, employeeTasks, employeeId]);

    const tasksWithoutProject = useMemo(
        () =>
            employeeTasks.filter(
                (task) => getProjectId(task.project) === null
            ),
        [employeeTasks]
    );

    // Count all parent-task rewards, including hidden 1-coin tasks.
    const totalCoins = employeeTasks.reduce((total, task) => {
        if (task.parent_task !== null) return total;

        return total + Math.max(0, Number(task.coin_reward || 0));
    }, 0);

    // Only parent tasks with rewards greater than one coin are displayed.
    const getVisibleTasks = (taskList: Task[]) =>
        taskList.filter(
            (task) =>
                task.parent_task === null &&
                Number(task.coin_reward || 0) > 1
        );

    const filteredProjectGroups = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();

        if (!query) return projectGroups;

        return projectGroups
            .map((group) => ({
                ...group,
                tasks: group.tasks.filter((task) =>
                    (task.title || `Task #${task.id}`)
                        .toLowerCase()
                        .includes(query)
                ),
            }))
            .filter(
                (group) =>
                    getProjectName(group.project).toLowerCase().includes(query) ||
                    group.tasks.length > 0
            );
    }, [projectGroups, searchTerm]);

    const filteredUnlinkedTasks = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();

        if (!query) return tasksWithoutProject;

        return tasksWithoutProject.filter((task) =>
            (task.title || `Task #${task.id}`)
                .toLowerCase()
                .includes(query)
        );
    }, [tasksWithoutProject, searchTerm]);

    const renderTask = (task: Task) => {
        const reward = Math.max(0, Number(task.coin_reward || 0));

        // Default 1-coin tasks and subtasks are not shown.
        if (task.parent_task !== null || reward <= 1) {
            return null;
        }

        return (
            <article className="ecd-task-row" key={task.id}>
                <div className="ecd-task-content">
                    <h4>{task.title || `Task #${task.id}`}</h4>
                </div>

                <div className="ecd-task-reward earned">
                    <Coins size={14} />
                    <strong>{reward.toLocaleString("en-IN")}</strong>
                    <span>coins</span>
                </div>
            </article>
        );
    };

    const renderProject = (group: ProjectGroup) => {
        const { project, tasks: projectTasks } = group;
        const visibleTasks = getVisibleTasks(projectTasks);

        return (
            <article className="ecd-project-card" key={project.id}>
                <div className="ecd-project-top">
                    <div className="ecd-project-symbol">
                        <FolderKanban size={16} />
                    </div>

                    <div className="ecd-project-heading">
                        <h3>{getProjectName(project)}</h3>
                    </div>
                </div>

                {visibleTasks.length === 0 ? (
                    <div className="ecd-no-tasks">
                        No additional coin rewards assigned in this project.
                    </div>
                ) : (
                    <div className="ecd-task-list">
                        {visibleTasks.map(renderTask)}
                    </div>
                )}
            </article>
        );
    };

    if (loading) {
        return (
            <main className="employee-coin-details-page">
                <div className="ecd-loading">
                    <div className="ecd-spinner" />
                    <h3>Preparing employee overview</h3>
                    <p>Please wait while we gather the latest details.</p>
                </div>
            </main>
        );
    }

    if (error || !employee) {
        return (
            <main className="employee-coin-details-page">
                <button
                    type="button"
                    className="ecd-back-button"
                    onClick={() => navigate("/coin-assignment")}
                >
                    <ArrowLeft size={16} />
                    Back to Coin Management
                </button>

                <div className="ecd-error">
                    <CircleAlert size={23} />

                    <div>
                        <h3>Unable to load employee details</h3>
                        <p>{error || "Employee record not found."}</p>
                    </div>

                    <button type="button" onClick={() => loadDetails()}>
                        Try again
                    </button>
                </div>
            </main>
        );
    }

    const employeeName = getEmployeeName(employee);

    return (
        <main className="employee-coin-details-page">
            <div className="ecd-page-topbar">
                <button
                    type="button"
                    className="ecd-back-button"
                    onClick={() => navigate("/coin-assignment")}
                >
                    <ArrowLeft size={16} />
                    <span>Coin Management</span>
                </button>

                <button
                    type="button"
                    className="ecd-refresh-button"
                    onClick={() => loadDetails(true)}
                    disabled={refreshing}
                >
                    <RefreshCw
                        size={15}
                        className={refreshing ? "ecd-rotating" : ""}
                    />
                    {refreshing ? "Refreshing..." : "Refresh"}
                </button>
            </div>

            <section className="ecd-hero">
                <div className="ecd-hero-main">
                    <div className="ecd-hero-label">
                        <span className="ecd-label-dot" />
                        EMPLOYEE REWARD PROFILE
                    </div>

                    <div className="ecd-identity">
                        <div className="ecd-avatar">
                            {employeeName.charAt(0).toUpperCase()}
                        </div>

                        <div className="ecd-identity-info">
                            <h1>{employeeName}</h1>
                        </div>
                    </div>

                    <p className="ecd-hero-description">
                        Track project participation, assigned work and coin
                        rewards in one place.
                    </p>
                </div>

                <div className="ecd-coin-panel">
                    <div className="ecd-coin-panel-icon">
                        <Coins size={20} />
                    </div>

                    <div className="ecd-coin-panel-content">
                        <span className="ecd-coin-caption">
                            TOTAL COINS ASSIGNED
                        </span>

                        <strong>
                            {totalCoins.toLocaleString("en-IN")}
                        </strong>

                        <span className="ecd-coin-footnote">
                            Includes all parent task rewards
                        </span>
                    </div>
                </div>
            </section>

            {DEMO_MODE && (
                <div className="ecd-demo-notice">
                    <strong>Demo preview:</strong> Sample project and task
                    data is being displayed. Set <code>DEMO_MODE</code> to
                    <code>false</code> in this file to use live API data.
                </div>
            )}

            <section className="ecd-work-section">
                <div className="ecd-section-heading">
                    <div>
                        <span className="ecd-section-eyebrow">
                            WORK OVERVIEW
                        </span>

                        <h2>Projects & Assigned Tasks</h2>
                    </div>

                    <div className="ecd-work-total">
                        <strong>{projectGroups.length}</strong>
                        <span>
                            {projectGroups.length === 1
                                ? "Project"
                                : "Projects"}
                        </span>
                    </div>
                </div>

                <div className="ecd-search-row">
                    <div className="ecd-search-box">
                        <Search size={16} />

                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(event) =>
                                setSearchTerm(event.target.value)
                            }
                            placeholder="Search projects or tasks..."
                            aria-label="Search projects or tasks"
                        />

                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => setSearchTerm("")}
                                aria-label="Clear search"
                            >
                                ×
                            </button>
                        )}
                    </div>

                    <span className="ecd-search-count">
                        {filteredProjectGroups.length +
                            (filteredUnlinkedTasks.length > 0 ? 1 : 0)}{" "}
                        {filteredProjectGroups.length +
                            (filteredUnlinkedTasks.length > 0 ? 1 : 0) === 1
                            ? "section"
                            : "sections"}
                    </span>
                </div>

                {projectGroups.length === 0 &&
                tasksWithoutProject.length === 0 ? (
                    <div className="ecd-empty-state">
                        <div className="ecd-empty-icon">
                            <FolderKanban size={25} />
                        </div>

                        <h3>No projects or tasks found</h3>

                        <p>
                            This employee is not currently listed in any
                            project and has no assigned tasks.
                        </p>
                    </div>
                ) : filteredProjectGroups.length === 0 &&
                  filteredUnlinkedTasks.length === 0 ? (
                    <div className="ecd-empty-state ecd-search-empty">
                        <div className="ecd-empty-icon">
                            <Search size={23} />
                        </div>

                        <h3>No matching results</h3>
                        <p>Try another project name or task title.</p>
                    </div>
                ) : (
                    <div className="ecd-project-list">
                        {filteredProjectGroups.map((group) =>
                            renderProject(group)
                        )}

                        {filteredUnlinkedTasks.length > 0 && (
                            <article className="ecd-project-card ecd-unlinked-card">
                                <div className="ecd-project-top">
                                    <div className="ecd-project-symbol">
                                        <ClipboardList size={16} />
                                    </div>

                                    <div className="ecd-project-heading">
                                        <h3>Tasks without a linked project</h3>
                                    </div>
                                </div>

                                <div className="ecd-task-list">
                                    {getVisibleTasks(filteredUnlinkedTasks).map(
                                        renderTask
                                    )}
                                </div>
                            </article>
                        )}
                    </div>
                )}
            </section>
        </main>
    );
}

export default EmployeeCoinDetails;
