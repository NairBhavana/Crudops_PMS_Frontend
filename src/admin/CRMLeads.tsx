import { useEffect, useState } from "react";
import "./CRMLeads.css";

/* ------------------------------------------------------------------
   Dropdown values
------------------------------------------------------------------ */

export const LEAD_STATUS_OPTIONS = [
    "New",
    "Contacted",
    "Qualified",
    "Follow-up",
    "Negotiation",
    "On Hold",
    "Won",
    "Lost",
];

export const PROPOSAL_STATUS_OPTIONS = [
    "Not Started",
    "In Preparation",
    "Sent",
    "Under Review",
    "Revision Requested",
    "Accepted",
    "Rejected",
];

const ADD_NEW = "__add_new__";

/* ------------------------------------------------------------------
   Types
------------------------------------------------------------------ */

interface Lead {
    id: number;
    name: string;
    leadType: string;
    leadSource: string;
    handledBy: string;
    leadStatus: string;
    proposalStatus: string;
}

const LEADS_KEY = "crm_leads";
const HANDLERS_KEY = "crm_lead_handlers";

/* ------------------------------------------------------------------
   Safe localStorage helpers
------------------------------------------------------------------ */

const readStorage = <T,>(key: string, fallback: T): T => {
    try {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
        return fallback;
    }
};

const writeStorage = (key: string, value: unknown) => {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        /* storage unavailable – ignore */
    }
};

const statusClass = (value: string) =>
    value.toLowerCase().replace(/[^a-z]+/g, "-");

const createEmptyLead = (): Lead => ({
    id: Date.now() + Math.floor(Math.random() * 1000),
    name: "",
    leadType: "",
    leadSource: "",
    handledBy: "",
    leadStatus: LEAD_STATUS_OPTIONS[0],
    proposalStatus: PROPOSAL_STATUS_OPTIONS[0],
});

/* ------------------------------------------------------------------
   Component
------------------------------------------------------------------ */

