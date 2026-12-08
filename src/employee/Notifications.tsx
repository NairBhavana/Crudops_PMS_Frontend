
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faBell,
    faBriefcase,
    faClipboardList,
    faClock,
    faRotate,
    faCircleCheck,
    faInbox,
    faArrowRight,
} from "@fortawesome/free-solid-svg-icons";

import { API_URLS, getAuthHeaders } from "../api";

interface Notification {
    id: number;
    notification_type: string;
    title: string;
    message: string;
    related_id?: number | null;
    is_read: boolean;
    created_at: string;
}

interface NotificationResponse {
    results?: Notification[];
}

type FilterType = "ALL" | "UNREAD";

const Notifications: React.FC = () => {
    const navigate = useNavigate();

    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [filter, setFilter] = useState<FilterType>("ALL");
    const [processingId, setProcessingId] = useState<number | null>(null);

    const loadNotifications = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) {
                setRefreshing(true);
            } else {
                setLoading(true);
            }

            setError("");

            const response = await fetch(API_URLS.NOTIFICATIONS, {
                method: "GET",
                headers: getAuthHeaders(),
                cache: "no-store",
            });

            const data: Notification[] | NotificationResponse =
                await response.json();

            if (!response.ok) {
                const errorData = data as {
                    detail?: string;
                    error?: string;
                };

                throw new Error(
                    errorData?.detail ||
                    errorData?.error ||
                    "Unable to load notifications."
                );
            }

            const items = Array.isArray(data)
                ? data
                : data.results || [];

            setNotifications(items);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load notifications."
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadNotifications();

        const interval = window.setInterval(() => {
            loadNotifications(true);
        }, 15000);

        return () => window.clearInterval(interval);
    }, [loadNotifications]);

    const unreadCount = notifications.filter(
        (item) => !item.is_read
    ).length;

    const filteredNotifications = useMemo(() => {
        if (filter === "UNREAD") {
            return notifications.filter((item) => !item.is_read);
        }

        return notifications;
    }, [notifications, filter]);

    const getNotificationIcon = (type: string) => {
        switch (type) {
            case "PROJECT_ASSIGNED":
                return faBriefcase;

            case "TASK_ASSIGNED":
            case "TASK_COMPLETED":
            case "TASK_REQUEST":
                return faClipboardList;

            case "LEAVE_APPROVED":
            case "LEAVE_REQUEST":
                return faClock;

            default:
                return faBell;
        }
    };

    const getNotificationLabel = (type: string) => {
        switch (type) {
            case "PROJECT_ASSIGNED":
                return "Project";

            case "TASK_ASSIGNED":
                return "Task";

            case "TASK_COMPLETED":
                return "Task Update";

            case "LEAVE_APPROVED":
                return "Leave";

            case "LEAVE_REQUEST":
                return "Leave Request";

            case "TASK_PAUSED":
            case "TASK_RESUMED":
                return "Task Update";

            case "TASK_REQUEST":
                return "Task Request";

            case "EMPLOYEE_REQUEST":
                return "Employee";

            default:
                return "General";
        }
    };

    const formatDate = (value: string) => {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return value;
        }

        return date.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
        });
    };

    const markAsRead = async (item: Notification) => {
        if (processingId !== null) return;

        setProcessingId(item.id);

        try {
            if (!item.is_read) {
                const response = await fetch(
                    API_URLS.NOTIFICATION_MARK_READ(item.id),
                    {
                        method: "PATCH",
                        headers: getAuthHeaders(),
                    }
                );

                if (!response.ok) {
                    const errorData = await response.json().catch(() => null);

                    throw new Error(
                        errorData?.detail ||
                        errorData?.error ||
                        "Unable to mark notification as read."
                    );
                }

                setNotifications((previous) =>
                    previous.map((notification) =>
                        notification.id === item.id
                            ? { ...notification, is_read: true }
                            : notification
                    )
                );
            }

            if (item.notification_type === "TASK_ASSIGNED") {
                navigate("/tasks");
            } else if (item.notification_type === "PROJECT_ASSIGNED") {
                navigate("/dashboard");
            }
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to update notification."
            );
        } finally {
            setProcessingId(null);
        }
    };

    const styles = {
        page: {
            padding: "28px 32px",
            minHeight: "100%",
            background: "#f8f9fb",
            color: "#1f2937",
            fontFamily: "inherit",
        } as React.CSSProperties,

        refreshButton: {
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            padding: "10px 16px",
            background: "#fff",
            border: "1px solid #e5e7eb",
            borderRadius: 7,
            color: "#374151",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
        } as React.CSSProperties,

        summary: {
            display: "flex",
            alignItems: "center",
            gap: 16,
            padding: "18px 20px",
            background: "#fff",
            border: "1px solid #e5e7eb",
            borderRadius: 9,
            marginBottom: 24,
        } as React.CSSProperties,

        filterButton: (active: boolean) => ({
            padding: "9px 16px",
            border: active ? "1px solid #d6a800" : "1px solid #e5e7eb",
            borderRadius: 7,
            background: active ? "#fff8d9" : "#fff",
            color: active ? "#785d00" : "#6b7280",
            fontWeight: active ? 700 : 500,
            fontSize: 13,
            cursor: "pointer",
        }) as React.CSSProperties,

        notification: (isRead: boolean) => ({
            display: "flex",
            alignItems: "flex-start",
            gap: 15,
            width: "100%",
            padding: "17px 19px",
            marginBottom: 10,
            background: isRead ? "#fff" : "#fffef8",
            border: `1px solid ${isRead ? "#e5e7eb" : "#eadca7"}`,
            borderLeft: `3px solid ${isRead ? "#e5e7eb" : "#d6a800"}`,
            borderRadius: 8,
            textAlign: "left" as const,
            cursor: "pointer",
            color: "#1f2937",
            fontFamily: "inherit",
        }) as React.CSSProperties,

        iconBox: (isRead: boolean) => ({
            width: 42,
            height: 42,
            minWidth: 42,
            borderRadius: 8,
            background: isRead ? "#f3f4f6" : "#fff4c2",
            color: isRead ? "#6b7280" : "#8a6900",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 17,
        }) as React.CSSProperties,
    };

    return (
        <section style={styles.page}>
            {/* Summary and Page Icon */}
            <div style={styles.summary}>
                <div
                    style={{
                        width: 48,
                        height: 48,
                        minWidth: 48,
                        borderRadius: 9,
                        background: "#fff4c2",
                        color: "#8a6900",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 21,
                    }}
                >
                    <FontAwesomeIcon icon={faBell} />
                </div>

                <div>
                    <div
                        style={{
                            fontSize: 21,
                            fontWeight: 700,
                            color: "#111827",
                            lineHeight: 1.2,
                        }}
                    >
                        {unreadCount}
                    </div>

                    <div
                        style={{
                            fontSize: 12,
                            color: "#6b7280",
                            marginTop: 4,
                        }}
                    >
                        Unread notifications
                    </div>
                </div>

                <div
                    style={{
                        width: 1,
                        height: 38,
                        background: "#e5e7eb",
                        margin: "0 10px",
                    }}
                />

                <div>
                    <div
                        style={{
                            fontSize: 21,
                            fontWeight: 700,
                            color: "#111827",
                            lineHeight: 1.2,
                        }}
                    >
                        {notifications.length}
                    </div>

                    <div
                        style={{
                            fontSize: 12,
                            color: "#6b7280",
                            marginTop: 4,
                        }}
                    >
                        Total notifications
                    </div>
                </div>

                <div style={{ flex: 1 }} />

                <button
                    type="button"
                    style={{
                        ...styles.refreshButton,
                        opacity: refreshing ? 0.65 : 1,
                    }}
                    onClick={() => loadNotifications(true)}
                    disabled={refreshing}
                >
                    <FontAwesomeIcon icon={faRotate} spin={refreshing} />
                    {refreshing ? "Refreshing..." : "Refresh"}
                </button>
            </div>

            {/* Filters */}
            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                    marginBottom: 16,
                }}
            >
                <div style={{ display: "flex", gap: 8 }}>
                    <button
                        type="button"
                        style={styles.filterButton(filter === "ALL")}
                        onClick={() => setFilter("ALL")}
                    >
                        All ({notifications.length})
                    </button>

                    <button
                        type="button"
                        style={styles.filterButton(filter === "UNREAD")}
                        onClick={() => setFilter("UNREAD")}
                    >
                        Unread ({unreadCount})
                    </button>
                </div>

                <span
                    style={{
                        fontSize: 12,
                        color: "#9ca3af",
                    }}
                >
                    Automatically refreshes every 15 seconds
                </span>
            </div>

            {/* Error */}
            {error && (
                <div
                    role="alert"
                    style={{
                        padding: 12,
                        marginBottom: 16,
                        borderRadius: 7,
                        background: "#fef2f2",
                        border: "1px solid #fecaca",
                        color: "#b91c1c",
                        fontSize: 13,
                    }}
                >
                    {error}
                </div>
            )}

            {/* Notification List */}
            {loading ? (
                <div
                    style={{
                        padding: 55,
                        textAlign: "center",
                        color: "#6b7280",
                        background: "#fff",
                        border: "1px solid #e5e7eb",
                        borderRadius: 9,
                    }}
                >
                    <FontAwesomeIcon
                        icon={faRotate}
                        spin
                        style={{ fontSize: 22, marginBottom: 12 }}
                    />
                    <p style={{ margin: 0, fontSize: 13 }}>
                        Loading notifications...
                    </p>
                </div>
            ) : filteredNotifications.length === 0 ? (
                <div
                    style={{
                        padding: "55px 20px",
                        textAlign: "center",
                        background: "#fff",
                        border: "1px solid #e5e7eb",
                        borderRadius: 9,
                    }}
                >
                    <div
                        style={{
                            fontSize: 30,
                            color: "#c4c8cf",
                            marginBottom: 14,
                        }}
                    >
                        <FontAwesomeIcon
                            icon={
                                filter === "UNREAD"
                                    ? faCircleCheck
                                    : faInbox
                            }
                        />
                    </div>

                    <h3
                        style={{
                            fontSize: 15,
                            color: "#374151",
                            margin: "0 0 6px",
                        }}
                    >
                        {filter === "UNREAD"
                            ? "You're all caught up!"
                            : "No notifications yet"}
                    </h3>

                    <p
                        style={{
                            fontSize: 13,
                            color: "#9ca3af",
                            margin: 0,
                        }}
                    >
                        {filter === "UNREAD"
                            ? "You have no unread notifications."
                            : "New updates will appear here."}
                    </p>
                </div>
            ) : (
                <div>
                    {filteredNotifications.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => markAsRead(item)}
                            disabled={processingId !== null}
                            style={{
                                ...styles.notification(item.is_read),
                                opacity:
                                    processingId === item.id ? 0.65 : 1,
                            }}
                        >
                            <div style={styles.iconBox(item.is_read)}>
                                <FontAwesomeIcon
                                    icon={getNotificationIcon(
                                        item.notification_type
                                    )}
                                />
                            </div>

                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div
                                    style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        gap: 10,
                                        flexWrap: "wrap",
                                    }}
                                >
                                    <div
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: 9,
                                            flexWrap: "wrap",
                                        }}
                                    >
                                        <strong
                                            style={{
                                                fontSize: 14,
                                                fontWeight: 650,
                                                color: "#1f2937",
                                            }}
                                        >
                                            {item.title}
                                        </strong>

                                        <span
                                            style={{
                                                fontSize: 10,
                                                fontWeight: 600,
                                                padding: "3px 8px",
                                                borderRadius: 4,
                                                background: "#f3f4f6",
                                                color: "#6b7280",
                                            }}
                                        >
                                            {getNotificationLabel(
                                                item.notification_type
                                            )}
                                        </span>
                                    </div>

                                    {!item.is_read && (
                                        <span
                                            style={{
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: 5,
                                                fontSize: 11,
                                                color: "#9a7400",
                                                fontWeight: 700,
                                            }}
                                        >
                                            <span
                                                style={{
                                                    width: 7,
                                                    height: 7,
                                                    borderRadius: "50%",
                                                    background: "#d6a800",
                                                }}
                                            />
                                            Unread
                                        </span>
                                    )}
                                </div>

                                <p
                                    style={{
                                        fontSize: 13,
                                        color: "#6b7280",
                                        lineHeight: 1.6,
                                        margin: "7px 0 9px",
                                    }}
                                >
                                    {item.message}
                                </p>

                                <div
                                    style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        gap: 10,
                                        flexWrap: "wrap",
                                    }}
                                >
                                    <span
                                        style={{
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: 6,
                                            fontSize: 11,
                                            color: "#9ca3af",
                                        }}
                                    >
                                        <FontAwesomeIcon icon={faClock} />
                                        {formatDate(item.created_at)}
                                    </span>

                                    <span
                                        style={{
                                            fontSize: 11,
                                            color: "#8a6900",
                                            fontWeight: 600,
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: 6,
                                        }}
                                    >
                                        {processingId === item.id
                                            ? "Opening..."
                                            : item.is_read
                                                ? "View"
                                                : "View notification"}

                                        <FontAwesomeIcon icon={faArrowRight} />
                                    </span>
                                </div>
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </section>
    );
};

export default Notifications;
