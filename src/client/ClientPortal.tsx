
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    LayoutDashboard,
    FolderKanban,
    Search,
    ArrowRight,
    CalendarDays,
    Wallet,
    RefreshCw,
    AlertCircle,
    BriefcaseBusiness,
    LogOut,
    Menu,
    X,
    Building2,
    Clock3,
} from "lucide-react";

import { API_URLS, getAuthHeaders, clearSession } from "../api";
import "./ClientPortal.css";

interface ClientProject {
    id: number;
    project_name: string;
    description?: string;
    client_company_name?: string;
    total_budget?: number | string | null;
    budget?: number | string | null;
    start_date?: string | null;
    end_date?: string | null;
    status?: string;
}

function getList(data: unknown): ClientProject[] {
    if (Array.isArray(data)) {
        return data as ClientProject[];
    }

    if (
        data &&
        typeof data === "object" &&
        "results" in data &&
        Array.isArray((data as { results: unknown }).results)
    ) {
        return (data as { results: ClientProject[] }).results;
    }

    return [];
}

async function readResponse(response: Response): Promise<any> {
    const text = await response.text();

    try {
        return text ? JSON.parse(text) : {};
    } catch {
        return {};
    }
}

function formatDate(value?: string | null): string {
    if (!value) return "Not set";

    const date = new Date(`${value.slice(0, 10)}T00:00:00`);

    if (Number.isNaN(date.getTime())) return "Not set";

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function formatAmount(value?: number | string | null): string {
    if (value === null || value === undefined || value === "") {
        return "Not specified";
    }

    const amount = Number(value);

    if (!Number.isFinite(amount)) return "Not specified";

    return `₹${amount.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function formatStatus(value?: string): string {
    if (!value) return "Not specified";

    return value
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getStatusClass(value?: string): string {
    const status = (value || "").toUpperCase();

    if (status === "ACTIVE") return "active";
    if (status === "COMPLETED") return "completed";
    if (status === "ON_HOLD") return "on-hold";
    if (status === "INACTIVE") return "inactive";

    return "default";
}

function getProjectBudget(project: ClientProject): number {
    const value = project.total_budget ?? project.budget;

    if (value === null || value === undefined || value === "") {
        return 0;
    }

    const amount = Number(value);
    return Number.isFinite(amount) ? amount : 0;
}

function ClientPortal() {
    const navigate = useNavigate();

    const [projects, setProjects] = useState<ClientProject[]>([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [sidebarOpen, setSidebarOpen] = useState(false);

    const clientName =
        localStorage.getItem("company_name") ||
        localStorage.getItem("username") ||
        "Client";

    const loadProjects = useCallback(async (isRefresh = false) => {
        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }

        setError("");

        try {
            const response = await fetch(
                `${API_URLS.PROJECTS}client-projects/`,
                {
                    method: "GET",
                    headers: getAuthHeaders(),
                    cache: "no-store",
                }
            );

            const data = await readResponse(response);

            if (!response.ok) {
                throw new Error(
                    data?.detail ||
                    data?.message ||
                    "Unable to load your projects."
                );
            }

            const projectList = getList(data);

            setProjects(projectList);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Something went wrong while loading your projects."
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        void loadProjects();
    }, [loadProjects]);

    const projectStats = useMemo(() => {
        return {
            total: projects.length,

            active: projects.filter(
                (project) => project.status?.toUpperCase() === "ACTIVE"
            ).length,

            completed: projects.filter(
                (project) => project.status?.toUpperCase() === "COMPLETED"
            ).length,

            totalBudget: projects.reduce(
                (total, project) => total + getProjectBudget(project),
                0
            ),
        };
    }, [projects]);

    const filteredProjects = useMemo(() => {
        const value = search.trim().toLowerCase();

        if (!value) return projects;

        return projects.filter((project) => {
            const searchableText = [
                project.project_name,
                project.description,
                project.status,
                project.client_company_name,
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();

            return searchableText.includes(value);
        });
    }, [projects, search]);

    const openProject = (projectId: number) => {
        navigate(`/client/projects/${projectId}`);
    };

    const handleLogout = () => {
        clearSession();
        navigate("/", { replace: true });
    };

    const scrollToSection = (sectionId: string) => {
        document.getElementById(sectionId)?.scrollIntoView({
            behavior: "smooth",
            block: "start",
        });

        setSidebarOpen(false);
    };

    return (
        <div className="client-dashboard-layout">

            {/* SIDEBAR */}
            <aside
                className={`client-sidebar ${
                    sidebarOpen ? "client-sidebar-open" : ""
                }`}
            >
                <div className="client-sidebar-brand">
                    <div className="client-brand-icon">
                        <Building2 size={23} />
                    </div>

                    <div>
                        <strong>Client Portal</strong>
                        <span>Project Workspace</span>
                    </div>

                    <button
                        type="button"
                        className="client-sidebar-close"
                        onClick={() => setSidebarOpen(false)}
                        aria-label="Close menu"
                    >
                        <X size={19} />
                    </button>
                </div>

                <div className="client-sidebar-section-label">
                    WORKSPACE
                </div>

                <nav className="client-sidebar-nav">
                    <button
                        type="button"
                        className="client-nav-item active"
                        onClick={() => scrollToSection("client-overview")}
                    >
                        <LayoutDashboard size={18} />
                        <span>Dashboard</span>
                    </button>

                    <button
                        type="button"
                        className="client-nav-item"
                        onClick={() => scrollToSection("client-projects")}
                    >
                        <FolderKanban size={18} />
                        <span>My Projects</span>
                        <small>{projects.length}</small>
                    </button>
                </nav>

                <div className="client-sidebar-bottom">
                    <div className="client-sidebar-user">
                        <div className="client-user-avatar">
                            {clientName.charAt(0).toUpperCase()}
                        </div>

                        <div className="client-user-details">
                            <strong>{clientName}</strong>
                            <span>Client Account</span>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="client-logout-button"
                        onClick={handleLogout}
                    >
                        <LogOut size={18} />
                        <span>Logout</span>
                    </button>
                </div>
            </aside>

            {sidebarOpen && (
                <button
                    type="button"
                    className="client-sidebar-overlay"
                    onClick={() => setSidebarOpen(false)}
                    aria-label="Close navigation"
                />
            )}

            {/* MAIN CONTENT */}
            <main className="client-dashboard-main">

                {/* TOP BAR */}
                <header className="client-dashboard-topbar">
                    <div className="client-topbar-left">
                        <button
                            type="button"
                            className="client-menu-button"
                            onClick={() => setSidebarOpen(true)}
                            aria-label="Open menu"
                        >
                            <Menu size={21} />
                        </button>

                        <div>
                            <span className="client-breadcrumb">
                                WORKSPACE / DASHBOARD
                            </span>
                            <h1>Dashboard</h1>
                        </div>
                    </div>

                    <div className="client-topbar-right">
                        <div className="client-topbar-profile">
                            <div className="client-user-avatar">
                                {clientName.charAt(0).toUpperCase()}
                            </div>

                            <div>
                                <strong>{clientName}</strong>
                                <span>Client</span>
                            </div>
                        </div>

                        <button
                            type="button"
                            className="client-topbar-logout"
                            onClick={handleLogout}
                            title="Logout"
                        >
                            <LogOut size={17} />
                            <span>Logout</span>
                        </button>
                    </div>
                </header>

                <div className="client-dashboard-content">

                    {/* OVERVIEW */}
                    <section
                        className="client-welcome-section"
                        id="client-overview"
                    >
                        <div>
                            <span className="client-portal-eyebrow">
                                CLIENT WORKSPACE
                            </span>

                            <h2>
                                Welcome back, {clientName}!
                            </h2>

                            <p>
                                Here's an overview of your projects and
                                their current status.
                            </p>
                        </div>

                        <button
                            type="button"
                            className="client-refresh-button"
                            onClick={() => void loadProjects(true)}
                            disabled={loading || refreshing}
                        >
                            <RefreshCw
                                size={16}
                                className={
                                    refreshing ? "client-refresh-spin" : ""
                                }
                            />
                            Refresh
                        </button>
                    </section>

                    {/* ERROR */}
                    {error && (
                        <div className="client-portal-error" role="alert">
                            <AlertCircle size={18} />
                            <span>{error}</span>

                            <button
                                type="button"
                                onClick={() => void loadProjects()}
                            >
                                Try again
                            </button>
                        </div>
                    )}

                    {/* SUMMARY CARDS */}
                    <section className="client-dashboard-stats">

                        <article className="client-dashboard-stat-card">
                            <div className="client-stat-icon total">
                                <FolderKanban size={21} />
                            </div>

                            <div>
                                <span>Total Projects</span>
                                <strong>
                                    {loading ? "—" : projectStats.total}
                                </strong>
                                <small>Projects assigned to you</small>
                            </div>
                        </article>

                        <article className="client-dashboard-stat-card">
                            <div className="client-stat-icon active">
                                <BriefcaseBusiness size={21} />
                            </div>

                            <div>
                                <span>Active Projects</span>
                                <strong>
                                    {loading ? "—" : projectStats.active}
                                </strong>
                                <small>Currently in progress</small>
                            </div>
                        </article>

                        <article className="client-dashboard-stat-card">
                            <div className="client-stat-icon completed">
                                <Clock3 size={21} />
                            </div>

                            <div>
                                <span>Completed Projects</span>
                                <strong>
                                    {loading ? "—" : projectStats.completed}
                                </strong>
                                <small>Successfully completed</small>
                            </div>
                        </article>

                        <article className="client-dashboard-stat-card">
                            <div className="client-stat-icon total">
                                <Wallet size={21} />
                            </div>

                            <div>
                                <span>Total Project Budget</span>
                                <strong>
                                    {loading
                                        ? "—"
                                        : formatAmount(projectStats.totalBudget)}
                                </strong>
                                <small>Combined project budgets</small>
                            </div>
                        </article>

                    </section>

                    {/* PROJECTS */}
                    <section
                        className="client-projects-section"
                        id="client-projects"
                    >
                        <div className="client-projects-heading">
                            <div>
                                <span className="client-section-eyebrow">
                                    PROJECT MANAGEMENT
                                </span>

                                <h2>My Projects</h2>

                                <p>
                                    View your assigned projects and their
                                    details.
                                </p>
                            </div>

                            <label className="client-project-search">
                                <Search size={17} />

                                <input
                                    type="search"
                                    placeholder="Search projects..."
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                />
                            </label>
                        </div>

                        {loading ? (
                            <div className="client-portal-state">
                                <span className="client-portal-loader" />
                                <p>Loading your projects...</p>
                            </div>
                        ) : error ? null : projects.length === 0 ? (
                            <div className="client-portal-empty">
                                <div className="client-empty-icon">
                                    <FolderKanban size={26} />
                                </div>

                                <h3>No projects assigned yet</h3>

                                <p>
                                    Projects assigned to your client account
                                    will appear here.
                                </p>
                            </div>
                        ) : filteredProjects.length === 0 ? (
                            <div className="client-portal-empty">
                                <div className="client-empty-icon">
                                    <Search size={25} />
                                </div>

                                <h3>No matching projects</h3>

                                <p>
                                    Try searching with another project name.
                                </p>
                            </div>
                        ) : (
                            <div className="client-project-grid">
                                {filteredProjects.map((project) => (
                                    <article
                                        className="client-project-card"
                                        key={project.id}
                                    >
                                        <div className="client-project-card-top">
                                            <div className="client-project-icon">
                                                <FolderKanban size={21} />
                                            </div>

                                            <span
                                                className={`client-project-status ${getStatusClass(
                                                    project.status
                                                )}`}
                                            >
                                                {formatStatus(project.status)}
                                            </span>
                                        </div>

                                        <h3>{project.project_name}</h3>

                                        <p className="client-project-description">
                                            {project.description ||
                                                "No project description available."}
                                        </p>

                                        <div className="client-project-info">
                                            <div>
                                                <CalendarDays size={15} />

                                                <span>
                                                    {formatDate(project.start_date)}
                                                    {" — "}
                                                    {formatDate(project.end_date)}
                                                </span>
                                            </div>

                                            <div>
                                                <Wallet size={15} />

                                                <span>
                                                    Budget:{" "}
                                                    {formatAmount(
                                                        getProjectBudget(project)
                                                    )}
                                                </span>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            className="client-view-project-button"
                                            onClick={() =>
                                                openProject(project.id)
                                            }
                                        >
                                            View Project Details
                                            <ArrowRight size={17} />
                                        </button>
                                    </article>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* FOOTER */}
                    <footer className="client-dashboard-footer">
                        <span>Client Project Workspace</span>

                        <span>
                            Project information is displayed in read-only mode.
                        </span>
                    </footer>

                </div>
            </main>
        </div>
    );
}

export default ClientPortal;
