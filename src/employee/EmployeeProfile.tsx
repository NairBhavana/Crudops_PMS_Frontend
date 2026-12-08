import React, { useCallback, useEffect, useMemo, useState } from "react";
import { API_URLS, getAuthHeaders } from "../api";

interface EmployeeDetails {
    id: number;
    employee_id: string;
    username: string;
    first_name?: string;
    last_name?: string;
    email?: string;
    role: string;
    designation?: string;
    work_policy?: string;
    joining_date?: string | null;
    profile_photo?: string | null;
}

interface EmployeeTask {
    id: number;
    title: string;
    description?: string;
    priority?: string;
    priority_display?: string;
    status?: string;
    status_display?: string;
    due_date?: string | null;
    time_limit_minutes?: number;
    total_work_seconds?: number;
    coin_reward?: number;
    parent_task?: number | null;
}

interface EmployeeProject {
    id: number;
    project_name: string;
    description?: string;
    status?: string;
    status_display?: string;
    start_date?: string | null;
    end_date?: string | null;
    tasks?: EmployeeTask[];
}

interface ProfileResponse {
    employee: EmployeeDetails;
    projects: EmployeeProject[];
    total_projects?: number;
    total_tasks?: number;
}

type Tone = "green" | "blue" | "amber" | "red" | "grey";

const getRoleName = (role?: string): string => {
    switch ((role || "").toUpperCase()) {
        case "EMPLOYEE":
            return "Employee / Developer";
        case "MANAGER":
            return "Manager / Team Lead";
        case "HR":
            return "Human Resources";
        case "SUPER_ADMIN":
            return "Super Admin";
        default:
            return role || "Employee";
    }
};

const formatDate = (date?: string | null): string => {
    if (!date) return "Not available";

    const parsedDate = new Date(`${date}T00:00:00`);

    if (Number.isNaN(parsedDate.getTime())) return date;

    return parsedDate.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const getEmployeeName = (employee: EmployeeDetails): string => {
    const fullName = [employee.first_name, employee.last_name]
        .filter(Boolean)
        .join(" ")
        .trim();

    return fullName || employee.username || "Employee";
};

const getInitials = (name: string): string => {
    const parts = name.trim().split(/\s+/).filter(Boolean);

    if (parts.length === 0) return "E";
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();

    return (
        parts[0].charAt(0) +
        parts[parts.length - 1].charAt(0)
    ).toUpperCase();
};

const isCompleted = (status?: string): boolean => {
    const value = (status || "").toLowerCase();
    return value.includes("complete") || value.includes("done");
};

const getStatusTone = (status?: string): Tone => {
    const value = (status || "").toLowerCase();

    if (value.includes("complete") || value.includes("done")) return "green";
    if (value.includes("progress") || value.includes("active")) return "blue";
    if (value.includes("hold") || value.includes("review")) return "amber";
    if (value.includes("cancel") || value.includes("block")) return "red";

    return "grey";
};

const getPriorityTone = (priority?: string): Tone => {
    const value = (priority || "").toLowerCase();

    if (value.includes("high") || value.includes("urgent") || value.includes("critical")) return "red";
    if (value.includes("medium")) return "amber";
    if (value.includes("low")) return "green";

    return "grey";
};

const isOverdue = (task: EmployeeTask): boolean => {
    if (!task.due_date || isCompleted(task.status)) return false;

    const due = new Date(`${task.due_date}T23:59:59`);

    return !Number.isNaN(due.getTime()) && due.getTime() < Date.now();
};

const formatDuration = (seconds: number): string => {
    if (!seconds || seconds <= 0) return "0h";

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours === 0) return `${minutes}m`;

    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
};

/* ------------------------------ styles ------------------------------ */

