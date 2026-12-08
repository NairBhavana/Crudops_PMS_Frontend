import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    ArrowLeft, Plus, Pencil, X, Upload, RefreshCw, CircleDollarSign, FileText,
} from "lucide-react";
import { API_URLS, getAuthHeaders } from "../api";
import "./ProjectAccounts.css";

type Status = "PENDING" | "PARTIALLY_PAID" | "PAID" | "OVERDUE";
interface Project { id: number; project_name: string; client_company_name?: string; client_email?: string; total_budget?: string | number | null; }
interface AccountsSummary { amount_received: string | number; outstanding_amount: string | number | null; }
interface AccountInvoice { id: number; description: string; invoice_date: string; due_date?: string | null; invoice_url: string; invoice_name: string; }
interface Milestone { invoices?: AccountInvoice[]; id: number; phase_number: number; title: string; description: string; amount: string | number; amount_paid?: string | number; total_amount_paid?: string | number; bill_url?: string | null; bill_name?: string | null; due_date: string; created_at?: string; latest_document?: { name: string; url: string } | null; }
interface Transaction { id: number; transaction_type: string; amount: string | number; transaction_date: string; description?: string; reference_number?: string; milestone?: number | null; additional_requirement?: number | null; receipt_url?: string | null; receipt_name?: string | null; }
interface Payment { id: number; payment_date: string; amount: string | number; description?: string; bill_url?: string | null; bill_name?: string | null; }
interface Entry { invoices?: AccountInvoice[]; id: number; entry_type: "CLIENT_DUE" | "THIRD_PARTY"; title: string; description: string; vendor_name: string; entry_date: string; due_date: string | null; amount_to_pay: string | number; amount_paid: string | number; balance_due: string | number; status: Status; invoice_url?: string | null; invoice_name?: string | null; payments: Payment[]; }
interface AdditionalRequirement { invoices?: AccountInvoice[]; id: number; task?: number | null; task_title?: string | null; task_status?: string | null; is_additional_requirement?: boolean; assigned_employee?: string | null; due_date?: string | null; created_at?: string; title: string; description: string; amount: string | number; amount_paid: string | number; outstanding_amount: string | number; quotation_url?: string | null; quotation_name?: string | null; supporting_document_url?: string | null; supporting_document_name?: string | null; invoice_url?: string | null; }
interface HistoryRow { id: string; date: string; title: string; type: string; dueDate?: string | null; amount: number; paid: number; balance: number | null; status: string; invoice?: string | null; invoiceName?: string | null; bill?: string | null; billName?: string | null; }

const money = (value: string | number | null | undefined) =>
    `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const number = (value: string | number | null | undefined) => Number(value || 0);
const today = () => new Date().toISOString().slice(0, 10);
const apiError = (data: any, fallback: string) => {
    if (typeof data?.detail === "string") return data.detail;
    if (typeof data?.error === "string") return data.error;
    if (data && typeof data === "object") return Object.entries(data).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`).join(" | ");
    return fallback;
};

// Read every DRF page. The received summary must never be calculated from
// only the newest page of payment transactions or account entries.
const fetchAllPages = async <T,>(url: string): Promise<T[]> => {
    const results: T[] = [];
    let nextUrl: string | null = url;

    while (nextUrl) {
        const response: Response = await fetch(nextUrl, { headers: getAuthHeaders() });
        const data: any = await response.json().catch(() => null);
        if (!response.ok) {
            throw new Error(apiError(data, "Unable to load all payment records."));
        }

        if (Array.isArray(data)) {
            results.push(...data);
            nextUrl = null;
        } else {
            if (!Array.isArray(data?.results)) {
                throw new Error("The payment records response has an unexpected format.");
            }
            results.push(...data.results);
            nextUrl = data.next || null;
        }
    }

    return results;
};

