
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_URLS, getAuthHeaders } from "../api";
import "./EmployeeDashboard.css";
import "./EmployeeResponsive.css";

interface EmployeeTask {
    id: number;
    title?: string;
    project?: number | { id: number };
    project_id?: number;
    status?: string;
    due_date?: string | null;
    parent_task?: number | null;
}

interface EmployeeProject {
    id: number;
    project_name?: string;
    status?: string;
    start_date?: string;
    end_date?: string | null;
    overdue_date?: string | null;
}

interface DashboardData {
    projects: EmployeeProject[];
    tasks: EmployeeTask[];
}

interface CardStatus {
    key: string;
    label: string;
    value: number;
    color: string;
}

interface OverviewCard {
    title: string;
    value: number;
    icon: string;
    color: string;
    background: string;
    statuses: CardStatus[];
    route?: string;
}

const PROJECT_STATUSES = [
    { key: "ACTIVE", label: "Active", color: "#22a06b" },
    { key: "ON_HOLD", label: "On Hold", color: "#e5a126" },
    { key: "COMPLETED", label: "Completed", color: "#3978c5" },
    { key: "INACTIVE", label: "Inactive", color: "#9299a5" },
];

const TASK_STATUSES = [
    { key: "TODO", label: "To Do", color: "#9299a5" },
    { key: "IN_PROGRESS", label: "In Progress", color: "#3978c5" },
    { key: "REVIEWING", label: "Reviewing", color: "#9a68c7" },
    { key: "COMPLETED", label: "Completed", color: "#22a06b" },
    { key: "REOPENED", label: "Reopened", color: "#e5a126" },
];

const EMPLOYEE_NAVIGATION = [
    {
        title: "My Tasks",
        description: "View and manage your assigned tasks",
        icon: "📋",
        route: "/tasks",
        color: "#3978c5",
        background: "#edf5ff",
    },
    {
        title: "My Attendance",
        description: "View your attendance records",
        icon: "🕒",
        route: "/my-attendance",
        color: "#22a06b",
        background: "#eaf8f1",
    },
    {
        title: "My Profile",
        description: "View your employee profile",
        icon: "👤",
        route: "/profile",
        color: "#7956b5",
        background: "#f3edff",
    },
    {
        title: "Pay Slip",
        description: "Generate and download your monthly pay slip",
        icon: "💰",
        route: "/pay-slip",
        color: "#b8860b",
        background: "#fff8e5",
    },
];

function getList<T>(data: any): T[] {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.results)) return data.results;
    return [];
}

function getStatus(status?: string): string {
    return (status || "").trim().toUpperCase();
}

async function readResponse(response: Response): Promise<any> {
    const text = await response.text();

    try {
        return text ? JSON.parse(text) : {};
    } catch {
        return {};
    }
}