const styles = `
.ep {
    --ink: #14213d;
    --ink-soft: #64748b;
    --ink-faint: #94a3b8;
    --paper: #f5f7fa;
    --card: #ffffff;
    --line: #e5eaf0;
    --accent: #0f766e;
    --accent-soft: #e0f2f1;
    width: 100%;
    min-height: 100%;
    padding: 30px 40px 56px;
    box-sizing: border-box;
    background: var(--paper);
    color: var(--ink);
    font-family: "Inter", "Segoe UI", system-ui, sans-serif;
    line-height: 1.5;
}

.ep *, .ep *::before, .ep *::after { box-sizing: border-box; }
.ep h1, .ep h2, .ep h3, .ep h4, .ep p { margin: 0; }

/* Page heading */
.ep-pagehead { margin-bottom: 24px; }
.ep-pagehead h1 {
    font-size: 27px;
    font-weight: 700;
    letter-spacing: -0.02em;
}
.ep-pagehead p {
    margin-top: 5px;
    color: var(--ink-soft);
    font-size: 14px;
}

/* Profile summary */
.ep-hero {
    display: flex;
    align-items: center;
    gap: 20px;
    padding: 0 0 24px;
    border-bottom: 1px solid var(--line);
}
.ep-avatar {
    width: 78px;
    height: 78px;
    border-radius: 50%;
    flex-shrink: 0;
    object-fit: cover;
    border: 3px solid #dceeea;
}
.ep-avatar-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--accent-soft);
    color: var(--accent);
    font-size: 26px;
    font-weight: 700;
}
.ep-hero-main { min-width: 0; }
.ep-hero-name {
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
}
.ep-hero-sub {
    margin-top: 3px;
    color: var(--ink-soft);
    font-size: 14px;
}
.ep-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 7px 16px;
    margin-top: 10px;
}
.ep-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--ink-soft);
    font-size: 12.5px;
    overflow-wrap: anywhere;
}
.ep-chip svg { color: var(--accent); flex-shrink: 0; }

/* Statistics */
.ep-stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin: 22px 0 30px;
    padding: 17px 0;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 12px;
}
.ep-stat {
    min-width: 0;
    padding: 2px 18px;
    border-right: 1px solid var(--line);
}
.ep-stat:last-child { border-right: none; }
.ep-stat-value {
    font-size: 23px;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.02em;
}
.ep-stat-label {
    margin-top: 4px;
    color: var(--ink-soft);
    font-size: 12.5px;
}

/* Sections */
.ep-section { margin-bottom: 30px; }
.ep-section-head { margin-bottom: 15px; }
.ep-section-title {
    font-size: 19px;
    font-weight: 700;
    letter-spacing: -0.01em;
}
.ep-section-sub {
    margin-top: 4px;
    color: var(--ink-soft);
    font-size: 13.5px;
}

/* Project toolbar */
.ep-toolbar {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 18px;
}
.ep-search {
    width: 270px;
    max-width: 100%;
    padding: 9px 13px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #fff;
    font: inherit;
    font-size: 13.5px;
    color: var(--ink);
}
.ep-search:focus-visible,
.ep-btn:focus-visible,
.ep-tasks-toggle:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
}

/* Project cards */
.ep-projects {
    display: flex;
    flex-direction: column;
    gap: 18px;
}
.ep-project {
    overflow: hidden;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 12px;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
}
.ep-project-top {
    padding: 20px 22px;
}
.ep-project-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
}
.ep-project-name {
    font-size: 16px;
    font-weight: 650;
    overflow-wrap: anywhere;
}
.ep-project-desc {
    margin-top: 6px;
    color: var(--ink-soft);
    font-size: 13.5px;
    line-height: 1.6;
}
.ep-project-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    margin-top: 12px;
    font-size: 12.5px;
    color: var(--ink-soft);
}
.ep-project-meta span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}
.ep-progress { margin-top: 16px; }
.ep-progress-head {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    color: var(--ink-soft);
    margin-bottom: 6px;
}
.ep-bar {
    height: 6px;
    border-radius: 999px;
    background: #e8edf3;
    overflow: hidden;
}
.ep-bar-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--accent);
    transition: width 0.4s ease;
}

/* Tasks dropdown */
.ep-tasks {
    border-top: 1px solid var(--line);
    background: #fafbfd;
}
.ep-tasks-toggle {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 15px 22px;
    border: none;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background 0.2s ease;
}
.ep-tasks-toggle:hover {
    background: #f1f5f9;
}
.ep-tasks-toggle-content {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
}
.ep-tasks-title {
    font-size: 13.5px;
    font-weight: 700;
}
.ep-task-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 24px;
    height: 22px;
    padding: 0 7px;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent);
    font-size: 11.5px;
    font-weight: 700;
}
.ep-chevron {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink-soft);
    flex-shrink: 0;
    transition: transform 0.2s ease;
}
.ep-chevron.open {
    transform: rotate(180deg);
}
.ep-tasks-content {
    padding: 0 22px 18px;
}
.ep-task-list {
    display: flex;
    flex-direction: column;
}
.ep-task {
    padding: 13px 12px;
    border-bottom: 1px solid var(--line);
    border-left: 3px solid var(--ink-faint);
    background: #fff;
}
.ep-task:first-child {
    border-top: 1px solid var(--line);
    border-top-left-radius: 7px;
    border-top-right-radius: 7px;
}
.ep-task:last-child {
    border-bottom: none;
    border-bottom-left-radius: 7px;
    border-bottom-right-radius: 7px;
}
.ep-task.green { border-left-color: #16a34a; }
.ep-task.blue { border-left-color: #2563eb; }
.ep-task.amber { border-left-color: #d97706; }
.ep-task.red { border-left-color: #dc2626; }
.ep-task-title {
    font-size: 13.5px;
    font-weight: 600;
    overflow-wrap: anywhere;
}
.ep-task-desc {
    margin-top: 4px;
    font-size: 12.5px;
    color: var(--ink-soft);
}
.ep-task-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 7px 13px;
    margin-top: 9px;
    align-items: center;
    font-size: 12px;
    color: var(--ink-soft);
}
.ep-task-meta span.item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
}
.ep-overdue { color: #b91c1c; font-weight: 600; }

/* Status badges */
.ep-badge {
    display: inline-flex;
    align-items: center;
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 600;
    white-space: nowrap;
}
.ep-badge.green { background: #dcfce7; color: #166534; }
.ep-badge.blue { background: #dbeafe; color: #1e40af; }
.ep-badge.amber { background: #fef3c7; color: #92400e; }
.ep-badge.red { background: #fee2e2; color: #991b1b; }
.ep-badge.grey { background: #eef1f5; color: #475569; }

/* Empty and error states */
.ep-empty {
    padding: 30px 20px;
    text-align: center;
    background: #fff;
    border: 1px dashed #c9d2de;
    border-radius: 10px;
    color: var(--ink-soft);
    font-size: 13.5px;
}
.ep-empty strong {
    display: block;
    color: var(--ink);
    margin-bottom: 4px;
    font-size: 15px;
}
.ep-alert {
    margin-top: 20px;
    padding: 15px 17px;
    border-radius: 10px;
    background: #fff1f2;
    color: #be123c;
    border: 1px solid #fecdd3;
}
.ep-btn {
    margin-top: 15px;
    padding: 9px 18px;
    border: none;
    border-radius: 8px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-size: 13.5px;
    font-weight: 600;
    cursor: pointer;
}
.ep-btn:hover { background: #0b5f59; }

.ep-skeleton {
    border-radius: 10px;
    background: linear-gradient(90deg, #e9edf3 25%, #f4f6fa 50%, #e9edf3 75%);
    background-size: 200% 100%;
    animation: ep-shimmer 1.4s infinite linear;
}
@keyframes ep-shimmer {
    from { background-position: 200% 0; }
    to { background-position: -200% 0; }
}
@media (prefers-reduced-motion: reduce) {
    .ep-skeleton { animation: none; }
    .ep-bar-fill,
    .ep-chevron { transition: none; }
}

/* Responsive */
@media (max-width: 900px) {
    .ep-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .ep-stat:nth-child(2) { border-right: none; }
    .ep-stat:nth-child(n + 3) { margin-top: 14px; }
}

@media (max-width: 720px) {
    .ep { padding: 20px 16px 88px; }
    .ep-hero { gap: 15px; }
    .ep-hero-name { font-size: 20px; }
    .ep-project-top { padding: 16px; }
    .ep-tasks-toggle { padding: 14px 16px; }
    .ep-tasks-content { padding: 0 16px 16px; }
    .ep-search { width: 100%; }
    .ep-toolbar { align-items: stretch; }
}

@media (max-width: 520px) {
    .ep-hero { align-items: flex-start; }
    .ep-avatar { width: 64px; height: 64px; }
    .ep-avatar-fallback { font-size: 22px; }
    .ep-chips { gap: 6px 12px; }
    .ep-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .ep-stat {
        padding: 8px 12px;
        border-right: none;
        margin-top: 0 !important;
    }
    .ep-stat:nth-child(odd) { border-right: 1px solid var(--line); }
    .ep-details { grid-template-columns: 1fr; }
    .ep-section-title { font-size: 18px; }
    .ep-project-meta { gap: 7px 14px; }
    .ep-project-row { align-items: flex-start; }
}
`;

