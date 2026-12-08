import { useEffect, useMemo, useState } from "react";
import type { FormEvent, CSSProperties, ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    ArrowLeft,
    Printer,
    Users,
    CalendarDays,
    Check,
    ChartNoAxesColumn,
    ClipboardList,
    ListTodo,
    Plus,
    Wallet,
    KeyRound,
    FolderOpen,
    RefreshCw,
    Pencil,
    X,
    FileText,
    Upload,
    CircleDollarSign,
} from "lucide-react";

import { API_URLS, getAuthHeaders } from "../api";
import "./ProjectDetails.css";
import "./ProjectAccounts.css";

/* -------------------------------------------------------------------------- */
/*  Types                                                                      */
/* -------------------------------------------------------------------------- */

interface Project {
    id: number;
    project_name: string;
    description: string;
    client_company_name?: string | null;
    client_address?: string | null;
    client_email?: string | null;
    client_username?: string | null;
    client_key?: string | null;
    client_phone_number?: string | null;
    contact_person_name?: string | null;
    contact_phone_number?: string | null;
    start_date: string | null;
    end_date: string | null;
    overdue_date?: string | null;
    status: string;
    team_members: number[];
}

interface Employee {
    id: number;
    employee_id: string;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    role: string;
}

interface Task {
    id: number;
    project: number | null;
    title: string;
    parent_task: number | null;
    assigned_to?: number | null;
    assigned_to_id?: number | null;
    assigned_to_name: string;
    assigned_to_username: string;
    priority: string;
    due_date: string | null;
    status: string;
    is_additional_requirement?: boolean;
    time_limit_minutes?: number | string | null;
    assigned_time_minutes?: number | string | null;
    total_work_seconds?: number | string | null;
    actual_time_seconds?: number | string | null;
}

interface AccountSummary {
    is_overdue?: boolean;
    overdue_days?: number;
    start_date?: string | null;
    end_date?: string | null;
    overdue_date?: string | null;
}

/**
 * One of the three fixed milestones.
 * The backend returns amount_paid / total_amount_paid as the CUMULATIVE amount
 * received (opening amount + every payment - refunds) and outstanding_amount
 * as what is still due.
 */
interface Milestone {
    id: number;
    phase_number: number | null;
    title: string;
    description?: string;
    amount: number | string;
    amount_paid?: number | string | null;
    total_amount_paid?: number | string | null;
    outstanding_amount?: number | string | null;
    due_date: string | null;
    status: string;
    latest_document?: UnifiedHistoryDocument | null;
    invoice_url?: string | null;
    invoice_name?: string | null;
    bill_url?: string | null;
    bill_name?: string | null;
    invoices?: ThirdPartyInvoice[];
}

interface AdditionalRequirement {
    id: number;
    title: string;
    description: string;
    amount: number | string;
    due_date?: string | null;
    status: string;
    amount_paid: number | string;
    outstanding_amount: number | string;
    task?: number | null;
    task_title?: string | null;
    assigned_employee?: string | null;
    invoice_url?: string | null;
    invoice_name?: string | null;
    bill_url?: string | null;
    bill_name?: string | null;
    bill_file_deleted?: boolean;
    invoices?: ThirdPartyInvoice[];
    document_error?: string | null;
}

interface ThirdPartyInvoice {
    id: number;
    invoice_url: string;
    invoice_name: string;
    invoice_date?: string | null;
    due_date?: string | null;
}

/**
 * Extra work requested by the client after the quote was fixed.
 */
interface AccountActionTarget {
    kind: "milestone" | "requirement" | "entry";
    id: number;
    label: string;
    balance: number;
}

interface InvoiceActionTarget {
    kind: "milestone" | "requirement" | "entry";
    id: number;
    label: string;
}

interface AccountTransaction {
    id: number;
    transaction_type: string;
    amount: number | string;
    transaction_date: string;
    description?: string;
    reference_number?: string;
    milestone?: number | null;
    additional_requirement?: number | null;
    receipt_url?: string | null;
    receipt_name?: string | null;
}

interface UnifiedHistoryDocument {
    name: string;
    url: string;
}

interface UnifiedHistoryItem {
    id: string;
    date: string;
    type: string;
    description: string;
    amount: number | string;
    paid: number | string;
    balance: number | string;
    due_date?: string | null;
    status?: string | null;
    invoice_document?: UnifiedHistoryDocument | null;
    bill_document?: UnifiedHistoryDocument | null;
    related_documents: UnifiedHistoryDocument[];
    related_milestone: string;
    updated_by: string;
    reference: string;
}

type PaymentState = "PAID" | "PARTIAL" | "UNPAID";

interface PaymentInfo {
    total: number;
    paid: number;
    outstanding: number;
    state: PaymentState;
    overdue: boolean;
}

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const SUPPORTING_DOCUMENT_FIELD = "supporting_document";
const ALLOWED_DOCUMENT_EXTENSIONS = [
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
];
const MAX_DOCUMENT_SIZE = 20 * 1024 * 1024;
const HISTORY_PAGE_SIZE = 7;

function getList<T>(data: unknown): T[] {
    if (Array.isArray(data)) return data as T[];

    if (
        data &&
        typeof data === "object" &&
        "results" in data &&
        Array.isArray((data as { results: unknown }).results)
    ) {
        return (data as { results: T[] }).results;
    }

    return [];
}

function toNumber(value: number | string | null | undefined): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

function formatDate(date: string | null | undefined): string {
    if (!date) return "--";

    const parsed = new Date(`${date.slice(0, 10)}T00:00:00`);

    return Number.isNaN(parsed.getTime())
        ? "--"
        : parsed.toLocaleDateString("en-GB", {
              day: "2-digit",
              month: "short",
              year: "numeric",
          });
}

function formatAmount(value: number | string | null | undefined): string {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
        return "--";
    }

    return Number(value).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function formatTaskAllocatedTime(minutes: number | string | null | undefined): string {
    const totalMinutes = Math.max(0, Math.floor(toNumber(minutes)));
    if (totalMinutes <= 0) return "--";
    const hours = Math.floor(totalMinutes / 60);
    const remainingMinutes = totalMinutes % 60;
    return [hours > 0 ? `${hours}h` : null, remainingMinutes > 0 ? `${remainingMinutes}m` : null]
        .filter(Boolean)
        .join(" ");
}

function formatTaskDuration(seconds: number | string | null | undefined): string {
    const totalSeconds = Math.max(0, Math.floor(toNumber(seconds)));
    if (totalSeconds <= 0) return "--";

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const remainingSeconds = totalSeconds % 60;

    return [
        hours > 0 ? `${hours}h` : null,
        minutes > 0 ? `${minutes}m` : null,
        remainingSeconds > 0 ? `${remainingSeconds}s` : null,
    ]
        .filter(Boolean)
        .join(" ");
}

function getStatus(value: string): string {
    return (value || "").toUpperCase().replace(/ /g, "_");
}

function formatObligationStatus(value: string): string {
    const status = getStatus(value);
    if (status === "PARTIALLY_PAID") return "Partial";
    if (status === "PAID") return "Paid";
    if (status === "OVERDUE") return "Overdue";
    return "Pending";
}

function obligationStatusStyle(value: string): CSSProperties {
    const status = getStatus(value);
    if (status === "PAID") return { background: "#ecfdf3", color: "#027a48" };
    if (status === "PARTIALLY_PAID") return { background: "#fff7e6", color: "#b7791f" };
    if (status === "OVERDUE") return { background: "#fff1f0", color: "#b42318" };
    return { background: "#f0f2f6", color: "#455166" };
}

function getEmployeeName(employee: Employee): string {
    const name = `${employee.first_name || ""} ${employee.last_name || ""}`.trim();
    return name || employee.username || employee.employee_id;
}

function getApiError(data: unknown, fallback: string): string {
    if (typeof data === "string" && data.trim()) return data;

    if (data && typeof data === "object") {
        const extract = (value: unknown): string[] => {
            if (typeof value === "string") return [value];
            if (Array.isArray(value)) return value.flatMap(extract);
            if (value && typeof value === "object") {
                return Object.values(value as Record<string, unknown>).flatMap(extract);
            }
            return [];
        };

        const messages = extract(data);
        if (messages.length) return messages.join(" ");
    }

    return fallback;
}

function getFixedMilestoneTitle(phaseNumber: number): string {
    return `Milestone ${phaseNumber}`;
}

function getMilestoneDisplayTitle(milestone: Pick<Milestone, "phase_number" | "title">): string {
    return milestone.phase_number != null && milestone.phase_number <= 3
        ? getFixedMilestoneTitle(milestone.phase_number)
        : (milestone.title || "Additional Milestone");
}

function getMilestoneHint(_phaseNumber: number): string {
    return "";
}

