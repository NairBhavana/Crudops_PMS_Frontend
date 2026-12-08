import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    ArrowLeft,
    Printer,
    Users,
    CalendarDays,
    ChartNoAxesColumn,
    ClipboardList,
    ListTodo,
    FileText,
    RefreshCw,
    Wallet,
    FolderOpen,
    KeyRound,
    Receipt,
    Download,
    ExternalLink,
} from "lucide-react";

import { authFetch } from "../api";
import { CLIENT_API } from "./clientApi";
// import "../admin/ProjectDetails.css";
import "./ClientProjectDetailsLight.css";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

interface TeamMember {
    id: number;
    name: string;
}

interface ClientProject {
    id: number;
    project_name: string;
    description: string;
    client_company_name?: string | null;
    client_address?: string | null;
    client_email?: string | null;
    client_phone_number?: string | null;
    contact_person_name?: string | null;
    contact_phone_number?: string | null;
    start_date: string | null;
    end_date: string | null;
    overdue_date?: string | null;
    status: string;
    team_members: number[];
    team_members_detail?: TeamMember[];
}

interface ClientMilestone {
    id: number;
    phase_number: number | null;
    title: string;
    description?: string;
    amount: number | string;
    amount_paid?: number | string | null;
    due_date: string | null;
    status: string;
    invoice_url?: string | null;
    invoice_name?: string | null;
    bill_url?: string | null;
    bill_name?: string | null;
    invoices?: AccountInvoice[];
}

interface ClientTask {
    id: number;
    project: number | null;
    title: string;
    parent_task: number | null;
    assigned_to_name: string;
    priority: string;
    due_date: string | null;
    status: string;
    is_additional_requirement?: boolean;
    time_limit_minutes?: number | string | null;
    total_work_seconds?: number | string | null;
    completed_at?: string | null;
}

interface ClientDetailsResponse {
    project: ClientProject;
    milestones: ClientMilestone[];
    tasks: ClientTask[];
}

interface CredentialField {
    id?: number | string;
    name?: string;
    type?: string;
    value?: string;
    document?: string | null;
    document_url?: string | null;
}

interface CredentialRecord {
    id: number;
    project: number;
    fields: CredentialField[] | Record<string, unknown>;
    document?: string | null;
}

interface Agreement {
    id: number;
    title: string;
    document_name?: string | null;
    document_url?: string | null;
    file_size?: number;
    file_type?: string;
    uploaded_at?: string;
}

interface AccountPayment {
    id: number;
    payment_date?: string;
    amount: number | string;
    description?: string;
    bill_url?: string | null;
    bill_name?: string | null;
    recorded_by_name?: string;
}

interface AccountInvoice {
    id: number;
    description?: string;
    invoice_date?: string;
    due_date?: string | null;
    invoice_url?: string | null;
    invoice_name?: string | null;
    amount_to_pay?: number | string;
    amount_paid?: number | string;
    due_amount?: number | string;
    status?: string;
    bill_url?: string | null;
    bill_name?: string | null;
    payments?: AccountPayment[];
}

interface AccountEntry {
    id: number;
    entry_type: string;
    title: string;
    description?: string;
    vendor_name?: string;
    entry_date?: string;
    due_date?: string | null;
    amount_to_pay: number | string;
    amount_paid: number | string;
    balance_due: number | string;
    status: string;
    invoice_url?: string | null;
    invoice_name?: string | null;
    invoices?: AccountInvoice[];
    payments?: AccountPayment[];
}

interface AccountTransaction {
    id: number;
    transaction_type: string;
    amount: number | string;
    transaction_date?: string;
    description?: string;
    reference_number?: string;
    receipt_url?: string | null;
    receipt_name?: string | null;
}

interface ClientUnifiedHistoryItem {
    id: string;
    date: string;
    type: string;
    description: string;
    amount: number | string;
    paid: number | string;
    balance: number | string;
    due_date?: string | null;
    status?: string | null;
    invoice_document?: { name: string; url: string } | null;
    bill_document?: { name: string; url: string } | null;
    related_milestone?: string;
    updated_by?: string;
    reference?: string;
}

interface AdditionalRequirement {
    id: number;
    title: string;
    description?: string;
    amount: number | string;
    amount_paid?: number | string;
    outstanding_amount?: number | string;
    due_date?: string | null;
    status?: string;
    task_title?: string | null;
    quotation_url?: string | null;
    quotation_name?: string | null;
    supporting_document_url?: string | null;
    supporting_document_name?: string | null;
    invoice_url?: string | null;
    invoice_name?: string | null;
    bill_url?: string | null;
    bill_name?: string | null;
    invoices?: AccountInvoice[];
}

interface ClientAccountData {
    project: {
        id: number;
        project_name: string;
        client_company_name?: string;
        total_budget?: number | string;
        description?: string;
        start_date?: string | null;
        end_date?: string | null;
        status?: string;
    };
    milestones: ClientMilestone[];
    transactions: AccountTransaction[];
    entries: AccountEntry[];
    additional_requirements: AdditionalRequirement[];
    invoices?: AccountInvoice[];
}

type TabKey = "details" | "credentials" | "vault" | "accounts" | "walkthrough";

type PaymentState = "PAID" | "PARTIAL" | "UNPAID";

interface PaymentInfo {
    total: number;
    paid: number;
    outstanding: number;
    state: PaymentState;
    overdue: boolean;
}