/* ------------------------------ icons ------------------------------ */

type IconName =
    | "id" | "user" | "mail" | "shield" | "briefcase" | "home"
    | "calendar" | "folder" | "check" | "clock" | "coin" | "chevron" | "flag";

const Icon: React.FC<{ name: IconName; size?: number }> = ({ name, size = 18 }) => {
    const paths: Record<IconName, React.ReactNode> = {
        id: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16c.6-1.4 1.8-2 3-2s2.4.6 3 2M15 10h3M15 14h3" /></>,
        user: <><circle cx="12" cy="8" r="4" /><path d="M4 20c1.2-3.4 4-5 8-5s6.8 1.6 8 5" /></>,
        mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
        shield: <><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></>,
        briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" /></>,
        home: <><path d="m4 11 8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1v-8Z" /></>,
        calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></>,
        folder: <><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" /></>,
        check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
        clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
        coin: <><circle cx="12" cy="12" r="9" /><path d="M14.5 9.5c-.5-.8-1.4-1.2-2.5-1.2-1.5 0-2.5.8-2.5 1.8s1 1.5 2.5 1.9c1.5.4 2.5.9 2.5 1.9s-1 1.8-2.5 1.8c-1.1 0-2-.4-2.5-1.2M12 6.5v1.8M12 15.7v1.8" /></>,
        chevron: <><path d="m6 9 6 6 6-6" /></>,
        flag: <><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></>,
    };

    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {paths[name]}
        </svg>
    );
};

