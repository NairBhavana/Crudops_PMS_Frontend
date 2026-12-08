
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  FolderKanban,
  Clock3,
  CalendarDays,
  Wallet,
  ContactRound,
  BarChart3,
  CheckCircle2,
  CircleDot,
  PauseCircle,
  AlertCircle,
  CalendarClock,
  CalendarPlus,
  ChevronRight,
  Plus,
  CalendarCheck,
  XCircle,
} from "lucide-react";

import { API_URLS, getAuthHeaders } from "../api";
import "./AdminDashboard.css";

interface Project {
  id: number;
  project_name: string;
  description?: string;
  status: string;
  start_date?: string;
  end_date?: string | null;
  updated_at?: string;
  created_at?: string;
  client_company_name?: string;
}

interface LeaveRequest {
  id: number;
  employee_id: number;
  employee_name: string;
  employee_code: string;
  leave_type: string;
  leave_type_display: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: string;
  decision_remarks?: string | null;
  created_at: string;
}

type Tone = "done" | "late" | "hold" | "active" | "none";
type DashboardTheme = "dark" | "light";

const DAY = 24 * 60 * 60 * 1000;

const getProjectStatus = (status?: string) =>
  String(status || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

const isOngoing = (status?: string) =>
  ["ACTIVE", "ONGOING", "IN_PROGRESS"].includes(getProjectStatus(status));

const isDone = (status?: string) =>
  ["COMPLETED", "DONE"].includes(getProjectStatus(status));

const isOnHold = (status?: string) =>
  getProjectStatus(status) === "ON_HOLD";

const getProjectStatusLabel = (status: string) => {
  if (isOngoing(status)) return "Ongoing";
  if (isDone(status)) return "Completed";
  if (isOnHold(status)) return "On Hold";
  if (getProjectStatus(status) === "INACTIVE") return "Inactive";
  return status || "Unknown";
};

const formatToday = () =>
  new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const parseDate = (value?: string | null) => {
  if (!value) return null;

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatLeaveDate = (value: string) => {
  const parsed = parseDate(value);

  if (!parsed) return value;

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const getSchedule = (project: Project, now: number) => {
  const start = parseDate(project.start_date);
  const end = parseDate(project.end_date);
  const endTime = end ? end.getTime() + DAY - 1 : null;

  if (isDone(project.status)) {
    return { percent: 100, label: "Delivered", tone: "done" as Tone };
  }

  let percent = 0;

  if (start && end && endTime! > start.getTime()) {
    percent = Math.round(
      Math.min(
        1,
        Math.max(0, (now - start.getTime()) / (endTime! - start.getTime()))
      ) * 100
    );
  }

  if (endTime === null) {
    return { percent, label: "No deadline", tone: "none" as Tone };
  }

  const daysLeft = Math.ceil((endTime - now) / DAY);

  if (now > endTime) {
    const late = Math.max(1, Math.ceil((now - endTime) / DAY));

    return {
      percent: 100,
      label: `${late} day${late === 1 ? "" : "s"} overdue`,
      tone: "late" as Tone,
    };
  }

  if (isOnHold(project.status)) {
    return { percent, label: "Paused", tone: "hold" as Tone };
  }

  return {
    percent,
    label: daysLeft <= 1 ? "Due today" : `${daysLeft} days left`,
    tone: "active" as Tone,
  };
};

const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();

  const role = localStorage.getItem("role") || "";

  const canAccessAccounts = role === "SUPER_ADMIN";
  const canAccessCRM = role === "SUPER_ADMIN" || role === "MANAGER";
  const canReviewLeave = role === "SUPER_ADMIN" || role === "HR";

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [pendingLeaves, setPendingLeaves] = useState<LeaveRequest[]>([]);
  const [leaveLoading, setLeaveLoading] = useState(true);
  const [leaveError, setLeaveError] = useState("");
  const [leaveActionId, setLeaveActionId] = useState<number | null>(null);

  const [currentDate, setCurrentDate] = useState(formatToday());

  const [theme, setTheme] = useState<DashboardTheme>(() => {
    const savedTheme = localStorage.getItem("admin_dashboard_theme");
    return savedTheme === "light" ? "light" : "dark";
  });

  // =====================================================
  // THEME
  // =====================================================

  useEffect(() => {
    const handleThemeChange = (event: Event) => {
      const nextTheme = (event as CustomEvent<DashboardTheme>).detail;

      if (nextTheme === "dark" || nextTheme === "light") {
        setTheme(nextTheme);
        localStorage.setItem("admin_dashboard_theme", nextTheme);
      }
    };

    window.addEventListener("admin-theme-change", handleThemeChange);

    return () => {
      window.removeEventListener("admin-theme-change", handleThemeChange);
    };
  }, []);

  // =====================================================
  // FETCH PROJECTS
  // =====================================================

  const fetchProjects = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(API_URLS.PROJECTS, {
        method: "GET",
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error(
          `Unable to load projects. Server returned ${response.status}.`
        );
      }

      const data = await response.json();

      const projectList: Project[] = Array.isArray(data)
        ? data
        : Array.isArray(data.results)
          ? data.results
          : [];

      setProjects(projectList);
    } catch (err) {
      console.error("Dashboard project loading error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load project information."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // FETCH PENDING LEAVE REQUESTS
  // =====================================================

  const fetchPendingLeaves = async () => {
    if (!canReviewLeave) {
      setLeaveLoading(false);
      return;
    }

    try {
      setLeaveLoading(true);
      setLeaveError("");

      const response = await fetch(
        `${API_URLS.LEAVE_REQUESTS}?status=PENDING`,
        {
          method: "GET",
          headers: getAuthHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || `Unable to load leave requests (${response.status}).`
        );
      }

      setPendingLeaves(
        Array.isArray(data.leave_requests) ? data.leave_requests : []
      );
    } catch (err) {
      console.error("Dashboard leave loading error:", err);

      setLeaveError(
        err instanceof Error
          ? err.message
          : "Unable to load pending leave requests."
      );
    } finally {
      setLeaveLoading(false);
    }
  };

  // =====================================================
  // APPROVE / REJECT LEAVE REQUEST
  // =====================================================

  const handleLeaveDecision = async (
    leaveId: number,
    action: "APPROVE" | "REJECT"
  ) => {
    let remarks = "";

    if (action === "REJECT") {
      const enteredRemarks = window.prompt(
        "Enter the reason for rejecting this leave request:"
      );

      if (enteredRemarks === null) return;

      remarks = enteredRemarks.trim();

      if (!remarks) {
        window.alert("Please provide a reason for rejecting the request.");
        return;
      }

      if (remarks.length > 500) {
        window.alert("The rejection reason cannot exceed 500 characters.");
        return;
      }
    } else {
      const confirmed = window.confirm(
        "Are you sure you want to approve this leave request?"
      );

      if (!confirmed) return;
    }

    try {
      setLeaveActionId(leaveId);
      setLeaveError("");

      const response = await fetch(
        `${API_URLS.LEAVE_REQUESTS}${leaveId}/decision/`,
        {
          method: "PATCH",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            action,
            ...(action === "REJECT" ? { remarks } : {}),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || `Unable to ${action.toLowerCase()} leave request.`
        );
      }

      await fetchPendingLeaves();
    } catch (err) {
      console.error("Leave decision error:", err);

      setLeaveError(
        err instanceof Error
          ? err.message
          : "Unable to process the leave request."
      );
    } finally {
      setLeaveActionId(null);
    }
  };

  useEffect(() => {
    fetchProjects();

    if (canReviewLeave) {
      fetchPendingLeaves();
    } else {
      setLeaveLoading(false);
    }

    const timer = window.setInterval(() => {
      setCurrentDate(formatToday());
    }, 60000);

    return () => window.clearInterval(timer);
  }, []);

  // =====================================================
  // STATISTICS
  // =====================================================

  const stats = useMemo(() => {
    const total = projects.length;
    const ongoing = projects.filter((p) => isOngoing(p.status)).length;
    const completed = projects.filter((p) => isDone(p.status)).length;
    const onHold = projects.filter((p) => isOnHold(p.status)).length;
    const rest = Math.max(0, total - ongoing - completed - onHold);

    return { total, ongoing, completed, onHold, rest };
  }, [projects]);

  const percentOfTotal = (value: number) =>
    !loading && stats.total ? Math.round((value / stats.total) * 100) : 0;

  // =====================================================
  // INSIGHTS
  // =====================================================

  const insights = useMemo(() => {
    const now = Date.now();
    const today = new Date();

    let overdue = 0;
    let dueSoon = 0;
    let startedThisMonth = 0;

    projects.forEach((project) => {
      const end = parseDate(project.end_date);
      const start = parseDate(project.start_date);
      const endTime = end ? end.getTime() + DAY - 1 : null;

      if (!isDone(project.status) && endTime !== null) {
        if (endTime < now) overdue += 1;
        else if (endTime - now <= 7 * DAY) dueSoon += 1;
      }

      if (
        start &&
        start.getMonth() === today.getMonth() &&
        start.getFullYear() === today.getFullYear()
      ) {
        startedThisMonth += 1;
      }
    });

    return { overdue, dueSoon, startedThisMonth };
  }, [projects]);

  // =====================================================
  // RECENT PROJECTS
  // =====================================================

  const recentProjects = useMemo(() => {
    const now = Date.now();

    return [...projects]
      .sort((a, b) => {
        const dateA = new Date(
          a.updated_at || a.created_at || a.start_date || 0
        ).getTime();

        const dateB = new Date(
          b.updated_at || b.created_at || b.start_date || 0
        ).getTime();

        return dateB - dateA;
      })
      .slice(0, 5)
      .map((project) => ({ project, schedule: getSchedule(project, now) }));
  }, [projects]);

  // =====================================================
  // QUICK ACCESS
  // =====================================================

  const quickLinks = [
    { title: "Employees", icon: Users, path: "/employees", color: "blue" },
    { title: "Projects", icon: FolderKanban, path: "/projects", color: "yellow" },
    { title: "Attendance", icon: Clock3, path: "/attendance", color: "purple" },
    { title: "Leave", icon: CalendarDays, path: "/attendance", color: "green" },
    {
      title: "Accounts",
      icon: Wallet,
      path: "/accounts",
      color: "orange",
      disabled: !canAccessAccounts,
    },
    ...(canAccessCRM
      ? [{ title: "CRM Leads", icon: ContactRound, path: "/crm-leads", color: "pink" }]
      : []),
    { title: "Reports", icon: BarChart3, path: "/reports", color: "slate" },
  ];

  const statCards = [
    {
      key: "total",
      label: "Total Projects",
      caption: "All registered projects",
      value: stats.total,
      percent: loading || !stats.total ? 0 : 100,
      icon: FolderKanban,
    },
    {
      key: "ongoing",
      label: "Ongoing",
      caption: `${percentOfTotal(stats.ongoing)}% of all projects`,
      value: stats.ongoing,
      percent: percentOfTotal(stats.ongoing),
      icon: CircleDot,
    },
    {
      key: "completed",
      label: "Completed",
      caption: `${percentOfTotal(stats.completed)}% of all projects`,
      value: stats.completed,
      percent: percentOfTotal(stats.completed),
      icon: CheckCircle2,
    },
    {
      key: "onhold",
      label: "On Hold",
      caption: `${percentOfTotal(stats.onHold)}% of all projects`,
      value: stats.onHold,
      percent: percentOfTotal(stats.onHold),
      icon: PauseCircle,
    },
  ];

  const insightRows = [
    {
      key: "overdue",
      label: "Overdue",
      caption: "Past their end date",
      value: insights.overdue,
      icon: AlertCircle,
    },
    {
      key: "soon",
      label: "Due this week",
      caption: "Ending within 7 days",
      value: insights.dueSoon,
      icon: CalendarClock,
    },
    {
      key: "new",
      label: "Started this month",
      caption: "New projects",
      value: insights.startedThisMonth,
      icon: CalendarPlus,
    },
  ];

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <main className="admin-dashboard-content" data-theme={theme}>
      {error && (
        <div className="ad-error-message">
          <span>{error}</span>
          <button type="button" onClick={fetchProjects}>
            Try again
          </button>
        </div>
      )}

      {/* PROJECT COUNTS - DISPLAY ONLY, NOT CLICKABLE */}

      <section className="ad-stats" aria-label="Project counts">
        {statCards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.key}
              className={`ad-glass ad-stat-card ad-stat-${card.key}`}
            >
              <div className="ad-stat-top">
                <span className="ad-stat-label">{card.label}</span>
                <span className="ad-stat-icon">
                  <Icon size={19} />
                </span>
              </div>

              <div className="ad-stat-mid">
                <strong className="ad-stat-value">
                  {loading ? "—" : card.value}
                </strong>
                <span className="ad-stat-caption">{card.caption}</span>
              </div>

              <div className="ad-meter">
                <span style={{ width: `${card.percent}%` }} />
              </div>
            </div>
          );
        })}
      </section>

      {/* ANALYTICS */}

      <section className="ad-main">
        {/* RECENT PROJECTS */}

        <div className="ad-glass ad-panel ad-recent">
          <div className="ad-panel-heading">
            <div>
              <h3>Recent Projects</h3>
              <p>Latest activity with schedule progress</p>
            </div>

            <div className="ad-panel-actions">
              <button
                type="button"
                className="ad-primary-button ad-primary-button--compact"
                onClick={() => navigate("/projects")}
              >
                Projects
                <span className="ad-primary-icon">
                  <Plus size={13} strokeWidth={2.4} />
                </span>
              </button>

              <button
                type="button"
                className="ad-view-all"
                onClick={() => navigate("/projects")}
              >
                View All
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <div className="ad-recent-cols" aria-hidden="true">
            <span>Project</span>
            <span>Status</span>
            <span>Schedule used</span>
            <span>Due</span>
          </div>

          {loading ? (
            <div className="ad-empty">Loading projects...</div>
          ) : recentProjects.length === 0 ? (
            <div className="ad-empty">
              <FolderKanban size={26} />
              <strong>No projects available</strong>
              <span>Your projects will appear here.</span>
            </div>
          ) : (
            <div className="ad-recent-list">
              {recentProjects.map(({ project, schedule }) => {
                const status = getProjectStatus(project.status);

                return (
                  <button
                    type="button"
                    key={project.id}
                    className="ad-recent-row"
                    onClick={() => navigate(`/projects/${project.id}`)}
                  >
                    <span className="ad-recent-project">
                      <span className="ad-recent-icon">
                        <FolderKanban size={16} />
                      </span>

                      <span className="ad-recent-name">
                        <strong>{project.project_name}</strong>
                        <small>
                          {project.client_company_name || `Project #${project.id}`}
                        </small>
                      </span>
                    </span>

                    <span
                      className={`ad-project-status status-${status.toLowerCase()}`}
                    >
                      <i />
                      {getProjectStatusLabel(project.status)}
                    </span>

                    <span className="ad-schedule">
                      <span className="ad-schedule-track">
                        <span
                          className={`ad-schedule-fill tone-${schedule.tone}`}
                          style={{ width: `${schedule.percent}%` }}
                        />
                      </span>
                      <b>{schedule.percent}%</b>
                    </span>

                    <span className={`ad-due tone-${schedule.tone}`}>
                      {schedule.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* SIDE PANELS */}

        <div className="ad-side">
          {/* PENDING LEAVE REQUESTS */}

          <div className="ad-glass ad-panel ad-leave-panel">
            <div className="ad-panel-heading">
              <div>
                <h3>Pending Leave Requests</h3>
                <p>
                  {canReviewLeave
                    ? `${pendingLeaves.length} request${pendingLeaves.length === 1 ? "" : "s"} waiting for review`
                    : "Leave requests are managed by HR and Super Admin"}
                </p>
              </div>

              <button
                type="button"
                className="ad-view-all"
                onClick={() => navigate("/attendance")}
              >
                View All
                <ChevronRight size={14} />
              </button>
            </div>

            {!canReviewLeave ? (
              <div className="ad-empty">
                <CalendarCheck size={26} />
                <span>HR and Super Admin can review leave requests.</span>
              </div>
            ) : leaveLoading ? (
              <div className="ad-empty">Loading leave requests...</div>
            ) : leaveError ? (
              <div className="ad-empty">
                <span>{leaveError}</span>
                <button
                  type="button"
                  className="ad-view-all"
                  onClick={fetchPendingLeaves}
                >
                  Try again
                </button>
              </div>
            ) : pendingLeaves.length === 0 ? (
              <div className="ad-empty">
                <CalendarCheck size={26} />
                <strong>No pending leave requests</strong>
                <span>All leave requests have been reviewed.</span>
              </div>
            ) : (
              <div className="ad-leave-list">
                {pendingLeaves.map((leave) => (
                  <article className="ad-leave-card" key={leave.id}>
                    <div className="ad-leave-card-top">
                      <div className="ad-leave-employee">
                        <span className="ad-leave-avatar">
                          {leave.employee_name?.charAt(0)?.toUpperCase() || "E"}
                        </span>

                        <div>
                          <strong>{leave.employee_name}</strong>
                          <small>
                            {leave.employee_code || `Employee #${leave.employee_id}`}
                          </small>
                        </div>
                      </div>

                      <span className="ad-leave-type">
                        {leave.leave_type_display || leave.leave_type}
                      </span>
                    </div>

                    <div className="ad-leave-dates">
                      <CalendarDays size={14} />
                      <span>
                        {formatLeaveDate(leave.start_date)} –{" "}
                        {formatLeaveDate(leave.end_date)}
                      </span>
                    </div>

                    <div className="ad-leave-reason">
                      <span>Reason</span>
                      <p>{leave.reason}</p>
                    </div>

                    <div className="ad-leave-actions">
                      <button
                        type="button"
                        className="ad-leave-approve"
                        disabled={leaveActionId !== null}
                        onClick={() =>
                          handleLeaveDecision(leave.id, "APPROVE")
                        }
                      >
                        <CheckCircle2 size={15} />
                        {leaveActionId === leave.id ? "Processing..." : "Approve"}
                      </button>

                      <button
                        type="button"
                        className="ad-leave-reject"
                        disabled={leaveActionId !== null}
                        onClick={() =>
                          handleLeaveDecision(leave.id, "REJECT")
                        }
                      >
                        <XCircle size={15} />
                        Reject
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* SCHEDULE INSIGHTS */}

          <div className="ad-glass ad-panel ad-insights">
            <div className="ad-panel-heading">
              <div>
                <h3>Schedule Insights</h3>
                <p>What needs your attention</p>
              </div>
            </div>

            <div className="ad-insight-list">
              {insightRows.map((row) => {
                const Icon = row.icon;

                return (
                  <div
                    key={row.key}
                    className={`ad-insight ad-insight-${row.key}`}
                  >
                    <span className="ad-insight-icon">
                      <Icon size={17} />
                    </span>

                    <span className="ad-insight-text">
                      <strong>{row.label}</strong>
                      <small>{row.caption}</small>
                    </span>

                    <b>{loading ? "—" : row.value}</b>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* QUICK ACCESS */}

      <nav className="ad-quick-grid" aria-label="Quick access">
        {quickLinks.map((item) => {
          const Icon = item.icon;

          return (
            <button
              type="button"
              key={item.title}
              className={`ad-glass ad-quick-card ${
                item.disabled ? "ad-quick-disabled" : ""
              }`}
              onClick={() => {
                if (!item.disabled) navigate(item.path);
              }}
              disabled={item.disabled}
            >
              <span className={`ad-quick-icon ${item.color}`}>
                <Icon size={17} />
              </span>
              <strong>{item.title}</strong>
            </button>
          );
        })}
      </nav>
    </main>
  );
};

export default AdminDashboard;