function CRMLeads() {
    const [leads, setLeads] = useState<Lead[]>(() =>
        readStorage<Lead[]>(LEADS_KEY, [])
    );

    const [handlers, setHandlers] = useState<string[]>(() => {
        const saved = readStorage<string[]>(HANDLERS_KEY, []);
        if (saved.length) return saved;

        const me = localStorage.getItem("username");
        return me ? [me] : [];
    });

    // Which row is currently adding a new person
    const [addingFor, setAddingFor] = useState<number | null>(null);
    const [newPerson, setNewPerson] = useState("");

    const [search, setSearch] = useState("");

    useEffect(() => writeStorage(LEADS_KEY, leads), [leads]);
    useEffect(() => writeStorage(HANDLERS_KEY, handlers), [handlers]);

    const updateLead = (id: number, patch: Partial<Lead>) =>
        setLeads((prev) =>
            prev.map((lead) => (lead.id === id ? { ...lead, ...patch } : lead))
        );

    const addLead = () => setLeads((prev) => [...prev, createEmptyLead()]);

    const deleteLead = (id: number) => {
        if (!window.confirm("Delete this lead?")) return;
        setLeads((prev) => prev.filter((lead) => lead.id !== id));
    };

    const handleHandlerChange = (id: number, value: string) => {
        if (value === ADD_NEW) {
            setAddingFor(id);
            setNewPerson("");
            return;
        }
        updateLead(id, { handledBy: value });
    };

    const saveNewPerson = (id: number) => {
        const person = newPerson.trim();

        if (person) {
            const existing = handlers.find(
                (h) => h.toLowerCase() === person.toLowerCase()
            );
            const finalName = existing || person;

            if (!existing) setHandlers((prev) => [...prev, person]);
            updateLead(id, { handledBy: finalName });
        }

        setAddingFor(null);
        setNewPerson("");
    };

    const cancelNewPerson = () => {
        setAddingFor(null);
        setNewPerson("");
    };

    const visibleLeads = leads.filter((lead) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return [lead.name, lead.leadType, lead.leadSource, lead.handledBy]
            .join(" ")
            .toLowerCase()
            .includes(q);
    });

    return (
        <section className="employee-content crm-page">
            <div className="crm-heading">
                <div>
                    <h1>CRM Lead</h1>
                    <p>Track leads, who is handling them, and proposal progress.</p>
                </div>

                <div className="crm-actions">
                    <input
                        type="search"
                        className="crm-search"
                        placeholder="Search leads..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    <button type="button" className="crm-add-btn" onClick={addLead}>
                        + Add Lead
                    </button>
                </div>
            </div>

            <div className="crm-table-wrapper">
                <table className="crm-table">
                    <thead>
                        <tr>
                            <th>Name</th>
                            <th>Lead Type</th>
                            <th>Lead Source</th>
                            <th>Lead Handled By</th>
                            <th>Lead Status</th>
                            <th>Proposal Status</th>
                            <th aria-label="Actions" />
                        </tr>
                    </thead>

                    <tbody>
                        {visibleLeads.length === 0 ? (
                            <tr>
                                <td colSpan={7} className="crm-empty">
                                    {leads.length === 0
                                        ? "No leads yet. Select “Add Lead” to create your first one."
                                        : "No leads match your search."}
                                </td>
                            </tr>
                        ) : (
                            visibleLeads.map((lead) => (
                                <tr key={lead.id}>
                                    <td data-label="Name">
                                        <input
                                            className="crm-input"
                                            type="text"
                                            placeholder="Lead name"
                                            value={lead.name}
                                            onChange={(e) =>
                                                updateLead(lead.id, { name: e.target.value })
                                            }
                                        />
                                    </td>

                                    <td data-label="Lead Type">
                                        <input
                                            className="crm-input"
                                            type="text"
                                            placeholder="e.g. Website, Mobile App"
                                            value={lead.leadType}
                                            onChange={(e) =>
                                                updateLead(lead.id, { leadType: e.target.value })
                                            }
                                        />
                                    </td>

                                    <td data-label="Lead Source">
                                        <input
                                            className="crm-input"
                                            type="text"
                                            placeholder="e.g. LinkedIn, Referral"
                                            value={lead.leadSource}
                                            onChange={(e) =>
                                                updateLead(lead.id, { leadSource: e.target.value })
                                            }
                                        />
                                    </td>

                                    <td data-label="Lead Handled By">
                                        {addingFor === lead.id ? (
                                            <div className="crm-add-person">
                                                <input
                                                    className="crm-input"
                                                    type="text"
                                                    placeholder="New person's name"
                                                    value={newPerson}
                                                    autoFocus
                                                    onChange={(e) => setNewPerson(e.target.value)}
                                                    onKeyDown={(e) => {
                                                        if (e.key === "Enter") saveNewPerson(lead.id);
                                                        if (e.key === "Escape") cancelNewPerson();
                                                    }}
                                                />
                                                <button
                                                    type="button"
                                                    className="crm-mini-btn save"
                                                    onClick={() => saveNewPerson(lead.id)}
                                                    aria-label="Save person"
                                                >
                                                    ✓
                                                </button>
                                                <button
                                                    type="button"
                                                    className="crm-mini-btn"
                                                    onClick={cancelNewPerson}
                                                    aria-label="Cancel"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ) : (
                                            <select
                                                className="crm-select"
                                                value={lead.handledBy}
                                                onChange={(e) =>
                                                    handleHandlerChange(lead.id, e.target.value)
                                                }
                                            >
                                                <option value="">Select person</option>
                                                {handlers.map((person) => (
                                                    <option key={person} value={person}>
                                                        {person}
                                                    </option>
                                                ))}
                                                <option value={ADD_NEW}>+ Add new person…</option>
                                            </select>
                                        )}
                                    </td>

                                    <td data-label="Lead Status">
                                        <select
                                            className={`crm-select crm-badge lead-${statusClass(
                                                lead.leadStatus
                                            )}`}
                                            value={lead.leadStatus}
                                            onChange={(e) =>
                                                updateLead(lead.id, { leadStatus: e.target.value })
                                            }
                                        >
                                            {LEAD_STATUS_OPTIONS.map((s) => (
                                                <option key={s} value={s}>
                                                    {s}
                                                </option>
                                            ))}
                                        </select>
                                    </td>

                                    <td data-label="Proposal Status">
                                        <select
                                            className={`crm-select crm-badge proposal-${statusClass(
                                                lead.proposalStatus
                                            )}`}
                                            value={lead.proposalStatus}
                                            onChange={(e) =>
                                                updateLead(lead.id, {
                                                    proposalStatus: e.target.value,
                                                })
                                            }
                                        >
                                            {PROPOSAL_STATUS_OPTIONS.map((s) => (
                                                <option key={s} value={s}>
                                                    {s}
                                                </option>
                                            ))}
                                        </select>
                                    </td>

                                    <td className="crm-row-actions">
                                        <button
                                            type="button"
                                            className="crm-delete-btn"
                                            onClick={() => deleteLead(lead.id)}
                                            aria-label={`Delete lead ${lead.name || ""}`}
                                        >
                                            🗑
                                        </button>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

export default CRMLeads;