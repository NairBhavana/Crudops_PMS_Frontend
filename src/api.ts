
const API_BASE_URL = (
    import.meta.env.VITE_API_BASE_URL ||
    "http://127.0.0.1:8000/api"
).replace(/\/+$/, "");

export const BASE_URL = API_BASE_URL;

export const API_URLS = {
    LOGIN: `${BASE_URL}/accounts/login/`,
    EMPLOYEES: `${BASE_URL}/accounts/employees/`,

    EMPLOYEE_DETAIL: (employeeId: number) =>
        `${BASE_URL}/accounts/employees/${employeeId}/`,

    GENERATE_ACTIVATION: `${BASE_URL}/accounts/generate-activation/`,
    ACTIVATE_EMPLOYEE: `${BASE_URL}/accounts/activate/`,

    APPROVE_EMPLOYEE: (employeeId: number) =>
        `${BASE_URL}/accounts/employees/${employeeId}/approve/`,

    // Tasks
    TASKS: `${BASE_URL}/tasks/`,
    MY_TASKS: `${BASE_URL}/tasks/my-tasks/`,

    TASK_DETAIL: (taskId: number) =>
        `${BASE_URL}/tasks/${taskId}/`,

    START_TASK: (taskId: number) =>
        `${BASE_URL}/tasks/${taskId}/start/`,

    PAUSE_TASK: (taskId: number) =>
        `${BASE_URL}/tasks/${taskId}/pause/`,

    RESUME_TASK: (taskId: number) =>
        `${BASE_URL}/tasks/${taskId}/resume/`,

    COMPLETE_TASK: (taskId: number) =>
        `${BASE_URL}/tasks/${taskId}/complete/`,

    ASSIGN_COIN: (taskId: number) =>
        `${BASE_URL}/tasks/${taskId}/assign-coin/`,

    UPDATE_TASK_COIN_REWARD: (taskId: number) =>
        `${BASE_URL}/tasks/${taskId}/update-coin-reward/`,

    // Attendance
    EMPLOYEE_ATTENDANCE: (employeeId: number) =>
        `${BASE_URL}/accounts/employees/${employeeId}/attendance/`,

    MY_ATTENDANCE: `${BASE_URL}/accounts/my-attendance/`,

    // Employee profile
    MY_PROFILE: `${BASE_URL}/accounts/my-profile/`,

    // Employee Pay Slip
    MY_PAY_SLIP: `${BASE_URL}/accounts/my-pay-slip/`,

    // Leave requests
    LEAVE_REQUESTS: `${BASE_URL}/accounts/leave-requests/`,

    // Notifications
    NOTIFICATIONS: `${BASE_URL}/notifications/`,

    EMPLOYEE_ANNIVERSARIES:
        `${BASE_URL}/accounts/employee-anniversaries/`,

    PAUSE_EVENTS: `${BASE_URL}/tasks/pause-events/`,

    NOTIFICATION_MARK_READ: (notificationId: number) =>
        `${BASE_URL}/notifications/${notificationId}/read/`,

    // Projects
    PROJECTS: `${BASE_URL}/projects/`,

    MY_PROJECTS: `${BASE_URL}/projects/my-projects/`,

    // Project Agreement Vault
    PROJECT_AGREEMENTS: (projectId: number) =>
        `${BASE_URL}/projects/${projectId}/agreements/`,

    PROJECT_AGREEMENT_DETAIL: (
        projectId: number,
        agreementId: number
    ) =>
        `${BASE_URL}/projects/${projectId}/agreements/${agreementId}/`,

    // Company-wide Accounts
    COMPANY_ACCOUNTS_SUMMARY:
        `${BASE_URL}/accounts/company-accounts/summary/`,

    COMPANY_TRANSACTIONS:
        `${BASE_URL}/accounts/company-accounts/transactions/`,

    COMPANY_TRANSACTION_DETAIL: (transactionId: number) =>
        `${BASE_URL}/accounts/company-accounts/transactions/${transactionId}/`,
};

// ---------------------------------------------------------------------------
// Session helpers
// ---------------------------------------------------------------------------

const getStoredToken = (): string => {
    const token = localStorage.getItem("token");

    if (!token || token === "null" || token === "undefined") {
        return "";
    }

    return token.trim();
};

export const isLoggedIn = (): boolean => getStoredToken() !== "";

export const clearSession = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("auth_token");
    localStorage.removeItem("username");
    localStorage.removeItem("employee_id");
    localStorage.removeItem("role");
};

let isRedirectingToLogin = false;

export const handleUnauthorized = () => {
    clearSession();

    if (!isRedirectingToLogin && window.location.pathname !== "/") {
        isRedirectingToLogin = true;
        window.location.replace("/");
    }
};

// ---------------------------------------------------------------------------
// Authentication headers
// ---------------------------------------------------------------------------

export const getAuthHeaders = (): Record<string, string> => {
    const token = getStoredToken();

    const headers: Record<string, string> = {
        "Content-Type": "application/json",
    };

    if (token) {
        headers.Authorization = `Token ${token}`;
    }

    return headers;
};

// Multipart headers for file uploads
export const getMultipartHeaders = (): Record<string, string> => {
    const token = getStoredToken();

    const headers: Record<string, string> = {};

    if (token) {
        headers.Authorization = `Token ${token}`;
    }

    return headers;
};

// ---------------------------------------------------------------------------
// authFetch
// ---------------------------------------------------------------------------

export const authFetch = async (
    input: string,
    init: RequestInit = {}
): Promise<Response> => {
    const isFormData = init.body instanceof FormData;

    const response = await fetch(input, {
        ...init,
        headers: {
            ...(isFormData ? getMultipartHeaders() : getAuthHeaders()),
            ...((init.headers as Record<string, string>) || {}),
        },
    });

    if (response.status === 401) {
        handleUnauthorized();
    }

    return response;
};
