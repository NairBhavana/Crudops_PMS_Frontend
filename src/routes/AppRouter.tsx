import type { ReactNode } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";

import Login from "../auth/Login";
import ActivateEmployee from "../auth/ActivateEmployee";
import AdminDashboard from "../admin/AdminDashboard";
import EmployeeDashboard from "../employee/EmployeeDashboard";
import EmployeeManagement from "../employee/EmployeeManagement";
import EmployeeDetails from "../employee/EmployeeDetails";
import Tasks from "../pages/Tasks";
import Projects from "../admin/Projects";
import CompanyAccounts from "../admin/CompanyAccounts";
import ProjectDetails, { AccountsPage } from "../admin/ProjectDetails";
import ProjectCredentials from "../admin/ProjectCredentials";
import AgreementVault from "../admin/AgreementVault";
import Attendance from "../admin/Attendance";
import EmployeeAttendanceCalendar from "../employee/EmployeeAttendanceCalendar";
import LeaveApplication from "../employee/LeaveApplication";
import Notifications from "../employee/Notifications";
import EmployeeProfile from "../employee/EmployeeProfile";
import PaySlip from "../employee/PaySlip";
import AdminLayout from "../layouts/AdminLayout";
import EmployeeLayout from "../layouts/EmployeeLayout";
import ClientLayout from "../layouts/ClientLayout";
import ClientProjects from "../client/ClientProjects";
import ClientProjectDetails from "../client/ClientProjectDetails";
import CRMLeads from "../admin/CRMLeads";
import { clearSession, isLoggedIn } from "../api";

// ---------------------------------------------------------------------------
// Role groups
// ---------------------------------------------------------------------------

const ADMIN_HR_ROLES = ["SUPER_ADMIN", "HR"];
const EMPLOYEE_ROLES = ["EMPLOYEE", "MANAGER"];
const CLIENT_ROLES = ["CLIENT"];
const ALL_STAFF_ROLES = [...ADMIN_HR_ROLES, ...EMPLOYEE_ROLES];
const SUPER_ADMIN_ROLES = ["SUPER_ADMIN"];

// CRM access: Admin and Management only
const CRM_ROLES = ["SUPER_ADMIN", "MANAGER"];

const getRole = (): string => localStorage.getItem("role") || "";

// ---------------------------------------------------------------------------
// Route helpers (the session is read when a route opens, so it is always fresh)
// ---------------------------------------------------------------------------

// Wraps a page in the correct layout for the logged-in role.
const withLayout = (role: string, page: ReactNode): ReactNode => {
    if (ADMIN_HR_ROLES.includes(role)) {
        return <AdminLayout>{page}</AdminLayout>;
    }

    if (EMPLOYEE_ROLES.includes(role)) {
        return <EmployeeLayout>{page}</EmployeeLayout>;
    }

    if (CLIENT_ROLES.includes(role)) {
        return <ClientLayout>{page}</ClientLayout>;
    }

    return <Navigate to="/dashboard" replace />;
};

// Login / activation pages: logged-in users go straight to the dashboard.
const PublicOnly = ({ children }: { children: ReactNode }) => {
    if (isLoggedIn()) {
        return <Navigate to="/dashboard" replace />;
    }

    return <>{children}</>;
};

// Protected page: must be logged in and have one of the allowed roles.
const Guard = ({
    roles,
    children,
}: {
    roles: string[];
    children: ReactNode;
}) => {
    if (!isLoggedIn()) {
        return <Navigate to="/" replace />;
    }

    const role = getRole();

    if (!roles.includes(role)) {
        return <Navigate to="/dashboard" replace />;
    }

    return <>{withLayout(role, children)}</>;
};

// ---------------------------------------------------------------------------
// Pages defined in this file
// ---------------------------------------------------------------------------

const DashboardRoute = () => {
    if (!isLoggedIn()) {
        return <Navigate to="/" replace />;
    }

    const role = getRole();

    if (ADMIN_HR_ROLES.includes(role)) {
        return (
            <AdminLayout>
                <AdminDashboard />
            </AdminLayout>
        );
    }

    if (EMPLOYEE_ROLES.includes(role)) {
        return (
            <EmployeeLayout>
                <EmployeeDashboard />
            </EmployeeLayout>
        );
    }

    if (CLIENT_ROLES.includes(role)) {
        return (
            <ClientLayout>
                <ClientProjects />
            </ClientLayout>
        );
    }

    // Unknown role: clear the session so we do not loop between "/" and "/dashboard".
    clearSession();
    return <Navigate to="/" replace />;
};

const EmployeeAttendancePage = () => {
    return (
        <main className="attendance-page">
            <header className="attendance-page-heading">
                <div>
                    <h1>My Attendance</h1>
                    <p>View your attendance and submit leave requests.</p>
                </div>
            </header>

            <div className="attendance-content-grid employee-attendance-content-grid">
                <EmployeeAttendanceCalendar />
                <LeaveApplication />
            </div>
        </main>
    );
};

