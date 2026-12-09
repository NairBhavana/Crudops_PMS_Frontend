import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FolderKanban, LogOut } from "lucide-react";

import { clearSession } from "../api";
import "./ClientLayout.css";

interface ClientLayoutProps {
    children: ReactNode;
}

function ClientLayout({ children }: ClientLayoutProps) {
    const navigate = useNavigate();
    const location = useLocation();

    const username = localStorage.getItem("username") || "Client";

    const isProjectsActive =
        location.pathname === "/dashboard" ||
        location.pathname.startsWith("/client/projects");

    const handleLogout = () => {
        clearSession();
        navigate("/", { replace: true });
    };

    return (
        <div className="cp-shell">
            <aside className="cp-sidebar">
                <div className="cp-brand">
                    <span className="cp-brand-mark">C</span>
                    <div>
                        <strong>CRUDOPS</strong>
                        <small>Client Portal</small>
                    </div>
                </div>

                <nav className="cp-nav">
                    <button
                        type="button"
                        className={`cp-nav-item ${isProjectsActive ? "active" : ""}`}
                        onClick={() => navigate("/dashboard")}
                    >
                        <FolderKanban size={18} />
                        <span>My Projects</span>
                    </button>
                </nav>

                <div className="cp-sidebar-bottom">
                    <div className="cp-user">
                        <div className="cp-avatar">
                            {username.charAt(0).toUpperCase()}
                        </div>
                        <div className="cp-user-text">
                            <strong title={username}>{username}</strong>
                            <span>Client</span>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="cp-logout"
                        onClick={handleLogout}
                    >
                        <LogOut size={16} />
                        <span>Logout</span>
                    </button>
                </div>
            </aside>

            <main className="cp-main">{children}</main>
        </div>
    );
}

export default ClientLayout;