/* ---------------------------- component ---------------------------- */

const EmployeeProfile: React.FC = () => {
    const [profile, setProfile] = useState<ProfileResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");

    // Each project has its own dropdown state.
    const [expandedProjects, setExpandedProjects] = useState<Set<number>>(
        new Set()
    );

    const toggleProjectTasks = (projectId: number) => {
        setExpandedProjects((previous) => {
            const updated = new Set(previous);

            if (updated.has(projectId)) {
                updated.delete(projectId);
            } else {
                updated.add(projectId);
            }

            return updated;
        });
    };

    const loadProfile = useCallback(async () => {
        try {
            setLoading(true);
            setError("");

            const response = await fetch(API_URLS.MY_PROFILE, {
                method: "GET",
                headers: getAuthHeaders(),
                cache: "no-store",
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data?.error ||
                    data?.detail ||
                    "Unable to load employee profile."
                );
            }

            if (!data?.employee) {
                throw new Error("Employee profile information was not returned.");
            }

            const projects: EmployeeProject[] = Array.isArray(data.projects)
                ? data.projects
                : [];

            setProfile({ ...data, projects });
            setExpandedProjects(new Set());
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load employee profile."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadProfile();
    }, [loadProfile]);

    const projects = useMemo(() => profile?.projects || [], [profile]);

    const filteredProjects = useMemo(() => {
        const query = search.trim().toLowerCase();

        if (!query) return projects;

        return projects.filter((project) => {
            const inProject =
                project.project_name.toLowerCase().includes(query) ||
                (project.description || "").toLowerCase().includes(query);

            const inTasks = (project.tasks || []).some((task) =>
                task.title.toLowerCase().includes(query)
            );

            return inProject || inTasks;
        });
    }, [projects, search]);

    const taskStats = useMemo(() => {
        const allTasks = projects.flatMap((project) => project.tasks || []);

        return {
            total: allTasks.length,
            completed: allTasks.filter((task) => isCompleted(task.status)).length,
            coins: allTasks
                .filter((task) => isCompleted(task.status))
                .reduce((sum, task) => sum + (task.coin_reward || 0), 0),
            workSeconds: allTasks.reduce(
                (sum, task) => sum + (task.total_work_seconds || 0),
                0
            ),
        };
    }, [projects]);

    if (loading) {
        return (
            <main className="ep" aria-busy="true">
                <style>{styles}</style>

                <div className="ep-pagehead">
                    <h1>My Profile</h1>
                    <p>Loading your profile...</p>
                </div>

                <div className="ep-skeleton" style={{ height: 90 }} />
                <div className="ep-skeleton" style={{ height: 90, marginTop: 22 }} />
                <div className="ep-skeleton" style={{ height: 220, marginTop: 28 }} />
            </main>
        );
    }

    if (error || !profile) {
        return (
            <main className="ep">
                <style>{styles}</style>

                <div className="ep-pagehead">
                    <h1>My Profile</h1>
                </div>

                <div role="alert" className="ep-alert">
                    {error || "Profile information is unavailable."}
                </div>

                <button type="button" className="ep-btn" onClick={loadProfile}>
                    Try again
                </button>
            </main>
        );
    }

    const employee = profile.employee;
    const employeeName = getEmployeeName(employee);

    const stats: { label: string; value: string | number }[] = [
        { label: "Assigned projects", value: profile.total_projects ?? projects.length },
        { label: "Assigned tasks", value: profile.total_tasks ?? taskStats.total },
        { label: "Completed tasks", value: taskStats.completed },
        { label: "Coins earned", value: taskStats.coins },
    ];

    return (
        <main className="ep">
            <style>{styles}</style>

            <div className="ep-pagehead">
                <h1>My Profile</h1>
                <p>View your personal information and assigned projects.</p>
            </div>

            {/* Employee summary */}
            <section className="ep-hero" aria-label="Employee summary">
                {employee.profile_photo ? (
                    <img
                        className="ep-avatar"
                        src={employee.profile_photo}
                        alt={employeeName}
                    />
                ) : (
                    <div className="ep-avatar ep-avatar-fallback" aria-hidden="true">
                        {getInitials(employeeName)}
                    </div>
                )}

                <div className="ep-hero-main">
                    <h2 className="ep-hero-name">{employeeName}</h2>

                    <p className="ep-hero-sub">
                        {employee.designation || getRoleName(employee.role)}
                    </p>

                    <div className="ep-chips">
                        <span className="ep-chip">
                            <Icon name="shield" size={14} />
                            {getRoleName(employee.role)}
                        </span>

                        {employee.employee_id && (
                            <span className="ep-chip">
                                <Icon name="id" size={14} />
                                {employee.employee_id}
                            </span>
                        )}

                        {employee.email && (
                            <span className="ep-chip">
                                <Icon name="mail" size={14} />
                                {employee.email}
                            </span>
                        )}

                        {employee.work_policy && (
                            <span className="ep-chip">
                                <Icon name="home" size={14} />
                                {employee.work_policy}
                            </span>
                        )}
                    </div>
                </div>
            </section>

            {/* Work statistics */}
            <section className="ep-stats" aria-label="Work summary">
                {stats.map((stat) => (
                    <div key={stat.label} className="ep-stat">
                        <div className="ep-stat-value">{stat.value}</div>
                        <div className="ep-stat-label">{stat.label}</div>
                    </div>
                ))}
            </section>

            {/* Assigned projects */}
            <section className="ep-section">
                <div className="ep-toolbar">
                    <div>
                        <h2 className="ep-section-title">My assigned projects</h2>
                        <p className="ep-section-sub">
                            Projects assigned to you and their related tasks.
                        </p>
                    </div>

                    {projects.length > 0 && (
                        <input
                            type="search"
                            className="ep-search"
                            placeholder="Search projects or tasks"
                            aria-label="Search projects or tasks"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                    )}
                </div>

                {projects.length === 0 ? (
                    <div className="ep-empty">
                        <strong>No projects yet</strong>
                        Projects assigned to you will appear here.
                    </div>
                ) : filteredProjects.length === 0 ? (
                    <div className="ep-empty">
                        <strong>No matches</strong>
                        Try a different project or task name.
                    </div>
                ) : (
                    <div className="ep-projects">
                        {filteredProjects.map((project) => {
                            const tasks = project.tasks || [];
                            const isExpanded = expandedProjects.has(project.id);

                            const done = tasks.filter((task) =>
                                isCompleted(task.status)
                            ).length;

                            const percent = tasks.length
                                ? Math.round((done / tasks.length) * 100)
                                : 0;

                            const tasksPanelId = `project-${project.id}-tasks`;

                            return (
                                <article key={project.id} className="ep-project">
                                    {/* Project information */}
                                    <div className="ep-project-top">
                                        <div className="ep-project-row">
                                            <h3 className="ep-project-name">
                                                {project.project_name}
                                            </h3>

                                            <span className={`ep-badge ${getStatusTone(project.status)}`}>
                                                {project.status_display || project.status || "Not available"}
                                            </span>
                                        </div>

                                        <p className="ep-project-desc">
                                            {project.description || "No project description available."}
                                        </p>

                                        <div className="ep-project-meta">
                                            <span>
                                                <Icon name="calendar" size={14} />
                                                Start: {formatDate(project.start_date)}
                                            </span>

                                            <span>
                                                <Icon name="flag" size={14} />
                                                End: {formatDate(project.end_date)}
                                            </span>
                                        </div>

                                        {tasks.length > 0 && (
                                            <div className="ep-progress">
                                                <div className="ep-progress-head">
                                                    <span>
                                                        {done} of {tasks.length} tasks completed
                                                    </span>
                                                    <span>{percent}%</span>
                                                </div>

                                                <div
                                                    className="ep-bar"
                                                    role="progressbar"
                                                    aria-valuenow={percent}
                                                    aria-valuemin={0}
                                                    aria-valuemax={100}
                                                    aria-label={`${project.project_name} progress`}
                                                >
                                                    <div
                                                        className="ep-bar-fill"
                                                        style={{ width: `${percent}%` }}
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Independent tasks dropdown for each project */}
                                    <div className="ep-tasks">
                                        <button
                                            type="button"
                                            className="ep-tasks-toggle"
                                            onClick={() => toggleProjectTasks(project.id)}
                                            aria-expanded={isExpanded}
                                            aria-controls={tasksPanelId}
                                        >
                                            <span className="ep-tasks-toggle-content">
                                                <span className="ep-tasks-title">
                                                    Assigned tasks
                                                </span>

                                                <span className="ep-task-count">
                                                    {tasks.length}
                                                </span>
                                            </span>

                                            <span className={`ep-chevron${isExpanded ? " open" : ""}`}>
                                                <Icon name="chevron" size={19} />
                                            </span>
                                        </button>

                                        {isExpanded && (
                                            <div
                                                className="ep-tasks-content"
                                                id={tasksPanelId}
                                            >
                                                {tasks.length === 0 ? (
                                                    <div className="ep-empty">
                                                        No tasks assigned under this project.
                                                    </div>
                                                ) : (
                                                    <div className="ep-task-list">
                                                        {tasks.map((task) => {
                                                            const overdue = isOverdue(task);

                                                            return (
                                                                <div
                                                                    key={task.id}
                                                                    className={`ep-task ${getStatusTone(task.status)}`}
                                                                >
                                                                    <div className="ep-task-title">
                                                                        {task.title}
                                                                    </div>

                                                                    {task.description && (
                                                                        <p className="ep-task-desc">
                                                                            {task.description}
                                                                        </p>
                                                                    )}

                                                                    <div className="ep-task-meta">
                                                                        <span className={`ep-badge ${getStatusTone(task.status)}`}>
                                                                            {task.status_display || task.status || "Not available"}
                                                                        </span>

                                                                        <span className={`ep-badge ${getPriorityTone(task.priority)}`}>
                                                                            {task.priority_display || task.priority || "No priority"}
                                                                        </span>

                                                                        <span className={`item${overdue ? " ep-overdue" : ""}`}>
                                                                            <Icon name="calendar" size={13} />
                                                                            Due: {formatDate(task.due_date)}
                                                                            {overdue ? " (overdue)" : ""}
                                                                        </span>

                                                                        {!!task.total_work_seconds && (
                                                                            <span className="item">
                                                                                <Icon name="clock" size={13} />
                                                                                {formatDuration(task.total_work_seconds)}
                                                                                {task.time_limit_minutes
                                                                                    ? ` / ${formatDuration(task.time_limit_minutes * 60)}`
                                                                                    : ""}
                                                                            </span>
                                                                        )}

                                                                        {!!task.coin_reward && (
                                                                            <span className="item">
                                                                                <Icon name="coin" size={13} />
                                                                                {task.coin_reward} coins
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>
        </main>
    );
};

export default EmployeeProfile;