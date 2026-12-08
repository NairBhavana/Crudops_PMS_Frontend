import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
    LayoutDashboard,
    Users,
    FolderKanban,
    CalendarCheck,
    BarChart3,
    ReceiptText,
    LogOut,
    ContactRound,
} from "lucide-react";

import "../admin/AdminSidebar.css";

interface SidebarItem {
    label: string;
    path: string;
    icon: React.ReactNode;
    comingSoon?: boolean;
}

type DashboardTheme = "dark" | "light";

const AdminSidebar: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();

    const role = localStorage.getItem("role") || "";
    const canAccessCRM = role === "SUPER_ADMIN";

    const [theme, setTheme] = useState<DashboardTheme>(() => {
        const savedTheme = localStorage.getItem("admin_dashboard_theme");
        return savedTheme === "light" ? "light" : "dark";
    });

    const [showComingSoon, setShowComingSoon] = useState(false);

    // =====================================================
    // THEME SYNCHRONIZATION
    // =====================================================

    useEffect(() => {
        const handleThemeChange = (event: Event) => {
            const nextTheme = (event as CustomEvent<DashboardTheme>).detail;

            if (nextTheme === "dark" || nextTheme === "light") {
                setTheme(nextTheme);
            }
        };

        const handleStorage = (event: StorageEvent) => {
            if (event.key === "admin_dashboard_theme") {
                setTheme(event.newValue === "light" ? "light" : "dark");
            }
        };

        window.addEventListener("admin-theme-change", handleThemeChange);
        window.addEventListener("storage", handleStorage);

        return () => {
            window.removeEventListener("admin-theme-change", handleThemeChange);
            window.removeEventListener("storage", handleStorage);
        };
    }, []);

    // =====================================================
    // SIDEBAR NAVIGATION ITEMS
    // =====================================================

    const sidebarItems: SidebarItem[] = [
        {
            label: "Dashboard",
            path: "/dashboard",
            icon: <LayoutDashboard size={17} />,
        },
        {
            label: "Employees",
            path: "/employees",
            icon: <Users size={17} />,
        },
        {
            label: "Projects",
            path: "/projects",
            icon: <FolderKanban size={17} />,
        },
        {
            label: "Attendance",
            path: "/attendance",
            icon: <CalendarCheck size={17} />,
        },
        {
            label: "Accounts",
            path: "/accounts",
            icon: <ReceiptText size={17} />,
        },
        ...(canAccessCRM
            ? [
                  {
                      label: "CRM Leads",
                      path: "/crm-leads",
                      icon: <ContactRound size={17} />,
                  },
              ]
            : []),
        {
            label: "Reports",
            path: "/reports",
            icon: <BarChart3 size={17} />,
        },
    ];

    // =====================================================
    // SIDEBAR CLICK
    // =====================================================

    const handleSidebarClick = (item: SidebarItem) => {
        if (item.comingSoon) {
            setShowComingSoon(true);
            return;
        }

        navigate(item.path);
    };

    // =====================================================
    // LOGOUT
    // =====================================================

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("auth_token");
        localStorage.removeItem("user");
        localStorage.removeItem("username");
        localStorage.removeItem("employee_id");
        localStorage.removeItem("role");

        window.location.replace("/login");
    };

    const currentPath = location.pathname.replace(/\/+$/, "") || "/";

    // =====================================================
    // RENDER
    // =====================================================

    return (
        <aside className="sidebar" data-theme={theme}>
            <style>{`
                .sidebar[data-theme="dark"] {
                    color: #f3f4f6;
                    background: #17191f;
                    border-color: #30343d;
                    color-scheme: dark;
                }

                .sidebar[data-theme="dark"] .sidebar-logo-text h2,
                .sidebar[data-theme="dark"] .sidebar-item,
                .sidebar[data-theme="dark"] .sidebar-logout {
                    color: #f3f4f6;
                }

                .sidebar[data-theme="dark"] .sidebar-logo-text span {
                    color: #a6adba;
                }

                .sidebar[data-theme="dark"] .sidebar-item:hover,
                .sidebar[data-theme="dark"] .sidebar-logout:hover {
                    background: #292d36;
                }

                .sidebar[data-theme="dark"] .sidebar-item.active {
                    background: rgba(245, 196, 0, 0.14);
                    color: #f5c400;
                }

                .sidebar[data-theme="dark"] .sidebar-nav-divider {
                    background: #363b45;
                }
            `}</style>

            {/* LOGO */}

            <div className="sidebar-logo">
                <div className="sidebar-logo-icon">PMS</div>

                <div className="sidebar-logo-text">
                    <h2>CRUDOPS</h2>
                    <span>Admin Portal</span>
                </div>
            </div>

            {/* NAVIGATION */}

            <nav className="sidebar-nav">
                <span className="sidebar-nav-divider" />

                {sidebarItems.map((item) => {
                    const isActive =
                        item.path === "/dashboard"
                            ? currentPath === "/dashboard" || currentPath === "/"
                            : currentPath === item.path ||
                              currentPath.startsWith(`${item.path}/`);

                    return (
                        <button
                            key={item.path}
                            type="button"
                            className={`sidebar-item ${isActive ? "active" : ""}`}
                            onClick={() => handleSidebarClick(item)}
                            title={item.label}
                            aria-label={item.label}
                            data-tip={item.label}
                        >
                            <span className="sidebar-icon">{item.icon}</span>
                            <span>{item.label}</span>
                        </button>
                    );
                })}
            </nav>

            {/* BOTTOM SECTION */}

            <div className="sidebar-bottom">
                <div className="sidebar-user" />

                <button
                    type="button"
                    className="sidebar-logout"
                    title="Logout"
                    aria-label="Logout"
                    data-tip="Logout"
                    onClick={handleLogout}
                >
                    <LogOut size={18} />
                    <span className="sidebar-logout-label">Logout</span>
                </button>
            </div>

            {/* COMING SOON POPUP */}

            {showComingSoon && (
                <div
                    onClick={() => setShowComingSoon(false)}
                    style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(0, 0, 0, 0.35)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        zIndex: 10000,
                        padding: "20px",
                    }}
                >
                    <div
                        onClick={(event) => event.stopPropagation()}
                        style={{
                            background: "#ffffff",
                            borderRadius: "12px",
                            padding: "30px",
                            width: "100%",
                            maxWidth: "360px",
                            textAlign: "center",
                            boxShadow: "0 10px 35px rgba(0,0,0,0.15)",
                        }}
                    >
                        <div style={{ fontSize: "38px", marginBottom: "12px" }}>
                            🚀
                        </div>

                        <h3 style={{ margin: "0 0 10px", color: "#222" }}>
                            Coming Soon!
                        </h3>

                        <p style={{ margin: "0 0 20px", color: "#666" }}>
                            This feature is currently under development.
                            It will be available soon.
                        </p>

                        <button
                            type="button"
                            onClick={() => setShowComingSoon(false)}
                            style={{
                                background: "#f5c400",
                                color: "#222",
                                border: "none",
                                borderRadius: "6px",
                                padding: "10px 25px",
                                fontWeight: 600,
                                cursor: "pointer",
                            }}
                        >
                            OK
                        </button>
                    </div>
                </div>
            )}
        </aside>
    );
};

export default AdminSidebar;