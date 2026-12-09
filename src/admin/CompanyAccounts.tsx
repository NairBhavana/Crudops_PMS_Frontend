import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { Download, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import * as XLSX from "xlsx";
import { API_URLS, getAuthHeaders } from "../api";
import "./ProjectAccounts.css";

type RowKind = "milestone" | "requirement";
type Section = "income" | "expenses" | "pending" | "balance";
type PeriodMode = "all" | "month" | "quarter" | "range";
interface PeriodFilter { mode: PeriodMode; month: string; year: string; quarter: string; fromDate: string; toDate: string; }

interface Project { id: number; project_name: string; client_company_name?: string; }
interface Milestone { id: number; phase_number: number; title: string; description?: string; amount: string | number; amount_paid?: string | number; due_date?: string; created_at?: string; }
interface Transaction { id: number; transaction_type: string; amount: string | number; milestone?: number | null; transaction_date?: string; }
interface Requirement { id: number; title: string; description?: string; amount: string | number; amount_paid: string | number; outstanding_amount: string | number; due_date?: string | null; created_at?: string | null; }
interface ProjectAccounts { project: Project; milestones: Milestone[]; transactions: Transaction[]; requirements: Requirement[]; }
interface IncomeRow { key: string; projectId: number; projectName: string; kind: RowKind; recordId: number; title: string; description: string; date: string; dueDate: string; amount: number; paid: number; balance: number; }
interface CompanyExpense { id: number; title: string; category: string; expense_date: string; amount: string | number; }

const n = (value: string | number | null | undefined) => Number(value || 0);
const money = (value: number) => `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const list = <T,>(value: any): T[] => Array.isArray(value) ? value : value?.results || [];
const today = () => new Date().toISOString().slice(0, 10);
const errorMessage = (data: any, fallback: string) => {
    if (typeof data?.detail === "string") return data.detail;
    if (typeof data?.error === "string") return data.error;
    if (data && typeof data === "object") return Object.entries(data).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : String(value)}`).join(" | ");
    return fallback;
};
const monthLabel = (ym: string) => ym ? new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" }) : "No date";
const quarterOf = (date: string) => Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1;

// Company-level endpoints (derived from the projects URL so it works with any host/prefix)
const API_ROOT = String(API_URLS.PROJECTS).replace(/projects\/?$/, "");
const EXPENSES_URL = `${API_ROOT}company-expenses/`;
const CATEGORIES_URL = `${API_ROOT}company-expense-categories/`;

const PAGE_SIZE = 5;
const NEW_CATEGORY = "__new__";