/* Admin Project Details styling, used by the client project tabs. */
const VIEW_STYLES = `

.cv-page{--pd-green:#10b5a0;--pd-amber:#fbb01f;--pd-indigo:#a24fd6;--pd-surface-hover:#e4e4f0;
  width:100%;min-height:100vh;padding:24px 28px;display:grid;grid-template-columns:minmax(0,2.4fr) minmax(300px,1fr);
  grid-template-rows:repeat(5,auto) 1fr;gap:14px;align-content:start;align-items:start;background:#f5f5fe;color:#14142b}
.cv-page *{box-sizing:border-box}
.cv-page button,.cv-page select{font:inherit;cursor:pointer}
.cv-page h1,.cv-page h2,.cv-page p{margin:0}
.cv-main-grid,.cv-overview,.cv-overview-head,.cv-overview-meta{display:contents}
.cv-card,.cv-kpi-strip,.cv-overview-intro,.cv-meta-block,.cv-client-panel{min-width:0;background:#fff;border:1px solid #e6e6f6;border-radius:14px;box-shadow:0 2px 10px #2d28700a}

.cv-topbar{grid-column:1/-1;grid-row:1;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px}
.cv-topbar-left,.cv-header-actions{display:flex;align-items:center;flex-wrap:wrap;gap:12px}
.cv-topbar h1{font-size:30px;font-weight:750}
.cv-back-button,.cv-action-button{height:44px;display:inline-flex;align-items:center;justify-content:center;gap:9px;padding:0 17px;border:1px solid #e3e3f5;border-radius:11px;background:#fff;color:#14142b;font-weight:600!important;font-size:13.5px!important;box-shadow:0 2px 6px #2d287010}
.cv-action-button:hover,.cv-back-button:hover{background:#f3efff;border-color:#c4adf8}
.cv-status-pill{display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border-radius:99px;background:#dcf8e5;color:#087a36;font-size:13px;font-weight:600}
.cv-status-pill i{width:10px;height:10px;border-radius:50%;background:currentColor}

.cv-overview-intro{grid-column:1;grid-row:2;align-self:stretch;padding:20px 28px}
.cv-eyebrow{display:none}
.cv-overview-intro h2{font-size:18px}
.cv-overview-intro p{margin-top:6px;color:#51537a;font-size:14px}
.cv-meta-block{padding:18px 22px}
.cv-overview-meta>.cv-meta-block:first-child{grid-column:2;grid-row:2;align-self:stretch}
.cv-overview-meta>.cv-meta-block:last-child{grid-column:1;grid-row:5}
.cv-meta-heading{display:flex;align-items:center;gap:10px;font-weight:700;font-size:16px}
.cv-meta-heading svg{color:#6d28e8;width:20px;height:20px}
.cv-meta-count{margin-left:auto;font-size:12px;color:#51537a}
.cv-member-name-list{display:flex;flex-wrap:wrap;gap:7px;margin-top:11px}
.cv-member-name-list span{padding:4px 10px;border-radius:99px;background:#f0ebff;font-size:12px}

.cv-kpi-strip{grid-column:1/-1;grid-row:3;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding-bottom:16px}
.cv-kpi-strip::before{content:"Project Budget";grid-column:1/-1;padding:15px 24px;margin-bottom:12px;background:#fbfaff;border-radius:14px 14px 0 0;font-size:18px;font-weight:700}
.cv-kpi{padding:0 26px;border:0;border-radius:0;box-shadow:none}
.cv-kpi+.cv-kpi{border-left:1px solid #e4e4f2}
.cv-kpi-label{display:block;color:#51537a;font-size:14px;margin-bottom:6px}
.cv-kpi-value{display:block;font-size:24px;overflow-wrap:anywhere}
.cv-kpi-sub,.cv-kpi-bar{display:none}

.cv-client-panel{grid-column:1/-1;grid-row:4}
.cv-client-summary{display:flex;justify-content:space-between;align-items:center;padding:16px 24px;list-style:none;cursor:pointer}
.cv-client-summary::-webkit-details-marker{display:none}
.cv-client-summary>span:first-child{display:flex;flex-direction:column;gap:3px}
.cv-client-summary strong{font-size:17px}
.cv-client-summary small{color:#5d5f86;font-size:12.5px}
.cv-client-summary-action{padding:10px 17px;border:1px solid #e3e3f5;border-radius:11px;font-size:13px;font-weight:600}
.cv-client-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px;margin:0;padding:16px 24px;border-top:1px solid #eeeef8}
.cv-field dt{color:#6b6d90;font-size:12px}
.cv-field dd{margin:4px 0 0;font-size:14px;font-weight:600;overflow-wrap:anywhere}
.cv-key-row{display:flex;gap:8px}
.cv-key-toggle{border:0;background:none;color:#5b16d9}

.cv-timeline{display:grid;grid-template-columns:repeat(3,1fr);margin-top:18px}
.cv-timeline-point{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}
.cv-timeline-point:not(:last-child)::after{content:"";position:absolute;top:12px;left:calc(50% + 14px);width:calc(100% - 28px);height:2px;background:#d5d7ea}
.cv-timeline-point>i{width:26px;height:26px;border-radius:50%;background:#10b5a0}
.cv-timeline-point>i.finish-marker{background:#fbb01f}
.cv-timeline-point>i.overdue-marker{background:#fff;border:2px solid #c6c8e2}
.cv-timeline-point span,.cv-timeline-point strong{display:block;font-size:13.5px}

.cv-side{grid-column:2;grid-row:5/span 2;display:flex;flex-direction:column;gap:14px}
.cv-progress-card{padding:18px 20px}
.cv-section-title{display:flex;align-items:center;gap:13px}
.cv-section-title h2{font-size:18px}
.cv-section-title p{margin-top:3px;color:#5d5f86;font-size:12px}
.cv-heading-icon{flex:0 0 32px;height:32px;display:grid;place-items:center;border-radius:50%;background:#6d28e8;color:#fff}
.cv-chart-panel{display:flex;align-items:center;gap:20px;padding-top:15px}
.cv-task-donut{flex:0 0 124px;height:124px;display:grid;place-items:center;border-radius:50%}
.cv-donut-inner{width:88px;height:88px;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:50%;background:#fff;text-align:center}
.cv-donut-inner strong{font-size:21px}
.cv-donut-inner span{font-size:10px}
.cv-chart-legend{flex:1;display:flex;flex-direction:column;gap:12px}
.cv-chart-legend>div{display:flex;align-items:center;gap:9px;font-size:12.5px}
.cv-chart-legend strong{margin-left:auto}
.cv-chart-legend i{flex:none;width:12px;height:12px;border-radius:50%;background:#10b5a0}
.cv-chart-legend i.ongoing{background:#fbb01f}
.cv-chart-legend i.todo{background:#9299a8}
.cv-chart-legend i.other{background:#a24fd6}

.cv-project-tasks-section{grid-column:1;grid-row:6;padding:16px 0 6px}
.cv-project-tasks-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:0 22px 14px}
.cv-add-task-button{display:inline-flex;align-items:center;gap:7px;padding:10px 18px;border:0;border-radius:99px;background:#f0ebff;color:#5b16d9;font-weight:650!important}
.cv-task-summary{display:none}
.cv-task-update-error{padding:0 22px 10px;color:#c8102e}
.cv-task-table-wrapper{overflow-x:auto}
.cv-task-table{width:100%;border-collapse:collapse;font-size:13px}
.cv-task-table th{padding:10px 12px;background:#f5f4fd;color:#51537a;font-size:11px;text-transform:uppercase;text-align:left}
.cv-task-table td{padding:10px 12px;border-top:1px solid #eeeef8}
.cv-priority,.cv-task-status,.cv-extra-tag{display:inline-block;padding:4px 10px;border-radius:99px;background:#eceef8;color:#45476b;font-size:11.5px;white-space:nowrap}
.cv-priority.high,.cv-priority.urgent{background:#ffe3e6;color:#c8102e}
.cv-priority.medium,.cv-task-status.in_progress,.cv-task-status.ongoing{background:#fff0cc;color:#b86e00}
.cv-priority.low{background:#ece4ff;color:#5b16d9}
.cv-task-status.pending{background:#e0e8ff;color:#2c46b8}
.cv-task-status.completed,.cv-task-status.done{background:#dcf8e5;color:#087a36}
.cv-task-edit-button,.cv-task-edit-actions button{display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border:1px solid #e3e3f5;border-radius:10px;background:#fff}
.cv-task-edit-actions{display:flex;gap:6px}
.cv-no-tasks{padding:30px;text-align:center;color:#51537a}

.cv-page{grid-column:1/-1;padding:0;min-height:0}
@media (max-width:1100px){.cv-page{display:flex;flex-direction:column;align-items:stretch}}
@media (max-width:700px){.cv-page .cv-kpi-strip{grid-template-columns:1fr 1fr;row-gap:14px}.cv-page .cv-kpi{border:0;padding:0 16px}}
`;

const POLL_MS = 30000;
const ACCOUNT_PAGE_SIZE = 5;

const TABS: { key: TabKey; label: string; icon: ReactNode }[] = [
    { key: "details", label: "Project Details", icon: <ClipboardList size={17} /> },
    { key: "credentials", label: "Credentials", icon: <KeyRound size={17} /> },
    { key: "vault", label: "Vault", icon: <FolderOpen size={17} /> },
    { key: "accounts", label: "Accounts", icon: <Receipt size={17} /> },
    { key: "walkthrough", label: "Walkthrough", icon: <ListTodo size={17} /> },
];

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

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

function formatTaskAllocatedTime(
    minutes: number | string | null | undefined
): string {
    const totalMinutes = Math.max(0, Math.floor(toNumber(minutes)));
    if (totalMinutes <= 0) return "--";

    const hours = Math.floor(totalMinutes / 60);
    const remainingMinutes = totalMinutes % 60;

    return [
        hours > 0 ? `${hours}h` : null,
        remainingMinutes > 0 ? `${remainingMinutes}m` : null,
    ]
        .filter(Boolean)
        .join(" ");
}