export default function ProjectAccounts() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const role = localStorage.getItem("role") || "";
    const isAdmin = role === "SUPER_ADMIN";
    const canManage = role === "SUPER_ADMIN";
    const base = `${API_URLS.PROJECTS}${id}/accounts/`;

    const [project, setProject] = useState<Project | null>(null);
    const [accountsSummary, setAccountsSummary] = useState<AccountsSummary | null>(null);
    const [milestones, setMilestones] = useState<Milestone[]>([]);
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [entries, setEntries] = useState<Entry[]>([]);
    const [requirements, setRequirements] = useState<AdditionalRequirement[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [milestoneMessage, setMilestoneMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
    const [showEntryForm, setShowEntryForm] = useState(false);
    const [editingEntry, setEditingEntry] = useState<Entry | null>(null);
    const [entryType, setEntryType] = useState<"CLIENT_DUE" | "THIRD_PARTY">("THIRD_PARTY");
    const [entryTitle, setEntryTitle] = useState("");
    const [entryDescription, setEntryDescription] = useState("");
    const [vendorName, setVendorName] = useState("");
    const [entryDate, setEntryDate] = useState(today());
    const [dueDate, setDueDate] = useState("");
    const [entryAmount, setEntryAmount] = useState("");
    const [paymentTarget, setPaymentTarget] = useState<{ kind: "milestone" | "entry" | "requirement"; id: number; label: string; balance: number } | null>(null);
    const [paymentAmount, setPaymentAmount] = useState("");
    const [paymentDate, setPaymentDate] = useState(today());
    const [paymentDescription, setPaymentDescription] = useState("");
    const [billFile, setBillFile] = useState<File | null>(null);
    const [milestoneEdit, setMilestoneEdit] = useState<Milestone | null>(null);
    const [milestoneDescription, setMilestoneDescription] = useState("");
    const [milestoneAmount, setMilestoneAmount] = useState("");
    const [milestoneDueDate, setMilestoneDueDate] = useState("");
    const [showRequirementForm, setShowRequirementForm] = useState(false);
    const [requirementTitle, setRequirementTitle] = useState("");
    const [requirementDescription, setRequirementDescription] = useState("");
    const [requirementAmount, setRequirementAmount] = useState("");
    const [requirementDueDate, setRequirementDueDate] = useState("");
    const [quotationFile, setQuotationFile] = useState<File | null>(null);
    const [requirementSupportingFile, setRequirementSupportingFile] = useState<File | null>(null);
    const [invoiceTarget, setInvoiceTarget] = useState<{ kind: "milestone" | "requirement" | "entry"; id: number; label: string } | null>(null);
    const [attachedInvoiceDescription, setAttachedInvoiceDescription] = useState("");
    const [attachedInvoiceDate, setAttachedInvoiceDate] = useState(today());
    const [attachedInvoiceDueDate, setAttachedInvoiceDueDate] = useState("");
    const [attachedInvoiceFile, setAttachedInvoiceFile] = useState<File | null>(null);
    const [editingRequirement, setEditingRequirement] = useState<AdditionalRequirement | null>(null);
    const [historyPage, setHistoryPage] = useState(0);
    const HISTORY_PAGE_SIZE = 10;

    const load = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        setError("");
        try {
            const [projectRes, summaryRes, milestoneData, transactionData, entryData, requirementData] = await Promise.all([
                fetch(`${API_URLS.PROJECTS}${id}/`, { headers: getAuthHeaders() }),
                fetch(base, { headers: getAuthHeaders() }),
                fetchAllPages<Milestone>(`${base}milestones/`),
                fetchAllPages<Transaction>(`${base}transactions/`),
                fetchAllPages<Entry>(`${base}entries/`),
                fetchAllPages<AdditionalRequirement>(`${base}additional-requirements/`),
            ]);

            if (!projectRes.ok) {
                const projectError = await projectRes.json().catch(() => null);
                throw new Error(apiError(projectError, "Unable to load project details."));
            }
            if (!summaryRes.ok) {
                const summaryError = await summaryRes.json().catch(() => null);
                throw new Error(apiError(summaryError, "Unable to load the project Accounts summary."));
            }

            const projectData = await projectRes.json();
            const summaryData = await summaryRes.json();
            setProject(projectData);
            setAccountsSummary(summaryData);
            setMilestones(milestoneData
                .filter(m => [1, 2, 3].includes(Number(m.phase_number)))
                .sort((a, b) => a.phase_number - b.phase_number));
            setTransactions(transactionData);
            setEntries(entryData);
            setRequirements(requirementData);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Unable to load project accounts.");
        } finally {
            setLoading(false);
        }
    }, [id, base]);

    useEffect(() => { if (!isAdmin) { setError("You do not have permission to access project accounts."); setLoading(false); return; } void load(); }, [load, isAdmin]);

    const milestonePaid = (milestoneId: number) => {
        const milestone = milestones.find(m => m.id === milestoneId);
        if (milestone?.total_amount_paid !== undefined && milestone.total_amount_paid !== null) {
            return Math.max(0, number(milestone.total_amount_paid));
        }
        const openingPaid = number(milestone?.amount_paid);
        const linked = transactions.filter(t => Number(t.milestone) === milestoneId);
        const payments = linked.filter(t => t.transaction_type === "PAYMENT").reduce((s, t) => s + number(t.amount), 0);
        const refunds = linked.filter(t => t.transaction_type === "REFUND").reduce((s, t) => s + number(t.amount), 0);
        return Math.max(0, openingPaid + payments - refunds);
    };
    const clientDues = entries.filter(e => e.entry_type === "CLIENT_DUE");
    const thirdParty = entries.filter(e => e.entry_type === "THIRD_PARTY");
    const additionalRequirementTasks = requirements.filter(r => Boolean(r.task) && r.is_additional_requirement);
    const billableRequirements = requirements.filter(r => !r.task);
    const milestoneTotal = milestones.reduce((s, m) => s + number(m.amount), 0);
    const milestoneReceived = milestones.reduce((s, m) => s + milestonePaid(m.id), 0);
    const dueTotal = clientDues.reduce((s, e) => s + number(e.amount_to_pay), 0) + billableRequirements.reduce((s, r) => s + number(r.amount), 0);
    const duePaid = clientDues.reduce((s, e) => s + number(e.amount_paid), 0) + billableRequirements.reduce((s, r) => s + number(r.amount_paid), 0);
    const totalClientObligations = milestoneTotal + dueTotal;
    // Net cumulative client receipts: all milestone payments (less refunds),
    // all client-due payments, and all billable additional-requirement payments.
    // Third-party expenses and unpaid invoices are intentionally excluded.
    // The Accounts summary endpoint calculates this from the underlying
    // milestone, additional-requirement and client-due payment ledgers.
    // Keep the local calculation only as a defensive fallback.
    const totalClientPaid = accountsSummary
        ? number(accountsSummary.amount_received)
        : milestoneReceived + duePaid;
    const totalThirdParty = thirdParty.reduce((s, e) => s + number(e.amount_to_pay), 0);
    const totalOutstanding = Math.max(0, totalClientObligations - totalClientPaid);

    const history = useMemo<HistoryRow[]>(() => {
        const rows: HistoryRow[] = [];

        milestones.forEach(m => {
            const linkedPayments = transactions.filter(t => Number(t.milestone) === m.id && t.transaction_type === "PAYMENT");
            const paid = milestonePaid(m.id);
            const invoice = m.invoices?.[0];
            const bill = linkedPayments.find(t => t.receipt_url);
            rows.push({
                id: `milestone-due-${m.id}`, date: m.created_at?.slice(0, 10) || m.due_date || "",
                title: `Milestone ${m.phase_number} – ${m.description || "Milestone payment"}`,
                type: "Milestone Payment", dueDate: m.due_date, amount: number(m.amount), paid,
                balance: Math.max(0, number(m.amount) - paid),
                status: paid >= number(m.amount) && number(m.amount) > 0 ? "PAID" : paid > 0 ? "PARTIALLY_PAID" : m.due_date && m.due_date < today() ? "OVERDUE" : "PENDING",
                invoice: invoice?.invoice_url || m.latest_document?.url,
                invoiceName: invoice?.invoice_name || m.latest_document?.name,
                bill: bill?.receipt_url, billName: bill?.receipt_name,
            });
        });

        transactions.forEach(t => {
            const linkedMilestone = t.milestone ? milestones.find(m => m.id === t.milestone) : undefined;
            const linkedRequirement = t.additional_requirement ? requirements.find(r => r.id === t.additional_requirement) : undefined;
            const invoice = linkedMilestone?.invoices?.[0];
            const requirementInvoice = linkedRequirement?.invoices?.[0];
            rows.push({
                id: `transaction-${t.id}`, date: t.transaction_date,
                title: t.description || (linkedMilestone ? `Milestone ${linkedMilestone.phase_number} payment` : linkedRequirement?.title || t.transaction_type),
                type: t.transaction_type.replaceAll("_", " "),
                dueDate: linkedMilestone?.due_date || linkedRequirement?.due_date,
                amount: 0, paid: t.transaction_type === "PAYMENT" ? number(t.amount) : 0,
                balance: null, status: t.transaction_type,
                invoice: invoice?.invoice_url || requirementInvoice?.invoice_url || linkedMilestone?.latest_document?.url || linkedRequirement?.invoice_url,
                invoiceName: invoice?.invoice_name || requirementInvoice?.invoice_name || linkedMilestone?.latest_document?.name || linkedRequirement?.quotation_name,
                bill: t.receipt_url, billName: t.receipt_name,
            });
        });

        billableRequirements.forEach(r => {
            const linkedPayments = transactions.filter(t => Number(t.additional_requirement) === r.id && t.transaction_type === "PAYMENT");
            const invoice = r.invoices?.[0];
            const bill = linkedPayments.find(t => t.receipt_url);
            rows.push({
                id: `requirement-${r.id}`, date: r.created_at?.slice(0, 10) || "", title: r.title,
                type: "Additional Requirement", dueDate: r.due_date,
                amount: number(r.amount), paid: number(r.amount_paid), balance: number(r.outstanding_amount),
                status: number(r.outstanding_amount) <= 0 ? "PAID" : number(r.amount_paid) > 0 ? "PARTIALLY_PAID" : r.due_date && r.due_date < today() ? "OVERDUE" : "PENDING",
                invoice: invoice?.invoice_url || r.invoice_url || r.quotation_url || r.supporting_document_url,
                invoiceName: invoice?.invoice_name || r.quotation_name || r.supporting_document_name || "Requirement document",
                bill: bill?.receipt_url, billName: bill?.receipt_name,
            });
        });

        entries.forEach(e => {
            const invoice = e.invoices?.[0];
            const bill = e.payments.find(p => p.bill_url);
            rows.push({
                id: `entry-${e.id}`, date: e.entry_date, title: e.title,
                type: e.entry_type === "THIRD_PARTY" ? "Third-Party Service" : "Additional Requirement",
                dueDate: e.due_date, amount: number(e.amount_to_pay), paid: number(e.amount_paid),
                balance: number(e.balance_due), status: e.status,
                invoice: invoice?.invoice_url || e.invoice_url,
                invoiceName: invoice?.invoice_name || e.invoice_name,
                bill: bill?.bill_url, billName: bill?.bill_name,
            });
            e.payments.forEach(payment => rows.push({
                id: `entry-payment-${payment.id}`, date: payment.payment_date,
                title: `${e.title} – Payment`, type: "Payment", dueDate: e.due_date,
                amount: 0, paid: number(payment.amount), balance: null, status: "PAID",
                invoice: invoice?.invoice_url || e.invoice_url,
                invoiceName: invoice?.invoice_name || e.invoice_name,
                bill: payment.bill_url, billName: payment.bill_name,
            }));
        });

        return rows.sort((a, b) => b.date.localeCompare(a.date));
    }, [milestones, transactions, entries, requirements, billableRequirements]);
    const historyPageCount = Math.max(1, Math.ceil(history.length / HISTORY_PAGE_SIZE));
    const visibleHistory = history.slice(historyPage * HISTORY_PAGE_SIZE, (historyPage + 1) * HISTORY_PAGE_SIZE);
    useEffect(() => { setHistoryPage(0); }, [id, history.length]);
    useEffect(() => { setHistoryPage(page => Math.min(page, historyPageCount - 1)); }, [historyPageCount]);

    const resetEntryForm = () => { setShowEntryForm(false); setEditingEntry(null); setEntryType("THIRD_PARTY"); setEntryTitle(""); setEntryDescription(""); setVendorName(""); setEntryDate(today()); setDueDate(""); setEntryAmount(""); };
    const openNewEntry = (type: "CLIENT_DUE" | "THIRD_PARTY") => { resetEntryForm(); setEntryType(type); setShowEntryForm(true); };
    const openEditEntry = (entry: Entry) => { setEditingEntry(entry); setEntryType(entry.entry_type); setEntryTitle(entry.title); setEntryDescription(entry.description || ""); setVendorName(entry.vendor_name || ""); setEntryDate(entry.entry_date); setDueDate(entry.due_date || ""); setEntryAmount(String(entry.amount_to_pay)); setShowEntryForm(true); };

    const submitEntry = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!entryTitle.trim() || Number(entryAmount) <= 0 || !entryDate) { setError("Enter a title, date and valid amount."); return; }
        if (entryType === "THIRD_PARTY" && !vendorName.trim()) { setError("Enter the vendor name."); return; }
        const form = new FormData();
        form.append("entry_type", entryType); form.append("title", entryTitle.trim()); form.append("description", entryDescription); form.append("vendor_name", vendorName); form.append("entry_date", entryDate); form.append("due_date", dueDate); form.append("amount_to_pay", Number(entryAmount).toFixed(2));
        const headers = { ...getAuthHeaders() } as Record<string, string>; Object.keys(headers).forEach(k => { if (k.toLowerCase() === "content-type") delete headers[k]; });
        try { setSaving(true); setError(""); setSuccess(""); const url = editingEntry ? `${base}entries/${editingEntry.id}/` : `${base}entries/`; const res = await fetch(url, { method: editingEntry ? "PATCH" : "POST", headers, body: form }); const data = await res.json().catch(() => null); if (!res.ok) throw new Error(apiError(data, "Unable to save account entry.")); resetEntryForm(); setSuccess(editingEntry ? "Account entry updated successfully." : "Account entry added successfully."); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Unable to save account entry."); } finally { setSaving(false); }
    };

    const submitMilestoneEdit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault(); if (!milestoneEdit) return;
        if (Number(milestoneAmount) <= 0 || !milestoneDueDate) { setError("Enter a valid amount and due date."); return; }
        try { setSaving(true); setError(""); const res = await fetch(`${base}milestones/${milestoneEdit.id}/`, { method: "PATCH", headers: { ...getAuthHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ description: milestoneDescription, amount: Number(milestoneAmount).toFixed(2), due_date: milestoneDueDate }) }); const data = await res.json().catch(() => null); if (!res.ok) throw new Error(apiError(data, "Unable to update milestone.")); setMilestoneEdit(null); setSuccess("Milestone details updated successfully."); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Unable to update milestone."); } finally { setSaving(false); }
    };

    const openPayment = (kind: "milestone" | "entry" | "requirement", targetId: number, label: string, balance: number) => { setPaymentTarget({ kind, id: targetId, label, balance }); setPaymentAmount(""); setPaymentDate(today()); setPaymentDescription(""); setBillFile(null); setError(""); if (kind === "milestone") setMilestoneMessage(null); };
    const submitPayment = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault(); if (!paymentTarget) return;
        const target = paymentTarget;
        const amount = Number(paymentAmount); if (!Number.isFinite(amount) || amount <= 0 || amount > target.balance + 0.005) {
            const message = `Enter a payment greater than zero and no more than ${money(target.balance)}.`;
            if (target.kind === "milestone") setMilestoneMessage({ type: "error", text: message }); else setError(message);
            return;
        }
        try {
            setSaving(true); setError("");
            if (target.kind === "milestone") setMilestoneMessage(null);
            let url = ""; let method = "POST"; let body: BodyInit; let headers: Record<string, string> = { ...getAuthHeaders() } as Record<string, string>;
            if (target.kind === "milestone" || target.kind === "requirement") {
                url = `${base}transactions/`; const form = new FormData(); form.append("transaction_type", "PAYMENT"); form.append("amount", amount.toFixed(2)); form.append("transaction_date", paymentDate); form.append("description", paymentDescription || `${target.label} payment`); if (target.kind === "milestone") form.append("milestone", String(target.id)); else form.append("additional_requirement", String(target.id)); if (billFile) form.append("receipt_file", billFile); body = form; Object.keys(headers).forEach(k => { if (k.toLowerCase() === "content-type") delete headers[k]; });
            } else {
                url = `${base}entries/${target.id}/payments/`; const form = new FormData(); form.append("amount", amount.toFixed(2)); form.append("payment_date", paymentDate); form.append("description", paymentDescription); if (billFile) form.append("bill_file", billFile); body = form; Object.keys(headers).forEach(k => { if (k.toLowerCase() === "content-type") delete headers[k]; });
            }
            const res = await fetch(url, { method, headers, body }); const data = await res.json().catch(() => null); if (!res.ok) throw new Error(apiError(data, "Unable to record payment.")); setPaymentTarget(null);
            if (target.kind === "milestone") setMilestoneMessage({ type: "success", text: `Payment of ${money(amount)} recorded. The milestone total received has been updated and a separate payment bill is available in the milestone row.` });
            else setSuccess("Payment recorded successfully.");
            await load();
        } catch (e) {
            const message = e instanceof Error ? e.message : "Unable to record payment.";
            if (target.kind === "milestone") setMilestoneMessage({ type: "error", text: message }); else setError(message);
        } finally { setSaving(false); }
    };

    const submitRequirement = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!requirementTitle.trim() || !requirementDescription.trim() || Number(requirementAmount) <= 0) { setError("Enter the requirement title, description and a valid amount."); return; }
        const form = new FormData(); form.append("title", requirementTitle.trim()); form.append("description", requirementDescription.trim()); form.append("amount", Number(requirementAmount).toFixed(2)); form.append("due_date", requirementDueDate);
        if (quotationFile) form.append("quotation", quotationFile);
        if (requirementSupportingFile) form.append("supporting_document", requirementSupportingFile);
        const headers = { ...getAuthHeaders() } as Record<string, string>; Object.keys(headers).forEach(k => { if (k.toLowerCase() === "content-type") delete headers[k]; });
        try { setSaving(true); setError(""); const res = await fetch(editingRequirement ? `${base}additional-requirements/${editingRequirement.id}/` : `${base}additional-requirements/`, { method: editingRequirement ? "PATCH" : "POST", headers, body: form }); const data = await res.json().catch(() => null); if (!res.ok) throw new Error(apiError(data, "Unable to add additional requirement.")); setShowRequirementForm(false); setEditingRequirement(null); setRequirementTitle(""); setRequirementDescription(""); setRequirementAmount(""); setRequirementDueDate(""); setQuotationFile(null); setRequirementSupportingFile(null); setSuccess(editingRequirement ? "Additional client requirement updated successfully." : "Additional client requirement added successfully."); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Unable to add additional requirement."); } finally { setSaving(false); }
    };

    const openInvoiceUpload = (kind: "milestone" | "requirement" | "entry", targetId: number, label: string) => {
        setInvoiceTarget({ kind, id: targetId, label }); setAttachedInvoiceDescription(""); setAttachedInvoiceDate(today()); setAttachedInvoiceDueDate(""); setAttachedInvoiceFile(null); setError("");
    };

    const submitAttachedInvoice = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!invoiceTarget || !attachedInvoiceFile) { setError("Choose an invoice document to upload."); return; }
        const form = new FormData();
        form.append(invoiceTarget.kind === "milestone" ? "milestone" : invoiceTarget.kind === "requirement" ? "additional_requirement" : "entry", String(invoiceTarget.id));
        form.append("description", attachedInvoiceDescription); form.append("invoice_date", attachedInvoiceDate); form.append("due_date", attachedInvoiceDueDate); form.append("invoice_file", attachedInvoiceFile);
        const headers = { ...getAuthHeaders() } as Record<string, string>; Object.keys(headers).forEach(k => { if (k.toLowerCase() === "content-type") delete headers[k]; });
        try { setSaving(true); setError(""); const res = await fetch(`${base}invoices/`, { method: "POST", headers, body: form }); const data = await res.json().catch(() => null); if (!res.ok) throw new Error(apiError(data, "Unable to upload invoice.")); setInvoiceTarget(null); setSuccess("Invoice attached successfully."); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Unable to upload invoice."); } finally { setSaving(false); }
    };

    const openEditRequirement = (r: AdditionalRequirement) => { setEditingRequirement(r); setRequirementTitle(r.title); setRequirementDescription(r.description); setRequirementAmount(String(r.amount)); setRequirementDueDate(r.due_date || ""); setQuotationFile(null); setRequirementSupportingFile(null); setShowRequirementForm(true); };


    if (!isAdmin) return <main className="pa-page"><p className="pa-error">You do not have permission to access project accounts.</p></main>;
    if (loading) return <main className="pa-page"><div className="pa-loading"><RefreshCw className="pa-spin" /> Loading project accounts...</div></main>;
    if (!project) return <main className="pa-page"><p className="pa-error">{error || "Project not found."}</p><button className="pa-secondary" onClick={() => navigate("/projects")}><ArrowLeft size={16}/> Back to Projects</button></main>;

    return (
        <main className="pa-page">
            <header className="pa-header"><div className="pa-title"><button className="pa-back" onClick={() => navigate(`/projects/${id}`)}><ArrowLeft size={19}/></button><div><span>PROJECT FINANCIAL MANAGEMENT</span><h1>{project.project_name} – Accounts</h1><p>{project.client_company_name || "Client accounts and project expenses"}</p></div></div><button className="pa-secondary" onClick={() => void load()}><RefreshCw size={16}/> Refresh</button></header>
            {error && <div className="pa-alert error">{error}<button onClick={() => setError("")}><X size={15}/></button></div>}
            {success && <div className="pa-alert success">{success}<button onClick={() => setSuccess("")}><X size={15}/></button></div>}
            <section className="pa-summary">
                <article><span>Total Client Obligations</span><strong>{money(totalClientObligations)}</strong></article>
                <article><span>Amount Received</span><strong className="positive">{money(totalClientPaid)}</strong></article>
                <article><span>Outstanding Client Amount</span><strong className="negative">{money(totalOutstanding)}</strong></article>
                <article><span>Third-Party Expenses</span><strong>{money(totalThirdParty)}</strong></article>
            </section>

            <section className="pa-section">
                <div className="pa-section-heading">
                    <div>
                        <h2>1. Milestone Payment History</h2>
                        <p>Exactly three fixed milestones. Each payment is recorded as a separate instalment, contributes to the cumulative amount received, and gets its own bill automatically unless you upload a receipt. Phase names cannot be changed or deleted.</p>
                    </div>
                </div>
                {milestoneMessage && <div className={`pa-alert ${milestoneMessage.type}`} role="status">{milestoneMessage.text}<button type="button" onClick={() => setMilestoneMessage(null)}><X size={15}/></button></div>}
                <div className="pa-table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Description</th>
                                <th>Details</th>
                                <th>Due Date</th>
                                <th>Amount to be Paid</th>
                                <th>Amount Paid</th>
                                <th>Balance</th>
                                <th>Invoice</th>
                                <th>Bill</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {milestones.length === 0 ? (
                                <tr><td colSpan={11} className="pa-empty">No milestone records found.</td></tr>
                            ) : milestones.map(m => {
                                const paid = milestonePaid(m.id);
                                const balance = Math.max(0, number(m.amount) - paid);
                                const status = balance <= 0 && number(m.amount) > 0 ? "PAID" : m.due_date && m.due_date < today() ? "OVERDUE" : paid > 0 ? "PARTIALLY_PAID" : "PENDING";
                                const milestoneBills = transactions.filter(t => Number(t.milestone) === m.id && t.transaction_type === "PAYMENT" && t.receipt_url);
                                return (
                                    <tr key={m.id}>
                                        <td>{m.created_at?.slice(0, 10) || m.due_date || "—"}</td>
                                        <td><strong>Milestone {m.phase_number}</strong></td>
                                        <td>{m.description || "Milestone payment"}</td>
                                        <td>{m.due_date || "—"}</td>
                                        <td><strong>{money(m.amount)}</strong></td>
                                        <td>{money(paid)}</td>
                                        <td><strong>{money(balance)}</strong></td>
                                        <td>{m.invoices?.length ? m.invoices.map(inv => <div key={inv.id}><a className="pa-document-link" href={inv.invoice_url} target="_blank" rel="noreferrer" title={inv.invoice_name || `Invoice #${inv.id}`} aria-label={inv.invoice_name || `Invoice #${inv.id}`}><FileText size={17}/></a></div>) : m.latest_document ? <a className="pa-document-link" href={m.latest_document.url} target="_blank" rel="noreferrer" title={m.latest_document.name} aria-label={m.latest_document.name}><FileText size={17}/></a> : "—"}</td>
                                        <td>
                                            {m.bill_url && <div><a className="pa-document-link" href={m.bill_url} target="_blank" rel="noreferrer" title={m.bill_name || `Opening payment bill – Milestone ${m.phase_number}`} aria-label={m.bill_name || `Opening payment bill – Milestone ${m.phase_number}`}><FileText size={17}/></a></div>}
                                            {milestoneBills.map(t => <div key={t.id}><a className="pa-document-link" href={t.receipt_url!} target="_blank" rel="noreferrer" title={t.receipt_name || `Payment bill #${t.id}`} aria-label={t.receipt_name || `Payment bill #${t.id}`}><FileText size={17}/></a></div>)}
                                            {!m.bill_url && milestoneBills.length === 0 ? "—" : null}
                                        </td>
                                        <td><span className={`pa-status ${status.toLowerCase()}`}>{status.replaceAll("_", " ")}</span></td>
                                        <td className="pa-actions">
                                            {canManage && <>
                                                <button type="button" title="Edit milestone" onClick={() => { setMilestoneEdit(m); setMilestoneDescription(m.description || ""); setMilestoneAmount(String(m.amount)); setMilestoneDueDate(m.due_date || ""); }}><Pencil size={15}/></button>
                                                <button type="button" title="Upload invoice" onClick={() => openInvoiceUpload("milestone", m.id, `Milestone ${m.phase_number}`)}><Upload size={15}/></button>
                                                <button type="button" title="Record payment / upload bill" disabled={balance <= 0} onClick={() => openPayment("milestone", m.id, `Milestone ${m.phase_number}`, balance)}><CircleDollarSign size={16}/></button>
                                            </>}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="pa-section">
                <div className="pa-section-heading">
                    <div>
                        <h2>2. Additional Requirements</h2>
                        <p>All additional requirements are listed here, including fully paid requirements. Upload the invoice first, then record each payment with its bill or receipt.</p>
                    </div>
                    {canManage && <button className="pa-primary" onClick={() => { setEditingRequirement(null); setRequirementTitle(""); setRequirementDescription(""); setRequirementAmount(""); setRequirementDueDate(""); setShowRequirementForm(true); }}><Plus size={16}/> Add Requirement</button>}
                </div>
                {additionalRequirementTasks.length > 0 && (
                    <div className="pa-table-wrap" style={{ marginBottom: "18px" }}>
                        <h3 style={{ margin: "0 0 12px", fontSize: "15px", color: "#253047" }}>Additional Requirement Tasks</h3>
                        <table>
                            <thead><tr><th>Task</th><th>Assigned To</th><th>Description</th><th>Due Date</th><th>Task Status</th></tr></thead>
                            <tbody>
                                {additionalRequirementTasks.map(task => (
                                    <tr key={`additional-task-${task.id}`}>
                                        <td><strong>{task.task_title || task.title}</strong></td>
                                        <td>{task.assigned_employee || "—"}</td>
                                        <td>{task.description || "—"}</td>
                                        <td>{task.due_date || "—"}</td>
                                        <td><span className={`pa-status ${(task.task_status || "PENDING").toLowerCase()}`}>{(task.task_status || "—").replaceAll("_", " ")}</span></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <div className="pa-table-wrap">
                    <table>
                        <thead><tr><th>Date</th><th>Description</th><th>Details</th><th>Due Date</th><th>Amount to be Paid</th><th>Amount Paid</th><th>Balance</th><th>Invoice</th><th>Bill</th><th>Status</th><th>Actions</th></tr></thead>
                        <tbody>
                            {billableRequirements.length === 0 ? <tr><td colSpan={11} className="pa-empty">No billable additional requirements found.</td></tr> : billableRequirements.map(r => {
                                const paid = number(r.amount_paid);
                                const balance = Math.max(0, number(r.outstanding_amount));
                                const linkedPayments = transactions.filter(t => Number(t.additional_requirement) === r.id && t.transaction_type === "PAYMENT");
                                const status = balance <= 0 ? "PAID" : r.due_date && r.due_date < today() ? "OVERDUE" : paid > 0 ? "PARTIALLY_PAID" : "PENDING";
                                return <tr key={r.id}>
                                    <td>{r.created_at?.slice(0, 10) || r.due_date || "—"}</td>
                                    <td><strong>{r.title}</strong></td>
                                    <td>{r.description || "Additional requirement"}</td>
                                    <td>{r.due_date || "—"}</td>
                                    <td><strong>{money(r.amount)}</strong></td>
                                    <td>{money(paid)}</td>
                                    <td><strong>{money(balance)}</strong></td>
                                    <td>{r.invoices?.length ? r.invoices.map(inv => <div key={inv.id}><strong>Invoice:</strong> <a className="pa-document-link" href={inv.invoice_url} target="_blank" rel="noreferrer" title={inv.invoice_name || `Invoice #${inv.id}`} aria-label={inv.invoice_name || `Invoice #${inv.id}`}><FileText size={17}/></a></div>) : r.invoice_url ? <div><strong>Invoice:</strong> <a className="pa-document-link" href={r.invoice_url} target="_blank" rel="noreferrer" title="View invoice" aria-label="View invoice"><FileText size={17}/></a></div> : null}{r.quotation_url && <div><strong>Quotation:</strong> <a className="pa-document-link" href={r.quotation_url} target="_blank" rel="noreferrer" title={r.quotation_name || "View quotation"} aria-label={r.quotation_name || "View quotation"}><FileText size={17}/></a></div>}{r.supporting_document_url && <div><strong>Supporting:</strong> <a className="pa-document-link" href={r.supporting_document_url} target="_blank" rel="noreferrer" title={r.supporting_document_name || "View document"} aria-label={r.supporting_document_name || "View document"}><FileText size={17}/></a></div>}{!r.invoices?.length && !r.invoice_url && !r.quotation_url && !r.supporting_document_url ? "—" : null}</td>
                                    <td>{linkedPayments.filter(t => t.receipt_url).length ? linkedPayments.filter(t => t.receipt_url).map(t => <div key={t.id}><a className="pa-document-link" href={t.receipt_url!} target="_blank" rel="noreferrer" title={t.receipt_name || `Payment bill #${t.id}`} aria-label={t.receipt_name || `Payment bill #${t.id}`}><FileText size={17}/></a></div>) : "—"}</td>
                                    <td><span className={`pa-status ${status.toLowerCase()}`}>{status.replaceAll("_", " ")}</span></td>
                                    <td className="pa-actions">{canManage && <><button type="button" title="Edit requirement" onClick={() => openEditRequirement(r)}><Pencil size={15}/></button><button type="button" title="Upload invoice" onClick={() => openInvoiceUpload("requirement", r.id, r.title)}><Upload size={15}/></button>{balance > 0 && <button type="button" title="Record payment / upload bill" onClick={() => openPayment("requirement", r.id, r.title, balance)}><CircleDollarSign size={16}/></button>}</>}</td>
                                </tr>;
                            })}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="pa-section">
                <div className="pa-section-heading">
                    <div>
                        <h2>3. Third-Party Services</h2>
                        <p>Products, vendor purchases, subscriptions and external services charged to this project are listed here.</p>
                    </div>
                    {canManage && <button className="pa-primary" onClick={() => openNewEntry("THIRD_PARTY")}><Plus size={16}/> Add Third-Party Service</button>}
                </div>
                <div className="pa-table-wrap">
                    <table>
                        <thead><tr><th>Date</th><th>Description</th><th>Details</th><th>Due Date</th><th>Amount to be Paid</th><th>Amount Paid</th><th>Balance</th><th>Invoice</th><th>Bill</th><th>Status</th><th>Actions</th></tr></thead>
                        <tbody>
                            {thirdParty.length === 0 ? <tr><td colSpan={11} className="pa-empty">No third-party services recorded.</td></tr> : thirdParty.map(e => (
                                <tr key={e.id}>
                                    <td>{e.entry_date || "—"}</td>
                                    <td><strong>{e.title}</strong></td>
                                    <td>{e.description || "—"}<small>Vendor: {e.vendor_name || "—"}</small></td>
                                    <td>{e.due_date || "—"}</td>
                                    <td><strong>{money(e.amount_to_pay)}</strong></td>
                                    <td>{money(e.amount_paid)}</td>
                                    <td><strong>{money(e.balance_due)}</strong></td>
                                    <td>{e.invoices?.length ? e.invoices.map(inv => <div key={inv.id}><a className="pa-document-link" href={inv.invoice_url} target="_blank" rel="noreferrer" title={inv.invoice_name || "Invoice"} aria-label={inv.invoice_name || "Invoice"}><FileText size={17}/></a></div>) : e.invoice_url ? <a className="pa-document-link" href={e.invoice_url} target="_blank" rel="noreferrer" title="View invoice" aria-label="View invoice"><FileText size={17}/></a> : "—"}</td>
                                    <td>{e.payments?.some(pay => pay.bill_url) ? e.payments.filter(pay => pay.bill_url).map(pay => <div key={pay.id}><a className="pa-document-link" href={pay.bill_url!} target="_blank" rel="noreferrer" title={pay.bill_name || `Payment bill #${pay.id}`} aria-label={pay.bill_name || `Payment bill #${pay.id}`}><FileText size={17}/></a></div>) : "—"}</td>
                                    <td><span className={`pa-status ${e.status.toLowerCase()}`}>{e.status.replaceAll("_", " ")}</span></td>
                                    <td className="pa-actions">{canManage && <><button type="button" title="Edit product / expense" onClick={() => openEditEntry(e)}><Pencil size={15}/></button><button type="button" title="Upload invoice" onClick={() => openInvoiceUpload("entry", e.id, e.title)}><Upload size={15}/></button>{number(e.balance_due) > 0 && <button type="button" title="Record payment / upload bill" onClick={() => openPayment("entry", e.id, e.title, number(e.balance_due))}><CircleDollarSign size={16}/></button>}</>}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="pa-section">
                <div className="pa-section-heading">
                    <div>
                        <h2>4. Total Transaction History</h2>
                        <p>Chronological record of obligations, partial payments, receipts and expenses.</p>
                    </div>
                </div>
                <div className="pa-table-wrap">
                    <table>
                        <thead><tr><th>Date</th><th>Description</th><th>Details</th><th>Due Date</th><th>Amount to be Paid</th><th>Amount Paid</th><th>Balance</th><th>Invoice</th><th>Bill</th><th>Status</th></tr></thead>
                        <tbody>
                            {history.length === 0 ? <tr><td colSpan={10} className="pa-empty">No account history available.</td></tr> : visibleHistory.map(row => (
                                <tr key={row.id}>
                                    <td>{row.date || "—"}</td>
                                    <td><strong>{row.title}</strong></td>
                                    <td>{row.type}</td>
                                    <td>{row.dueDate || "—"}</td>
                                    <td>{row.amount ? money(row.amount) : "—"}</td>
                                    <td>{row.paid ? money(row.paid) : "—"}</td>
                                    <td>{row.balance === null ? "—" : money(row.balance)}</td>
                                    <td>{row.invoice ? <a className="pa-document-link" href={row.invoice} target="_blank" rel="noreferrer" title={row.invoiceName || "Open invoice"} aria-label={row.invoiceName || "Open invoice"}><FileText size={17}/></a> : "—"}</td>
                                    <td>{row.bill ? <a className="pa-document-link" href={row.bill} target="_blank" rel="noreferrer" title={row.billName || "Open bill or receipt"} aria-label={row.billName || "Open bill or receipt"}><FileText size={17}/></a> : "—"}</td>
                                    <td><span className={`pa-status ${row.status.toLowerCase()}`}>{row.status.replaceAll("_", " ")}</span></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {history.length > 0 && (
                    <div className="pa-pagination" style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "16px", width: "100%", marginTop: "16px" }}>
                        <span>Showing {historyPage * HISTORY_PAGE_SIZE + 1}–{Math.min((historyPage + 1) * HISTORY_PAGE_SIZE, history.length)} of {history.length} entries</span>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                            <button type="button" className="pa-secondary" disabled={historyPage === 0} onClick={() => setHistoryPage(page => Math.max(0, page - 1))}>Previous</button>
                            <span>Page {historyPage + 1} of {historyPageCount}</span>
                            <button type="button" className="pa-secondary" disabled={historyPage + 1 >= historyPageCount} onClick={() => setHistoryPage(page => Math.min(historyPageCount - 1, page + 1))}>Next</button>
                        </div>
                    </div>
                )}
            </section>

            {showEntryForm && <div className="pa-overlay"><form className="pa-modal" onSubmit={submitEntry}><div className="pa-modal-head"><div><h3>{editingEntry ? "Edit Third-Party Service" : "Add Third-Party Service"}</h3><p>Enter the product or service details and vendor information.</p></div><button type="button" onClick={resetEntryForm}><X/></button></div><label>Description / Title<input value={entryTitle} onChange={e => setEntryTitle(e.target.value)} required/></label><label>Details<textarea value={entryDescription} onChange={e => setEntryDescription(e.target.value)} rows={3}/></label>{entryType === "THIRD_PARTY" && <label>Vendor Name<input value={vendorName} onChange={e => setVendorName(e.target.value)} required/></label>}<div className="pa-form-grid"><label>Date<input type="date" value={entryDate} onChange={e => setEntryDate(e.target.value)} required/></label><label>Due Date<input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)}/></label></div><label>Amount to be Paid<input type="number" min="0.01" step="0.01" value={entryAmount} onChange={e => setEntryAmount(e.target.value)} required/></label><div className="pa-modal-actions"><button type="button" className="pa-secondary" onClick={resetEntryForm}>Cancel</button><button className="pa-primary" disabled={saving}>{saving ? "Saving..." : "Save Entry"}</button></div></form></div>}

            {paymentTarget && <div className="pa-overlay"><form className="pa-modal" onSubmit={submitPayment}><div className="pa-modal-head"><div><h3>Record Payment / Upload Bill</h3><p>{paymentTarget.label} · Remaining balance {money(paymentTarget.balance)}. Enter only the new amount received in this payment; previous payments remain in transaction history.</p></div><button type="button" onClick={() => setPaymentTarget(null)}><X/></button></div><label>Payment Date<input type="date" value={paymentDate} onChange={e => setPaymentDate(e.target.value)} required/></label><label>New Payment Amount<input type="number" min="0.01" max={paymentTarget.balance} step="0.01" value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} required/></label><label>Description / Reference<input value={paymentDescription} onChange={e => setPaymentDescription(e.target.value)} placeholder="Payment reference or remarks"/></label><label>Payment Bill / Receipt (optional)<input type="file" onChange={e => setBillFile(e.target.files?.[0] || null)}/><small>Upload the bill or receipt for this payment. Upload the invoice separately from the relevant table.</small></label><div className="pa-modal-actions"><button type="button" className="pa-secondary" onClick={() => setPaymentTarget(null)}>Cancel</button><button className="pa-primary" disabled={saving}>{saving ? "Saving..." : "Record Payment"}</button></div></form></div>}

            {milestoneEdit && <div className="pa-overlay"><form className="pa-modal" onSubmit={submitMilestoneEdit}><div className="pa-modal-head"><div><h3>Edit Milestone {milestoneEdit.phase_number}</h3><p>Milestone names and phases are fixed.</p></div><button type="button" onClick={() => setMilestoneEdit(null)}><X/></button></div><label>Milestone Description<textarea value={milestoneDescription} onChange={e => setMilestoneDescription(e.target.value)} rows={3}/></label><label>Amount to be Paid<input type="number" min="0.01" step="0.01" value={milestoneAmount} onChange={e => setMilestoneAmount(e.target.value)} required/></label><label>Due Date<input type="date" value={milestoneDueDate} onChange={e => setMilestoneDueDate(e.target.value)} required/></label><div className="pa-modal-actions"><button type="button" className="pa-secondary" onClick={() => setMilestoneEdit(null)}>Cancel</button><button className="pa-primary" disabled={saving}>{saving ? "Saving..." : "Update Milestone"}</button></div></form></div>}

            {showRequirementForm && <div className="pa-overlay"><form className="pa-modal" onSubmit={submitRequirement}><div className="pa-modal-head"><div><h3>{editingRequirement ? "Edit Additional Client Requirement" : "Add Additional Client Requirement"}</h3><p>Record extra work requested after the original project confirmation.</p></div><button type="button" onClick={() => { setShowRequirementForm(false); setEditingRequirement(null); }}><X/></button></div><label>Requirement Title<input value={requirementTitle} onChange={e => setRequirementTitle(e.target.value)} required/></label><label>Description<textarea value={requirementDescription} onChange={e => setRequirementDescription(e.target.value)} rows={3} required/></label><label>Amount<input type="number" min="0.01" step="0.01" value={requirementAmount} onChange={e => setRequirementAmount(e.target.value)} required/></label><label>Due Date<input type="date" value={requirementDueDate} onChange={e => setRequirementDueDate(e.target.value)}/></label><label>Quotation PDF<input type="file" accept="application/pdf" onChange={e => setQuotationFile(e.target.files?.[0] || null)}/></label><label>Supporting Document<input type="file" onChange={e => setRequirementSupportingFile(e.target.files?.[0] || null)}/></label><div className="pa-modal-actions"><button type="button" className="pa-secondary" onClick={() => { setShowRequirementForm(false); setEditingRequirement(null); }}>Cancel</button><button className="pa-primary" disabled={saving}>{saving ? "Saving..." : editingRequirement ? "Save Changes" : "Add Requirement"}</button></div></form></div>}


            {invoiceTarget && <div className="pa-overlay"><form className="pa-modal" onSubmit={submitAttachedInvoice}><div className="pa-modal-head"><div><h3>Upload Invoice</h3><p>{invoiceTarget.label} · Invoice documents do not change the amount due.</p></div><button type="button" onClick={() => setInvoiceTarget(null)}><X/></button></div><label>Description / Reference<input value={attachedInvoiceDescription} onChange={e => setAttachedInvoiceDescription(e.target.value)} /></label><div className="pa-form-grid"><label>Invoice Date<input type="date" value={attachedInvoiceDate} onChange={e => setAttachedInvoiceDate(e.target.value)} required /></label><label>Due Date<input type="date" value={attachedInvoiceDueDate} onChange={e => setAttachedInvoiceDueDate(e.target.value)} /></label></div><label>Invoice Document<input type="file" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.csv,.txt" onChange={e => setAttachedInvoiceFile(e.target.files?.[0] || null)} required /></label><div className="pa-modal-actions"><button type="button" className="pa-secondary" onClick={() => setInvoiceTarget(null)}>Cancel</button><button className="pa-primary" disabled={saving}>{saving ? "Uploading..." : "Upload Invoice"}</button></div></form></div>}
        </main>
    );
}