export default function CompanyAccounts() {
    const role = localStorage.getItem("role") || "";
    const canManage = role === "SUPER_ADMIN";

    const [accounts, setAccounts] = useState<ProjectAccounts[]>([]);
    const [expenses, setExpenses] = useState<CompanyExpense[]>([]);
    const [categories, setCategories] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [tablePages, setTablePages] = useState<Record<Section, number>>({ income: 1, expenses: 1, pending: 1, balance: 1 });

    // Each table has an independent date filter.
    const initialFilter = (): PeriodFilter => ({
        mode: "all", month: today().slice(0, 7), year: String(new Date().getFullYear()),
        quarter: String(quarterOf(today())), fromDate: "", toDate: "",
    });
    const [filters, setFilters] = useState<Record<Section, PeriodFilter>>({
        income: initialFilter(), expenses: initialFilter(), pending: initialFilter(), balance: initialFilter(),
    });

    // income edit modal
    const [editing, setEditing] = useState<IncomeRow | null>(null);
    const [description, setDescription] = useState("");
    const [amount, setAmount] = useState("");
    const [dueDate, setDueDate] = useState("");
    const [title, setTitle] = useState("");

    // expense modal
    const [expenseOpen, setExpenseOpen] = useState(false);
    const [expenseId, setExpenseId] = useState<number | null>(null);
    const [expTitle, setExpTitle] = useState("");
    const [expCategory, setExpCategory] = useState("");
    const [newCategory, setNewCategory] = useState("");
    const [expDate, setExpDate] = useState(today());
    const [expAmount, setExpAmount] = useState("");

    const load = useCallback(async () => {
        setLoading(true); setError("");
        try {
            const response = await fetch(API_URLS.PROJECTS, { headers: getAuthHeaders() });
            const projectData = await response.json().catch(() => null);
            if (!response.ok) throw new Error(errorMessage(projectData, "Unable to load projects."));
            const projects = list<Project>(projectData);

            const results = await Promise.all(projects.map(async (project): Promise<ProjectAccounts> => {
                const base = `${API_URLS.PROJECTS}${project.id}/accounts/`;
                const [milestoneRes, transactionRes, requirementRes] = await Promise.all([
                    fetch(`${base}milestones/`, { headers: getAuthHeaders() }),
                    fetch(`${base}transactions/`, { headers: getAuthHeaders() }),
                    fetch(`${base}additional-requirements/`, { headers: getAuthHeaders() }),
                ]);
                const [milestoneData, transactionData, requirementData] = await Promise.all([
                    milestoneRes.json().catch(() => null),
                    transactionRes.json().catch(() => null),
                    requirementRes.json().catch(() => null),
                ]);
                if (!milestoneRes.ok) throw new Error(`Unable to load accounts for ${project.project_name}.`);
                return {
                    project,
                    milestones: list<Milestone>(milestoneData).filter(item => [1, 2, 3].includes(Number(item.phase_number))),
                    transactions: transactionRes.ok ? list<Transaction>(transactionData) : [],
                    requirements: requirementRes.ok ? list<Requirement>(requirementData) : [],
                };
            }));
            setAccounts(results);

            const [expenseRes, categoryRes] = await Promise.all([
                fetch(EXPENSES_URL, { headers: getAuthHeaders() }),
                fetch(CATEGORIES_URL, { headers: getAuthHeaders() }),
            ]);
            const [expenseData, categoryData] = await Promise.all([
                expenseRes.json().catch(() => null),
                categoryRes.json().catch(() => null),
            ]);
            if (!expenseRes.ok) throw new Error(errorMessage(expenseData, "Unable to load company expenses."));
            const expenseList = list<any>(expenseData).map((e): CompanyExpense => ({
                ...e,
                category: typeof e.category === "string" ? e.category : e.category?.name || e.category_name || "",
            }));
            setExpenses(expenseList);
            const fromApi = categoryRes.ok ? list<any>(categoryData).map(c => (typeof c === "string" ? c : c.name)) : [];
            setCategories(Array.from(new Set([...fromApi, ...expenseList.map(e => e.category)].filter(Boolean))).sort());
        } catch (e) { setError(e instanceof Error ? e.message : "Unable to load company accounts."); }
        finally { setLoading(false); }
    }, []);

    useEffect(() => { if (canManage) void load(); else { setError("You do not have permission to access company accounts."); setLoading(false); } }, [canManage, load]);

    const updateFilter = (section: Section, changes: Partial<PeriodFilter>) => {
        setFilters(previous => ({ ...previous, [section]: { ...previous[section], ...changes } }));
        setTablePages(previous => ({ ...previous, [section]: 1 }));
    };

    const inPeriod = (date: string, filter: PeriodFilter) => {
        if (filter.mode === "all") return true;
        if (!date) return false;
        if (filter.mode === "month") return date.slice(0, 7) === filter.month;
        if (filter.mode === "quarter") return date.slice(0, 4) === filter.year && String(quarterOf(date)) === filter.quarter;
        if (date.length === 7) {
            return (!filter.fromDate || date >= filter.fromDate.slice(0, 7)) && (!filter.toDate || date <= filter.toDate.slice(0, 7));
        }
        return (!filter.fromDate || date >= filter.fromDate) && (!filter.toDate || date <= filter.toDate);
    };

    const periodLabel = (filter: PeriodFilter) => {
        if (filter.mode === "month") return monthLabel(filter.month);
        if (filter.mode === "quarter") return `Q${filter.quarter} ${filter.year}`;
        if (filter.mode === "range") return `${filter.fromDate || "start"} to ${filter.toDate || "today"}`;
        return "All time";
    };

    const renderTableFilter = (section: Section) => {
        const filter = filters[section];
        const field: CSSProperties = { display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#64748b" };
        const input: CSSProperties = { padding: "7px 9px", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "13px", background: "#fff" };
        return <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "9px", margin: "12px 0" }}>
            <label style={field}>Period<select style={input} value={filter.mode} onChange={e => updateFilter(section, { mode: e.target.value as PeriodMode })}>
                <option value="all">All time</option><option value="month">Monthly</option><option value="quarter">Quarterly</option><option value="range">Custom dates</option>
            </select></label>
            {filter.mode === "month" && <label style={field}>Month<input style={input} type="month" value={filter.month} onChange={e => updateFilter(section, { month: e.target.value })} /></label>}
            {filter.mode === "quarter" && <>
                <label style={field}>Quarter<select style={input} value={filter.quarter} onChange={e => updateFilter(section, { quarter: e.target.value })}><option value="1">Q1 (Jan–Mar)</option><option value="2">Q2 (Apr–Jun)</option><option value="3">Q3 (Jul–Sep)</option><option value="4">Q4 (Oct–Dec)</option></select></label>
                <label style={field}>Year<input style={{ ...input, width: "90px" }} type="number" min="2000" max="2100" value={filter.year} onChange={e => updateFilter(section, { year: e.target.value })} /></label>
            </>}
            {filter.mode === "range" && <>
                <label style={field}>From<input style={input} type="date" value={filter.fromDate} max={filter.toDate || undefined} onChange={e => updateFilter(section, { fromDate: e.target.value })} /></label>
                <label style={field}>To<input style={input} type="date" value={filter.toDate} min={filter.fromDate || undefined} onChange={e => updateFilter(section, { toDate: e.target.value })} /></label>
            </>}
            <span style={{ fontSize: "12px", color: "#64748b", paddingBottom: "8px" }}>Showing: <strong>{periodLabel(filter)}</strong></span>
        </div>;
    };

    // All income rows (milestones + additional requirements), before filtering
    const allIncome = useMemo(() => {
        const income: IncomeRow[] = [];
        accounts.forEach(({ project, milestones, transactions, requirements }) => {
            milestones.forEach(m => {
                const linked = transactions.filter(t => Number(t.milestone) === m.id && ["PAYMENT", "REFUND"].includes(t.transaction_type));
                const paid = linked.length
                    ? Math.max(0, linked.filter(t => t.transaction_type === "PAYMENT").reduce((s, t) => s + n(t.amount), 0) - linked.filter(t => t.transaction_type === "REFUND").reduce((s, t) => s + n(t.amount), 0))
                    : n(m.amount_paid);
                income.push({
                    key: `m-${project.id}-${m.id}`, projectId: project.id, projectName: project.project_name, kind: "milestone", recordId: m.id,
                    title: `Milestone ${m.phase_number}`, description: m.description || "Milestone payment",
                    date: m.due_date || m.created_at?.slice(0, 10) || "", dueDate: m.due_date || "",
                    amount: n(m.amount), paid, balance: Math.max(0, n(m.amount) - paid),
                });
            });
            requirements.forEach(r => income.push({
                key: `r-${project.id}-${r.id}`, projectId: project.id, projectName: project.project_name, kind: "requirement", recordId: r.id,
                title: r.title, description: r.description || "Additional client requirement",
                date: r.due_date || r.created_at?.slice(0, 10) || "", dueDate: r.due_date || "",
                amount: n(r.amount), paid: n(r.amount_paid), balance: Math.max(0, n(r.outstanding_amount)),
            }));
        });
        return income.sort((a, b) => a.projectName.localeCompare(b.projectName) || a.date.localeCompare(b.date));
    }, [accounts]);

    // Each table filters its own dataset independently.
    const incomeRows = useMemo(() => allIncome.filter(r => inPeriod(r.date, filters.income)), [allIncome, filters.income]);
    const pendingRows = useMemo(() => allIncome.filter(r => r.balance > 0 && inPeriod(r.dueDate || r.date, filters.pending)).sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999")), [allIncome, filters.pending]);
    const expenseRows = useMemo(() => expenses.filter(e => inPeriod(e.expense_date, filters.expenses)).sort((a, b) => b.expense_date.localeCompare(a.expense_date)), [expenses, filters.expenses]);

    const totals = useMemo(() => {
        const income = allIncome.reduce((s, r) => s + r.amount, 0);
        const expense = expenses.reduce((s, e) => s + n(e.amount), 0);
        const pending = allIncome.filter(r => r.balance > 0).reduce((s, r) => s + r.balance, 0);
        return { income, expense, pending, balance: income - expense };
    }, [allIncome, expenses]);

    // Monthly income and expenses for the independently filtered balance table.
    const balanceRows = useMemo(() => {
        const map = new Map<string, { income: number; expense: number }>();
        allIncome.filter(r => inPeriod(r.date, filters.balance)).forEach(r => { const k = r.date.slice(0, 7); if (!k) return; const v = map.get(k) || { income: 0, expense: 0 }; v.income += r.amount; map.set(k, v); });
        expenses.filter(e => inPeriod(e.expense_date, filters.balance)).forEach(e => { const k = e.expense_date.slice(0, 7); const v = map.get(k) || { income: 0, expense: 0 }; v.expense += n(e.amount); map.set(k, v); });
        return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([ym, v]) => ({ ym, income: v.income, expense: v.expense, balance: v.income - v.expense }));
    }, [allIncome, expenses, filters.balance]);

    const tableTotals = {
        income: incomeRows.reduce((sum, row) => sum + row.amount, 0),
        expenses: expenseRows.reduce((sum, row) => sum + n(row.amount), 0),
        pending: pendingRows.reduce((sum, row) => sum + row.balance, 0),
        balanceIncome: balanceRows.reduce((sum, row) => sum + row.income, 0),
        balanceExpense: balanceRows.reduce((sum, row) => sum + row.expense, 0),
    };
    const tableTotalsBalance = tableTotals.balanceIncome - tableTotals.balanceExpense;

    /* ---------- income edit ---------- */
    const openEdit = (row: IncomeRow) => {
        setEditing(row); setDescription(row.description); setAmount(String(row.amount)); setDueDate(row.dueDate); setTitle(row.title); setError("");
    };
    const closeEdit = () => setEditing(null);

    const saveEdit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!editing || Number(amount) <= 0) { setError("Enter a valid amount."); return; }
        const base = `${API_URLS.PROJECTS}${editing.projectId}/accounts/`;
        let url = ""; let body: BodyInit; const headers: Record<string, string> = { ...getAuthHeaders() } as Record<string, string>;
        if (editing.kind === "milestone") {
            url = `${base}milestones/${editing.recordId}/`;
            headers["Content-Type"] = "application/json";
            body = JSON.stringify({ description, amount: Number(amount).toFixed(2), due_date: dueDate });
        } else {
            url = `${base}additional-requirements/${editing.recordId}/`;
            const form = new FormData();
            form.append("title", title.trim()); form.append("description", description); form.append("amount", Number(amount).toFixed(2)); form.append("due_date", dueDate);
            body = form;
            Object.keys(headers).forEach(key => { if (key.toLowerCase() === "content-type") delete headers[key]; });
        }
        try {
            setSaving(true); setError(""); setSuccess("");
            const response = await fetch(url, { method: "PATCH", headers, body });
            const data = await response.json().catch(() => null);
            if (!response.ok) throw new Error(errorMessage(data, "Unable to update account record."));
            closeEdit(); setSuccess("Account details updated successfully."); await load();
        } catch (e) { setError(e instanceof Error ? e.message : "Unable to update account record."); }
        finally { setSaving(false); }
    };

    /* ---------- company expenses (add / edit / delete) ---------- */
    const openExpense = (expense?: CompanyExpense) => {
        setExpenseId(expense?.id ?? null);
        setExpTitle(expense?.title || "");
        setExpCategory(expense?.category || "");
        setNewCategory("");
        setExpDate(expense?.expense_date || today());
        setExpAmount(expense ? String(n(expense.amount)) : "");
        setError(""); setExpenseOpen(true);
    };
    const closeExpense = () => setExpenseOpen(false);

    const saveExpense = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const categoryName = (expCategory === NEW_CATEGORY ? newCategory : expCategory).trim();
        if (!expTitle.trim()) { setError("Enter a title."); return; }
        if (!categoryName) { setError("Select or add a category."); return; }
        if (Number(expAmount) <= 0) { setError("Enter a valid amount."); return; }
        const headers = { ...getAuthHeaders(), "Content-Type": "application/json" } as Record<string, string>;
        try {
            setSaving(true); setError(""); setSuccess("");
            if (expCategory === NEW_CATEGORY && !categories.some(c => c.toLowerCase() === categoryName.toLowerCase())) {
                const catRes = await fetch(CATEGORIES_URL, { method: "POST", headers, body: JSON.stringify({ name: categoryName }) });
                if (!catRes.ok) throw new Error(errorMessage(await catRes.json().catch(() => null), "Unable to add category."));
            }
            const response = await fetch(expenseId ? `${EXPENSES_URL}${expenseId}/` : EXPENSES_URL, {
                method: expenseId ? "PATCH" : "POST", headers,
                body: JSON.stringify({ title: expTitle.trim(), category: categoryName, expense_date: expDate, amount: Number(expAmount).toFixed(2) }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) throw new Error(errorMessage(data, "Unable to save expense."));
            closeExpense(); setSuccess(expenseId ? "Expense updated successfully." : "Expense added successfully."); await load();
        } catch (e) { setError(e instanceof Error ? e.message : "Unable to save expense."); }
        finally { setSaving(false); }
    };

    const deleteExpense = async (expense: CompanyExpense) => {
        if (!window.confirm(`Delete expense "${expense.title}"?`)) return;
        try {
            setError(""); setSuccess("");
            const response = await fetch(`${EXPENSES_URL}${expense.id}/`, { method: "DELETE", headers: getAuthHeaders() });
            if (!response.ok) throw new Error(errorMessage(await response.json().catch(() => null), "Unable to delete expense."));
            setSuccess("Expense deleted."); await load();
        } catch (e) { setError(e instanceof Error ? e.message : "Unable to delete expense."); }
    };

    /* ---------- Excel exports ---------- */
    const exportTable = (section: Section) => {
        const wb = XLSX.utils.book_new();
        let rows: Record<string, string | number>[] = [];
        let sheetName: string = section;
        if (section === "income") {
            rows = incomeRows.map(r => ({ Project: r.projectName, Title: r.title, Description: r.description, Date: r.date, "Due Date": r.dueDate, Amount: r.amount, Paid: r.paid, Balance: r.balance }));
            sheetName = "Income";
        } else if (section === "expenses") {
            rows = expenseRows.map(e => ({ Title: e.title, Category: e.category, Date: e.expense_date, Amount: n(e.amount) }));
            sheetName = "Expenses";
        } else if (section === "pending") {
            rows = pendingRows.map(r => ({ Project: r.projectName, Title: r.title, "Due Date": r.dueDate, Amount: r.amount, Paid: r.paid, "Balance to Receive": r.balance }));
            sheetName = "Income Pending";
        } else {
            rows = balanceRows.map(r => ({ Month: monthLabel(r.ym), Income: r.income, Expense: r.expense, Balance: r.balance }));
            sheetName = "Income - Expense";
        }
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheetName);
        const suffix = periodLabel(filters[section]).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
        XLSX.writeFile(wb, `company-${section}-${suffix}.xlsx`);
    };

    const exportSheet = () => {
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
            ["Company Accounts"], ["Generated on", today()], [],
            ["Total Income (All time)", totals.income], ["Total Expense (All time)", totals.expense],
            ["Income Pending (All time)", totals.pending], ["Current Balance", totals.balance],
        ]), "Summary");
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(incomeRows.map(r => ({ Project: r.projectName, Title: r.title, Description: r.description, Date: r.date, "Due Date": r.dueDate, Amount: r.amount, Paid: r.paid, Balance: r.balance }))), "Income");
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expenseRows.map(e => ({ Title: e.title, Category: e.category, Date: e.expense_date, Amount: n(e.amount) }))), "Expenses");
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pendingRows.map(r => ({ Project: r.projectName, Title: r.title, "Due Date": r.dueDate, Amount: r.amount, Paid: r.paid, "Balance to Receive": r.balance }))), "Income Pending");
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(balanceRows.map(r => ({ Month: monthLabel(r.ym), Income: r.income, Expense: r.expense, Balance: r.balance }))), "Income - Expense");
        XLSX.writeFile(wb, "company-accounts-all-tables.xlsx");
    };

    /* ---------- pagination helper ---------- */
    const paginate = <T,>(items: T[], section: Section) => {
        const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
        const currentPage = Math.min(tablePages[section], totalPages);
        const pageItems = items.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
        const changePage = (next: number) => setTablePages(prev => ({ ...prev, [section]: Math.max(1, Math.min(totalPages, next)) }));
        const pager = items.length > 0 && (
            <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "10px", marginTop: "12px" }}>
                <span style={{ fontSize: "13px", color: "#64748b" }}>Page {currentPage} of {totalPages} · {items.length} records</span>
                <button type="button" className="pa-secondary" onClick={() => changePage(currentPage - 1)} disabled={currentPage === 1}>Previous</button>
                <button type="button" className="pa-secondary" onClick={() => changePage(currentPage + 1)} disabled={currentPage === totalPages}>Next</button>
            </div>
        );
        return { pageItems, pager };
    };

    const incomePage = paginate(incomeRows, "income");
    const expensePage = paginate(expenseRows, "expenses");
    const pendingPage = paginate(pendingRows, "pending");
    const balancePage = paginate(balanceRows, "balance");

    if (!canManage) return <main className="pa-page"><p className="pa-error">You do not have permission to access company accounts.</p></main>;
    if (loading) return <main className="pa-page"><div className="pa-loading"><RefreshCw className="pa-spin" /> Loading company accounts...</div></main>;

    return <main className="pa-page">
    <header className="pa-header">
        <div className="pa-title"></div>
        <button
            type="button"
            className="pa-secondary"
            onClick={exportSheet}
        >
        <Download size={15} /> Export All
        </button>
    </header>

        {error && <div className="pa-alert error">{error}<button type="button" onClick={() => setError("")}><X size={15} /></button></div>}
        {success && <div className="pa-alert success">{success}<button type="button" onClick={() => setSuccess("")}><X size={15} /></button></div>}

        {/* Overall company totals (all time) */}
        <section className="pa-summary">
            <article><span>Total Income</span><strong className="positive">{money(totals.income)}</strong></article>
            <article><span>Total Expense</span><strong>{money(totals.expense)}</strong></article>
            <article><span>Income Pending (Balance to Receive)</span><strong className="negative">{money(totals.pending)}</strong></article>
            <article><span>Current Balance (Income − Expense)</span><strong className={totals.balance >= 0 ? "positive" : "negative"}>{money(totals.balance)}</strong></article>
        </section>

        {/* 1. Income */}
        <section className="pa-section">
            <div className="pa-section-heading"><div><h2>1. Total Income</h2><p>Milestones and additional requirements from all projects.</p></div><button type="button" className="pa-secondary" onClick={() => exportTable("income")}><Download size={15} /> Export Excel</button></div>
            {renderTableFilter("income")}
            <div className="pa-table-wrap"><table>
                <thead><tr><th>Project</th><th>Title</th><th>Description</th><th>Date</th><th>Amount</th><th>Actions</th></tr></thead>
                <tbody>
                    {incomeRows.length === 0
                        ? <tr><td colSpan={6} className="pa-empty">No income found for this period.</td></tr>
                        : incomePage.pageItems.map(row => <tr key={row.key}>
                            <td><strong>{row.projectName}</strong><small>{row.kind === "milestone" ? "Milestone" : "Additional requirement"}</small></td>
                            <td><strong>{row.title}</strong></td>
                            <td>{row.description || "—"}</td>
                            <td>{row.date || "—"}</td>
                            <td><strong>{money(row.amount)}</strong></td>
                            <td className="pa-actions"><button type="button" title="Edit" onClick={() => openEdit(row)}><Pencil size={15} /></button></td>
                        </tr>)}
                </tbody>
                {incomeRows.length > 0 && <tfoot><tr><td colSpan={4}><strong>Total</strong></td><td colSpan={2}><strong>{money(tableTotals.income)}</strong></td></tr></tfoot>}
            </table></div>
            {incomePage.pager}
        </section>

        {/* 2. Expenses */}
        <section className="pa-section">
            <div className="pa-section-heading">
                <div><h2>2. Total Expense</h2><p>Company expenses added by the admin.</p></div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}><button type="button" className="pa-secondary" onClick={() => exportTable("expenses")}><Download size={15} /> Export Excel</button><button type="button" className="pa-primary" onClick={() => openExpense()}><Plus size={16} /> Add Expense</button></div>
            </div>
            {renderTableFilter("expenses")}
            <div className="pa-table-wrap"><table>
                <thead><tr><th>Title</th><th>Category</th><th>Date</th><th>Amount</th><th>Actions</th></tr></thead>
                <tbody>
                    {expenseRows.length === 0
                        ? <tr><td colSpan={5} className="pa-empty">No expenses found for this period.</td></tr>
                        : expensePage.pageItems.map(e => <tr key={e.id}>
                            <td><strong>{e.title}</strong></td>
                            <td>{e.category || "—"}</td>
                            <td>{e.expense_date}</td>
                            <td><strong>{money(n(e.amount))}</strong></td>
                            <td className="pa-actions">
                                <button type="button" title="Edit" onClick={() => openExpense(e)}><Pencil size={15} /></button>
                                <button type="button" title="Delete" onClick={() => void deleteExpense(e)}><Trash2 size={15} /></button>
                            </td>
                        </tr>)}
                </tbody>
                {expenseRows.length > 0 && <tfoot><tr><td colSpan={3}><strong>Total</strong></td><td colSpan={2}><strong>{money(tableTotals.expenses)}</strong></td></tr></tfoot>}
            </table></div>
            {expensePage.pager}
        </section>

        {/* 3. Income pending */}
        <section className="pa-section">
            <div className="pa-section-heading"><div><h2>3. Income Pending</h2><p>Balance still to be received from clients.</p></div><button type="button" className="pa-secondary" onClick={() => exportTable("pending")}><Download size={15} /> Export Excel</button></div>
            {renderTableFilter("pending")}
            <div className="pa-table-wrap"><table>
                <thead><tr><th>Project</th><th>Title</th><th>Due Date</th><th>Amount</th><th>Paid</th><th>Balance to Receive</th></tr></thead>
                <tbody>
                    {pendingRows.length === 0
                        ? <tr><td colSpan={6} className="pa-empty">No pending income for this period.</td></tr>
                        : pendingPage.pageItems.map(row => <tr key={row.key}>
                            <td><strong>{row.projectName}</strong></td>
                            <td><strong>{row.title}</strong><small>{row.kind === "milestone" ? "Milestone" : "Additional requirement"}</small></td>
                            <td>{row.dueDate || "—"}</td>
                            <td>{money(row.amount)}</td>
                            <td>{money(row.paid)}</td>
                            <td><strong>{money(row.balance)}</strong></td>
                        </tr>)}
                </tbody>
                {pendingRows.length > 0 && <tfoot><tr><td colSpan={5}><strong>Total pending</strong></td><td><strong>{money(tableTotals.pending)}</strong></td></tr></tfoot>}
            </table></div>
            {pendingPage.pager}
        </section>

        {/* 4. Current balance */}
        <section className="pa-section">
            <div className="pa-section-heading"><div><h2>4. Current Balance</h2><p>Income minus expense, month by month.</p></div><button type="button" className="pa-secondary" onClick={() => exportTable("balance")}><Download size={15} /> Export Excel</button></div>
            {renderTableFilter("balance")}
            <div className="pa-table-wrap"><table>
                <thead><tr><th>Month</th><th>Income</th><th>Expense</th><th>Balance</th></tr></thead>
                <tbody>
                    {balanceRows.length === 0
                        ? <tr><td colSpan={4} className="pa-empty">No data found for this period.</td></tr>
                        : balancePage.pageItems.map(r => <tr key={r.ym}>
                            <td><strong>{monthLabel(r.ym)}</strong></td>
                            <td>{money(r.income)}</td>
                            <td>{money(r.expense)}</td>
                            <td><strong className={r.balance >= 0 ? "positive" : "negative"}>{money(r.balance)}</strong></td>
                        </tr>)}
                </tbody>
                {balanceRows.length > 0 && <tfoot><tr><td><strong>Total</strong></td><td><strong>{money(tableTotals.balanceIncome)}</strong></td><td><strong>{money(tableTotals.balanceExpense)}</strong></td><td><strong className={tableTotalsBalance >= 0 ? "positive" : "negative"}>{money(tableTotalsBalance)}</strong></td></tr></tfoot>}
            </table></div>
            {balancePage.pager}
        </section>

        {/* Income edit modal */}
        {editing && <div className="pa-overlay"><form className="pa-modal" onSubmit={saveEdit}>
            <div className="pa-modal-head"><div><h3>Edit Account Details</h3><p>{editing.projectName} · {editing.title}</p></div><button type="button" onClick={closeEdit}><X /></button></div>
            {editing.kind === "requirement" && <label>Title<input value={title} onChange={e => setTitle(e.target.value)} required /></label>}
            <label>Description (Optional)<textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} placeholder="Add an optional description" /></label>
            <label>Amount<input type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} required /></label>
            <label>Due Date<input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} /></label>
            <div className="pa-modal-actions"><button type="button" className="pa-secondary" onClick={closeEdit}>Cancel</button><button className="pa-primary" disabled={saving}>{saving ? "Saving..." : "Save Changes"}</button></div>
        </form></div>}

        {/* Expense add/edit modal */}
        {expenseOpen && <div className="pa-overlay"><form className="pa-modal" onSubmit={saveExpense}>
            <div className="pa-modal-head"><div><h3>{expenseId ? "Edit Expense" : "Add Expense"}</h3><p>Company expense</p></div><button type="button" onClick={closeExpense}><X /></button></div>
            <label>Title<input value={expTitle} onChange={e => setExpTitle(e.target.value)} required /></label>
            <label>Category
                <select value={expCategory} onChange={e => setExpCategory(e.target.value)} required>
                    <option value="" disabled>Select category</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                    <option value={NEW_CATEGORY}>+ Add new category</option>
                </select>
            </label>
            {expCategory === NEW_CATEGORY && <label>New Category Name<input value={newCategory} onChange={e => setNewCategory(e.target.value)} placeholder="e.g. Office Rent" required /></label>}
            <label>Date<input type="date" value={expDate} onChange={e => setExpDate(e.target.value)} required /></label>
            <label>Amount<input type="number" min="0.01" step="0.01" value={expAmount} onChange={e => setExpAmount(e.target.value)} required /></label>
            <div className="pa-modal-actions"><button type="button" className="pa-secondary" onClick={closeExpense}>Cancel</button><button className="pa-primary" disabled={saving}>{saving ? "Saving..." : expenseId ? "Save Changes" : "Add Expense"}</button></div>
        </form></div>}
    </main>;
}