import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Activity,
    CalendarDays,
    CircleCheck,
    Eye,
    FolderKanban,
    ListTodo,
    Users,
} from "lucide-react";

import { authFetch } from "../api";
import { CLIENT_API } from "./clientApi";
import "../admin/Projects.css";

interface ClientProjectSummary {
    id: number;
    project_name: string;
    description: string;
    start_date: string | null;
    end_date: string | null;
    status: string;
    team_members: number[];
    progress?: number | null;
    completed_tasks?: number | null;
    total_tasks?: number | null;
}

const POLL_MS = 60000;

function formatStatus(status: string): string {
    switch (status) {
        case "ACTIVE":
            return "Active";
        case "ON_HOLD":
            return "On Hold";
        case "COMPLETED":
            return "Completed";
        case "INACTIVE":
            return "Inactive";
        default:
            return (status || "").replace(/_/g, " ");
    }
}

function formatDate(date: string | null): string {
    if (!date) return "Not set";

    const parsed = new Date(`${date.slice(0, 10)}T00:00:00`);

    if (Number.isNaN(parsed.getTime())) return "Not set";

    return parsed.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

function ClientProjects() {
    const navigate = useNavigate();

    const [projects, setProjects] = useState<ClientProjectSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const loadProjects = useCallback(async (silent = false) => {
        try {
            if (!silent) setLoading(true);

            const response = await authFetch(CLIENT_API.projects, {
                method: "GET",
                cache: "no-store",
            });

            if (!response.ok) {
                if (silent) return;

                const body = await response.json().catch(() => null);

                throw new Error(
                    body?.detail || "Unable to load your projects."
                );
            }

            const data = await response.json();

            setProjects(
                Array.isArray(data) ? data : data.results || []
            );
            setError("");
        } catch (err) {
            if (!silent) {
                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to load your projects."
                );
            }
        } finally {
            if (!silent) setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadProjects();

        const timer = window.setInterval(() => loadProjects(true), POLL_MS);

        const onFocus = () => {
            if (document.visibilityState === "visible") {
                loadProjects(true);
            }
        };

        document.addEventListener("visibilitychange", onFocus);
        window.addEventListener("focus", onFocus);

        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onFocus);
            window.removeEventListener("focus", onFocus);
        };
    }, [loadProjects]);

    const summary = useMemo(
        () => ({
            total: projects.length,
            ongoing: projects.filter((p) => p.status === "ACTIVE").length,
            completed: projects.filter((p) => p.status === "COMPLETED").length,
        }),
        [projects]
    );

    const openProject = (projectId: number) => {
        navigate(`/client/projects/${projectId}`);
    };

    return (
        <div className="projects-page">
            <div className="projects-summary">
                <div className="project-summary-item">
                    <FolderKanban className="summary-total-icon" />
                    <strong>{loading ? "—" : summary.total}</strong>
                    <span>Total Projects</span>
                </div>

                <div className="project-summary-divider" />

                <div className="project-summary-item">
                    <Activity className="summary-ongoing-icon" />
                    <strong>{loading ? "—" : summary.ongoing}</strong>
                    <span>Ongoing</span>
                </div>

                <div className="project-summary-divider" />

                <div className="project-summary-item">
                    <CircleCheck className="summary-completed-icon" />
                    <strong>{loading ? "—" : summary.completed}</strong>
                    <span>Completed</span>
                </div>
            </div>

            {loading && (
                <div className="projects-message">Loading your projects...</div>
            )}

            {!loading && error && (
                <div className="projects-error">{error}</div>
            )}

            {!loading && !error && projects.length === 0 && (
                <div className="projects-empty">
                    <div className="projects-empty-icon">
                        <ListTodo />
                    </div>

                    <h3>No projects yet</h3>

                    <p>
                        Projects linked to your account will appear here.
                    </p>
                </div>
            )}

            {!loading && !error && projects.length > 0 && (
                <div className="projects-grid">
                    {projects.map((project) => {
                        const progress =
                            typeof project.progress === "number" &&
                            Number.isFinite(project.progress)
                                ? Math.min(100, Math.max(0, project.progress))
                                : 0;

                        const memberCount = (project.team_members || []).length;

                        return (
                            <article
                                className="project-card"
                                key={project.id}
                                style={{ cursor: "pointer" }}
                                onClick={() => openProject(project.id)}
                            >
                                <div className="project-card-top">
                                    <div className="project-card-title">
                                        <h3>{project.project_name}</h3>
                                        <p>
                                            {project.description ||
                                                "No description provided."}
                                        </p>
                                    </div>

                                    <span
                                        className={`project-status ${(
                                            project.status || ""
                                        ).toLowerCase()}`}
                                    >
                                        <span className="status-dot" />
                                        {formatStatus(project.status)}
                                    </span>
                                </div>

                                <div className="project-card-divider" />

                                <div className="project-card-meta">
                                    <div className="project-meta-item">
                                        <CalendarDays />
                                        <span>
                                            <strong>Start:</strong>{" "}
                                            {formatDate(project.start_date)}
                                        </span>
                                    </div>

                                    <div className="project-meta-separator" />

                                    <div className="project-meta-item">
                                        <CalendarDays />
                                        <span>
                                            <strong>End:</strong>{" "}
                                            {formatDate(project.end_date)}
                                        </span>
                                    </div>

                                    <div className="project-meta-separator" />

                                    <div className="project-meta-item">
                                        <Users />
                                        <span>
                                            {memberCount}{" "}
                                            {memberCount === 1 ? "Member" : "Members"}
                                        </span>
                                    </div>
                                </div>

                                <div className="project-card-bottom">
                                    <div className="project-progress-section">
                                        <div className="project-progress-track">
                                            <div
                                                className={`project-progress-fill ${(
                                                    project.status || ""
                                                ).toLowerCase()}`}
                                                style={{ width: `${progress}%` }}
                                            />
                                        </div>

                                        <strong className="project-progress-percentage">
                                            {project.completed_tasks ?? 0}/
                                            {project.total_tasks ?? 0}
                                        </strong>
                                    </div>

                                    <div className="project-card-actions">
                                        <button
                                            type="button"
                                            className="project-action-btn"
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                openProject(project.id);
                                            }}
                                            title="View project details"
                                            aria-label={`View ${project.project_name}`}
                                        >
                                            <Eye />
                                        </button>
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export default ClientProjects;