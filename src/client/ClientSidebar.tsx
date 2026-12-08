
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";

import {
    LayoutDashboard,
    FolderKanban,
    LogOut,
    Bell,
    X,
} from "lucide-react";

import {
    API_URLS,
    authFetch,
    clearSession,
    isLoggedIn,
} from "../api";

import "../admin/AdminSidebar.css";

interface ClientProfile {
    first_name?: string;
    last_name?: string;
    full_name?: string;
    client_name?: string;
    company_name?: string;
}

interface ProfileResponse {
    client?: ClientProfile;
    profile?: ClientProfile;
    user?: ClientProfile;
    first_name?: string;
    last_name?: string;
    full_name?: string;
    client_name?: string;
    company_name?: string;
}

interface Notification {
    id: number | string;
    title?: string;
    message?: string;
    description?: string;
    created_at?: string;
    is_read?: boolean;
    read?: boolean;
}

const ClientSidebar: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();

    const [client, setClient] = useState<ClientProfile>({});
    const [showNotifications, setShowNotifications] = useState(false);
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loadingNotifications, setLoadingNotifications] = useState(false);

    const notificationButtonRef = useRef<HTMLButtonElement>(null);
    const notificationDropdownRef = useRef<HTMLDivElement>(null);

    const [dropdownPosition, setDropdownPosition] = useState({
        top: 0,
        left: 0,
    });

    const sidebarItems = [
        {
            label: "Dashboard",
            path: "/dashboard",
            icon: <LayoutDashboard size={17} />,
        },
        {
            label: "My Projects",
            path: "/client/projects",
            icon: <FolderKanban size={17} />,
        },
    ];

    // Fetch logged-in client profile
    const fetchClientProfile = async () => {
        if (!isLoggedIn()) return;

        try {
            const response = await authFetch(API_URLS.MY_PROFILE, {
                method: "GET",
                cache: "no-store",
            });

            if (!response.ok) {
                console.error("Client profile request failed:", response.status);
                return;
            }

            const data: ProfileResponse = await response.json();

            setClient(
                data.client ||
                data.profile ||
                data.user ||
                data
            );
        } catch (error) {
            console.error("Unable to load client profile:", error);
        }
    };

    // Fetch notifications
    const fetchNotifications = async () => {
        if (!isLoggedIn()) {
            setNotifications([]);
            return;
        }

        try {
            setLoadingNotifications(true);

            const response = await authFetch(API_URLS.NOTIFICATIONS, {
                method: "GET",
                cache: "no-store",
            });

            if (!response.ok) {
                throw new Error("Unable to fetch notifications");
            }

            const data = await response.json();

            const notificationList = Array.isArray(data)
                ? data
                : Array.isArray(data.results)
                    ? data.results
                    : [];

            setNotifications(notificationList);
        } catch (error) {
            console.error("Notification error:", error);
        } finally {
            setLoadingNotifications(false);
        }
    };

    const unreadCount = notifications.filter(
        (notification) =>
            !(notification.is_read ?? notification.read ?? false)
    ).length;

    // Dropdown positioning
    const updateDropdownPosition = () => {
        const button = notificationButtonRef.current;

        if (!button) return;

        const rect = button.getBoundingClientRect();
        const dropdownWidth = Math.min(360, window.innerWidth - 24);

        let left = rect.right - dropdownWidth;

        left = Math.max(
            12,
            Math.min(left, window.innerWidth - dropdownWidth - 12)
        );

        setDropdownPosition({
            top: rect.bottom + 12,
            left,
        });
    };

    const handleNotificationClick = () => {
        if (showNotifications) {
            setShowNotifications(false);
            return;
        }

        updateDropdownPosition();
        setShowNotifications(true);
        fetchNotifications();
    };

    // Initial profile loading
    useEffect(() => {
        fetchClientProfile();
    }, []);

    // Notification dropdown event handling
    useEffect(() => {
        if (!showNotifications) return;

        const handleOutsideClick = (event: MouseEvent) => {
            const target = event.target as Node;

            if (
                notificationButtonRef.current?.contains(target) ||
                notificationDropdownRef.current?.contains(target)
            ) {
                return;
            }

            setShowNotifications(false);
        };

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setShowNotifications(false);
            }
        };

        const handlePositionUpdate = () => {
            updateDropdownPosition();
        };

        document.addEventListener("mousedown", handleOutsideClick);
        document.addEventListener("keydown", handleEscape);

        window.addEventListener("resize", handlePositionUpdate);
        window.addEventListener("scroll", handlePositionUpdate, true);

        return () => {
            document.removeEventListener("mousedown", handleOutsideClick);
            document.removeEventListener("keydown", handleEscape);

            window.removeEventListener("resize", handlePositionUpdate);
            window.removeEventListener("scroll", handlePositionUpdate, true);
        };
    }, [showNotifications]);

    const handleLogout = () => {
        setShowNotifications(false);
        clearSession();
        navigate("/login", { replace: true });
    };

    const formatDate = (date?: string) => {
        if (!date) return "";

        const parsedDate = new Date(date);

        if (Number.isNaN(parsedDate.getTime())) {
            return "";
        }

        return parsedDate.toLocaleString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    // Display actual client/company name, not username
    const fullName =
        client.full_name?.trim() ||
        [client.first_name, client.last_name]
            .filter(Boolean)
            .join(" ")
            .trim();

    const displayName =
        client.client_name?.trim() ||
        client.company_name?.trim() ||
        fullName ||
        "Client";

    const currentPath =
        location.pathname.replace(/\/+$/, "") || "/";

    return (
        <aside className="sidebar">

            {/* LOGO */}
            <div className="sidebar-logo">

                <div className="sidebar-logo-icon">
                    PMS
                </div>

                <div className="sidebar-logo-text">
                    <h2>CRUDOPS</h2>
                    <span>Client Portal</span>
                </div>

                {/* NOTIFICATION BUTTON */}
                <div className="sidebar-notification-wrapper">
                    <button
                        ref={notificationButtonRef}
                        type="button"
                        className="sidebar-notification-button"
                        onClick={handleNotificationClick}
                        aria-label="View notifications"
                        title="Notifications"
                    >
                        <Bell size={17} />

                        {unreadCount > 0 && (
                            <span className="sidebar-notification-badge">
                                {unreadCount > 99 ? "99+" : unreadCount}
                            </span>
                        )}
                    </button>
                </div>

            </div>

            {/* NOTIFICATION DROPDOWN */}
            {showNotifications &&
                createPortal(
                    <div
                        ref={notificationDropdownRef}
                        className="sidebar-notification-dropdown"
                        style={{
                            position: "fixed",
                            top: dropdownPosition.top,
                            left: dropdownPosition.left,
                        }}
                    >
                        <div className="sidebar-notification-header">
                            <div>
                                <h3>Notifications</h3>

                                <span>
                                    {unreadCount > 0
                                        ? `${unreadCount} unread notifications`
                                        : "You're all caught up"}
                                </span>
                            </div>

                            <button
                                type="button"
                                className="sidebar-notification-close"
                                onClick={() => setShowNotifications(false)}
                                aria-label="Close notifications"
                            >
                                <X size={17} />
                            </button>
                        </div>

                        <div className="sidebar-notification-list">
                            {loadingNotifications ? (
                                <div className="sidebar-notification-empty">
                                    <div className="notification-loader" />
                                    <p>Loading notifications...</p>
                                </div>
                            ) : notifications.length === 0 ? (
                                <div className="sidebar-notification-empty">
                                    <div className="notification-empty-icon">
                                        <Bell size={25} />
                                    </div>

                                    <h4>You're all caught up!</h4>

                                    <p>
                                        There are no new notifications at the moment.
                                    </p>
                                </div>
                            ) : (
                                notifications.slice(0, 10).map((notification) => {
                                    const isRead =
                                        notification.is_read ??
                                        notification.read ??
                                        false;

                                    return (
                                        <div
                                            key={notification.id}
                                            className={`sidebar-notification-item ${
                                                !isRead ? "unread" : ""
                                            }`}
                                        >
                                            <div className="notification-item-indicator" />

                                            <div className="notification-item-content">
                                                <div className="notification-item-title">
                                                    <strong>
                                                        {notification.title || "Notification"}
                                                    </strong>

                                                    {!isRead && (
                                                        <span className="notification-unread-label">
                                                            New
                                                        </span>
                                                    )}
                                                </div>

                                                <p>
                                                    {notification.message ||
                                                        notification.description ||
                                                        "You have a new notification."}
                                                </p>

                                                {notification.created_at && (
                                                    <small>
                                                        {formatDate(notification.created_at)}
                                                    </small>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>,
                    document.body
                )
            }

            {/* NAVIGATION */}
            <nav className="sidebar-nav">
                {sidebarItems.map((item) => {
                    const isActive =
                        item.path === "/dashboard"
                            ? currentPath === "/dashboard"
                            : currentPath === item.path ||
                              currentPath.startsWith(`${item.path}/`);

                    return (
                        <button
                            key={item.path}
                            type="button"
                            className={`sidebar-item ${
                                isActive ? "active" : ""
                            }`}
                            onClick={() => navigate(item.path)}
                        >
                            <span className="sidebar-icon">
                                {item.icon}
                            </span>

                            <span>{item.label}</span>
                        </button>
                    );
                })}
            </nav>

            {/* BOTTOM SECTION */}
            <div className="sidebar-bottom">

                <div className="sidebar-user">
                    <div className="sidebar-user-icon">
                        {displayName.charAt(0).toUpperCase()}
                    </div>

                    <div className="sidebar-user-details">
                        <strong title={displayName}>
                            {displayName}
                        </strong>

                        <span>Client</span>
                    </div>
                </div>

                <button
                    type="button"
                    className="sidebar-logout"
                    onClick={handleLogout}
                >
                    <LogOut size={15} />
                    Logout
                </button>

            </div>

        </aside>
    );
};

export default ClientSidebar;
