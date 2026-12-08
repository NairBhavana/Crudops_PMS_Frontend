import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faGaugeHigh,
    faListCheck,
    faCalendarCheck,
    faUser,
    faFileInvoiceDollar,
    faBell,
    faRightFromBracket,
} from "@fortawesome/free-solid-svg-icons";

import { API_URLS, authFetch, clearSession, isLoggedIn } from "../api";

interface EmployeeProfile {
    first_name?: string;
    last_name?: string;
    full_name?: string;
    username?: string;
    employee_id?: string;
    role?: string;
}

interface ProfileResponse {
    employee?: EmployeeProfile;
    user?: EmployeeProfile;
    first_name?: string;
    last_name?: string;
    full_name?: string;
    username?: string;
    employee_id?: string;
    role?: string;
}

interface Notification {
    id: number;
    is_read?: boolean;
    read?: boolean;
}

const sidebarItems = [
    { label: "Dashboard", path: "/dashboard", icon: faGaugeHigh },
    { label: "My Tasks", path: "/tasks", icon: faListCheck },
    { label: "My Attendance", path: "/my-attendance", icon: faCalendarCheck },
    { label: "My Profile", path: "/profile", icon: faUser },
    { label: "Pay Slip", path: "/pay-slip", icon: faFileInvoiceDollar },
];

function EmployeeSidebar() {
    const navigate = useNavigate();
    const location = useLocation();

    const [profile, setProfile] = useState<EmployeeProfile>({});
    const [unreadCount, setUnreadCount] = useState(0);

    const username = localStorage.getItem("username") || "Employee";
    const role = localStorage.getItem("role") || "EMPLOYEE";

    const getRoleName = () => {
        if (role === "MANAGER") return "Manager / Team Lead";
        if (role === "EMPLOYEE") return "Employee";
        return role;
    };

    const fetchProfile = async () => {
        if (!isLoggedIn()) return;

        try {
            // authFetch clears the session and redirects to login on a 401.
            const response = await authFetch(API_URLS.MY_PROFILE, {
                method: "GET",
                cache: "no-store",
            });

            if (!response.ok) {
                console.error("Profile request failed:", response.status);
                return;
            }

            const data: ProfileResponse = await response.json();

            // Support both nested and direct API responses.
            const employeeData =
                data.employee ||
                data.user ||
                data;

            setProfile(employeeData);
        } catch (error) {
            console.error("Unable to load employee profile:", error);
        }
    };

    const fetchNotifications = async () => {
        if (!isLoggedIn()) return;

        try {
            const response = await authFetch(API_URLS.NOTIFICATIONS, {
                method: "GET",
                cache: "no-store",
            });

            if (!response.ok) return;

            const data = await response.json();

            const notifications: Notification[] = Array.isArray(data)
                ? data
                : Array.isArray(data.results)
                    ? data.results
                    : [];

            const count = notifications.filter(
                (notification) =>
                    !(notification.is_read ?? notification.read ?? false)
            ).length;

            setUnreadCount(count);
        } catch (error) {
            console.error("Unable to load employee notifications:", error);
        }
    };

    useEffect(() => {
        fetchProfile();
        fetchNotifications();

        const interval = window.setInterval(() => {
            // Stop polling as soon as the session is gone.
            if (!isLoggedIn()) {
                window.clearInterval(interval);
                return;
            }

            fetchNotifications();
        }, 15000);

        return () => window.clearInterval(interval);
    }, []);

    const handleLogout = () => {
        clearSession();

        navigate("/", { replace: true });
    };

    const fullName =
        profile.full_name?.trim() ||
        [profile.first_name, profile.last_name]
            .filter(Boolean)
            .join(" ")
            .trim();

    const displayName =
        fullName ||
        profile.username ||
        username;

    const displayEmployeeId =
        profile.employee_id ||
        localStorage.getItem("employee_id") ||
        "";

    return (
        <aside className="employee-sidebar">

            <div className="employee-sidebar-logo">
                <div className="employee-sidebar-brand">
                    <span className="employee-sidebar-brand-mark">
                        C
                    </span>

                    <div>
                        <strong>CRUDOPS</strong>
                        <small>Employee Portal</small>
                    </div>
                </div>

                <button
                    type="button"
                    className="employee-sidebar-notification"
                    onClick={() => navigate("/notifications")}
                    aria-label="View notifications"
                    title="Notifications"
                >
                    <FontAwesomeIcon icon={faBell} />

                    {unreadCount > 0 && (
                        <span className="employee-sidebar-notification-count">
                            {unreadCount > 99 ? "99+" : unreadCount}
                        </span>
                    )}
                </button>
            </div>

            <nav className="employee-sidebar-menu">
                {sidebarItems.map((item) => {
                    const isActive =
                        location.pathname === item.path ||
                        location.pathname.startsWith(`${item.path}/`);

                    return (
                        <button
                            key={item.path}
                            type="button"
                            className={`employee-menu-item ${
                                isActive ? "active" : ""
                            }`}
                            onClick={() => navigate(item.path)}
                        >
                            <span className="employee-menu-icon">
                                <FontAwesomeIcon icon={item.icon} />
                            </span>

                            <span className="employee-menu-label">
                                {item.label}
                            </span>
                        </button>
                    );
                })}
            </nav>

            <div className="employee-sidebar-bottom">

                <div className="employee-sidebar-user">
                    <div className="employee-sidebar-avatar">
                        {displayName.charAt(0).toUpperCase()}
                    </div>

                    <div className="employee-sidebar-user-details">
                        <strong title={displayName}>
                            {displayName}
                        </strong>

                        <span>{getRoleName()}</span>

                        {displayEmployeeId && (
                            <small>{displayEmployeeId}</small>
                        )}
                    </div>
                </div>

                <button
                    type="button"
                    className="employee-sidebar-logout"
                    onClick={handleLogout}
                >
                    <FontAwesomeIcon icon={faRightFromBracket} />
                    <span>Logout</span>
                </button>

            </div>
        </aside>
    );
}

export default EmployeeSidebar;