function EmployeeDashboard() {
    const navigate = useNavigate();

    const [dashboard, setDashboard] = useState<DashboardData>({
        projects: [],
        tasks: [],
    });

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;

        const loadDashboardData = async () => {
            try {
                setLoading(true);
                setError("");

                const headers = getAuthHeaders();

                const [taskResponse, projectResponse] = await Promise.all([
                    fetch(API_URLS.MY_TASKS, {
                        method: "GET",
                        headers,
                        cache: "no-store",
                    }),
                    fetch(API_URLS.MY_PROJECTS, {
                        method: "GET",
                        headers,
                        cache: "no-store",
                    }),
                ]);

                const [taskData, projectData] = await Promise.all([
                    readResponse(taskResponse),
                    readResponse(projectResponse),
                ]);

                if (!taskResponse.ok) {
                    throw new Error(
                        taskData?.error ||
                            taskData?.detail ||
                            "Unable to load assigned tasks."
                    );
                }

                if (!projectResponse.ok) {
                    throw new Error(
                        projectData?.error ||
                            projectData?.detail ||
                            "Unable to load assigned projects."
                    );
                }

                if (active) {
                    setDashboard({
                        projects: getList<EmployeeProject>(projectData),
                        tasks: getList<EmployeeTask>(taskData),
                    });
                }
            } catch (err) {
                if (active) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Unable to load dashboard information."
                    );

                    setDashboard({
                        projects: [],
                        tasks: [],
                    });
                }
            } finally {
                if (active) setLoading(false);
            }
        };

        loadDashboardData();

        return () => {
            active = false;
        };
    }, []);

    const overview = useMemo(() => {
        const projectCounts: Record<string, number> = {
            ACTIVE: 0,
            ON_HOLD: 0,
            COMPLETED: 0,
            INACTIVE: 0,
        };

        const taskCounts: Record<string, number> = {
            TODO: 0,
            IN_PROGRESS: 0,
            REVIEWING: 0,
            COMPLETED: 0,
            REOPENED: 0,
        };

        dashboard.projects.forEach((project) => {
            const status = getStatus(project.status);

            if (status in projectCounts) {
                projectCounts[status]++;
            }
        });

        dashboard.tasks.forEach((task) => {
            const status = getStatus(task.status);

            if (status in taskCounts) {
                taskCounts[status]++;
            }
        });

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const nextSevenDays = new Date(today);
        nextSevenDays.setDate(today.getDate() + 7);

        let overdue = 0;
        let dueToday = 0;
        let dueNextSevenDays = 0;

        dashboard.tasks.forEach((task) => {
            if (!task.due_date || getStatus(task.status) === "COMPLETED") {
                return;
            }

            const dueDate = new Date(`${task.due_date}T00:00:00`);

            if (Number.isNaN(dueDate.getTime())) return;

            if (dueDate < today) {
                overdue++;
            } else if (dueDate.getTime() === today.getTime()) {
                dueToday++;
            } else if (dueDate <= nextSevenDays) {
                dueNextSevenDays++;
            }
        });

        return {
            totalProjects: dashboard.projects.length,
            totalTasks: dashboard.tasks.length,
            projectCounts,
            taskCounts,
            overdue,
            dueToday,
            dueNextSevenDays,
            totalUpcomingDeadlines:
                overdue + dueToday + dueNextSevenDays,
        };
    }, [dashboard]);

    const cards: OverviewCard[] = [
        {
            title: "Assigned Projects",
            value: overview.totalProjects,
            icon: "📁",
            color: "#7956b5",
            background: "#f3edff",
            statuses: PROJECT_STATUSES.map((status) => ({
                ...status,
                value: overview.projectCounts[status.key],
            })),
        },
        {
            title: "Assigned Tasks",
            value: overview.totalTasks,
            icon: "📋",
            color: "#3978c5",
            background: "#edf5ff",
            route: "/tasks",
            statuses: TASK_STATUSES.map((status) => ({
                ...status,
                value: overview.taskCounts[status.key],
            })),
        },
        {
            title: "Upcoming Deadlines",
            value: overview.totalUpcomingDeadlines,
            icon: "📅",
            color: "#d16b54",
            background: "#fff0ec",
            route: "/tasks",
            statuses: [
                {
                    key: "OVERDUE",
                    label: "Overdue",
                    value: overview.overdue,
                    color: "#dc5555",
                },
                {
                    key: "TODAY",
                    label: "Due Today",
                    value: overview.dueToday,
                    color: "#e5a126",
                },
                {
                    key: "NEXT",
                    label: "Next 7 Days",
                    value: overview.dueNextSevenDays,
                    color: "#3978c5",
                },
            ],
        },
    ];

    const handleCardKeyDown = (
        event: React.KeyboardEvent<HTMLDivElement>,
        route?: string
    ) => {
        if (!route) return;

        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            navigate(route);
        }
    };

    return (
        <section className="employee-responsive">
            <div className="employee-overview-section">
                <div className="employee-section-heading">
                    <div>
                        <h2>My Work Overview</h2>
                        <p>Your projects, tasks and deadlines at a glance.</p>
                    </div>
                </div>

                {loading ? (
                    <div className="employee-overview-message">
                        <span className="employee-dashboard-spinner" />
                        Loading your work overview...
                    </div>
                ) : error ? (
                    <div className="employee-overview-error">
                        {error}
                    </div>
                ) : (
                    <div className="employee-overview-grid">
                        {cards.map((card) => (
                            <div
                                className={`employee-overview-card ${
                                    card.route
                                        ? "employee-overview-card-clickable"
                                        : ""
                                }`}
                                key={card.title}
                                style={{
                                    borderTop: `4px solid ${card.color}`,
                                }}
                                role={card.route ? "button" : undefined}
                                tabIndex={card.route ? 0 : undefined}
                                onClick={() =>
                                    card.route && navigate(card.route)
                                }
                                onKeyDown={(event) =>
                                    handleCardKeyDown(event, card.route)
                                }
                                aria-label={
                                    card.route
                                        ? `Open ${card.title}`
                                        : undefined
                                }
                            >
                                <div
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "space-between",
                                        gap: "12px",
                                        marginBottom: "14px",
                                    }}
                                >
                                    <div
                                        className="employee-overview-icon"
                                        style={{
                                            color: card.color,
                                            background: card.background,
                                            width: "54px",
                                            height: "54px",
                                            borderRadius: "15px",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            fontSize: "27px",
                                            flexShrink: 0,
                                        }}
                                    >
                                        {card.icon}
                                    </div>

                                    <div
                                        style={{
                                            fontSize: "34px",
                                            fontWeight: 800,
                                            color: card.color,
                                            lineHeight: 1,
                                        }}
                                    >
                                        {card.value}
                                    </div>
                                </div>

                                <h3>{card.title}</h3>

                                <div
                                    style={{
                                        display: "flex",
                                        height: "9px",
                                        width: "100%",
                                        overflow: "hidden",
                                        borderRadius: "20px",
                                        background: "#edf0f3",
                                        margin: "14px 0",
                                    }}
                                    aria-label={`${card.title} status distribution`}
                                >
                                    {card.statuses.map((status) => (
                                        <div
                                            key={status.key}
                                            title={`${status.label}: ${status.value}`}
                                            style={{
                                                width: `${
                                                    card.value > 0
                                                        ? (status.value /
                                                              card.value) *
                                                          100
                                                        : 0
                                                }%`,
                                                height: "100%",
                                                background: status.color,
                                                transition:
                                                    "width 0.3s ease",
                                            }}
                                        />
                                    ))}
                                </div>

                                <div
                                    className="employee-overview-statuses"
                                    style={{
                                        display: "grid",
                                        gridTemplateColumns:
                                            card.statuses.length > 3
                                                ? "repeat(2, minmax(0, 1fr))"
                                                : "1fr",
                                        gap: "9px 12px",
                                    }}
                                >
                                    {card.statuses.map((status) => (
                                        <div
                                            key={status.key}
                                            style={{
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "space-between",
                                                gap: "6px",
                                                minWidth: 0,
                                                fontSize: "12px",
                                            }}
                                        >
                                            <span
                                                style={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: "6px",
                                                    minWidth: 0,
                                                    color: "#626b78",
                                                }}
                                            >
                                                <span
                                                    style={{
                                                        width: "8px",
                                                        height: "8px",
                                                        minWidth: "8px",
                                                        borderRadius: "50%",
                                                        background:
                                                            status.color,
                                                    }}
                                                />
                                                <span>{status.label}</span>
                                            </span>

                                            <strong
                                                style={{
                                                    color: "#303846",
                                                    fontSize: "12px",
                                                }}
                                            >
                                                {status.value}
                                            </strong>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="employee-overview-section employee-navigation-section">
                <div className="employee-section-heading">
                    <div>
                        <h2>Employee Workspace</h2>
                        <p>Quick access to your employee options.</p>
                    </div>
                </div>

                <div className="employee-navigation-grid">
                    {EMPLOYEE_NAVIGATION.map((item) => (
                        <button
                            type="button"
                            className="employee-navigation-card"
                            key={item.title}
                            onClick={() => navigate(item.route)}
                        >
                            <span
                                className="employee-navigation-icon"
                                style={{
                                    color: item.color,
                                    background: item.background,
                                }}
                            >
                                {item.icon}
                            </span>

                            <span className="employee-navigation-copy">
                                <strong>{item.title}</strong>
                                <small>{item.description}</small>
                            </span>

                            <span className="employee-navigation-arrow">
                                →
                            </span>
                        </button>
                    ))}
                </div>
            </div>
        </section>
    );
}

export default EmployeeDashboard;