function formatTaskDuration(
    seconds: number | string | null | undefined
): string {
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

function getStatus(value: string | null | undefined): string {
    return (value || "").toUpperCase().replace(/ /g, "_");
}

function humanize(value: string | null | undefined): string {
    return (value || "--")
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function isPastDue(date: string | null | undefined): boolean {
    if (!date) return false;

    const due = new Date(`${date.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(due.getTime())) return false;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return due.getTime() < today.getTime();
}

function buildPaymentInfo(milestone: ClientMilestone): PaymentInfo {
    const total = toNumber(milestone.amount);
    const paid = Math.max(0, toNumber(milestone.amount_paid));
    const outstanding = Math.max(0, total - paid);

    let state: PaymentState = "UNPAID";
    if (total > 0 && outstanding <= 0.005) state = "PAID";
    else if (paid > 0) state = "PARTIAL";

    return {
        total,
        paid,
        outstanding,
        state,
        overdue: state !== "PAID" && isPastDue(milestone.due_date),
    };
}

function obligationBadgeStyle(value: string | null | undefined): CSSProperties {
    const status = getStatus(value);

    let background = "#f0f2f6";
    let color = "#455166";

    if (status === "PAID" || status === "COMPLETED") {
        background = "#ecfdf3";
        color = "#027a48";
    } else if (status === "PARTIALLY_PAID" || status === "IN_PROGRESS") {
        background = "#fff7e6";
        color = "#b7791f";
    } else if (status === "OVERDUE" || status === "REJECTED") {
        background = "#fff1f0";
        color = "#b42318";
    }

    return {
        display: "inline-block",
        padding: "4px 9px",
        borderRadius: "999px",
        background,
        color,
        fontSize: "11px",
        fontWeight: 700,
        whiteSpace: "nowrap",
    };
}

function paymentBadgeStyle(
    info: PaymentInfo
): { label: string; style: CSSProperties } {
    const base: CSSProperties = {
        display: "inline-block",
        padding: "4px 9px",
        borderRadius: "999px",
        fontSize: "11px",
        fontWeight: 700,
        whiteSpace: "nowrap",
    };

    if (info.state === "PAID") {
        return {
            label: "Paid",
            style: { ...base, background: "#ecfdf3", color: "#027a48" },
        };
    }

    if (info.state === "PARTIAL") {
        return {
            label: info.overdue ? "Partly Paid · Overdue" : "Partly Paid",
            style: {
                ...base,
                background: info.overdue ? "#fff1f0" : "#fff7e6",
                color: info.overdue ? "#b42318" : "#b7791f",
            },
        };
    }

    return {
        label: info.overdue ? "Payment Due" : "Not Paid",
        style: {
            ...base,
            background: info.overdue ? "#fff1f0" : "#f0f2f6",
            color: info.overdue ? "#b42318" : "#455166",
        },
    };
}

function normalizeArray<T>(data: unknown): T[] {
    if (Array.isArray(data)) return data as T[];

    if (data && typeof data === "object") {
        const result = data as { results?: unknown; data?: unknown };

        if (Array.isArray(result.results)) return result.results as T[];
        if (Array.isArray(result.data)) return result.data as T[];
    }

    return [];
}

function getFileUrl(path?: string | null): string | null {
    if (!path) return null;

    if (/^https?:\/\//i.test(path)) return path;

    try {
        const apiOrigin = new URL(CLIENT_API.projects).origin;

        if (path.startsWith("/")) {
            return `${apiOrigin}${path}`;
        }

        // Django FileField paths are normally stored relative to MEDIA_ROOT.
        return `${apiOrigin}/media/${path.replace(/^\/+/, "")}`;
    } catch {
        return null;
    }
}

function openDocument(url?: string | null) {
    if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
    }
}

function formatFileSize(bytes?: number): string {
    if (!bytes || bytes <= 0) return "File size unavailable";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const infoLabelStyle: CSSProperties = {
    display: "block",
    color: "#6b6d90",
    fontSize: "11px",
    fontWeight: 800,
    marginBottom: "3px",
};

const infoValueStyle: CSSProperties = {
    display: "block",
    color: "#465064",
    fontSize: "13px",
    lineHeight: 1.4,
    overflowWrap: "anywhere",
};

function SectionCard({
    title,
    subtitle,
    children,
}: {
    title: string;
    subtitle?: string;
    children: ReactNode;
}) {
    return (
        <section
            style={{
                background: "#fff",
                gridColumn: "1 / -1",
                border: "1px solid #e6e6f6",
                borderRadius: "14px",
                padding: "20px",
                marginBottom: "18px",
                boxShadow: "0 2px 8px rgba(20,35,60,.035)",
                minWidth: 0,
            }}
        >
            <div style={{ marginBottom: "17px" }}>
                <h2 style={{ margin: 0, fontSize: "18px", color: "#263247" }}>
                    {title}
                </h2>
                {subtitle && (
                    <p style={{ margin: "5px 0 0", color: "#788397", fontSize: "13px" }}>
                        {subtitle}
                    </p>
                )}
            </div>
            {children}
        </section>
    );
}

function EmptyMessage({ children }: { children: ReactNode }) {
    return (
        <div
            style={{
                padding: "32px 18px",
                textAlign: "center",
                color: "#788397",
                background: "#fafafa",
                border: "1px dashed #dedede",
                borderRadius: "10px",
                fontSize: "13px",
            }}
        >
            {children}
        </div>
    );
}

function DocumentButton({
    url,
    name,
}: {
    url?: string | null;
    name?: string | null;
}) {
    if (!url) return <span style={{ color: "#98a0ad" }}>Not available</span>;

    return (
        <button
            type="button"
            onClick={() => openDocument(url)}
            title={name || "Open document"}
            style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "7px",
                border: "1px solid #d9ccfa",
                background: "#f5f4fd",
                color: "#5b16d9",
                borderRadius: "7px",
                padding: "7px 10px",
                cursor: "pointer",
                fontSize: "12px",
                fontWeight: 700,
                maxWidth: "100%",
            }}
        >
            <Download size={14} />
            <span
                style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: "180px",
                }}
            >
                {name || "View document"}
            </span>
            <ExternalLink size={12} />
        </button>
    );
}

/* -------------------------------------------------------------------------- */
/* Pagination Controls                                                       */
/* -------------------------------------------------------------------------- */

function PaginationControls({
    page,
    totalItems,
    onPageChange,
}: {
    page: number;
    totalItems: number;
    onPageChange: (page: number) => void;
}) {
    const totalPages = Math.max(1, Math.ceil(totalItems / ACCOUNT_PAGE_SIZE));

    if (totalPages <= 1) return null;

    const buttonStyle: CSSProperties = {
        border: "1px solid #d9ccfa",
        background: "#f5f4fd",
        color: "#5b16d9",
        borderRadius: "7px",
        padding: "7px 12px",
        fontSize: "12px",
        fontWeight: 700,
        cursor: "pointer",
    };

    const disabledButtonStyle: CSSProperties = {
        ...buttonStyle,
        opacity: 0.45,
        cursor: "not-allowed",
    };

    return (
        <div
            style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                flexWrap: "wrap",
                gap: "10px",
                marginTop: "14px",
            }}
        >
            <span style={{ color: "#788397", fontSize: "12px" }}>
                Page {page} of {totalPages} · {totalItems} records
            </span>
            <button
                type="button"
                onClick={() => onPageChange(Math.max(1, page - 1))}
                disabled={page <= 1}
                style={page <= 1 ? disabledButtonStyle : buttonStyle}
                aria-label="Go to previous page"
            >
                Previous
            </button>
            <button
                type="button"
                onClick={() => onPageChange(Math.min(totalPages, page + 1))}
                disabled={page >= totalPages}
                style={page >= totalPages ? disabledButtonStyle : buttonStyle}
                aria-label="Go to next page"
            >
                Next
            </button>
        </div>
    );
}

/* -------------------------------------------------------------------------- */
/* Main Component                                                             */
/* -------------------------------------------------------------------------- */

function ClientProjectDetails() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const [activeTab, setActiveTab] = useState<TabKey>("details");
    const [entriesPage, setEntriesPage] = useState(1);
    const [requirementsPage, setRequirementsPage] = useState(1);
    const [accountMilestonesPage, setAccountMilestonesPage] = useState(1);
    const [historyPage, setHistoryPage] = useState(1);

    const [project, setProject] = useState<ClientProject | null>(null);
    const [milestones, setMilestones] = useState<ClientMilestone[]>([]);
    const [tasks, setTasks] = useState<ClientTask[]>([]);

    const [agreements, setAgreements] = useState<Agreement[]>([]);
    const [credentials, setCredentials] = useState<CredentialRecord[]>([]);
    const [accountData, setAccountData] = useState<ClientAccountData | null>(null);
    const [unifiedHistory, setUnifiedHistory] = useState<ClientUnifiedHistoryItem[]>([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

    const loadDetails = useCallback(
        async (silent = false) => {
            if (!id) {
                setError("Project ID is missing.");
                setLoading(false);
                return;
            }

            if (!silent) {
                setLoading(true);
                setError("");
            }

            const readEndpoint = async (url: string) => {
                const response = await authFetch(url, {
                    method: "GET",
                    cache: "no-store",
                });

                if (!response.ok) {
                    const body = await response.json().catch(() => null);
                    throw new Error(
                        body?.detail || `Unable to load data (${response.status}).`
                    );
                }

                return response.json();
            };

            // Project details are required. Other sections load independently.
            try {
                const detailsData: ClientDetailsResponse = await readEndpoint(
                    CLIENT_API.projectDetails(id)
                );

                setProject(detailsData.project);
                setMilestones(
                    Array.isArray(detailsData.milestones)
                        ? detailsData.milestones
                        : []
                );
                setTasks(Array.isArray(detailsData.tasks) ? detailsData.tasks : []);
                setError("");
            } catch (err) {
                if (!silent) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Unable to load project details."
                    );
                }
                setLoading(false);
                return;
            }

            const newSectionErrors: Record<string, string> = {};

            const accountsRoot = CLIENT_API.accounts.replace(/client-accounts\/?$/, "");
            const unifiedHistoryUrl = `${accountsRoot}${id}/accounts/unified-history/`;

            const [agreementResult, credentialResult, accountResult, historyResult] =
                await Promise.allSettled([
                    readEndpoint(CLIENT_API.agreements(id)),
                    readEndpoint(CLIENT_API.credentials(id)),
                    readEndpoint(CLIENT_API.accounts),
                    readEndpoint(unifiedHistoryUrl),
                ]);

            if (agreementResult.status === "fulfilled") {
                setAgreements(normalizeArray<Agreement>(agreementResult.value));
            } else {
                newSectionErrors.vault =
                    agreementResult.reason instanceof Error
                        ? agreementResult.reason.message
                        : "Unable to load Vault documents.";
            }

            if (credentialResult.status === "fulfilled") {
                setCredentials(
                    normalizeArray<CredentialRecord>(credentialResult.value)
                );
            } else {
                newSectionErrors.credentials =
                    credentialResult.reason instanceof Error
                        ? credentialResult.reason.message
                        : "Unable to load credentials.";
            }

            if (accountResult.status === "fulfilled") {
                const allAccounts = normalizeArray<ClientAccountData>(
                    accountResult.value
                );

                const selectedAccount = allAccounts.find(
                    (item) => Number(item.project?.id) === Number(id)
                );

                setAccountData(selectedAccount || null);
            } else {
                newSectionErrors.accounts =
                    accountResult.reason instanceof Error
                        ? accountResult.reason.message
                        : "Unable to load account information.";
            }

            if (historyResult.status === "fulfilled") {
                setUnifiedHistory(
                    normalizeArray<ClientUnifiedHistoryItem>(historyResult.value)
                );
            } else {
                newSectionErrors.history =
                    historyResult.reason instanceof Error
                        ? historyResult.reason.message
                        : "Unable to load transaction history.";
            }

            setSectionErrors(newSectionErrors);
            setLastUpdated(new Date());

            if (!silent) setLoading(false);
        },
        [id]
    );

    useEffect(() => {
        loadDetails();

        const timer = window.setInterval(() => loadDetails(true), POLL_MS);

        const onFocus = () => {
            if (document.visibilityState === "visible") {
                loadDetails(true);
            }
        };

        document.addEventListener("visibilitychange", onFocus);
        window.addEventListener("focus", onFocus);

        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onFocus);
            window.removeEventListener("focus", onFocus);
        };
    }, [loadDetails]);

    const orderedMilestones = useMemo(
        () =>
            [...milestones].sort((a, b) => {
                const phaseA =
                    a.phase_number == null
                        ? Number.MAX_SAFE_INTEGER
                        : Number(a.phase_number);
                const phaseB =
                    b.phase_number == null
                        ? Number.MAX_SAFE_INTEGER
                        : Number(b.phase_number);

                return phaseA - phaseB || a.id - b.id;
            }),
        [milestones]
    );

    const financialSummary = useMemo(() => {
        const fixed = orderedMilestones.filter((item) =>
            [1, 2, 3].includes(Number(item.phase_number))
        );

        let total = 0;
        let received = 0;
        let overdue = 0;

        fixed.forEach((milestone) => {
            const info = buildPaymentInfo(milestone);
            total += info.total;
            received += Math.min(info.paid, info.total);
            if (info.overdue) overdue += info.outstanding;
        });

        return {
            total,
            received,
            overdue,
            remaining: Math.max(0, total - received),
        };
    }, [orderedMilestones]);

    const hoursSummary = useMemo(() => {
        const assignedMinutes = tasks.reduce(
            (sum, task) =>
                sum + Math.max(0, toNumber(task.time_limit_minutes)),
            0
        );

        const completedMinutes = tasks.reduce((sum, task) => {
            if (getStatus(task.status) !== "COMPLETED") return sum;
            return sum + Math.max(0, toNumber(task.time_limit_minutes));
        }, 0);

        const assigned = assignedMinutes / 60;
        const completed = completedMinutes / 60;
        const remaining = Math.max(0, assigned - completed);

        return {
            assigned,
            completed,
            remaining,
            completedDegrees:
                assigned > 0 ? Math.min(360, (completed / assigned) * 360) : 0,
        };
    }, [tasks]);

    const hoursChartBackground = useMemo(() => {
        if (hoursSummary.assigned <= 0) {
            return "conic-gradient(#e9e9e9 0deg 360deg)";
        }

        const completedEnd = hoursSummary.completedDegrees;

        return `conic-gradient(
            #13b981 0deg ${completedEnd}deg,
            #ffca05 ${completedEnd}deg 360deg
        )`;
    }, [hoursSummary]);

    const taskCounts = useMemo(() => {
        const completed = tasks.filter((task) =>
            ["COMPLETED", "DONE"].includes(getStatus(task.status))
        ).length;

        const ongoing = tasks.filter((task) =>
            ["IN_PROGRESS", "ONGOING", "REVIEWING"].includes(
                getStatus(task.status)
            )
        ).length;

        const todo = tasks.filter((task) =>
            ["TODO", "TO_DO", "PENDING", "NOT_STARTED", "REOPENED"].includes(
                getStatus(task.status)
            )
        ).length;

        return {
            total: tasks.length,
            completed,
            ongoing,
            todo,
            other: Math.max(0, tasks.length - completed - ongoing - todo),
        };
    }, [tasks]);

    const taskChartBackground = useMemo(() => {
        if (!taskCounts.total) {
            return "conic-gradient(#e9e9e9 0deg 360deg)";
        }

        const completedEnd = (taskCounts.completed / taskCounts.total) * 360;
        const ongoingEnd =
            completedEnd + (taskCounts.ongoing / taskCounts.total) * 360;
        const todoEnd = ongoingEnd + (taskCounts.todo / taskCounts.total) * 360;

        return `conic-gradient(
            #13b981 0deg ${completedEnd}deg,
            #ffca05 ${completedEnd}deg ${ongoingEnd}deg,
            #bfc1c7 ${ongoingEnd}deg ${todoEnd}deg,
            #a24fd6 ${todoEnd}deg 360deg
        )`;
    }, [taskCounts]);

    useEffect(() => {
        const lastPage = Math.max(
            1,
            Math.ceil(unifiedHistory.length / ACCOUNT_PAGE_SIZE)
        );
        if (historyPage > lastPage) setHistoryPage(lastPage);
    }, [unifiedHistory.length, historyPage]);

    const formatHours = (value: number) => value.toFixed(2);

    const handlePrint = () => {
        document.body.classList.add("printing-project-details");
        window.print();

        window.setTimeout(
            () => document.body.classList.remove("printing-project-details"),
            500
        );
    };

    const renderCredentialFields = (fields: CredentialRecord["fields"]) => {
        const fieldList: CredentialField[] = Array.isArray(fields)
            ? fields
            : Object.entries(fields || {}).map(([name, value]) => ({
                  name,
                  value: String(value ?? ""),
                  type: "text",
              }));

        if (!fieldList.length) {
            return <EmptyMessage>No credential fields have been added.</EmptyMessage>;
        }

        return (
            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: "14px",
                }}
            >
                {fieldList.map((field, index) => {
                    const fileUrl = getFileUrl(
                        field.document_url || field.document || null
                    );

                    return (
                        <div
                            key={field.id ?? `${field.name}-${index}`}
                            style={{
                                border: "1px solid #ececec",
                                background: "#fff",
                                borderRadius: "10px",
                                padding: "14px",
                                minWidth: 0,
                            }}
                        >
                            <span style={infoLabelStyle}>
                                {field.name || `Field ${index + 1}`}
                            </span>

                            {field.type === "file" || field.document ? (
                                <DocumentButton
                                    url={fileUrl}
                                    name={field.name || "Credential document"}
                                />
                            ) : (
                                <span
                                    style={{
                                        ...infoValueStyle,
                                        color: "#263247",
                                        fontWeight: 600,
                                        whiteSpace: "pre-wrap",
                                    }}
                                >
                                    {field.value || "Not provided"}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>
        );
    };

    const renderInvoiceDocuments = (invoices?: AccountInvoice[]) => {
        if (!invoices?.length) return null;

        return (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "10px" }}>
                {invoices.map((invoice) => (
                    <DocumentButton
                        key={invoice.id}
                        url={invoice.invoice_url}
                        name={invoice.invoice_name || "Invoice"}
                    />
                ))}
            </div>
        );
    };

    const renderPayments = (payments?: AccountPayment[]) => {
        if (!payments?.length) {
            return (
                <span style={{ color: "#98a0ad", fontSize: "12px" }}>
                    No payments recorded
                </span>
            );
        }

        return (
            <div style={{ display: "grid", gap: "8px", marginTop: "10px" }}>
                {payments.map((payment) => (
                    <div
                        key={payment.id}
                        style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "12px",
                            flexWrap: "wrap",
                            padding: "10px",
                            background: "#fafafa",
                            borderRadius: "8px",
                            fontSize: "12px",
                        }}
                    >
                        <div>
                            <strong style={{ color: "#263247" }}>
                                ₹{formatAmount(payment.amount)}
                            </strong>
                            <span style={{ color: "#788397", marginLeft: "9px" }}>
                                {formatDate(payment.payment_date)}
                            </span>
                            {payment.description && (
                                <p style={{ margin: "4px 0 0", color: "#788397" }}>
                                    {payment.description}
                                </p>
                            )}
                        </div>

                        {payment.bill_url && (
                            <DocumentButton
                                url={payment.bill_url}
                                name={payment.bill_name || "Payment bill"}
                            />
                        )}
                    </div>
                ))}
            </div>
        );
    };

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
                <button onClick={() => navigate("/client/projects")}>
                    <ArrowLeft size={16} />
                    Back to Projects
                </button>
            </div>
        );
    }

    const members = project.team_members_detail || [];
    const memberCount =
        members.length || (project.team_members || []).length;
    const status = getStatus(project.status || "");

    return (
        <main className="project-details-page">
            <style>{VIEW_STYLES}</style>
            {/* Header */}
            <header className="pd-topbar">
                <div className="pd-topbar-left">
                    <button
                        className="pd-back-button"
                        onClick={() => navigate("/client/projects")}
                        aria-label="Back to projects"
                    >
                        <ArrowLeft size={21} />
                    </button>

                    <h1>{project.project_name}</h1>

                    <span className={`pd-status-pill ${status.toLowerCase()}`}>
                        <i />
                        {project.status || "Active"}
                    </span>
                </div>

            </header>

            {/* Read-only navigation */}
            <nav
                aria-label="Project sections"
                style={{
                    display: "flex",
                    gridColumn: "1 / -1",
                    flexWrap: "wrap",
                    gap: "8px",
                    padding: "12px",
                    marginBottom: "20px",
                    background: "#fff",
                    border: "1px solid #e8e8e8",
                    borderRadius: "12px",
                }}
            >
                {TABS.map((tab) => {
                    const selected = activeTab === tab.key;

                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setActiveTab(tab.key)}
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: "8px",
                                padding: "10px 15px",
                                borderRadius: "8px",
                                border: selected
                                    ? "1px solid #c4adf8"
                                    : "1px solid transparent",
                                background: selected ? "#f0ebff" : "#fff",
                                color: selected ? "#5b16d9" : "#586477",
                                fontWeight: selected ? 700 : 600,
                                fontSize: "13px",
                                cursor: "pointer",
                            }}
                        >
                            {tab.icon}
                            {tab.label}
                        </button>
                    );
                })}
            </nav>

            {/* ---------------------------------------------------------------- */}
            {/* Project Details tab                                              */}
            {/* ---------------------------------------------------------------- */}

            {activeTab === "details" && (
                <div className="cv-page">
                    <section className="cv-kpi-strip">
                        {([["Total Amount", financialSummary.total], ["Received Amount", financialSummary.received],
                           ["Overdue Amount", financialSummary.overdue], ["Remaining Amount", financialSummary.remaining]] as const
                        ).map(([label, value]) => (
                            <div key={label} className="cv-kpi">
                                <span className="cv-kpi-label">{label}</span>
                                <strong className="cv-kpi-value">₹{formatAmount(value)}</strong>
                            </div>
                        ))}
                    </section>

                    <div className="cv-overview-intro">
                        <h2>Project Overview</h2>
                        <p>{project.description || "No project description available."}</p>
                    </div>

                    <details className="cv-client-panel">
                        <summary className="cv-client-summary">
                            <span><strong>Client Details</strong><small>Client information at a glance</small></span>
                            <span className="cv-client-summary-action">View details</span>
                        </summary>
                        <dl className="cv-client-grid">
                            {[["Client / Company Name", project.client_company_name], ["Contact Person Name", project.contact_person_name],
                              ["Client Phone Number", project.client_phone_number], ["Client Email Address", project.client_email],
                              ["Contact Phone Number", project.contact_phone_number], ["Address", project.client_address],
                            ].map(([label, value]) => (
                                <div className="cv-field" key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>
                            ))}
                        </dl>
                    </details>

                    <div className="cv-overview-meta">
                        <div className="cv-meta-block">
                            <div className="cv-meta-heading">
                                <Users size={14} /><span>Assigned Members</span>
                                <span className="cv-meta-count">{memberCount} {memberCount === 1 ? "member" : "members"}</span>
                            </div>
                            <div className="cv-member-name-list">
                                {members.length ? members.map((member) => <span key={member.id}>{member.name}</span>) : <span>No members assigned</span>}
                            </div>
                        </div>
                        <div className="cv-meta-block">
                            <div className="cv-meta-heading"><CalendarDays size={14} /><span>Project Timeline</span></div>
                            <div className="cv-timeline">
                                {[["Start Date", project.start_date, "start-marker"], ["Expected Finish", project.end_date, "finish-marker"],
                                  ["Overdue Date", project.overdue_date, "overdue-marker"]].map(([label, value, marker]) => (
                                    <div className="cv-timeline-point" key={label}>
                                        <i className={marker || ""} />
                                        <div><span>{label}</span><strong>{formatDate(value)}</strong></div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="cv-side">
                        {[
                            { title: "Progress Overview", chart: taskChartBackground, center: String(taskCounts.total), caption: "Total Tasks",
                              rows: [["completed", "Completed", String(taskCounts.completed)], ["ongoing", "Ongoing", String(taskCounts.ongoing)],
                                     ["todo", "To Do", String(taskCounts.todo)], ["other", "Other", String(taskCounts.other)]] },
                            { title: "Hours Progress", chart: hoursChartBackground, center: formatHours(hoursSummary.completed), caption: "Hours Completed",
                              rows: [["completed", "Completed Hours", formatHours(hoursSummary.completed)], ["ongoing", "Remaining Hours", formatHours(hoursSummary.remaining)],
                                     ["todo", "Hours Assigned", formatHours(hoursSummary.assigned)]] },
                        ].map((card) => (
                            <div className="cv-card cv-progress-card" key={card.title}>
                                <div className="cv-section-title">
                                    <div className="cv-heading-icon"><ChartNoAxesColumn size={17} /></div>
                                    <h2>{card.title}</h2>
                                </div>
                                <div className="cv-chart-panel">
                                    <div className="cv-task-donut" style={{ background: card.chart }}>
                                        <div className="cv-donut-inner"><strong>{card.center}</strong><span>{card.caption}</span></div>
                                    </div>
                                    <div className="cv-chart-legend">
                                        {card.rows.map(([kind, label, value]) => (
                                            <div key={label}><i className={kind} /><span>{label}</span><strong>{value}</strong></div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    <section className="cv-card cv-project-tasks-section">
                        <div className="cv-project-tasks-heading">
                            <div className="cv-section-title">
                                <div className="cv-heading-icon"><ListTodo size={17} /></div>
                                <div><h2>Project Tasks</h2><p>Tasks assigned to this project</p></div>
                            </div>
                        </div>
                        {tasks.length ? (
                            <div className="cv-task-table-wrapper">
                                <table className="cv-task-table">
                                    <thead><tr>{["Task", "Assigned To", "Priority", "Due Date", "Status", "Allotted Time", "Time Taken"].map((heading) => <th key={heading}>{heading}</th>)}</tr></thead>
                                    <tbody>
                                        {tasks.slice(0, 5).map((task) => (
                                            <tr key={task.id}>
                                                <td>
                                                    <strong>{task.title}</strong>
                                                    {task.is_additional_requirement && <span className="cv-extra-tag">Additional Requirement</span>}
                                                </td>
                                                <td>{task.assigned_to_name || "--"}</td>
                                                <td><span className={`cv-priority ${getStatus(task.priority).toLowerCase()}`}>{task.priority || "--"}</span></td>
                                                <td>{formatDate(task.due_date)}</td>
                                                <td><span className={`cv-task-status ${getStatus(task.status).toLowerCase()}`}>{task.status || "--"}</span></td>
                                                <td>{formatTaskAllocatedTime(task.time_limit_minutes)}</td>
                                                <td>{formatTaskDuration(task.total_work_seconds)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : <div className="cv-no-tasks">No tasks have been added to this project yet.</div>}
                    </section>
                </div>
            )}

            {/* ---------------------------------------------------------------- */}

            {/* Walkthrough tab */}
            {activeTab === "walkthrough" && (
                <>
                    <SectionCard
                        title="Project Walkthrough"
                        subtitle="Follow the milestone sequence and check the current status of each task."
                    >
                        {orderedMilestones.length ? (
                            <div style={{ display: "grid", gap: "0" }}>
                                {orderedMilestones.map((milestone, index) => {
                                    const payment = buildPaymentInfo(milestone);
                                    return (
                                        <div
                                            key={milestone.id}
                                            style={{
                                                display: "grid",
                                                gridTemplateColumns: "34px minmax(0, 1fr)",
                                                gap: "13px",
                                            }}
                                        >
                                            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                                                <div
                                                    style={{
                                                        width: "30px",
                                                        height: "30px",
                                                        borderRadius: "50%",
                                                        display: "grid",
                                                        placeItems: "center",
                                                        background: payment.state === "PAID" ? "#dcf8e5" : "#f0ebff",
                                                        color: payment.state === "PAID" ? "#16804a" : "#5b16d9",
                                                        border: "1px solid #d9ccfa",
                                                        fontWeight: 800,
                                                        fontSize: "12px",
                                                    }}
                                                >
                                                    {index + 1}
                                                </div>
                                                {index < orderedMilestones.length - 1 && (
                                                    <div style={{ width: "2px", minHeight: "55px", flex: 1, background: "#d5d7ea" }} />
                                                )}
                                            </div>
                                            <div
                                                style={{
                                                    border: "1px solid #ececec",
                                                    borderRadius: "10px",
                                                    padding: "14px",
                                                    marginBottom: "14px",
                                                }}
                                            >
                                                <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
                                                    <strong style={{ color: "#263247" }}>
                                                        {milestone.title || `Milestone ${milestone.phase_number ?? index + 1}`}
                                                    </strong>
                                                    <span style={paymentBadgeStyle(payment).style}>
                                                        {paymentBadgeStyle(payment).label}
                                                    </span>
                                                </div>
                                                {milestone.description && (
                                                    <p style={{ color: "#68758a", fontSize: "13px", margin: "7px 0" }}>
                                                        {milestone.description}
                                                    </p>
                                                )}
                                                <div style={{ display: "flex", gap: "18px", flexWrap: "wrap", color: "#788397", fontSize: "12px" }}>
                                                    <span>Due: {formatDate(milestone.due_date)}</span>
                                                    <span>Amount: ₹{formatAmount(payment.total)}</span>
                                                    <span>Received: ₹{formatAmount(payment.paid)}</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <EmptyMessage>No milestones are available to build a milestone flow yet.</EmptyMessage>
                        )}
                    </SectionCard>

                    <SectionCard
                        title="Task Status Flow"
                        subtitle="Every task is listed with its latest status. Parent tasks and subtasks are identified where available."
                    >
                        <div style={{ display: "grid", gap: "10px" }}>
                            {tasks.length ? tasks.map((task) => {
                                const status = getStatus(task.status);
                                const statusColor =
                                    ["COMPLETED", "DONE"].includes(status) ? "#16804a" :
                                    ["IN_PROGRESS", "ONGOING", "REVIEWING"].includes(status) ? "#9a7100" :
                                    "#667085";
                                const children = tasks.filter((item) => item.parent_task === task.id);
                                return (
                                    <div key={task.id} style={{ border: "1px solid #ececec", borderRadius: "9px", padding: "12px 14px", marginLeft: task.parent_task ? "22px" : 0 }}>
                                        <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
                                            <strong style={{ color: "#263247", fontSize: "13px" }}>{task.title}</strong>
                                            <span style={{ color: statusColor, background: "#f5f4fd", borderRadius: "20px", padding: "4px 9px", fontSize: "11px", fontWeight: 700 }}>{humanize(task.status)}</span>
                                        </div>
                                        <div style={{ color: "#788397", fontSize: "12px", marginTop: "6px" }}>
                                            Assigned to: {task.assigned_to_name || "--"} · Due: {formatDate(task.due_date)} · Priority: {humanize(task.priority)}
                                        </div>
                                        {children.length > 0 && (
                                            <div style={{ marginTop: "8px", color: "#788397", fontSize: "11px" }}>
                                                {children.length} subtask{children.length === 1 ? "" : "s"}
                                            </div>
                                        )}
                                    </div>
                                );
                            }) : (
                                <EmptyMessage>No tasks have been added to this project yet.</EmptyMessage>
                            )}
                        </div>
                    </SectionCard>
                </>
            )}

            {/* Vault tab                                                        */}
            {/* ---------------------------------------------------------------- */}

            {activeTab === "vault" && (
                <>
                    <SectionCard
                        title="Project Vault"
                        subtitle="Project agreements and documents shared by the project team."
                    >
                        {sectionErrors.vault ? (
                            <EmptyMessage>{sectionErrors.vault}</EmptyMessage>
                        ) : agreements.length ? (
                            <div
                                style={{
                                    display: "grid",
                                    gridTemplateColumns:
                                        "repeat(auto-fit, minmax(240px, 1fr))",
                                    gap: "14px",
                                }}
                            >
                                {agreements.map((agreement) => (
                                    <div
                                        key={agreement.id}
                                        style={{
                                            border: "1px solid #ececec",
                                            borderRadius: "11px",
                                            padding: "16px",
                                            minWidth: 0,
                                        }}
                                    >
                                        <div
                                            style={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: "10px",
                                                marginBottom: "12px",
                                            }}
                                        >
                                            <div
                                                style={{
                                                    width: "38px",
                                                    height: "38px",
                                                    display: "grid",
                                                    placeItems: "center",
                                                    borderRadius: "9px",
                                                    background: "#f0ebff",
                                                    color: "#5b16d9",
                                                    flexShrink: 0,
                                                }}
                                            >
                                                <FileText size={19} />
                                            </div>
                                            <strong
                                                style={{
                                                    color: "#263247",
                                                    fontSize: "14px",
                                                    overflowWrap: "anywhere",
                                                }}
                                            >
                                                {agreement.title}
                                            </strong>
                                        </div>

                                        <p
                                            style={{
                                                color: "#788397",
                                                fontSize: "12px",
                                                margin: "0 0 7px",
                                                overflowWrap: "anywhere",
                                            }}
                                        >
                                            {agreement.document_name || "Document"}
                                        </p>

                                        <p
                                            style={{
                                                color: "#788397",
                                                fontSize: "11px",
                                                margin: "0 0 13px",
                                            }}
                                        >
                                            {formatFileSize(agreement.file_size)}
                                            {agreement.uploaded_at
                                                ? ` · Uploaded ${formatDate(
                                                      agreement.uploaded_at
                                                  )}`
                                                : ""}
                                        </p>

                                        <DocumentButton
                                            url={agreement.document_url}
                                            name="Open document"
                                        />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <EmptyMessage>
                                <FolderOpen
                                    size={26}
                                    style={{ marginBottom: "8px" }}
                                />
                                <p style={{ margin: 0 }}>
                                    No agreements or Vault documents have been uploaded
                                    for this project yet.
                                </p>
                            </EmptyMessage>
                        )}
                    </SectionCard>
                </>
            )}

            {/* ---------------------------------------------------------------- */}
            {/* Credentials tab                                                  */}
            {/* ---------------------------------------------------------------- */}

            {activeTab === "credentials" && (
                <SectionCard
                    title="Project Credentials"
                    subtitle="Access information and documents shared for this project. This section is view-only."
                >
                    {sectionErrors.credentials ? (
                        <EmptyMessage>{sectionErrors.credentials}</EmptyMessage>
                    ) : credentials.length ? (
                        <div style={{ display: "grid", gap: "16px" }}>
                            {credentials.map((credential, index) => (
                                <div
                                    key={credential.id}
                                    style={{
                                        border: "1px solid #e9e9e9",
                                        borderRadius: "11px",
                                        padding: "16px",
                                    }}
                                >
                                    <div
                                        style={{
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            gap: "10px",
                                            flexWrap: "wrap",
                                            marginBottom: "14px",
                                        }}
                                    >
                                        <h3
                                            style={{
                                                margin: 0,
                                                color: "#263247",
                                                fontSize: "15px",
                                            }}
                                        >
                                            Credential Set {index + 1}
                                        </h3>
                                        <KeyRound
                                            size={19}
                                            color="#6b6d90"
                                        />
                                    </div>

                                    {renderCredentialFields(credential.fields)}

                                    {credential.document && (
                                        <div style={{ marginTop: "14px" }}>
                                            <span style={infoLabelStyle}>
                                                Attached Document
                                            </span>
                                            <DocumentButton
                                                url={getFileUrl(credential.document)}
                                                name="Open credential document"
                                            />
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <EmptyMessage>
                            <KeyRound
                                size={26}
                                style={{ marginBottom: "8px" }}
                            />
                            <p style={{ margin: 0 }}>
                                No credentials have been added for this project yet.
                            </p>
                        </EmptyMessage>
                    )}
                </SectionCard>
            )}

            {/* ---------------------------------------------------------------- */}
            {/* Accounts tab                                                     */}
            {/* ---------------------------------------------------------------- */}

            {activeTab === "accounts" && (
                <>
                    {sectionErrors.accounts ? (
                        <SectionCard title="Project Accounts">
                            <EmptyMessage>{sectionErrors.accounts}</EmptyMessage>
                        </SectionCard>
                    ) : !accountData ? (
                        <SectionCard title="Project Accounts">
                            <EmptyMessage>
                                No account information is available for this project.
                            </EmptyMessage>
                        </SectionCard>
                    ) : (
                        <>
                            <SectionCard title="Project Timeline">
                                <div className="cv-timeline">
                                    {[["Start Date", project.start_date, "start-marker"], ["Expected Finish", project.end_date, "finish-marker"],
                                      ["Overdue Date", project.overdue_date, "overdue-marker"]].map(([label, value, marker]) => (
                                        <div className="cv-timeline-point" key={label}>
                                            <i className={marker || ""} />
                                            <div><span>{label}</span><strong>{formatDate(value)}</strong></div>
                                        </div>
                                    ))}
                                </div>
                            </SectionCard>

                            <SectionCard
                                title="Account Summary"
                                subtitle="Financial summary for this project."
                            >
                                <div
                                    style={{
                                        display: "grid",
                                        gridTemplateColumns:
                                            "repeat(auto-fit, minmax(180px, 1fr))",
                                        gap: "14px",
                                    }}
                                >
                                    {[
                                        {
                                            label: "Total Amount",
                                            value: financialSummary.total,
                                            color: "#344563",
                                        },
                                        {
                                            label: "Received Amount",
                                            value: financialSummary.received,
                                            color: "#14804a",
                                        },
                                        {
                                            label: "Overdue Amount",
                                            value: financialSummary.overdue,
                                            color: "#c2413b",
                                        },
                                        {
                                            label: "Remaining Amount",
                                            value: financialSummary.remaining,
                                            color: "#a66a12",
                                        },
                                    ].map((item) => (
                                        <div
                                            key={item.label}
                                            style={{
                                                padding: "17px",
                                                border: "1px solid #e5eaf2",
                                                borderRadius: "11px",
                                                background: "#fff",
                                            }}
                                        >
                                            <span
                                                style={{
                                                    display: "block",
                                                    color: "#788397",
                                                    fontSize: "12px",
                                                    marginBottom: "8px",
                                                }}
                                            >
                                                {item.label}
                                            </span>
                                            <strong
                                                style={{
                                                    color: item.color,
                                                    fontSize: "20px",
                                                }}
                                            >
                                                ₹{formatAmount(item.value)}
                                            </strong>
                                        </div>
                                    ))}
                                </div>
                            </SectionCard>

                            <SectionCard
                                title="Project Milestones"
                                subtitle="Payment milestones, amounts received, outstanding balances and documents."
                            >
                                {accountData.milestones?.length ? (
                                    <>
                                        <div className="cv-task-table-wrapper">
                                            <table className="cv-task-table">
                                                <thead>
                                                    <tr>
                                                        <th>Milestone</th>
                                                        <th>Amount</th>
                                                        <th>Received</th>
                                                        <th>Balance</th>
                                                        <th>Due Date</th>
                                                        <th>Payment</th>
                                                        <th>Invoice</th>
                                                        <th>Bill</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {accountData.milestones.slice(
                                                        (accountMilestonesPage - 1) * ACCOUNT_PAGE_SIZE,
                                                        accountMilestonesPage * ACCOUNT_PAGE_SIZE
                                                    ).map((milestone) => {
                                                        const info = buildPaymentInfo(milestone);
                                                        const badge = paymentBadgeStyle(info);

                                                        return (
                                                            <tr key={milestone.id}>
                                                                <td className="cv-task-name">
                                                                    <strong>
                                                                        {milestone.phase_number != null &&
                                                                        milestone.phase_number <= 3
                                                                            ? `Milestone ${milestone.phase_number}`
                                                                            : milestone.title || "Additional Milestone"}
                                                                    </strong>
                                                                    {milestone.description && (
                                                                        <small style={{ display: "block", color: "#68758a", marginTop: "4px" }}>
                                                                            {milestone.description}
                                                                        </small>
                                                                    )}
                                                                </td>
                                                                <td>₹{formatAmount(info.total)}</td>
                                                                <td>₹{formatAmount(Math.min(info.paid, info.total))}</td>
                                                                <td>₹{formatAmount(info.outstanding)}</td>
                                                                <td>{formatDate(milestone.due_date)}</td>
                                                                <td><span style={badge.style}>{badge.label}</span></td>
                                                                <td>
                                                                    <DocumentButton
                                                                        url={milestone.invoice_url}
                                                                        name={milestone.invoice_name || "Invoice"}
                                                                    />
                                                                    {renderInvoiceDocuments(milestone.invoices)}
                                                                </td>
                                                                <td>
                                                                    <DocumentButton
                                                                        url={milestone.bill_url}
                                                                        name={milestone.bill_name || "Bill"}
                                                                    />
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                        <PaginationControls
                                            page={accountMilestonesPage}
                                            totalItems={accountData.milestones.length}
                                            onPageChange={setAccountMilestonesPage}
                                        />
                                    </>
                                ) : (
                                    <EmptyMessage>No milestones have been set up for this project yet.</EmptyMessage>
                                )}
                            </SectionCard>


                            <SectionCard
                                title="Additional Requirements"
                                subtitle="Additional work and charges recorded for this project."
                            >
                                {accountData.additional_requirements?.length ? (
                                    <>
                                        <div className="cv-task-table-wrapper">
                                            <table className="cv-task-table">
                                                <thead>
                                                    <tr>
                                                        <th>Title</th>
                                                        <th>Description</th>
                                                        <th>Amount</th>
                                                        <th>Received</th>
                                                        <th>Balance</th>
                                                        <th>Due Date</th>
                                                        <th>Status</th>
                                                        <th>Documents</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {accountData.additional_requirements.slice(
                                                        (requirementsPage - 1) * ACCOUNT_PAGE_SIZE,
                                                        requirementsPage * ACCOUNT_PAGE_SIZE
                                                    ).map((item) => (
                                                        <tr key={item.id}>
                                                            <td>
                                                                <strong>{item.title}</strong>
                                                                {item.task_title && (
                                                                    <small style={{ display: "block", color: "#68758a", marginTop: "4px" }}>
                                                                        Task: {item.task_title}
                                                                    </small>
                                                                )}
                                                            </td>
                                                            <td>{item.description || "--"}</td>
                                                            <td>₹{formatAmount(item.amount)}</td>
                                                            <td>₹{formatAmount(item.amount_paid)}</td>
                                                            <td>₹{formatAmount(
                                                                item.outstanding_amount !== undefined
                                                                    ? item.outstanding_amount
                                                                    : Math.max(0, toNumber(item.amount) - toNumber(item.amount_paid))
                                                            )}</td>
                                                            <td>{formatDate(item.due_date)}</td>
                                                            <td>
                                                                <span style={obligationBadgeStyle(item.status || "PENDING")}>
                                                                    {humanize(item.status || "PENDING")}
                                                                </span>
                                                            </td>
                                                            <td>
                                                                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                                                                    <DocumentButton
                                                                        url={item.invoice_url}
                                                                        name={item.invoice_name || "Invoice"}
                                                                    />
                                                                    <DocumentButton
                                                                        url={item.bill_url}
                                                                        name={item.bill_name || "Bill"}
                                                                    />
                                                                    {renderInvoiceDocuments(item.invoices)}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                        <PaginationControls
                                            page={requirementsPage}
                                            totalItems={accountData.additional_requirements.length}
                                            onPageChange={setRequirementsPage}
                                        />
                                    </>
                                ) : (
                                    <EmptyMessage>No additional requirements have been recorded for this project.</EmptyMessage>
                                )}
                            </SectionCard>

                            <SectionCard
                                title="Transaction History"
                                subtitle="Complete history of milestone changes, additional requirements, payments, refunds, invoices and related documents."
                            >
                                {sectionErrors.history ? (
                                    <EmptyMessage>{sectionErrors.history}</EmptyMessage>
                                ) : unifiedHistory.length ? (
                                    <>
                                        <div className="cv-task-table-wrapper">
                                            <table className="cv-task-table">
                                                <thead>
                                                    <tr>
                                                        <th>Date</th>
                                                        <th>Type</th>
                                                        <th>Description</th>
                                                        <th>Amount</th>
                                                        <th>Due Date</th>
                                                        <th>Invoice</th>
                                                        <th>Status</th>
                                                        <th>Bill</th>
                                                        <th>Updated By</th>
                                                        <th>Reference</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {unifiedHistory.slice(
                                                        (historyPage - 1) * ACCOUNT_PAGE_SIZE,
                                                        historyPage * ACCOUNT_PAGE_SIZE
                                                    ).map((item) => (
                                                        <tr key={item.id}>
                                                            <td>{formatDate(item.date)}</td>
                                                            <td><strong>{item.type}</strong></td>
                                                            <td>
                                                                {item.description || "--"}
                                                                {item.related_milestone && (
                                                                    <small style={{ display: "block", color: "#68758a", marginTop: "4px" }}>
                                                                        {item.related_milestone}
                                                                    </small>
                                                                )}
                                                            </td>
                                                            <td>₹{formatAmount(item.amount)}</td>
                                                            <td>{formatDate(item.due_date)}</td>
                                                            <td>
                                                                <DocumentButton
                                                                    url={item.invoice_document?.url}
                                                                    name={item.invoice_document?.name || "Invoice"}
                                                                />
                                                            </td>
                                                            <td>
                                                                {item.status ? (
                                                                    <span style={obligationBadgeStyle(item.status)}>
                                                                        {humanize(item.status)}
                                                                    </span>
                                                                ) : "--"}
                                                            </td>
                                                            <td>
                                                                <DocumentButton
                                                                    url={item.bill_document?.url}
                                                                    name={item.bill_document?.name || "Bill"}
                                                                />
                                                            </td>
                                                            <td>{item.updated_by || "--"}</td>
                                                            <td>{item.reference || "--"}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                        <PaginationControls
                                            page={historyPage}
                                            totalItems={unifiedHistory.length}
                                            onPageChange={setHistoryPage}
                                        />
                                    </>
                                ) : (
                                    <EmptyMessage>No transaction history has been recorded for this project yet.</EmptyMessage>
                                )}
                            </SectionCard>

                            

                            {accountData.invoices &&
                                accountData.invoices.length > 0 && (
                                    <SectionCard
                                        title="Invoices"
                                        subtitle="Invoices issued for this project."
                                    >
                                        <div style={{ display: "grid", gap: "10px" }}>
                                            {accountData.invoices.map((invoice) => (
                                                <div
                                                    key={invoice.id}
                                                    style={{
                                                        border: "1px solid #e9e9e9",
                                                        borderRadius: "9px",
                                                        padding: "13px",
                                                        display: "flex",
                                                        justifyContent:
                                                            "space-between",
                                                        alignItems: "center",
                                                        gap: "12px",
                                                        flexWrap: "wrap",
                                                    }}
                                                >
                                                    <div>
                                                        <strong>
                                                            {invoice.description ||
                                                                `Invoice #${invoice.id}`}
                                                        </strong>
                                                        <p
                                                            style={{
                                                                margin: "5px 0 0",
                                                                color: "#788397",
                                                                fontSize: "12px",
                                                            }}
                                                        >
                                                            Amount: ₹
                                                            {formatAmount(
                                                                invoice.amount_to_pay
                                                            )}
                                                            {" · "}
                                                            Paid: ₹
                                                            {formatAmount(
                                                                invoice.amount_paid
                                                            )}
                                                            {" · "}
                                                            Balance: ₹
                                                            {formatAmount(
                                                                invoice.due_amount
                                                            )}
                                                        </p>
                                                    </div>
                                                    <DocumentButton
                                                        url={invoice.invoice_url}
                                                        name={
                                                            invoice.invoice_name ||
                                                            "Open invoice"
                                                        }
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    </SectionCard>
                                )}
                        </>
                    )}
                </>
            )}
        </main>
    );
}

export default ClientProjectDetails;