const ReportsPage = () => {
    const navigate = useNavigate();
    const role = localStorage.getItem("role") || "";

    const reports = [
        {
            title: "Employee Reports",
            description: "View employee information and records.",
            path: "/employees",
        },
        {
            title: "Project Reports",
            description: "Review project progress and assignments.",
            path: "/projects",
        },
        {
            title: "Task Reports",
            description: "Review task status and completion.",
            path: "/tasks",
        },
        {
            title: "Attendance Reports",
            description: "Review attendance information.",
            path: "/attendance",
        },
        ...(role === "SUPER_ADMIN"
            ? [
                {
                    title: "Accounts Reports",
                    description: "Review company and project accounts.",
                    path: "/accounts",
                },
            ]
            : []),
    ];

    return (
        <div style={{ padding: 25 }}>
            <h1>Reports</h1>
            <p>Choose a section to view its reports and information.</p>

            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: 16,
                    marginTop: 20,
                }}
            >
                {reports.map((report) => (
                    <button
                        key={report.path}
                        type="button"
                        onClick={() => navigate(report.path)}
                        style={{
                            textAlign: "left",
                            padding: 20,
                            border: "1px solid #e2e8f0",
                            borderRadius: 12,
                            background: "#fff",
                            cursor: "pointer",
                        }}
                    >
                        <strong>{report.title}</strong>
                        <p style={{ marginBottom: 0, color: "#64748b" }}>
                            {report.description}
                        </p>
                    </button>
                ))}
            </div>
        </div>
    );
};

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

const AppRouter = () => {
    return (
        <Routes>
            <Route
                path="/"
                element={
                    <PublicOnly>
                        <Login />
                    </PublicOnly>
                }
            />

            <Route
                path="/login"
                element={
                    <PublicOnly>
                        <Login />
                    </PublicOnly>
                }
            />

            <Route
                path="/activate"
                element={<ActivateEmployee />}
            />

            <Route
                path="/dashboard"
                element={<DashboardRoute />}
            />

            {/* Client portal */}
            <Route
                path="/client/projects"
                element={<Navigate to="/dashboard" replace />}
            />

            <Route
                path="/client/projects/:id"
                element={
                    <Guard roles={CLIENT_ROLES}>
                        <ClientProjectDetails />
                    </Guard>
                }
            />

            {/* Admin / HR employee management */}
            <Route
                path="/employees"
                element={
                    <Guard roles={ADMIN_HR_ROLES}>
                        <EmployeeManagement />
                    </Guard>
                }
            />

            <Route
                path="/employees/:id"
                element={
                    <Guard roles={ADMIN_HR_ROLES}>
                        <EmployeeDetails />
                    </Guard>
                }
            />

            {/* Admin / HR projects */}
            <Route
                path="/projects"
                element={
                    <Guard roles={ADMIN_HR_ROLES}>
                        <Projects />
                    </Guard>
                }
            />

            <Route
                path="/projects/:id"
                element={
                    <Guard roles={ADMIN_HR_ROLES}>
                        <ProjectDetails />
                    </Guard>
                }
            />

            {/* Company Accounts - Super Admin only */}
            <Route
                path="/accounts"
                element={
                    <Guard roles={SUPER_ADMIN_ROLES}>
                        <CompanyAccounts />
                    </Guard>
                }
            />

            {/* Project Accounts - existing access preserved */}
            <Route
                path="/projects/:id/accounts"
                element={
                    <Guard roles={ADMIN_HR_ROLES}>
                        <AccountsPage />
                    </Guard>
                }
            />

            <Route
                path="/projects/:id/credentials"
                element={
                    <Guard roles={ADMIN_HR_ROLES}>
                        <ProjectCredentials />
                    </Guard>
                }
            />

            <Route
                path="/projects/:id/vault"
                element={
                    <Guard roles={ADMIN_HR_ROLES}>
                        <AgreementVault />
                    </Guard>
                }
            />

            {/* Tasks */}
            <Route
                path="/tasks"
                element={
                    <Guard roles={ALL_STAFF_ROLES}>
                        <Tasks />
                    </Guard>
                }
            />

            {/* Admin / HR Attendance */}
            <Route
                path="/attendance"
                element={
                    <Guard roles={ADMIN_HR_ROLES}>
                        <Attendance />
                    </Guard>
                }
            />

            {/* Employee / Manager self-attendance */}
            <Route
                path="/my-attendance"
                element={
                    <Guard roles={EMPLOYEE_ROLES}>
                        <EmployeeAttendancePage />
                    </Guard>
                }
            />

            {/* Employee / Manager My Profile */}
            <Route
                path="/profile"
                element={
                    <Guard roles={EMPLOYEE_ROLES}>
                        <EmployeeProfile />
                    </Guard>
                }
            />

            {/* Employee / Manager Pay Slip */}
            <Route
                path="/pay-slip"
                element={
                    <Guard roles={EMPLOYEE_ROLES}>
                        <PaySlip />
                    </Guard>
                }
            />

            {/* Employee / Manager Leave Application */}
            <Route
                path="/leave-application"
                element={
                    <Guard roles={EMPLOYEE_ROLES}>
                        <LeaveApplication />
                    </Guard>
                }
            />

            {/* Notifications */}
            <Route
                path="/notifications"
                element={
                    <Guard roles={ALL_STAFF_ROLES}>
                        <Notifications />
                    </Guard>
                }
            />

            {/* Reports */}
            <Route
                path="/reports"
                element={
                    <Guard roles={ADMIN_HR_ROLES}>
                        <ReportsPage />
                    </Guard>
                }
            />

            {/* CRM Leads - Admin and Management only */}
            <Route
                path="/crm-leads"
                element={
                    <Guard roles={CRM_ROLES}>
                        <CRMLeads />
                    </Guard>
                }
            />

            {/* Existing coin-management redirects preserved */}
            <Route
                path="/coin-assignment/*"
                element={<Navigate to="/employees" replace />}
            />

            <Route
                path="/coin-management"
                element={<Navigate to="/employees" replace />}
            />

            <Route
                path="*"
                element={<Navigate to="/dashboard" replace />}
            />
        </Routes>
    );
};

export default AppRouter;