function isPastDue(date: string | null | undefined): boolean {
    if (!date) return false;

    const due = new Date(`${date.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(due.getTime())) return false;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return due.getTime() < today.getTime();
}

function isPayment(transaction: AccountTransaction): boolean {
    return getStatus(transaction.transaction_type) === "PAYMENT";
}

/**
 * Amount received against a milestone = CUMULATIVE total
 * (opening amount + every payment - refunds), e.g. 50,000 + 40,000 = 90,000.
 * The backend already calculates this in total_amount_paid / amount_paid.
 */
function getMilestonePaid(
    milestone: Milestone,
    transactions: AccountTransaction[] | null
): number {
    if (milestone.total_amount_paid !== undefined && milestone.total_amount_paid !== null) {
        return Math.max(0, toNumber(milestone.total_amount_paid));
    }

    if (milestone.amount_paid !== undefined && milestone.amount_paid !== null) {
        return Math.max(0, toNumber(milestone.amount_paid));
    }

    const total = toNumber(milestone.amount);
    const markedPaid = getStatus(milestone.status) === "PAID";

    if (transactions) {
        const linkedTransactions = transactions.filter(
            (transaction) => Number(transaction.milestone) === Number(milestone.id)
        );
        const received = linkedTransactions.reduce((sum, transaction) => {
            const type = getStatus(transaction.transaction_type);
            if (type === "PAYMENT") return sum + toNumber(transaction.amount);
            if (type === "REFUND") return sum - toNumber(transaction.amount);
            return sum;
        }, 0);

        // Preserve legacy PAID status only when no individual ledger entries exist.
        return linkedTransactions.length > 0 ? Math.max(0, received) : markedPaid ? total : 0;
    }

    return markedPaid ? total : 0;
}


function buildPaymentInfo(
    totalValue: number | string,
    paidValue: number,
    dueDate: string | null | undefined
): PaymentInfo {
    const total = toNumber(totalValue);
    const paid = paidValue;
    const outstanding = Math.max(0, total - paid);

    let state: PaymentState = "UNPAID";
    if (total > 0 && outstanding <= 0.005) state = "PAID";
    else if (paid > 0) state = "PARTIAL";

    return {
        total,
        paid,
        outstanding,
        state,
        overdue: state !== "PAID" && isPastDue(dueDate),
    };
}

function PaymentBadge({ info }: { info: PaymentInfo }) {
    const base: CSSProperties = {
        display: "inline-block",
        padding: "3px 9px",
        borderRadius: "999px",
        fontSize: "11px",
        fontWeight: 700,
        whiteSpace: "nowrap",
    };

    let main = { label: "Not Paid", background: "#f0f2f6", color: "#455166" };

    if (info.state === "PAID") {
        main = { label: "Paid", background: "#ecfdf3", color: "#027a48" };
    } else if (info.state === "PARTIAL") {
        main = { label: "Partly Paid", background: "#fff7e6", color: "#b7791f" };
    } else if (info.overdue) {
        main = { label: "Payment Due", background: "#fff1f0", color: "#b42318" };
    }

    return (
        <span
            style={{
                display: "inline-flex",
                flexWrap: "wrap",
                gap: "5px",
                alignItems: "center",
            }}
        >
            <span
                style={{
                    ...base,
                    background: main.background,
                    color: main.color,
                }}
            >
                {main.label}
            </span>

            {info.state === "PARTIAL" && info.overdue && (
                <span
                    style={{
                        ...base,
                        background: "#fff1f0",
                        color: "#b42318",
                    }}
                >
                    Balance Overdue
                </span>
            )}
        </span>
    );
}

/* -------------------------------------------------------------------------- */
/*  Shared inline styles (Accounts page)                                       */
/* -------------------------------------------------------------------------- */

const sectionStyle: CSSProperties = {
    marginBottom: "30px",
    paddingBottom: "24px",
    borderBottom: "1px solid #e9edf2",
};

const buttonStyle: CSSProperties = {
    border: "none",
    borderRadius: "6px",
    padding: "9px 13px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "7px",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: "13px",
};

const inputStyle: CSSProperties = {
    width: "100%",
    padding: "10px 11px",
    border: "1px solid #dfe3eb",
    borderRadius: "6px",
    fontSize: "13px",
    outline: "none",
    boxSizing: "border-box",
    background: "#fff",
};

const labelStyle: CSSProperties = {
    display: "block",
    fontSize: "12px",
    fontWeight: 600,
    color: "#596579",
    marginBottom: "6px",
};

const tableStyle: CSSProperties = {
    width: "100%",
    maxWidth: "100%",
    borderCollapse: "collapse",
    tableLayout: "fixed",
    fontSize: "13px",
};

const tableHeaderStyle: CSSProperties = {
    textAlign: "left",
    color: "#8490a1",
    fontSize: "11px",
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.5px",
    padding: "9px 7px",
    borderBottom: "1px solid #e9edf2",
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    wordBreak: "break-word",
};

const tableCellStyle: CSSProperties = {
    padding: "10px 7px",
    borderBottom: "1px solid #edf0f4",
    color: "#455166",
    verticalAlign: "top",
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    wordBreak: "break-word",
};

const summaryCardStyle: CSSProperties = {
    padding: "14px 16px",
    border: "1px solid #e5eaf2",
    borderRadius: "10px",
    background: "#fff",
};

const summaryLabelStyle: CSSProperties = {
    display: "block",
    fontSize: "11px",
    color: "#8992a2",
    marginBottom: "6px",
};

const summaryValueStyle: CSSProperties = {
    fontSize: "17px",
    color: "#253047",
};

const openDocument = (url?: string | null) => {
    if (url) window.open(url, "_blank", "noopener,noreferrer");
};

/* -------------------------------------------------------------------------- */
/*  Project Details page                                                       */
/* -------------------------------------------------------------------------- */

/** Small label / value pair used in the client information grid. */
function ClientField({
    label,
    children,
    wide = false,
    strong = false,
}: {
    label: string;
    children: ReactNode;
    wide?: boolean;
    strong?: boolean;
}) {
    return (
        <div className={`pd-field${wide ? " wide" : ""}${strong ? " strong" : ""}`}>
            <dt>{label}</dt>
            <dd>{children}</dd>
        </div>
    );
}

function ProjectDetails() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const [milestones, setMilestones] = useState<Milestone[]>([]);
    const [transactions, setTransactions] = useState<AccountTransaction[] | null>(
        null
    );
    const [project, setProject] = useState<Project | null>(null);
    const [showClientKey, setShowClientKey] = useState(false);
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
    const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
    const [savingTaskId, setSavingTaskId] = useState<number | null>(null);
    const [taskUpdateError, setTaskUpdateError] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const isSuperAdmin = localStorage.getItem("role") === "SUPER_ADMIN";

    useEffect(() => {
        let active = true;

        const fetchProjectDetails = async () => {
            if (!id) {
                setError("Project ID is missing.");
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                setError("");

                const [
                    projectResponse,
                    employeeResponse,
                    taskResponse,
                    milestoneResponse,
                    transactionResponse,
                ] = await Promise.all([
                    fetch(`${API_URLS.PROJECTS}${id}/`, {
                        headers: getAuthHeaders(),
                    }),
                    fetch(API_URLS.EMPLOYEES, {
                        headers: getAuthHeaders(),
                    }),
                    fetch(API_URLS.TASKS, {
                        headers: getAuthHeaders(),
                    }),
                    fetch(`${API_URLS.PROJECTS}${id}/accounts/milestones/`, {
                        headers: getAuthHeaders(),
                    }),
                    // Payments are only needed to work out paid / balance amounts
                    isSuperAdmin
                        ? fetch(`${API_URLS.PROJECTS}${id}/accounts/transactions/`, {
                              headers: getAuthHeaders(),
                          })
                        : Promise.resolve(null),
                ]);

                if (!projectResponse.ok) {
                    throw new Error("Unable to load project details.");
                }

                const projectData = await projectResponse.json();
                const employeeData = employeeResponse.ok
                    ? await employeeResponse.json()
                    : [];
                const taskData = taskResponse.ok
                    ? await taskResponse.json()
                    : [];
                const milestoneData = milestoneResponse.ok
                    ? await milestoneResponse.json()
                    : [];
                const transactionData =
                    transactionResponse && transactionResponse.ok
                        ? await transactionResponse.json()
                        : null;

                if (!active) return;

                setProject(projectData);
                setEmployees(getList<Employee>(employeeData));
                setTasks(getList<Task>(taskData));
                setTransactions(
                    transactionData ? getList<AccountTransaction>(transactionData) : null
                );

                const orderedMilestones = getList<Milestone>(milestoneData)
                    .filter((item) =>
                        [1, 2, 3].includes(Number(item.phase_number))
                    )
                    .sort(
                        (a, b) =>
                            Number(a.phase_number) - Number(b.phase_number)
                    );

                setMilestones(orderedMilestones);
            } catch (err) {
                if (active) {
                    setError(
                        err instanceof Error ? err.message : "Something went wrong."
                    );
                }
            } finally {
                if (active) setLoading(false);
            }
        };

        fetchProjectDetails();

        return () => {
            active = false;
        };
    }, [id, isSuperAdmin]);

    const projectEmployees = useMemo(() => {
        if (!project) return [];

        const memberIds = (project.team_members || []).map(Number);
        return employees.filter((employee) =>
            memberIds.includes(Number(employee.id))
        );
    }, [project, employees]);

    const projectTasks = useMemo(
        () => tasks.filter((task) => Number(task.project) === Number(id)),
        [tasks, id]
    );

    const financialSummary = useMemo(() => {
        const total = milestones.reduce((sum, milestone) => sum + toNumber(milestone.amount), 0);
        const received = milestones.reduce(
            (sum, milestone) => sum + getMilestonePaid(milestone, transactions),
            0
        );
        const overdue = milestones.reduce((sum, milestone) => {
            const info = buildPaymentInfo(
                milestone.amount,
                getMilestonePaid(milestone, transactions),
                milestone.due_date
            );
            return sum + (info.overdue ? info.outstanding : 0);
        }, 0);
        return {
            total,
            received,
            overdue,
            remaining: Math.max(0, total - received),
        };
    }, [milestones, transactions]);

    const hoursSummary = useMemo(() => {
        const assignedMinutes = projectTasks.reduce((sum, task) => {
            const minutes = task.time_limit_minutes ?? task.assigned_time_minutes ?? 0;
            return sum + Math.max(0, toNumber(minutes));
        }, 0);

        const completedMinutes = projectTasks.reduce((sum, task) => {
            if (getStatus(task.status) !== "COMPLETED") return sum;
            const minutes = task.time_limit_minutes ?? task.assigned_time_minutes ?? 0;
            return sum + Math.max(0, toNumber(minutes));
        }, 0);

        const assigned = assignedMinutes / 60;
        const completed = completedMinutes / 60;
        const remaining = Math.max(0, assigned - completed);

        return {
            assigned,
            completed,
            remaining,
            completedDegrees: assigned > 0
                ? Math.min(360, (completed / assigned) * 360)
                : 0,
        };
    }, [projectTasks]);

    const formatHours = (value: number) => value.toFixed(2);

    const hoursChartBackground = useMemo(() => {
        if (hoursSummary.assigned <= 0) {
            return "conic-gradient(var(--pd-surface-hover) 0deg 360deg)";
        }

        const completedEnd = hoursSummary.completedDegrees;

        return `conic-gradient(
            var(--pd-green) 0deg ${completedEnd}deg,
            var(--pd-amber) ${completedEnd}deg 360deg
        )`;
    }, [hoursSummary]);

    const taskCounts = useMemo(() => {
        const completed = projectTasks.filter((task) =>
            ["COMPLETED", "DONE"].includes(getStatus(task.status))
        ).length;

        const ongoing = projectTasks.filter((task) =>
            ["IN_PROGRESS", "ONGOING"].includes(getStatus(task.status))
        ).length;

        const todo = projectTasks.filter((task) =>
            ["TODO", "TO_DO", "PENDING", "NOT_STARTED"].includes(
                getStatus(task.status)
            )
        ).length;

        return {
            total: projectTasks.length,
            completed,
            ongoing,
            todo,
            other: Math.max(0, projectTasks.length - completed - ongoing - todo),
        };
    }, [projectTasks]);

    const recentTasks = useMemo(
        () => projectTasks.slice(0, 5),
        [projectTasks]
    );

    const startEditingTaskAssignee = (task: Task) => {
        const currentAssignee = task.assigned_to_id ?? task.assigned_to ?? null;
        setEditingTaskId(task.id);
        setSelectedEmployeeId(currentAssignee == null ? "" : String(currentAssignee));
        setTaskUpdateError("");
    };

    const cancelEditingTaskAssignee = () => {
        setEditingTaskId(null);
        setSelectedEmployeeId("");
        setTaskUpdateError("");
    };

    const saveTaskAssignee = async (task: Task) => {
        if (!selectedEmployeeId) {
            setTaskUpdateError("Please select an employee.");
            return;
        }

        try {
            setSavingTaskId(task.id);
            setTaskUpdateError("");
            const response = await fetch(`${API_URLS.TASKS}${task.id}/`, {
                method: "PATCH",
                headers: {
                    ...getAuthHeaders(),
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ assigned_to: Number(selectedEmployeeId) }),
            });
            const responseData = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(getApiError(responseData, "Unable to reassign this task."));
            }

            const updatedEmployee = employees.find(
                (employee) => Number(employee.id) === Number(selectedEmployeeId)
            );
            setTasks((current) => current.map((item) => item.id === task.id
                ? {
                    ...item,
                    assigned_to: Number(selectedEmployeeId),
                    assigned_to_id: Number(selectedEmployeeId),
                    assigned_to_name: updatedEmployee ? getEmployeeName(updatedEmployee) : item.assigned_to_name,
                    assigned_to_username: updatedEmployee?.username || item.assigned_to_username,
                }
                : item
            ));
            cancelEditingTaskAssignee();
        } catch (err) {
            setTaskUpdateError(err instanceof Error ? err.message : "Unable to reassign this task.");
        } finally {
            setSavingTaskId(null);
        }
    };

    const taskChartBackground = useMemo(() => {
        if (!taskCounts.total) return "conic-gradient(var(--pd-surface-hover) 0deg 360deg)";

        const completedEnd = (taskCounts.completed / taskCounts.total) * 360;
        const ongoingEnd =
            completedEnd + (taskCounts.ongoing / taskCounts.total) * 360;
        const todoEnd = ongoingEnd + (taskCounts.todo / taskCounts.total) * 360;

        return `conic-gradient(
            var(--pd-green) 0deg ${completedEnd}deg,
            var(--pd-amber) ${completedEnd}deg ${ongoingEnd}deg,
            #9299a8 ${ongoingEnd}deg ${todoEnd}deg,
            var(--pd-indigo) ${todoEnd}deg 360deg
        )`;
    }, [taskCounts]);

    const handlePrint = () => {
        document.body.classList.add("printing-project-details");
        window.print();
        window.setTimeout(
            () => document.body.classList.remove("printing-project-details"),
            500
        );
    };

    const handleCredentials = () => {
        if (project) navigate(`/projects/${project.id}/credentials`);
    };

    const handleVault = () => {
        if (project) navigate(`/projects/${project.id}/vault`);
    };

    const handleAccounts = () => {
        if (project && isSuperAdmin) {
            navigate(`/projects/${project.id}/accounts`);
        }
    };

    const handleAddTask = () => {
        if (!project) return;

        navigate("/tasks", {
            state: {
                projectId: project.id,
                projectName: project.project_name,
                openForm: true,
            },
        });
    };

    const status = getStatus(project?.status || "");

    if (loading) {
        return (
            <div className="pd-loading">
                <div className="pd-loader" />
                <p>Loading project details...</p>
            </div>
        );
    }

    if (error || !project) {
        return (
            <div className="pd-error">
                <p>{error || "Project not found."}</p>
                <button onClick={() => navigate("/projects")}>
                    <ArrowLeft size={16} />
                    Back to Projects
                </button>
            </div>
        );
    }

    const timelinePoints = [
        { label: "Start Date", value: formatDate(project.start_date), marker: "start-marker" },
        { label: "Expected Finish", value: formatDate(project.end_date), marker: "finish-marker" },
        { label: "Overdue Date", value: formatDate(project.overdue_date), marker: "overdue-marker" },
    ];

    const percent = (part: number, whole: number) =>
        whole > 0 ? Math.min(100, Math.max(0, (part / whole) * 100)) : 0;

    const kpis: { key: string; label: string; value: string; sub: string; pct: number | null }[] = [
        {
            key: "total",
            label: "Total Amount",
            value: `₹${formatAmount(financialSummary.total)}`,
            sub: "Quoted across milestones",
            pct: null,
        },
        {
            key: "received",
            label: "Received Amount",
            value: `₹${formatAmount(financialSummary.received)}`,
            sub: `${percent(financialSummary.received, financialSummary.total).toFixed(0)}% of total`,
            pct: percent(financialSummary.received, financialSummary.total),
        },
        {
            key: "overdue",
            label: "Overdue Amount",
            value: `₹${formatAmount(financialSummary.overdue)}`,
            sub: "Past due date",
            pct: null,
        },
        {
            key: "remaining",
            label: "Remaining Amount",
            value: `₹${formatAmount(financialSummary.remaining)}`,
            sub: "Still to be received",
            pct: null,
        },
        {
            key: "tasks",
            label: "Tasks Completed",
            value: `${taskCounts.completed} / ${taskCounts.total}`,
            sub: `${Math.max(0, taskCounts.total - taskCounts.completed)} remaining`,
            pct: percent(taskCounts.completed, taskCounts.total),
        },
        {
            key: "hours",
            label: "Hours Completed",
            value: `${formatHours(hoursSummary.completed)} / ${formatHours(hoursSummary.assigned)}`,
            sub: `${formatHours(hoursSummary.remaining)} hours remaining`,
            pct: percent(hoursSummary.completed, hoursSummary.assigned),
        },
    ];

    return (
        <main className="project-details-page">
            {/* ------------------------------ Top bar ------------------------------ */}
            <header className="pd-topbar">
                <div className="pd-topbar-left">
                    <button
                        className="pd-back-button"
                        onClick={() => navigate("/projects")}
                        aria-label="Back to projects"
                    >
                        <ArrowLeft size={18} />
                    </button>

                    <h1>{project.project_name}</h1>

                    <span className={`pd-status-pill ${status.toLowerCase()}`}>
                        <i />
                        {project.status || "Active"}
                    </span>
                </div>

                <div className="pd-header-actions">
                    <button className="pd-action-button" onClick={handlePrint}>
                        <Printer size={15} />
                        <span>Print</span>
                    </button>

                    <button className="pd-action-button" onClick={handleCredentials}>
                        <KeyRound size={15} />
                        <span>Credentials</span>
                    </button>

                    <button className="pd-action-button" onClick={handleVault}>
                        <FolderOpen size={15} />
                        <span>Vault</span>
                    </button>

                    {isSuperAdmin && (
                        <button className="pd-action-button" onClick={handleAccounts}>
                            <Wallet size={15} />
                            <span>Accounts</span>
                        </button>
                    )}
                </div>
            </header>

            {/* ------------------------------ KPI strip ---------------------------- */}
            <section className="pd-kpi-strip">
                {kpis.filter((kpi) => ["total", "received", "overdue", "remaining"].includes(kpi.key)).map((kpi) => (
                    <div
                        key={kpi.key}
                        className={`pd-card pd-kpi ${kpi.key}`}
                        aria-label={`${kpi.label}: ${kpi.value}`}
                    >
                        <span className="pd-kpi-label">{kpi.label}</span>
                        <strong className="pd-kpi-value">{kpi.value}</strong>
                        <span className="pd-kpi-sub">{kpi.sub}</span>
                        {kpi.pct !== null && (
                            <div className="pd-kpi-bar">
                                <i style={{ width: `${kpi.pct}%` }} />
                            </div>
                        )}
                    </div>
                ))}
            </section>

            {/* --------------------- Overview + progress side by side -------------- */}
            <section className="pd-main-grid">
                <div className="pd-card pd-overview">
                    <div className="pd-overview-head">
                        <div className="pd-overview-intro">
                            <span className="pd-eyebrow">PROJECT DETAILS</span>
                            <h2>Project Overview</h2>
                            <p>
                                {project.description || "No project description available."}
                            </p>
                        </div>

                        <details className="pd-client-panel">
                            <summary className="pd-client-summary">
                                <span>
                                    <strong>Client Details</strong>
                                    <small>Client information at a glance</small>
                                </span>
                                <span className="pd-client-summary-action">View details</span>
                            </summary>

                            <dl className="pd-client-grid">
                                <ClientField label="Client / Company Name" strong>
                                    {project.client_company_name?.trim() || "Not provided"}
                                </ClientField>
                                <ClientField label="Contact Person Name">
                                    {project.contact_person_name?.trim() || "Not provided"}
                                </ClientField>
                                <ClientField label="Client Phone Number">
                                    {project.client_phone_number?.trim() || "Not provided"}
                                </ClientField>
                                <ClientField label="Client Email Address">
                                    {project.client_email?.trim() || "Not provided"}
                                </ClientField>

                                {isSuperAdmin && (
                                    <>
                                        <ClientField label="Client Username">
                                            {project.client_username?.trim() || "Not created"}
                                        </ClientField>
                                        <ClientField label="Client Key">
                                            <div className="pd-key-row">
                                                <span className="pd-key-value">
                                                    {project.client_key?.trim()
                                                        ? showClientKey
                                                            ? project.client_key
                                                            : "•••••"
                                                        : "Not created"}
                                                </span>
                                                {project.client_key?.trim() && (
                                                    <button
                                                        type="button"
                                                        className="pd-key-toggle"
                                                        onClick={() =>
                                                            setShowClientKey((previous) => !previous)
                                                        }
                                                        aria-label={showClientKey ? "Hide client key" : "Show client key"}
                                                    >
                                                        {showClientKey ? "Hide" : "Show"}
                                                    </button>
                                                )}
                                            </div>
                                        </ClientField>
                                    </>
                                )}

                                <ClientField label="Contact Phone Number">
                                    {project.contact_phone_number?.trim() || "Not provided"}
                                </ClientField>
                                <ClientField label="Address" wide>
                                    {project.client_address?.trim() || "Not provided"}
                                </ClientField>
                            </dl>
                        </details>
                    </div>

                    <div className="pd-overview-meta">
                        <div className="pd-meta-block">
                            <div className="pd-meta-heading">
                                <Users size={14} />
                                <span>Assigned Members</span>
                                <span className="pd-meta-count">
                                    {projectEmployees.length}
                                    {projectEmployees.length === 1 ? " member" : " members"}
                                </span>
                            </div>

                            <div className="pd-member-name-list">
                                {projectEmployees.length
                                    ? projectEmployees.map((employee) => (
                                          <span key={employee.id}>
                                              {getEmployeeName(employee)}
                                          </span>
                                      ))
                                    : <span>No members assigned</span>}
                            </div>
                        </div>

                        <div className="pd-meta-block">
                            <div className="pd-meta-heading">
                                <CalendarDays size={14} />
                                <span>Project Timeline</span>
                            </div>

                            <div className="pd-timeline">
                                {timelinePoints.map((point) => (
                                    <div className="pd-timeline-point" key={point.label}>
                                        <i className={point.marker} />
                                        <div>
                                            <span>{point.label}</span>
                                            <strong>{point.value}</strong>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="pd-side">
                    <div className="pd-card pd-progress-card">
                        <div className="pd-section-title">
                            <div className="pd-heading-icon">
                                <ChartNoAxesColumn size={17} />
                            </div>
                            <div>
                                <h2>Progress Overview</h2>
                                <p>Completed, ongoing and pending tasks compared with total assigned tasks</p>
                            </div>
                        </div>

                        <div className="pd-chart-panel">
                            <div
                                className="pd-task-donut"
                                style={{ background: taskChartBackground }}
                            >
                                <div className="pd-donut-inner">
                                    <strong>{taskCounts.total}</strong>
                                    <span>Total Tasks</span>
                                </div>
                            </div>

                            <div className="pd-chart-legend">
                                <div>
                                    <i className="completed" />
                                    <span>Completed</span>
                                    <strong>{taskCounts.completed}</strong>
                                </div>
                                <div>
                                    <i className="ongoing" />
                                    <span>Ongoing</span>
                                    <strong>{taskCounts.ongoing}</strong>
                                </div>
                                <div>
                                    <i className="todo" />
                                    <span>To Do</span>
                                    <strong>{taskCounts.todo}</strong>
                                </div>
                                {taskCounts.other > 0 && (
                                    <div>
                                        <i className="other" />
                                        <span>Other</span>
                                        <strong>{taskCounts.other}</strong>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="pd-card pd-progress-card">
                        <div className="pd-section-title">
                            <div className="pd-heading-icon">
                                <ClipboardList size={17} />
                            </div>
                            <div>
                                <h2>Hours Progress</h2>
                                <p>Completed task allotted hours compared with remaining allotted hours</p>
                            </div>
                        </div>

                        <div className="pd-chart-panel">
                            <div
                                className="pd-task-donut"
                                style={{ background: hoursChartBackground }}
                            >
                                <div className="pd-donut-inner">
                                    <strong>{formatHours(hoursSummary.completed)}</strong>
                                    <span>Hours Completed</span>
                                </div>
                            </div>

                            <div className="pd-chart-legend">
                                <div>
                                    <i className="completed" />
                                    <span>Completed Hours</span>
                                    <strong>{formatHours(hoursSummary.completed)}</strong>
                                </div>
                                <div>
                                    <i className="ongoing" />
                                    <span>Remaining Hours</span>
                                    <strong>{formatHours(hoursSummary.remaining)}</strong>
                                </div>
                                <div>
                                    <i className="todo" />
                                    <span>Hours Assigned</span>
                                    <strong>{formatHours(hoursSummary.assigned)}</strong>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ------------------------------- Tasks ------------------------------- */}
            <section className="pd-card pd-project-tasks-section">
                <div className="pd-project-tasks-heading">
                    <div className="pd-section-title">
                        <div className="pd-heading-icon">
                            <ListTodo size={17} />
                        </div>
                        <div>
                            <h2>Project Tasks</h2>
                            <p>Tasks assigned to this project</p>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="pd-add-task-button"
                        onClick={handleAddTask}
                    >
                        <Plus size={15} />
                        Add Task
                    </button>
                </div>

                <div className="pd-task-summary">
                    <div><span>Total Tasks</span><strong>{taskCounts.total}</strong></div>
                    <div><span>Completed</span><strong>{taskCounts.completed}</strong></div>
                    <div><span>Ongoing</span><strong>{taskCounts.ongoing}</strong></div>
                    <div><span>To Do</span><strong>{taskCounts.todo}</strong></div>
                </div>

                {taskUpdateError && (
                    <p className="pd-task-update-error" role="alert">{taskUpdateError}</p>
                )}

                {recentTasks.length ? (
                    <div className="pd-task-table-wrapper">
                        <table className="pd-task-table">
                            <thead>
                                <tr>
                                    <th>Task</th>
                                    <th>Assigned To</th>
                                    <th>Priority</th>
                                    <th>Due Date</th>
                                    <th>Status</th>
                                    <th>Allotted Time</th>
                                    <th>Time Taken</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {recentTasks.map((task) => (
                                    <tr key={task.id}>
                                        <td className="pd-task-name">
                                            <strong>{task.title}</strong>
                                            {task.is_additional_requirement && (
                                                <span className="pd-extra-tag">
                                                    Additional Requirement
                                                </span>
                                            )}
                                        </td>
                                        <td>
                                            {editingTaskId === task.id ? (
                                                <select
                                                    value={selectedEmployeeId}
                                                    onChange={(event) => setSelectedEmployeeId(event.target.value)}
                                                    aria-label={`Reassign ${task.title}`}
                                                >
                                                    <option value="">Select employee</option>
                                                    {projectEmployees.map((employee) => (
                                                        <option key={employee.id} value={employee.id}>
                                                            {getEmployeeName(employee)}
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : (
                                                task.assigned_to_name || task.assigned_to_username || "--"
                                            )}
                                        </td>
                                        <td>
                                            <span
                                                className={`pd-priority ${getStatus(
                                                    task.priority
                                                ).toLowerCase()}`}
                                            >
                                                {task.priority || "--"}
                                            </span>
                                        </td>
                                        <td>{formatDate(task.due_date)}</td>
                                        <td>
                                            <span
                                                className={`pd-task-status ${getStatus(
                                                    task.status
                                                ).toLowerCase()}`}
                                            >
                                                {task.status || "--"}
                                            </span>
                                        </td>
                                        <td>
                                            {formatTaskAllocatedTime(
                                                task.time_limit_minutes ?? task.assigned_time_minutes
                                            )}
                                        </td>
                                        <td>
                                            {formatTaskDuration(
                                                task.total_work_seconds ?? task.actual_time_seconds
                                            )}
                                        </td>
                                        <td>
                                            {editingTaskId === task.id ? (
                                                <div className="pd-task-edit-actions">
                                                    <button
                                                        type="button"
                                                        onClick={() => saveTaskAssignee(task)}
                                                        disabled={savingTaskId === task.id || !selectedEmployeeId}
                                                        aria-label="Save task reassignment"
                                                        title="Save"
                                                    >
                                                        <Check size={15} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={cancelEditingTaskAssignee}
                                                        disabled={savingTaskId === task.id}
                                                        aria-label="Cancel task reassignment"
                                                        title="Cancel"
                                                    >
                                                        <X size={15} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <button
                                                    type="button"
                                                    className="pd-task-edit-button"
                                                    onClick={() => startEditingTaskAssignee(task)}
                                                    title="Edit assigned employee"
                                                >
                                                    <Pencil size={13} />
                                                    Edit
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="pd-no-tasks">
                        <ClipboardList size={26} />
                        <p>No tasks have been added to this project yet.</p>
                    </div>
                )}
            </section>
        </main>
    );
}

/* -------------------------------------------------------------------------- */
/*  Accounts page                                                              */
/* -------------------------------------------------------------------------- */

export function AccountsPage() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const [project, setProject] = useState<Project | null>(null);
    const [summary, setSummary] = useState<AccountSummary | null>(null);
    const [milestones, setMilestones] = useState<Milestone[]>([]);
    const [additionalRequirements, setAdditionalRequirements] = useState<AdditionalRequirement[]>([]);
    const [transactions, setTransactions] = useState<AccountTransaction[]>([]);
    const [unifiedHistory, setUnifiedHistory] = useState<UnifiedHistoryItem[]>([]);
    const [historyPage, setHistoryPage] = useState(0);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [milestoneError, setMilestoneError] = useState("");
    const [requirementError, setRequirementError] = useState("");
    const [success, setSuccess] = useState("");
    const [selectedFinancialMetric, setSelectedFinancialMetric] = useState<string | null>(null);

    const [showTransactionForm, setShowTransactionForm] = useState(false);
    const [showMilestoneForm, setShowMilestoneForm] = useState(false);
    const [showRequirementForm, setShowRequirementForm] = useState(false);
    const [newMilestoneTitle, setNewMilestoneTitle] = useState("");
    const [newMilestoneDescription, setNewMilestoneDescription] = useState("");
    const [newMilestoneAmount, setNewMilestoneAmount] = useState("");
    const [newMilestoneDueDate, setNewMilestoneDueDate] = useState("");
    const [showOverdueDateForm, setShowOverdueDateForm] = useState(false);
    const [paymentTarget, setPaymentTarget] = useState<AccountActionTarget | null>(null);
    const [paymentAmount, setPaymentAmount] = useState("");
    const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
    const [paymentDescription, setPaymentDescription] = useState("");
    const [paymentBillFile, setPaymentBillFile] = useState<File | null>(null);
    const [invoiceTarget, setInvoiceTarget] = useState<InvoiceActionTarget | null>(null);
    const [invoiceDescription, setInvoiceDescription] = useState("");
    const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
    const [invoiceDueDate, setInvoiceDueDate] = useState("");
    const [invoiceFile, setInvoiceFile] = useState<File | null>(null);

    const [editOverdueDate, setEditOverdueDate] = useState("");

    const [transactionType, setTransactionType] = useState("PAYMENT");
    const [transactionAmount, setTransactionAmount] = useState("");
    const [transactionDate, setTransactionDate] = useState(
        new Date().toISOString().slice(0, 10)
    );
    const [transactionDescription, setTransactionDescription] = useState("");
    const [referenceNumber, setReferenceNumber] = useState("");
    const [selectedMilestone, setSelectedMilestone] = useState("");

    const [requirementTitle, setRequirementTitle] = useState("");
    const [requirementDescription, setRequirementDescription] = useState("");
    const [requirementAmount, setRequirementAmount] = useState("");
    const [requirementDueDate, setRequirementDueDate] = useState("");
    const [editingRequirementId, setEditingRequirementId] = useState<number | null>(null);
    const [requirementEditTitle, setRequirementEditTitle] = useState("");
    const [requirementEditDescription, setRequirementEditDescription] = useState("");
    const [requirementEditAmount, setRequirementEditAmount] = useState("");
    const [requirementEditDueDate, setRequirementEditDueDate] = useState("");
    const [requirementNewPayment, setRequirementNewPayment] = useState("");

    const [editingMilestoneId, setEditingMilestoneId] = useState<number | null>(null);
    const [milestoneSuccess, setMilestoneSuccess] = useState("");
    const [milestoneDescription, setMilestoneDescription] = useState("");
    const [milestoneAmount, setMilestoneAmount] = useState("");
    // NEW payment received now. It is ADDED to the amount already received
    // (e.g. 50,000 already received + 40,000 here = 90,000 received).
    const [milestoneNewPayment, setMilestoneNewPayment] = useState("");
    const [milestoneDueDate, setMilestoneDueDate] = useState("");
    const [milestoneDocument, setMilestoneDocument] = useState<File | null>(null);

    const isSuperAdmin = localStorage.getItem("role") === "SUPER_ADMIN";
    const accountsBase = id ? `${API_URLS.PROJECTS}${id}/accounts/` : "";
    const requirementsUrl = `${accountsBase}additional-requirements/`;

    const orderedMilestones = useMemo(
        () =>
            [...milestones].sort((a, b) => {
                const phaseA = a.phase_number == null ? Number.MAX_SAFE_INTEGER : Number(a.phase_number);
                const phaseB = b.phase_number == null ? Number.MAX_SAFE_INTEGER : Number(b.phase_number);
                return phaseA - phaseB || a.id - b.id;
            }),
        [milestones]
    );

    /** Payment position of each fixed milestone. */
    const milestoneInfos = useMemo(() => {
        const map = new Map<number, PaymentInfo>();

        orderedMilestones.forEach((milestone) => {
            map.set(
                milestone.id,
                buildPaymentInfo(
                    milestone.amount,
                    getMilestonePaid(milestone, transactions),
                    milestone.due_date
                )
            );
        });

        return map;
    }, [orderedMilestones, transactions]);


    const totals = useMemo(() => {
        let quoted = 0;
        let received = 0;
        milestoneInfos.forEach((info) => {
            quoted += info.total;
            received += Math.min(info.paid, info.total);
        });
        return {
            quoted,
            extra: 0,
            projectValue: quoted,
            received,
            outstanding: Math.max(0, quoted - received),
        };
    }, [milestoneInfos]);

    const financialSummary = useMemo(() => {
        const total = totals.quoted;
        const received = totals.received;
        let overdue = 0;
        milestoneInfos.forEach((info) => {
            if (info.overdue) overdue += info.outstanding;
        });
        return {
            total,
            received,
            overdue,
            remaining: Math.max(0, total - received),
        };
    }, [totals, milestoneInfos]);

    const financialTransactions = useMemo(() => {
        // The four summary cards are based on the three quoted milestones.
        // Additional Requirement transactions are intentionally kept separate.
        const milestoneIds = new Set(orderedMilestones.map((milestone) => milestone.id));
        const sorted = transactions
            .filter((item) => item.milestone != null && milestoneIds.has(Number(item.milestone)))
            .sort((a, b) => {
                const dateCompare = (a.transaction_date || "").localeCompare(b.transaction_date || "");
                return dateCompare || a.id - b.id;
            });

        if (!selectedFinancialMetric || selectedFinancialMetric === "total") return sorted;
        if (selectedFinancialMetric === "received" || selectedFinancialMetric === "overdue") {
            // Both views show only actual money movements. Refunds remain visible
            // because they reduce the net amount received.
            const moneyMovements = sorted.filter((item) =>
                ["PAYMENT", "REFUND"].includes(getStatus(item.transaction_type))
            );
            if (selectedFinancialMetric === "received") return moneyMovements;
            const overdueMilestoneIds = new Set(
                orderedMilestones
                    .filter((milestone) => milestoneInfos.get(milestone.id)?.overdue)
                    .map((milestone) => milestone.id)
            );
            return moneyMovements.filter((item) => overdueMilestoneIds.has(Number(item.milestone)));
        }
        const relevantMilestoneIds = new Set(
            orderedMilestones
                .filter((milestone) => {
                    const info = milestoneInfos.get(milestone.id);
                    if (!info) return false;
                    return selectedFinancialMetric === "overdue"
                        ? info.overdue
                        : info.outstanding > 0;
                })
                .map((milestone) => milestone.id)
        );
        return sorted.filter((item) => relevantMilestoneIds.has(Number(item.milestone)));
    }, [transactions, selectedFinancialMetric, orderedMilestones, milestoneInfos]);

    const financialMilestones = useMemo(() => {
        if (!selectedFinancialMetric) return [];
        return orderedMilestones.filter((milestone) => {
            const info = milestoneInfos.get(milestone.id);
            if (!info) return false;
            if (selectedFinancialMetric === "total") return true;
            if (selectedFinancialMetric === "received") return info.paid > 0;
            if (selectedFinancialMetric === "overdue") return info.overdue;
            return info.outstanding > 0;
        });
    }, [selectedFinancialMetric, orderedMilestones, milestoneInfos]);

    const downloadProjectAccountsReport = () => {
        const csvCell = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
        const rows: string[][] = [];
        rows.push(["PROJECT ACCOUNTS REPORT"]);
        rows.push(["Project", project?.project_name || `Project ${id || ""}`]);
        rows.push(["Generated on", new Date().toLocaleString("en-IN")]);
        rows.push([]);
        rows.push(["FINANCIAL SUMMARY"]);
        rows.push(["Quoted Amount", String(financialSummary.total)]);
        rows.push(["Received Amount (net of refunds)", String(financialSummary.received)]);
        rows.push(["Overdue Amount", String(financialSummary.overdue)]);
        rows.push(["Remaining Amount", String(financialSummary.remaining)]);
        rows.push([]);
        rows.push(["MILESTONE BREAKDOWN"]);
        rows.push(["Milestone", "Due Date", "Quoted Amount", "Received Amount", "Outstanding", "Overdue"]);
        orderedMilestones.forEach((milestone) => {
            const info = milestoneInfos.get(milestone.id);
            if (!info) return;
            rows.push([
                getMilestoneDisplayTitle(milestone),
                milestone.due_date || "",
                String(info.total),
                String(Math.min(info.paid, info.total)),
                String(info.outstanding),
                info.overdue ? "Yes" : "No",
            ]);
        });
        rows.push([]);
        rows.push(["ADDITIONAL REQUIREMENTS (SEPARATE FROM THE FOUR MILESTONE CARDS)"]);
        rows.push(["Requirement", "Due Date", "Status", "Amount", "Received", "Outstanding"]);
        additionalRequirements.forEach((item) => rows.push([
            item.title,
            item.due_date || "",
            item.status,
            String(toNumber(item.amount)),
            String(toNumber(item.amount_paid)),
            String(toNumber(item.outstanding_amount)),
        ]));
        rows.push([]);
        rows.push(["TRANSACTION LEDGER"]);
        rows.push(["Date", "Type", "Milestone", "Additional Requirement ID", "Amount", "Reference", "Description"]);
        [...transactions]
            .sort((a, b) => (a.transaction_date || "").localeCompare(b.transaction_date || "") || a.id - b.id)
            .forEach((item) => {
                const milestone = orderedMilestones.find((entry) => entry.id === Number(item.milestone));
                rows.push([
                    item.transaction_date,
                    getStatus(item.transaction_type),
                    milestone ? getMilestoneDisplayTitle(milestone) : "",
                    item.additional_requirement ?? "",
                    String(toNumber(item.amount)),
                    item.reference_number || "",
                    item.description || "",
                ]);
            });
        const csv = "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `project-${id || "accounts"}-financial-report.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    };

    const historyPageCount = Math.max(
        1,
        Math.ceil(unifiedHistory.length / HISTORY_PAGE_SIZE)
    );

    const visibleHistory = useMemo(() => {
        const startIndex = historyPage * HISTORY_PAGE_SIZE;
        return unifiedHistory.slice(
            startIndex,
            startIndex + HISTORY_PAGE_SIZE
        );
    }, [unifiedHistory, historyPage]);

    useEffect(() => {
        const lastPage = Math.max(
            0,
            Math.ceil(unifiedHistory.length / HISTORY_PAGE_SIZE) - 1
        );
        if (historyPage > lastPage) {
            setHistoryPage(lastPage);
        }
    }, [unifiedHistory.length, historyPage]);

    const selectedMilestoneInfo = selectedMilestone
        ? milestoneInfos.get(Number(selectedMilestone)) || null
        : null;


    const cancelMilestoneEdit = () => {
        setEditingMilestoneId(null);
        setMilestoneDescription("");
        setMilestoneAmount("");
        setMilestoneNewPayment("");
        setMilestoneDueDate("");
        setMilestoneDocument(null);
        setError("");
    };

    const loadAccounts = async () => {
        if (!id) {
            setError("Project ID is missing.");
            setLoading(false);
            return;
        }

        try {
            setError("");

            const [
                projectResponse,
                summaryResponse,
                milestoneResponse,
                transactionResponse,
                historyResponse,
                requirementResponse,
            ] = await Promise.all([
                fetch(`${API_URLS.PROJECTS}${id}/`, {
                    headers: getAuthHeaders(),
                }),
                fetch(accountsBase, { headers: getAuthHeaders() }),
                fetch(`${accountsBase}milestones/`, {
                    headers: getAuthHeaders(),
                }),
                fetch(`${accountsBase}transactions/`, {
                    headers: getAuthHeaders(),
                }),
                fetch(`${accountsBase}unified-history/`, {
                    headers: getAuthHeaders(),
                }),
                fetch(requirementsUrl, {
                    headers: getAuthHeaders(),
                }),
            ]);

            if (projectResponse.status === 403 || summaryResponse.status === 403) {
                throw new Error(
                    "You do not have permission to access Project Accounts."
                );
            }

            if (!projectResponse.ok) {
                throw new Error("Unable to load project details.");
            }

            if (!summaryResponse.ok) {
                throw new Error("Unable to load the Accounts summary.");
            }

            if (!milestoneResponse.ok) {
                const milestoneErrorData = await milestoneResponse.clone().json().catch(() => null);
                setMilestoneError(getApiError(milestoneErrorData, "Unable to load project milestones."));
            } else {
                setMilestoneError("");
            }

            const projectData = await projectResponse.json();
            const summaryData = await summaryResponse.json();
            const milestoneData = milestoneResponse.ok
                ? await milestoneResponse.json()
                : [];
            const transactionData = transactionResponse.ok
                ? await transactionResponse.json()
                : [];
            const historyData = historyResponse.ok
                ? await historyResponse.json()
                : [];
            const requirementData = requirementResponse.ok
                ? await requirementResponse.json()
                : [];

            setProject(projectData);
            setSummary(summaryData);

            const allMilestones = getList<Milestone>(milestoneData)
                .sort((a, b) => {
                    const phaseA = a.phase_number == null ? Number.MAX_SAFE_INTEGER : Number(a.phase_number);
                    const phaseB = b.phase_number == null ? Number.MAX_SAFE_INTEGER : Number(b.phase_number);
                    return phaseA - phaseB || a.id - b.id;
                });

            setMilestones(allMilestones);
            setTransactions(getList<AccountTransaction>(transactionData));
            setUnifiedHistory(getList<UnifiedHistoryItem>(historyData));
            const requirementRows = getList<AdditionalRequirement>(requirementData);
            setAdditionalRequirements(requirementRows);
            if (!requirementResponse.ok && requirementResponse.status !== 404) {
                const requirementErrorData = await requirementResponse.clone().json().catch(() => null);
                setRequirementError(getApiError(requirementErrorData, "Unable to load Additional Requirements and their documents."));
            } else {
                const failedRequirement = requirementRows.find((item) => item.document_error);
                setRequirementError(failedRequirement
                    ? `Unable to generate documents for "${failedRequirement.title}": ${failedRequirement.document_error}`
                    : "");
            }

            if (!historyResponse.ok && historyResponse.status !== 404) {
                setError("Unable to load the unified Accounts transaction history.");
            }
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to load Accounts."
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        setHistoryPage(0);
    }, [id]);

    const openPaymentAction = (target: AccountActionTarget) => {
        setPaymentTarget(target);
        setPaymentAmount("");
        setPaymentDate(new Date().toISOString().slice(0, 10));
        setPaymentDescription("");
        setPaymentBillFile(null);
        setError("");
    };

    const submitPaymentAction = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!paymentTarget) return;
        const amount = Number(paymentAmount);
        if (!Number.isFinite(amount) || amount <= 0 || amount > paymentTarget.balance + 0.005) {
            setError(`Enter a payment greater than zero and no more than ₹${formatAmount(paymentTarget.balance)}.`);
            return;
        }
        if (!paymentDate) { setError("Select a payment date."); return; }
        try {
            setSaving(true); setError(""); setSuccess("");
            const form = new FormData();
            let url = "";
            if (paymentTarget.kind === "entry") {
                url = `${accountsBase}entries/${paymentTarget.id}/payments/`;
                form.append("amount", amount.toFixed(2));
                form.append("payment_date", paymentDate);
                form.append("description", paymentDescription);
                if (paymentBillFile) form.append("bill_file", paymentBillFile);
            } else {
                url = `${accountsBase}transactions/`;
                form.append("transaction_type", "PAYMENT");
                form.append("amount", amount.toFixed(2));
                form.append("transaction_date", paymentDate);
                form.append("description", paymentDescription || `${paymentTarget.label} payment`);
                if (paymentTarget.kind === "milestone") form.append("milestone", String(paymentTarget.id));
                else form.append("additional_requirement", String(paymentTarget.id));
                if (paymentBillFile) form.append("receipt_file", paymentBillFile);
            }
            const headers = { ...getAuthHeaders() } as Record<string, string>;
            Object.keys(headers).forEach((key) => { if (key.toLowerCase() === "content-type") delete headers[key]; });
            const response = await fetch(url, { method: "POST", headers, body: form });
            const data = await response.json().catch(() => null);
            if (!response.ok) throw new Error(getApiError(data, "Unable to record payment."));
            setPaymentTarget(null);
            setSuccess(`Payment of ₹${formatAmount(amount)} recorded successfully. A separate payment bill is available in the table.`);
            await loadAccounts();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to record payment.");
        } finally { setSaving(false); }
    };

    const openInvoiceAction = (target: InvoiceActionTarget) => {
        setInvoiceTarget(target);
        setInvoiceDescription("");
        setInvoiceDate(new Date().toISOString().slice(0, 10));
        setInvoiceDueDate("");
        setInvoiceFile(null);
        setError("");
    };

    const submitInvoiceAction = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!invoiceTarget || !invoiceFile) { setError("Choose an invoice document to upload."); return; }
        const form = new FormData();
        form.append(invoiceTarget.kind === "milestone" ? "milestone" : invoiceTarget.kind === "requirement" ? "additional_requirement" : "entry", String(invoiceTarget.id));
        form.append("description", invoiceDescription);
        form.append("invoice_date", invoiceDate);
        form.append("due_date", invoiceDueDate);
        form.append("invoice_file", invoiceFile);
        const headers = { ...getAuthHeaders() } as Record<string, string>;
        Object.keys(headers).forEach((key) => { if (key.toLowerCase() === "content-type") delete headers[key]; });
        try {
            setSaving(true); setError(""); setSuccess("");
            const response = await fetch(`${accountsBase}invoices/`, { method: "POST", headers, body: form });
            const data = await response.json().catch(() => null);
            if (!response.ok) throw new Error(getApiError(data, "Unable to upload invoice."));
            setInvoiceTarget(null);
            setSuccess("Invoice uploaded successfully.");
            await loadAccounts();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to upload invoice.");
        } finally { setSaving(false); }
    };

    useEffect(() => {
        if (!isSuperAdmin) {
            setError("Only Admin users can access Project Accounts.");
            setLoading(false);
            return;
        }

        loadAccounts();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    const overdueDays = Number(summary?.overdue_days || 0);

    const openOverdueDateForm = () => {
        setEditOverdueDate(project?.overdue_date || summary?.overdue_date || "");
        setShowOverdueDateForm(true);
        setShowRequirementForm(false);
        setShowTransactionForm(false);
        setError("");
        setSuccess("");
    };

    const submitOverdueDateUpdate = async (
        event: FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();

        if (
            editOverdueDate &&
            project?.start_date &&
            editOverdueDate < project.start_date
        ) {
            setError("Overdue Date cannot be before the Project Start Date.");
            return;
        }

        try {
            setSaving(true);
            setError("");
            setSuccess("");

            const response = await fetch(accountsBase, {
                method: "PATCH",
                headers: {
                    ...getAuthHeaders(),
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    overdue_date: editOverdueDate || null,
                }),
            });

            const data = await response.json().catch(() => null);

            if (!response.ok) {
                throw new Error(
                    getApiError(data, "Unable to update the overdue date.")
                );
            }

            setShowOverdueDateForm(false);
            setSuccess("Overdue Date updated successfully.");
            await loadAccounts();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to update the overdue date."
            );
        } finally {
            setSaving(false);
        }
    };

    const submitAdditionalRequirement = async (
        event: FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();

        const amount = Number(requirementAmount);

        if (!requirementTitle.trim()) {
            setRequirementError("Enter a title for the additional requirement.");
            return;
        }

        if (!requirementDescription.trim()) {
            setRequirementError("Enter a short description of the additional requirement.");
            return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
            setRequirementError("Enter a valid additional requirement amount.");
            return;
        }
        if (!requirementDueDate) {
            setRequirementError("Select a due date for the additional requirement.");
            return;
        }

        try {
            setSaving(true);
            setRequirementError("");
            setSuccess("");

            const formData = new FormData();
            formData.append("title", requirementTitle.trim());
            formData.append("description", requirementDescription.trim());
            formData.append("amount", amount.toFixed(2));
            formData.append("due_date", requirementDueDate);

            const headers = { ...getAuthHeaders() } as Record<string, string>;
            Object.keys(headers).forEach((key) => {
                if (key.toLowerCase() === "content-type") delete headers[key];
            });

            const response = await fetch(requirementsUrl, {
                method: "POST",
                headers,
                body: formData,
            });

            const data = await response.json().catch(() => null);

            if (!response.ok) {
                throw new Error(
                    getApiError(data, "Unable to save the additional requirement.")
                );
            }

            setRequirementTitle("");
            setRequirementDescription("");
            setRequirementAmount("");
            setRequirementDueDate("");
            setShowRequirementForm(false);
            if (!data?.invoice_url) {
                throw new Error("The requirement was saved, but its invoice PDF was not generated. Check the Django terminal for the PDF-generation error.");
            }
            setSuccess("Additional requirement saved and invoice generated.");

            await loadAccounts();
        } catch (err) {
            setRequirementError(
                err instanceof Error
                    ? err.message
                    : "Unable to save the additional requirement."
            );
        } finally {
            setSaving(false);
        }
    };

    const submitNewMilestone = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const amount = Number(newMilestoneAmount);

        if (!newMilestoneTitle.trim()) {
            setError("Enter a title for the new milestone.");
            return;
        }
        if (!newMilestoneDescription.trim()) {
            setError("Enter a description for the new milestone.");
            return;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
            setError("Enter a valid milestone amount greater than zero.");
            return;
        }
        if (!newMilestoneDueDate) {
            setError("Select a due date for the new milestone.");
            return;
        }

        try {
            setSaving(true);
            setError("");
            setSuccess("");
            const response = await fetch(`${accountsBase}milestones/`, {
                method: "POST",
                headers: {
                    ...getAuthHeaders(),
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    title: newMilestoneTitle.trim(),
                    description: newMilestoneDescription.trim(),
                    amount: amount.toFixed(2),
                    due_date: newMilestoneDueDate,
                }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) {
                throw new Error(getApiError(data, "Unable to create the new milestone."));
            }

            setNewMilestoneTitle("");
            setNewMilestoneDescription("");
            setNewMilestoneAmount("");
            setNewMilestoneDueDate("");
            setShowMilestoneForm(false);
            setSuccess("New milestone added and invoice generated.");
            await loadAccounts();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to create the new milestone.");
        } finally {
            setSaving(false);
        }
    };

    const submitTransaction = async (
        event: FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();

        const amount = Number(transactionAmount);

        if (!Number.isFinite(amount) || amount <= 0) {
            setError("Enter a valid transaction amount greater than zero.");
            return;
        }

        if (!transactionDate) {
            setError("Select a transaction date.");
            return;
        }

        if (transactionType !== "PAYMENT" && selectedMilestone) {
            setError("Only payment transactions can be linked to a milestone.");
            return;
        }

        // A milestone payment cannot exceed its remaining balance.
        const linkedInfo = selectedMilestoneInfo;

        if (linkedInfo && amount > linkedInfo.outstanding + 0.005) {
            setError(
                linkedInfo.outstanding <= 0
                    ? "This item is already fully paid."
                    : `Payment exceeds the balance. Only ₹${formatAmount(
                          linkedInfo.outstanding
                      )} is still due.`
            );
            return;
        }

        const payload: Record<string, unknown> = {
            transaction_type: transactionType,
            amount: amount.toFixed(2),
            transaction_date: transactionDate,
            description: transactionDescription,
            reference_number: referenceNumber,
        };

        if (selectedMilestone) {
            payload.milestone = Number(selectedMilestone);
        }


        try {
            setSaving(true);
            setError("");
            setSuccess("");

            const response = await fetch(`${accountsBase}transactions/`, {
                method: "POST",
                headers: {
                    ...getAuthHeaders(),
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
            });

            const data = await response.json().catch(() => null);

            if (!response.ok) {
                throw new Error(
                    getApiError(data, "Unable to save transaction.")
                );
            }

            setSuccess("Transaction added successfully.");

            setTransactionAmount("");
            setTransactionDescription("");
            setReferenceNumber("");
            setSelectedMilestone("");
            setShowTransactionForm(false);

            await loadAccounts();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to save transaction."
            );
        } finally {
            setSaving(false);
        }
    };

    const handleEditMilestone = (milestone: Milestone) => {
        setMilestoneDescription(milestone.description || "");
        setMilestoneAmount(String(milestone.amount ?? ""));
        // Empty by default: the admin only types a NEW payment, if any.
        setMilestoneNewPayment("");
        setMilestoneDueDate(milestone.due_date?.slice(0, 10) || "");
        setMilestoneDocument(null);
        setEditingMilestoneId(milestone.id);
        setMilestoneSuccess("");
        setMilestoneError("");
        setShowTransactionForm(false);
        setShowMilestoneForm(false);
        setShowRequirementForm(false);
        setShowOverdueDateForm(false);
        setError("");
        setSuccess("");
    };

    const saveEditedMilestone = async (milestone: Milestone) => {
        const amount = Number(milestoneAmount);
        const payment =
            milestoneNewPayment.trim() === "" ? 0 : Number(milestoneNewPayment);
        const alreadyReceived = milestoneInfos.get(milestone.id)?.paid ?? 0;

        if (!Number.isFinite(amount) || amount <= 0) {
            setMilestoneError("Enter a valid milestone amount greater than zero.");
            return;
        }

        if (!Number.isFinite(payment) || payment < 0) {
            setMilestoneError("Enter a valid payment amount. It cannot be negative.");
            return;
        }

        if (amount + 0.005 < alreadyReceived) {
            setMilestoneError(
                `Milestone amount cannot be lower than the ₹${formatAmount(
                    alreadyReceived
                )} already received.`
            );
            return;
        }

        const balance = Math.max(0, amount - alreadyReceived);

        if (payment > balance + 0.005) {
            setMilestoneError(
                balance <= 0
                    ? "This milestone is already fully paid."
                    : `Payment exceeds the balance. Only ₹${formatAmount(
                          balance
                      )} is still due.`
            );
            return;
        }

        if (!milestoneDueDate) {
            setMilestoneError("Select a milestone due date.");
            return;
        }

        try {
            setSaving(true);
            setMilestoneError("");
            setSuccess("");

            if (milestoneDocument) {
                const fileName = milestoneDocument.name.toLowerCase();
                if (!ALLOWED_DOCUMENT_EXTENSIONS.some((extension) => fileName.endsWith(extension))) {
                    setMilestoneError("Milestone document must be a PDF, image, Word or Excel file.");
                    return;
                }
                if (milestoneDocument.size > MAX_DOCUMENT_SIZE) {
                    setMilestoneError("Milestone document must not exceed 20 MB.");
                    return;
                }
            }

            const formData = new FormData();
            formData.append("description", milestoneDescription.trim());
            formData.append("amount", amount.toFixed(2));
            // Only the NEW payment is sent. The backend adds it to the amount
            // already received and generates a separate bill for it.
            if (payment > 0) formData.append("payment_received", payment.toFixed(2));
            formData.append("due_date", milestoneDueDate);
            if (milestoneDocument) formData.append("document", milestoneDocument);

            const headers = { ...getAuthHeaders() } as Record<string, string>;
            Object.keys(headers).forEach((key) => {
                if (key.toLowerCase() === "content-type") delete headers[key];
            });

            const response = await fetch(
                `${accountsBase}milestones/${milestone.id}/`,
                {
                    method: "PATCH",
                    headers,
                    body: formData,
                }
            );

            const data = await response.json().catch(() => null);

            if (!response.ok) {
                throw new Error(
                    getApiError(data, "Unable to update milestone.")
                );
            }

            const expectedReceived = alreadyReceived + payment;
            if (!data?.invoice_url || (expectedReceived > 0 && !data?.bill_url)) {
                throw new Error(
                    "The milestone was saved, but its invoice or payment bill PDF was not returned by the server. Please check the Django terminal for the document-generation error."
                );
            }

            cancelMilestoneEdit();
            setMilestoneSuccess(
                payment > 0
                    ? `Payment of ₹${formatAmount(payment)} recorded. Total received is now ₹${formatAmount(
                          alreadyReceived + payment
                      )} and a separate payment bill has been generated.`
                    : "Milestone details updated successfully."
            );
            await loadAccounts();
        } catch (err) {
            setMilestoneError(
                err instanceof Error
                    ? err.message
                    : "Unable to update milestone."
            );
        } finally {
            setSaving(false);
        }
    };



    const startEditingRequirement = (item: AdditionalRequirement) => {
        setEditingRequirementId(item.id);
        setRequirementEditTitle(item.title || "");
        setRequirementEditDescription(item.description || "");
        setRequirementEditAmount(String(item.amount ?? ""));
        setRequirementEditDueDate(item.due_date?.slice(0, 10) || "");
        setRequirementNewPayment("");
        setEditingMilestoneId(null);
        setRequirementError("");
    };

    const cancelRequirementEdit = () => {
        setEditingRequirementId(null);
        setRequirementEditTitle("");
        setRequirementEditDescription("");
        setRequirementEditAmount("");
        setRequirementEditDueDate("");
        setRequirementNewPayment("");
    };

    const saveAdditionalRequirement = async (item: AdditionalRequirement) => {
        const amount = Number(requirementEditAmount);
        const alreadyReceived = toNumber(item.amount_paid);
        const newPayment = requirementNewPayment.trim() === "" ? 0 : Number(requirementNewPayment);
        const outstandingBeforePayment = Math.max(0, amount - alreadyReceived);
        const billDetailsChanged = requirementEditTitle.trim() !== item.title
            || requirementEditDescription.trim() !== item.description;

        if (!requirementEditTitle.trim() || !requirementEditDescription.trim()) {
            setRequirementError("Enter the additional requirement title and description.");
            return;
        }
        if (!Number.isFinite(amount) || amount <= 0 || !requirementEditDueDate) {
            setRequirementError("Enter a valid amount and due date.");
            return;
        }
        if (amount + 0.005 < alreadyReceived) {
            setRequirementError(`Requirement amount cannot be lower than the ₹${formatAmount(alreadyReceived)} already received.`);
            return;
        }
        if (!Number.isFinite(newPayment) || newPayment < 0) {
            setRequirementError("Enter a valid new payment amount. It cannot be negative.");
            return;
        }
        if (newPayment > outstandingBeforePayment + 0.005) {
            setRequirementError(`New payment cannot exceed the outstanding balance of ₹${formatAmount(outstandingBeforePayment)}.`);
            return;
        }
        try {
            setSaving(true);
            setRequirementError("");
            setSuccess("");
            const response = await fetch(`${requirementsUrl}${item.id}/`, {
                method: "PATCH",
                headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify({
                    title: requirementEditTitle.trim(),
                    description: requirementEditDescription.trim(),
                    amount: amount.toFixed(2),
                    due_date: requirementEditDueDate,
                    amount_paid: (alreadyReceived + newPayment).toFixed(2),
                }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) throw new Error(getApiError(data, "Unable to update additional requirement."));
            const expectedReceived = alreadyReceived + newPayment;
            const billFileDeleted = typeof data?.bill_file_deleted === "boolean"
                ? data.bill_file_deleted
                : item.bill_file_deleted;
            const billExpected = expectedReceived > 0 && (
                !billFileDeleted || newPayment > 0 || billDetailsChanged
            );
            if (!data?.invoice_url || (billExpected && !data?.bill_url)) {
                // Confirm the saved document links before reporting success.
                await loadAccounts();
                const refreshed = await fetch(`${requirementsUrl}${item.id}/`, { headers: getAuthHeaders() });
                const refreshedData = await refreshed.json().catch(() => null);
                if (!refreshed.ok || !refreshedData?.invoice_url || (billExpected && !refreshedData?.bill_url)) {
                    const documentError = refreshedData?.document_error;
                    throw new Error(documentError
                        ? `The requirement was saved, but PDF generation failed: ${documentError}`
                        : "The requirement was saved, but its invoice or payment bill PDF could not be confirmed. Check the Django terminal for the PDF-generation error.");
                }
            }
            cancelRequirementEdit();
            setSuccess(newPayment > 0
                ? `Additional requirement updated. Received total: ₹${formatAmount(alreadyReceived + newPayment)}; balance: ₹${formatAmount(Math.max(0, amount - alreadyReceived - newPayment))}. Bill generated.`
                : "Additional requirement updated successfully.");
            await loadAccounts();
        } catch (err) {
            setRequirementError(err instanceof Error ? err.message : "Unable to update additional requirement.");
        } finally {
            setSaving(false);
        }
    };

    if (!isSuperAdmin) {
        return (
            <main className="pa-page">
                <div className="pd-error">
                    <p>Only Admin users can access Project Accounts.</p>
                    <button onClick={() => navigate("/dashboard")}>
                        <ArrowLeft size={16} />
                        Back to Dashboard
                    </button>
                </div>
            </main>
        );
    }

    if (loading) {
        return (
            <main className="pa-page">
                <div className="pa-loading">
                    <RefreshCw className="pa-spin" size={18} />
                    <span>Loading project accounts...</span>
                </div>
            </main>
        );
    }

    if (!project) {
        return (
            <main className="pa-page">
                <div className="pd-error">
                    <p>{error || "Project not found."}</p>
                    <button onClick={() => navigate("/projects")}>
                        <ArrowLeft size={16} />
                        Back to Projects
                    </button>
                </div>
            </main>
        );
    }

    return (
        <main className="pa-page" style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box", overflowX: "hidden" }}>
            <style>{`
                .pa-page, .pa-page * { box-sizing: border-box; }
                /* Keep every Accounts table inside the page: no horizontal scrolling. */
                .pa-page .pa-table-wrap {
                    display: block !important;
                    width: 100% !important;
                    max-width: 100% !important;
                    min-width: 0 !important;
                    overflow-x: clip !important;
                    overflow-y: visible !important;
                }
                .pa-page .pa-table-wrap table,
                .pa-page > section table {
                    width: 100% !important;
                    max-width: 100% !important;
                    min-width: 0 !important;
                    table-layout: fixed !important;
                    border-collapse: collapse;
                }
                .pa-page .pa-table-wrap th,
                .pa-page .pa-table-wrap td,
                .pa-page > section table th,
                .pa-page > section table td {
                    min-width: 0 !important;
                    max-width: none !important;
                    width: auto;
                    padding: 8px 5px !important;
                    white-space: normal !important;
                    overflow-wrap: anywhere !important;
                    word-break: break-word !important;
                    vertical-align: middle;
                    font-size: 11px;
                }
                /* Compact financial columns; give descriptive fields the remaining space. */
                .pa-page .pa-table-wrap th:nth-child(1), .pa-page .pa-table-wrap td:nth-child(1) { width: 8%; }
                .pa-page .pa-table-wrap th:nth-child(2), .pa-page .pa-table-wrap td:nth-child(2) { width: 13%; }
                .pa-page .pa-table-wrap th:nth-child(3), .pa-page .pa-table-wrap td:nth-child(3) { width: 16%; }
                .pa-page .pa-table-wrap th:nth-child(4), .pa-page .pa-table-wrap td:nth-child(4),
                .pa-page .pa-table-wrap th:nth-child(5), .pa-page .pa-table-wrap td:nth-child(5),
                .pa-page .pa-table-wrap th:nth-child(6), .pa-page .pa-table-wrap td:nth-child(6) { width: 8%; }
                .pa-page .pa-table-wrap th:nth-child(7), .pa-page .pa-table-wrap td:nth-child(7) { width: 9%; }
                .pa-page .pa-table-wrap th:nth-child(8), .pa-page .pa-table-wrap td:nth-child(8) { width: 11%; }
                .pa-page .pa-table-wrap th:nth-child(9), .pa-page .pa-table-wrap td:nth-child(9) { width: 11%; }
                .pa-page .pa-table-wrap th:nth-child(10), .pa-page .pa-table-wrap td:nth-child(10) { width: 8%; }
                .pa-page .pa-table-wrap a,
                .pa-page .pa-table-wrap button { max-width: 100%; }
                .pa-page .pa-file-icon {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    width: 30px;
                    height: 30px;
                    padding: 0 !important;
                    border: 1px solid #dce4f2;
                    border-radius: 7px;
                    background: #eef2ff;
                    color: #5267c9;
                    cursor: pointer;
                    text-decoration: none;
                }
                @media (max-width: 760px) {
                    .pa-page .pa-table-wrap th,
                    .pa-page .pa-table-wrap td,
                    .pa-page > section table th,
                    .pa-page > section table td {
                        padding: 6px 3px !important;
                        font-size: 9px !important;
                    }
                    .pa-page .pa-file-icon { width: 26px; height: 26px; }
                    .pa-page .pa-table-wrap button,
                    .pa-page .pa-table-wrap input,
                    .pa-page .pa-table-wrap select {
                        max-width: 100%; min-width: 0; white-space: normal; font-size: 9px;
                    }
                }
            `}</style>
            <header className="pa-header">
                <div className="pa-title">
                    <button
                        type="button"
                        className="pa-back"
                        onClick={() => navigate(`/projects/${id}`)}
                        aria-label="Back to project details"
                    >
                        <ArrowLeft size={19} />
                    </button>
                    <div>
                        <span>PROJECT FINANCIAL MANAGEMENT</span>
                        <h1>Accounts</h1>
                        <p>
                            {project.project_name} · Manage project income,
                            payments, expenses and outstanding dues.
                        </p>
                    </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "9px", flexWrap: "wrap" }}>
                    <button
                        type="button"
                        className="pa-secondary"
                        onClick={() => navigate(`/projects/${id}`)}
                    >
                        <FolderOpen size={16} />
                        Project Details
                    </button>
                    <button
                        type="button"
                        className="pa-secondary"
                        onClick={() => void loadAccounts()}
                    >
                        <RefreshCw size={16} />
                        Refresh
                    </button>
                </div>
            </header>

           

            {/* Sticky project timeline at the top of the Accounts page */}
            <section className="pa-section" style={{ marginBottom: "19px" }}>
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        marginBottom: "15px",
                    }}
                >
                    <CalendarDays size={17} color="#5267c9" />
                    <h3 style={{ margin: 0, color: "#253047", fontSize: "15px" }}>
                        Project Timeline
                    </h3>
                </div>

                <div
                    style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                        gap: "15px",
                    }}
                >
                    <div>
                        <span style={{ display: "block", fontSize: "11px", color: "#8992a2", marginBottom: "5px" }}>
                            Start Date
                        </span>
                        <strong style={{ fontSize: "13px", color: "#354156" }}>
                            {formatDate(project.start_date)}
                        </strong>
                    </div>

                    <div>
                        <span style={{ display: "block", fontSize: "11px", color: "#8992a2", marginBottom: "5px" }}>
                            Expected Finish
                        </span>
                        <strong style={{ fontSize: "13px", color: "#354156" }}>
                            {formatDate(project.end_date)}
                        </strong>
                    </div>

                    <div>
                        <span style={{ display: "block", fontSize: "11px", color: "#8992a2", marginBottom: "5px" }}>
                            Overdue Date
                        </span>

                        {showOverdueDateForm ? (
                            <form
                                onSubmit={submitOverdueDateUpdate}
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px",
                                    flexWrap: "wrap",
                                }}
                            >
                                <input
                                    aria-label="Overdue Date"
                                    style={{ ...inputStyle, maxWidth: "190px" }}
                                    type="date"
                                    min={project.start_date || undefined}
                                    value={editOverdueDate}
                                    onChange={(event) => setEditOverdueDate(event.target.value)}
                                />
                                <button
                                    type="submit"
                                    disabled={saving}
                                    style={{
                                        ...buttonStyle,
                                        padding: "8px 10px",
                                        background: "#079b72",
                                        color: "#fff",
                                    }}
                                >
                                    <Check size={13} />
                                    {saving ? "Saving..." : "Save"}
                                </button>
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => setShowOverdueDateForm(false)}
                                    style={{
                                        ...buttonStyle,
                                        padding: "8px 10px",
                                        background: "#f0f2f6",
                                        color: "#455166",
                                    }}
                                >
                                    <X size={13} />
                                    Cancel
                                </button>
                            </form>
                        ) : (
                            <div
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "10px",
                                    flexWrap: "wrap",
                                }}
                            >
                                <strong style={{ fontSize: "13px", color: "#354156" }}>
                                    {formatDate(project.overdue_date || summary?.overdue_date)}
                                </strong>
                                <button
                                    type="button"
                                    onClick={openOverdueDateForm}
                                    style={{
                                        ...buttonStyle,
                                        padding: "6px 9px",
                                        background: "#eef2ff",
                                        color: "#5267c9",
                                    }}
                                >
                                    <Pencil size={12} />
                                    Edit Date
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {overdueDays > 0 && (
                    <p
                        style={{
                            margin: "15px 0 0",
                            color: "#c24136",
                            fontSize: "13px",
                            fontWeight: 700,
                        }}
                    >
                        This project is overdue by {overdueDays}{" "}
                        {overdueDays === 1 ? "day" : "days"}.
                    </p>
                )}
            </section>
            {/* Clickable financial metrics and their transaction history */}
            <section style={{ marginBottom: "22px" }}>
                <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "10px" }}>
                    <button type="button" onClick={downloadProjectAccountsReport} style={{ border: "1px solid #cbd5e1", borderRadius: "8px", background: "#fff", color: "#344054", padding: "8px 12px", cursor: "pointer", fontWeight: 600, fontSize: "12px" }}>
                        <FileText size={14} style={{ verticalAlign: "middle", marginRight: "6px" }} />Download Accounts Report
                    </button>
                </div>
                <div className="pa-summary">
                    {([
                        ["total", "Quoted Amount", financialSummary.total, "#344563"],
                        ["received", "Received Amount", financialSummary.received, "#14804a"],
                        ["overdue", "Overdue Amount", financialSummary.overdue, "#c2413b"],
                        ["remaining", "Remaining Amount", financialSummary.remaining, "#a66a12"],
                    ] as const).map(([key, label, value, color]) => {
                        const isFilterCard = key === "received" || key === "overdue";
                        const cardStyle: CSSProperties = {
                            display: "block",
                            width: "100%",
                            textAlign: "left",
                            cursor: isFilterCard ? "pointer" : "default",
                            padding: "17px 18px",
                            border: selectedFinancialMetric === key ? `2px solid ${color}` : "1px solid #e5eaf2",
                            borderRadius: "13px",
                            background: "#fff",
                            boxShadow: "0 3px 12px rgba(20,30,50,.035)",
                            minWidth: 0,
                        };
                        const cardContent = (
                            <>
                                <span style={{ display: "block", color: "#788397", fontSize: "12px", marginBottom: "8px" }}>{label}</span>
                                <div style={{ display: "flex", alignItems: "center", gap: "9px", flexWrap: "wrap" }}>
                                    <strong style={{ color, fontSize: "21px" }}>₹{formatAmount(value)}</strong>
                                </div>
                                {isFilterCard && (
                                    <span style={{ display: "block", color: "#8a94a6", fontSize: "11px", marginTop: "7px" }}>Click to view matching transactions</span>
                                )}
                            </>
                        );
                        return isFilterCard ? (
                            <button
                                type="button"
                                key={key}
                                onClick={() => setSelectedFinancialMetric(key)}
                                aria-label={`View ${label} transactions`}
                                aria-pressed={selectedFinancialMetric === key}
                                style={cardStyle}
                            >
                                {cardContent}
                            </button>
                        ) : (
                            <div key={key} style={cardStyle}>
                                {cardContent}
                            </div>
                        );
                    })}
                </div>

                {selectedFinancialMetric && (
                    <div style={{ marginTop: "16px", border: "1px solid #e5eaf2", borderRadius: "12px", background: "#fff", padding: "18px", width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", marginBottom: "14px" }}>
                            <div>
                                <strong style={{ color: "#253047" }}>
                                    {selectedFinancialMetric === "total" ? "Quoted Amount Details" : selectedFinancialMetric === "received" ? "Received Amount Details" : "Overdue Payment Details"}
                                </strong>
                                <p style={{ margin: "4px 0 0", color: "#8992a2", fontSize: "12px" }}>
                                    {selectedFinancialMetric === "received"
                                            ? "Only payment and refund entries are listed. Refunds are deducted when calculating net received."
                                            : "Only milestones with an overdue balance and their payment/refund history are listed. The overdue balance is the unpaid amount as of today."}
                                </p>
                            </div>
                            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                                <button type="button" onClick={downloadProjectAccountsReport} style={{ border: "1px solid #cbd5e1", borderRadius: "7px", background: "#f8fafc", padding: "7px 10px", cursor: "pointer", fontWeight: 600 }}>Download Report</button>
                                <button type="button" onClick={() => setSelectedFinancialMetric(null)} style={{ border: "1px solid #dce2eb", borderRadius: "7px", background: "#fff", padding: "7px 10px", cursor: "pointer" }}>Close</button>
                            </div>
                        </div>

                        {error && <p style={{ color: "#b42318", fontSize: "12px", margin: "0 0 10px" }}>{error}</p>}
                        {success && <p style={{ color: "#027a48", fontSize: "12px", margin: "0 0 10px" }}>{success}</p>}

                        <div className="pa-table-wrap" style={{ width: "100%", maxWidth: "100%", minWidth: 0, overflowX: "hidden" }}>
                            <table style={{ width: "100%", minWidth: 0, borderCollapse: "collapse", tableLayout: "fixed" }}>
                                <thead>
                                    {selectedFinancialMetric !== "overdue" ? (
                                        <tr>{["Milestone", "Quoted Amount", "Net Received", "Outstanding", "Payment Entries"].map((heading) => <th key={heading} style={{ textAlign: "left", padding: "10px", color: "#68758a", fontSize: "11px", borderBottom: "1px solid #e8edf3" }}>{heading}</th>)}</tr>
                                    ) : (
                                        <tr>{["Overdue Milestone", "Due Date", "Quoted Amount", "Received", "Overdue Balance", "Status"].map((heading) => <th key={heading} style={{ textAlign: "left", padding: "10px", color: "#68758a", fontSize: "11px", borderBottom: "1px solid #e8edf3" }}>{heading}</th>)}</tr>
                                    )}
                                </thead>
                                <tbody>
                                    {financialMilestones.length ? financialMilestones.map((milestone) => {
                                        const info = milestoneInfos.get(milestone.id)!;
                                        return (
                                            <tr key={milestone.id}>
                                                <td style={tableCellStyle}><strong>{getMilestoneDisplayTitle(milestone)}</strong></td>
                                                {selectedFinancialMetric === "overdue" && <td style={tableCellStyle}>{formatDate(milestone.due_date)}</td>}
                                                <td style={tableCellStyle}><strong>₹{formatAmount(info.total)}</strong></td>
                                                <td style={tableCellStyle}>₹{formatAmount(Math.min(info.paid, info.total))}</td>
                                                <td style={tableCellStyle}><strong style={{ color: selectedFinancialMetric === "overdue" ? "#b42318" : "#a66a12" }}>₹{formatAmount(info.outstanding)}</strong></td>
                                                {selectedFinancialMetric !== "overdue"
                                                    ? <td style={tableCellStyle}>{transactions.filter((entry) => Number(entry.milestone) === Number(milestone.id) && ["PAYMENT", "REFUND"].includes(getStatus(entry.transaction_type))).length}</td>
                                                    : <td style={tableCellStyle}>{info.overdue ? "Overdue" : "—"}</td>}
                                            </tr>
                                        );
                                    }) : <tr><td colSpan={selectedFinancialMetric !== "overdue" ? 5 : 6} style={{ ...tableCellStyle, textAlign: "center", color: "#8992a2" }}>{selectedFinancialMetric === "total" ? "No milestones are available." : selectedFinancialMetric === "received" ? "No milestones have received payments yet." : "There are no overdue milestones with an outstanding balance."}</td></tr>}
                                </tbody>
                            </table>
                        </div>

                        <div style={{ marginTop: "18px" }}>
                            <strong style={{ display: "block", color: "#344054", fontSize: "13px", marginBottom: "8px" }}>
                                {selectedFinancialMetric === "total" ? "Project Payment and Refund Transaction Ledger" : selectedFinancialMetric === "received" ? "Payment and Refund Transaction Ledger" : "Transactions for Overdue Milestones"}
                            </strong>
                            <div className="pa-table-wrap" style={{ width: "100%", maxWidth: "100%", minWidth: 0, overflowX: "hidden" }}>
                                <table style={{ width: "100%", minWidth: 0, borderCollapse: "collapse", tableLayout: "fixed" }}>
                                    <thead><tr>{["Transaction Date", "Milestone", "Transaction Type", "Amount / Impact", "Reference", "Description"].map((heading) => <th key={heading} style={{ textAlign: "left", padding: "10px", color: "#68758a", fontSize: "11px", borderBottom: "1px solid #e8edf3" }}>{heading}</th>)}</tr></thead>
                                    <tbody>
                                        {financialTransactions.length ? financialTransactions.map((transaction) => {
                                            const milestone = orderedMilestones.find((item) => Number(item.id) === Number(transaction.milestone));
                                            const type = getStatus(transaction.transaction_type);
                                            const isRefund = type === "REFUND";
                                            return <tr key={transaction.id}>
                                                <td style={tableCellStyle}>{formatDate(transaction.transaction_date)}</td>
                                                <td style={tableCellStyle}>{milestone ? getMilestoneDisplayTitle(milestone) : "—"}</td>
                                                <td style={tableCellStyle}>{isRefund ? "Refund" : "Payment received"}</td>
                                                <td style={tableCellStyle}><strong style={{ color: isRefund ? "#b42318" : "#14804a" }}>{isRefund ? "−" : "+"}₹{formatAmount(transaction.amount)}</strong></td>
                                                <td style={tableCellStyle}>{transaction.reference_number || "—"}</td>
                                                <td style={tableCellStyle}>{transaction.description || "—"}</td>
                                            </tr>;
                                        }) : <tr><td colSpan={6} style={{ ...tableCellStyle, textAlign: "center", color: "#8992a2" }}>No payment or refund transactions match this filter.</td></tr>}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}
            </section>




            {/* Fixed milestones */}
            <section className="pa-section">
                <div
                    style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "12px",
                        marginBottom: "14px",
                    }}
                >
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <CalendarDays size={17} color="#5267c9" />
                        <h3 style={{ margin: 0, color: "#253047", fontSize: "15px" }}>
                            Project Milestones
                        </h3>
                        
                    </div>

                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <button
                            type="button"
                            style={{ ...buttonStyle, background: "#5267c9", color: "#fff" }}
                            onClick={() => {
                                setShowMilestoneForm((value) => !value);
                                setShowTransactionForm(false);
                                setShowRequirementForm(false);
                                setShowOverdueDateForm(false);
                                cancelMilestoneEdit();
                                setError("");
                                setSuccess("");
                            }}
                        >
                            <Plus size={15} /> Add Milestone
                        </button>
                        <button
                            type="button"
                            style={{ ...buttonStyle, background: "#079b72", color: "#fff" }}
                            onClick={() => {
                                setShowTransactionForm((value) => !value);
                                setShowMilestoneForm(false);
                                setShowRequirementForm(false);
                                setShowOverdueDateForm(false);
                                cancelMilestoneEdit();
                                setError("");
                                setSuccess("");
                            }}
                        >
                            <Plus size={15} /> Add Transaction
                        </button>
                    </div>
                </div>

                {milestoneSuccess && (
                    <div
                        role="status"
                        aria-live="polite"
                        style={{
                            padding: "10px 14px",
                            margin: "0 0 14px",
                            border: "1px solid #b7ebc6",
                            borderRadius: "7px",
                            background: "#ecfdf3",
                            color: "#027a48",
                            fontSize: "13px",
                            fontWeight: 600,
                        }}
                    >
                        {milestoneSuccess}
                    </div>
                )}

                {showMilestoneForm && (
                    <form
                        onSubmit={submitNewMilestone}
                        style={{
                            padding: "18px",
                            border: "1px solid #e9edf2",
                            borderRadius: "8px",
                            marginBottom: "18px",
                            background: "#fbfcfe",
                        }}
                    >
                        <h3 style={{ margin: "0 0 16px", color: "#253047", fontSize: "15px" }}>Add New Milestone</h3>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "14px" }}>
                            <div>
                                <label style={labelStyle}>Milestone / Title *</label>
                                <input style={inputStyle} value={newMilestoneTitle} onChange={(event) => setNewMilestoneTitle(event.target.value)} maxLength={200} placeholder="Enter milestone title" required />
                            </div>
                            <div style={{ gridColumn: "1 / -1" }}>
                                <label style={labelStyle}>Description *</label>
                                <textarea style={{ ...inputStyle, minHeight: "70px", resize: "vertical" }} value={newMilestoneDescription} onChange={(event) => setNewMilestoneDescription(event.target.value)} placeholder="Enter milestone description" required />
                            </div>
                            <div>
                                <label style={labelStyle}>Amount (₹) *</label>
                                <input style={inputStyle} type="number" min="0.01" step="0.01" value={newMilestoneAmount} onChange={(event) => setNewMilestoneAmount(event.target.value)} placeholder="Enter amount" required />
                            </div>
                            <div>
                                <label style={labelStyle}>Due Date *</label>
                                <input style={inputStyle} type="date" value={newMilestoneDueDate} onChange={(event) => setNewMilestoneDueDate(event.target.value)} required />
                            </div>
                        </div>
                        <div style={{ display: "flex", gap: "9px", marginTop: "16px" }}>
                            <button type="submit" disabled={saving} style={{ ...buttonStyle, background: "#079b72", color: "#fff" }}>{saving ? "Saving..." : "Save Milestone"}</button>
                            <button type="button" disabled={saving} onClick={() => setShowMilestoneForm(false)} style={buttonStyle}>Cancel</button>
                        </div>
                    </form>
                )}

                {showTransactionForm && (
                    <form
                        onSubmit={submitTransaction}
                        style={{
                            padding: "18px",
                            border: "1px solid #e9edf2",
                            borderRadius: "8px",
                            marginBottom: "22px",
                            background: "#fbfcfe",
                        }}
                    >
                        <h3 style={{ margin: "0 0 16px", color: "#253047", fontSize: "15px" }}>
                            Add Financial Transaction
                        </h3>

                        <div
                            style={{
                                display: "grid",
                                gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                                gap: "14px",
                            }}
                        >
                            <div>
                                <label style={labelStyle}>Transaction Type *</label>
                                <select
                                    style={inputStyle}
                                    value={transactionType}
                                    onChange={(event) => {
                                        setTransactionType(event.target.value);
                                        if (event.target.value !== "PAYMENT") {
                                            setSelectedMilestone("");
                                                                        }
                                    }}
                                >
                                    <option value="PAYMENT">Payment Received</option>
                                    <option value="EXPENSE">Expense</option>
                                    <option value="REFUND">Refund</option>
                                </select>
                            </div>

                            <div>
                                <label style={labelStyle}>Amount *</label>
                                <input
                                    style={inputStyle}
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={transactionAmount}
                                    onChange={(event) => setTransactionAmount(event.target.value)}
                                    placeholder="Enter amount"
                                    required
                                />
                            </div>

                            <div>
                                <label style={labelStyle}>Transaction Date *</label>
                                <input
                                    style={inputStyle}
                                    type="date"
                                    value={transactionDate}
                                    onChange={(event) => setTransactionDate(event.target.value)}
                                    required
                                />
                            </div>

                            <div>
                                <label style={labelStyle}>Reference Number</label>
                                <input
                                    style={inputStyle}
                                    value={referenceNumber}
                                    onChange={(event) => setReferenceNumber(event.target.value)}
                                    placeholder="Optional reference number"
                                />
                            </div>

                            <div>
                                <label style={labelStyle}>Milestone</label>
                                <select
                                    style={inputStyle}
                                    value={selectedMilestone}
                                    disabled={transactionType !== "PAYMENT"}
                                    onChange={(event) => setSelectedMilestone(event.target.value)}
                                >
                                    <option value="">No milestone selected</option>
                                    {orderedMilestones.map((milestone) => {
                                        const info = milestoneInfos.get(milestone.id);

                                        return (
                                            <option key={milestone.id} value={milestone.id}>
                                                {getMilestoneDisplayTitle(milestone)}
                                                {info
                                                    ? ` — balance ₹${formatAmount(info.outstanding)}`
                                                    : ""}
                                            </option>
                                        );
                                    })}
                                </select>
                                {selectedMilestoneInfo && (
                                    <small style={{ display: "block", marginTop: "5px", color: "#8992a2" }}>
                                        Paid ₹{formatAmount(selectedMilestoneInfo.paid)} of ₹
                                        {formatAmount(selectedMilestoneInfo.total)}
                                    </small>
                                )}
                            </div>


                            <div style={{ gridColumn: "1 / -1" }}>
                                <label style={labelStyle}>Description</label>
                                <input
                                    style={inputStyle}
                                    value={transactionDescription}
                                    onChange={(event) => setTransactionDescription(event.target.value)}
                                    placeholder="Transaction description"
                                />
                            </div>
                        </div>

                        <div style={{ display: "flex", gap: "9px", marginTop: "16px" }}>
                            <button
                                type="submit"
                                disabled={saving}
                                style={{ ...buttonStyle, background: "#079b72", color: "#fff" }}
                            >
                                {saving ? "Saving..." : "Save Transaction"}
                            </button>
                            <button
                                type="button"
                                style={{ ...buttonStyle, background: "#f0f2f6", color: "#455166" }}
                                onClick={() => setShowTransactionForm(false)}
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                )}

                {milestoneError && <div className="pa-alert error" role="alert" style={{ margin: "0 0 12px" }}>{milestoneError}<button type="button" onClick={() => setMilestoneError("")} aria-label="Dismiss milestone error"><X size={15} /></button></div>}
                <div className="pa-table-wrap" style={{ width: "100%", maxWidth: "100%", minWidth: 0, overflowX: "hidden", boxSizing: "border-box" }}>
                    <table style={{ ...tableStyle, width: "100%", maxWidth: "100%", minWidth: 0, tableLayout: "fixed" }}>
                        <thead>
                            <tr>
                                { ["Milestone", "Description", "Amount", "Due Date", "Invoice", "Status", "Bill", "Actions"].map((heading) => (
                                    <th key={heading} style={tableHeaderStyle}>{heading}</th>
                                )) }
                            </tr>
                        </thead>
                        <tbody>
                            {[
                                ...[1, 2, 3].map((phaseNumber) => ({
                                    key: `fixed-${phaseNumber}`,
                                    phaseNumber: phaseNumber as number | null,
                                    milestone: orderedMilestones.find((item) => Number(item.phase_number) === phaseNumber),
                                })),
                                ...orderedMilestones
                                    .filter((item) => item.phase_number == null || item.phase_number > 3)
                                    .map((item) => ({
                                        key: `extra-${item.id}`,
                                        phaseNumber: item.phase_number,
                                        milestone: item,
                                    })),
                            ].map(({ key, phaseNumber, milestone }) => {
                                if (!milestone) {
                                    return <tr key={key}><td style={tableCellStyle}><strong>{getFixedMilestoneTitle(phaseNumber || 0)}</strong></td><td style={tableCellStyle} colSpan={7}>Milestone is not available.</td></tr>;
                                }
                                const isEditing = editingMilestoneId === milestone.id;
                                const fixedTitle = getMilestoneDisplayTitle(milestone);
                                const info = milestoneInfos.get(milestone.id);
                                const received = info?.paid ?? 0;
                                const balance = info?.outstanding ?? Math.max(0, toNumber(milestone.amount) - received);
                                // Every payment instalment has its own bill.
                                const paymentBills = transactions.filter(
                                    (item) =>
                                        isPayment(item) &&
                                        Number(item.milestone) === Number(milestone.id) &&
                                        item.receipt_url
                                );
                                return (
                                    <tr key={key}>
                                        <td style={tableCellStyle}><strong>{fixedTitle}</strong></td>
                                        <td style={tableCellStyle}>
                                            {isEditing ? <>
                                                <textarea style={{ ...inputStyle, minHeight: "58px", resize: "vertical" }} value={milestoneDescription} onChange={(event) => setMilestoneDescription(event.target.value)} placeholder="Description" />
                                                <div style={{ marginTop: "7px" }}>
                                                    <label style={labelStyle}>Supporting document (optional)</label>
                                                    <input style={inputStyle} type="file" accept={ALLOWED_DOCUMENT_EXTENSIONS.join(",")} onChange={(event) => setMilestoneDocument(event.target.files?.[0] || null)} />
                                                </div>
                                            </> : (milestone.description || "—")}
                                        </td>
                                        <td style={tableCellStyle}>{isEditing ? <input style={{ ...inputStyle, minWidth: "118px" }} type="number" min="0.01" step="0.01" inputMode="decimal" value={milestoneAmount} onChange={(event) => setMilestoneAmount(event.target.value)} /> : <>
                                            <strong>₹{formatAmount(milestone.amount)}</strong>
                                            <small style={{ display: "block", marginTop: "4px", color: "#14804a" }}>Received ₹{formatAmount(received)}</small>
                                            <small style={{ display: "block", color: "#a66a12" }}>Balance ₹{formatAmount(balance)}</small>
                                        </>}</td>
                                        <td style={tableCellStyle}>{isEditing ? <input style={{ ...inputStyle, minWidth: "155px" }} type="date" value={milestoneDueDate} onChange={(event) => setMilestoneDueDate(event.target.value)} /> : formatDate(milestone.due_date)}</td>
                                        <td style={tableCellStyle}>{milestone.invoices?.length || milestone.invoice_url ? <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>{milestone.invoice_url && <button type="button" className="pa-file-icon" title={milestone.invoice_name || "Open invoice"} onClick={() => openDocument(milestone.invoice_url!)}><FileText size={16} /></button>}{(milestone.invoices || []).filter((invoice) => invoice.invoice_url && invoice.invoice_url !== milestone.invoice_url).map((invoice) => <button key={invoice.id} type="button" className="pa-file-icon" title={invoice.invoice_name || "Open invoice"} onClick={() => openDocument(invoice.invoice_url)}><FileText size={16} /></button>)}</div> : "—"}</td>
                                        <td style={tableCellStyle}>{isEditing ? <>
                                            <span style={{ display: "inline-block", padding: "4px 9px", borderRadius: "999px", fontSize: "11px", fontWeight: 700, ...obligationStatusStyle(milestone.status) }}>{formatObligationStatus(milestone.status)}</span>
                                            <div style={{ marginTop: "7px" }}>
                                                <label style={labelStyle}>New Payment Received (₹)</label>
                                                <input style={inputStyle} type="number" min="0" max={balance > 0 ? balance : undefined} step="0.01" placeholder="0.00" disabled={balance <= 0} value={milestoneNewPayment} onChange={(event) => setMilestoneNewPayment(event.target.value)} />
                                                <small style={{ display: "block", marginTop: "4px", color: "#8992a2" }}>Already received ₹{formatAmount(received)} · Balance ₹{formatAmount(balance)}. Enter only the new payment; its bill will be generated and shown in the Bill column.</small>
                                            </div>
                                        </> : <span style={{ display: "inline-block", padding: "4px 9px", borderRadius: "999px", fontSize: "11px", fontWeight: 700, ...obligationStatusStyle(milestone.status) }}>{formatObligationStatus(milestone.status)}</span>}</td>
                                        <td style={tableCellStyle}>
                                            {milestone.bill_url || paymentBills.length ? (
                                                <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
                                                    {milestone.bill_url && <button type="button" className="pa-file-icon" title={milestone.bill_name || "Open bill"} onClick={() => openDocument(milestone.bill_url!)}><FileText size={16} /></button>}
                                                    {paymentBills.map((item) => (
                                                        <button
                                                            key={item.id}
                                                            type="button"
                                                            className="pa-file-icon"
                                                            title={`₹${formatAmount(item.amount)} – ${formatDate(item.transaction_date)}`}
                                                            onClick={() => openDocument(item.receipt_url!)}
                                                        >
                                                            <FileText size={16} />
                                                        </button>
                                                    ))}
                                                </div>
                                            ) : "—"}
                                        </td>
                                        <td style={tableCellStyle}><div style={{ display: "flex", gap: "5px", flexWrap: "wrap", alignItems: "center" }}>
                                            {isEditing ? <><button type="button" disabled={saving} onClick={() => saveEditedMilestone(milestone)} style={{ ...buttonStyle, background: "#079b72", color: "#fff" }}><Check size={13} />Save</button><button type="button" disabled={saving} onClick={cancelMilestoneEdit} style={buttonStyle}><X size={13} />Cancel</button></> : <button type="button" disabled={saving || editingMilestoneId !== null} onClick={() => handleEditMilestone(milestone)} style={{ ...buttonStyle, background: "#eef2ff", color: "#5267c9" }}><Pencil size={13} />Edit</button>}

                                        </div></td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* Additional requirements linked to tasks and manually entered requirements */}
            <section className="pa-section">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "14px" }}>
                    <div>
                        <h3 style={{ margin: 0, color: "#253047", fontSize: "16px" }}>Additional Requirements</h3>
                        <p style={{ margin: "4px 0 0", color: "#8992a2", fontSize: "12px" }}>Task-linked additional requirements are fetched automatically. Each requirement has its own invoice and payment bill.</p>
                    </div>
                    <button type="button" onClick={() => { setShowRequirementForm((value) => !value); setShowTransactionForm(false); setShowMilestoneForm(false); setShowOverdueDateForm(false); cancelMilestoneEdit(); cancelRequirementEdit(); setRequirementError(""); }} style={{ ...buttonStyle, background: "#5267c9", color: "#fff" }}><Plus size={15} />Add Requirement</button>
                </div>
                {requirementError && <div className="pa-alert error" role="alert" style={{ margin: "0 0 12px" }}>{requirementError}<button type="button" onClick={() => setRequirementError("")} aria-label="Dismiss additional requirement error"><X size={15} /></button></div>}
                {showRequirementForm && <form onSubmit={submitAdditionalRequirement} style={{ padding: "16px", marginBottom: "16px", background: "#f8faff", border: "1px solid #e5eaf2", borderRadius: "9px" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px" }}>
                        <div><label style={labelStyle}>Title *</label><input style={inputStyle} value={requirementTitle} onChange={(event) => setRequirementTitle(event.target.value)} required /></div>
                        <div style={{ gridColumn: "1 / -1" }}><label style={labelStyle}>Description *</label><textarea style={{ ...inputStyle, minHeight: "64px", resize: "vertical" }} value={requirementDescription} onChange={(event) => setRequirementDescription(event.target.value)} required /></div>
                        <div><label style={labelStyle}>Amount (₹) *</label><input style={inputStyle} type="number" min="0.01" step="0.01" value={requirementAmount} onChange={(event) => setRequirementAmount(event.target.value)} required /></div>
                        <div><label style={labelStyle}>Due Date *</label><input type="date" value={requirementDueDate} onChange={(event) => setRequirementDueDate(event.target.value)} required style={{ ...inputStyle, minWidth: "150px", width: "100%" }} /></div>
                    </div>
                    <div style={{ display: "flex", gap: "8px", marginTop: "14px" }}><button type="submit" disabled={saving} style={{ ...buttonStyle, background: "#079b72", color: "#fff" }}>{saving ? "Saving..." : "Save Requirement"}</button><button type="button" disabled={saving} onClick={() => setShowRequirementForm(false)} style={buttonStyle}>Cancel</button></div>
                </form>}
                <div className="pa-table-wrap" style={{ width: "100%", maxWidth: "100%", minWidth: 0, overflowX: "hidden", boxSizing: "border-box" }}>
                    <table style={{ ...tableStyle, width: "100%", maxWidth: "100%", minWidth: 0, tableLayout: "fixed" }}>
                        <thead><tr>{["Title", "Description", "Amount", "Due Date", "Invoice", "Status", "Bill", "Actions"].map((heading) => <th key={heading} style={tableHeaderStyle}>{heading}</th>)}</tr></thead>
                        <tbody>
                            {additionalRequirements.length ? additionalRequirements.map((item) => {
                                const isEditing = editingRequirementId === item.id;
                                const paid = toNumber(item.amount_paid);
                                return <tr key={item.id}>
                                    <td style={tableCellStyle}>{isEditing ? <input style={inputStyle} value={requirementEditTitle} onChange={(event) => setRequirementEditTitle(event.target.value)} /> : <><strong>{item.title}</strong>{item.task_title && <small style={{ display: "block", color: "#68758a", marginTop: "4px" }}>Task: {item.task_title}{item.assigned_employee ? ` · ${item.assigned_employee}` : ""}</small>}</>}</td>
                                    <td style={tableCellStyle}>{isEditing ? <textarea style={{ ...inputStyle, minHeight: "56px", resize: "vertical" }} value={requirementEditDescription} onChange={(event) => setRequirementEditDescription(event.target.value)} /> : item.description || "—"}</td>
                                    <td style={tableCellStyle}>{isEditing ? <input style={inputStyle} type="number" min="0.01" step="0.01" value={requirementEditAmount} onChange={(event) => setRequirementEditAmount(event.target.value)} /> : <>
                                        <strong>₹{formatAmount(item.amount)}</strong>
                                        <small style={{ display: "block", marginTop: "4px", color: "#14804a" }}>Received ₹{formatAmount(paid)}</small>
                                        <small style={{ display: "block", color: "#a66a12" }}>Balance ₹{formatAmount(Math.max(0, toNumber(item.amount) - paid))}</small>
                                    </>}</td>
                                    <td style={tableCellStyle}>{isEditing ? <input type="date" value={requirementEditDueDate} onChange={(event) => setRequirementEditDueDate(event.target.value)} style={{ ...inputStyle, minWidth: "150px", width: "100%" }} /> : formatDate(item.due_date)}</td>
                                    <td style={tableCellStyle}>{item.invoices?.length || item.invoice_url ? <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>{item.invoice_url && <button type="button" className="pa-file-icon" title={item.invoice_name || "Open invoice"} onClick={() => openDocument(item.invoice_url!)}><FileText size={16} /></button>}{(item.invoices || []).filter((invoice) => invoice.invoice_url && invoice.invoice_url !== item.invoice_url).map((invoice) => <button key={invoice.id} type="button" className="pa-file-icon" title={invoice.invoice_name || "Open invoice"} onClick={() => openDocument(invoice.invoice_url)}><FileText size={16} /></button>)}</div> : "—"}</td>
                                    <td style={tableCellStyle}>
                                        <span style={{ display: "inline-block", padding: "4px 9px", borderRadius: "999px", fontSize: "11px", fontWeight: 700, ...obligationStatusStyle(item.status) }}>{formatObligationStatus(item.status)}</span>
                                        {isEditing && <div style={{ marginTop: "7px" }}>
                                            <label style={labelStyle}>New Payment Received (₹)</label>
                                            <input style={{ ...inputStyle, minWidth: "110px" }} type="number" min="0" max={Math.max(0, toNumber(requirementEditAmount) - paid)} step="0.01" placeholder="0.00" disabled={Math.max(0, toNumber(requirementEditAmount) - paid) <= 0} value={requirementNewPayment} onChange={(event) => setRequirementNewPayment(event.target.value)} />
                                            <small style={{ display: "block", marginTop: "4px", color: "#8992a2" }}>Received ₹{formatAmount(paid)} · Balance ₹{formatAmount(Math.max(0, toNumber(requirementEditAmount) - paid))}. Enter only the new payment.</small>
                                        </div>}
                                    </td>
                                    <td style={tableCellStyle}>
                                        {(() => {
                                            const paymentBills = transactions.filter((transaction) =>
                                                isPayment(transaction) &&
                                                Number(transaction.additional_requirement) === Number(item.id) &&
                                                Boolean(transaction.receipt_url)
                                            );
                                            const billUrls = new Set<string>();
                                            if (item.bill_url) billUrls.add(item.bill_url);
                                            paymentBills.forEach((transaction) => {
                                                if (transaction.receipt_url) billUrls.add(transaction.receipt_url);
                                            });
                                            return billUrls.size ? (
                                                <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
                                                    {item.bill_url && <button type="button" className="pa-file-icon" title={item.bill_name || "Open latest generated bill"} onClick={() => openDocument(item.bill_url!)}><FileText size={16} /></button>}
                                                    {paymentBills.filter((transaction) => transaction.receipt_url && transaction.receipt_url !== item.bill_url).map((transaction) => (
                                                        <button
                                                            key={transaction.id}
                                                            type="button"
                                                            className="pa-file-icon"
                                                            title={`Payment bill ₹${formatAmount(transaction.amount)} – ${formatDate(transaction.transaction_date)}`}
                                                            onClick={() => openDocument(transaction.receipt_url!)}
                                                        >
                                                            <FileText size={16} />
                                                        </button>
                                                    ))}
                                                </div>
                                            ) : "—";
                                        })()}
                                    </td>
                                    <td style={tableCellStyle}><div style={{ display: "flex", gap: "5px", flexWrap: "wrap", alignItems: "center" }}>
                                        {isEditing ? <><button type="button" disabled={saving} onClick={() => saveAdditionalRequirement(item)} style={{ ...buttonStyle, background: "#079b72", color: "#fff" }}><Check size={13} />Save</button><button type="button" disabled={saving} onClick={cancelRequirementEdit} style={buttonStyle}><X size={13} />Cancel</button></> : <button type="button" disabled={saving || editingRequirementId !== null} onClick={() => startEditingRequirement(item)} style={{ ...buttonStyle, background: "#eef2ff", color: "#5267c9" }}><Pencil size={13} />Edit</button>}

                                    </div></td>
                                </tr>;
                            }) : <tr><td style={tableCellStyle} colSpan={8}>No additional requirements have been recorded for this project.</td></tr>}
                        </tbody>
                    </table>
                </div>
            </section>

            {error && (
                <div className="pa-alert error" role="alert">
                    {error}
                    <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
                        <X size={15} />
                    </button>
                </div>
            )}

            {success && (
                <div className="pa-alert success" role="status">
                    {success}
                    <button type="button" onClick={() => setSuccess("")} aria-label="Dismiss success message">
                        <X size={15} />
                    </button>
                </div>
            )}


            {/* Unified Accounts history: milestone edits, additional requirements and transactions */}
            <section className="pa-section">
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
                    <Wallet size={17} color="#5267c9" />
                    <h3 style={{ margin: 0, color: "#253047", fontSize: "15px" }}>Transaction History</h3>
                    <span style={{ color: "#8992a2", fontSize: "11px" }}>({unifiedHistory.length})</span>
                </div>
                {unifiedHistory.length ? <>
                    <div className="pa-table-wrap" style={{ width: "100%", maxWidth: "100%", minWidth: 0, overflowX: "hidden", boxSizing: "border-box" }}>
                        <table style={{ ...tableStyle, width: "100%", maxWidth: "100%", minWidth: 0, tableLayout: "fixed" }}>
                            <thead><tr>{["Date", "Type", "Description", "Amount", "Due Date", "Invoice", "Status", "Bill", "Updated By", "Reference"].map((heading) => <th key={heading} style={tableHeaderStyle}>{heading}</th>)}</tr></thead>
                            <tbody>
                                {visibleHistory.map((item) => <tr key={item.id}>
                                    <td style={tableCellStyle}>{formatDate(item.date)}</td>
                                    <td style={{ ...tableCellStyle, fontWeight: 600 }}>{item.type}</td>
                                    <td style={tableCellStyle}>{item.description || "—"}</td>
                                    <td style={tableCellStyle}>₹{formatAmount(item.amount)}</td>
                                    <td style={tableCellStyle}>{formatDate(item.due_date || null)}</td>
                                    <td style={tableCellStyle}>{item.invoice_document ? <button type="button" className="pa-file-icon" title={item.invoice_document.name || "Open invoice"} onClick={() => openDocument(item.invoice_document!.url)}><FileText size={16} /></button> : "—"}</td>
                                    <td style={tableCellStyle}>{item.status ? <span style={{ display: "inline-block", padding: "4px 8px", borderRadius: "999px", fontSize: "11px", fontWeight: 700, ...obligationStatusStyle(item.status) }}>{formatObligationStatus(item.status)}</span> : "—"}</td>
                                    <td style={tableCellStyle}>{item.bill_document ? <button type="button" className="pa-file-icon" title={item.bill_document.name || "Open bill"} onClick={() => openDocument(item.bill_document!.url)}><FileText size={16} /></button> : "—"}</td>
                                    <td style={tableCellStyle}>{item.updated_by || "—"}</td>
                                    <td style={tableCellStyle}>{item.reference || "—"}</td>
                                </tr>)}
                            </tbody>
                        </table>
                    </div>
                    <div className="pa-pagination" style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap", gap: "12px", marginTop: "15px" }}>
                        <span style={{ color: "#748094", fontSize: "12px" }}>Showing {historyPage * HISTORY_PAGE_SIZE + 1}–{Math.min((historyPage + 1) * HISTORY_PAGE_SIZE, unifiedHistory.length)} of {unifiedHistory.length} transactions</span>
                        <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
                            <button type="button" className="pa-secondary" disabled={historyPage === 0} onClick={() => setHistoryPage((page) => Math.max(0, page - 1))}>Previous</button>
                            <span style={{ color: "#64748b", fontSize: "12px", whiteSpace: "nowrap" }}>Page {historyPage + 1} of {historyPageCount}</span>
                            <button type="button" className="pa-secondary" disabled={historyPage + 1 >= historyPageCount} onClick={() => setHistoryPage((page) => Math.min(historyPageCount - 1, page + 1))}>Next</button>
                        </div>
                    </div>
                </> : <p style={{ color: "#8992a2", fontSize: "13px", margin: 0 }}>No milestone changes, additional requirements or transactions have been recorded yet.</p>}
            </section>
        </main>
    );
}

export default ProjectDetails;