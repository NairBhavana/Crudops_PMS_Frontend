
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    ArrowLeft, KeyRound, Plus, Copy, Check, Pencil, Trash2,
    FileText, ExternalLink, X, Save, LockKeyhole, Upload, Eye, EyeOff
} from "lucide-react";
import { API_URLS, getAuthHeaders } from "../api";
import "./ProjectCredentials.css";

interface Project {
    id: number;
    project_name: string;
    status: string;
}

interface CredentialField {
    id?: number;
    name: string;
    type: "text" | "file";
    value: string;
    file: File | null;
    document: string | null;
}

interface Credential {
    id: number;
    project: number;
    fields: CredentialField[] | Record<string, string>;
    document: string | null;
}

const emptyField = (): CredentialField => ({
    name: "",
    type: "text",
    value: "",
    file: null,
    document: null,
});

const ACCEPTED_FILES =
    ".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.ppt,.pptx";

function ProjectCredentials() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const role = localStorage.getItem("role") || "";
    const isStaff = role === "EMPLOYEE" || role === "MANAGER";
    const credentialsUrl = `${API_URLS.PROJECTS}${id}/credentials/`;

    const [project, setProject] = useState<Project | null>(null);
    const [credentials, setCredentials] = useState<Credential[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [copied, setCopied] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<Credential | null>(null);
    const [saving, setSaving] = useState(false);
    const [fields, setFields] = useState<CredentialField[]>([]);
    const [visiblePasswords, setVisiblePasswords] = useState<string[]>([]);

    const fetchCredentials = async () => {
        const response = await fetch(credentialsUrl, {
            headers: getAuthHeaders(),
        });

        if (!response.ok) throw new Error("Failed to load credentials.");

        const data = await response.json();
        setCredentials(Array.isArray(data) ? data : data.results || []);
    };

    useEffect(() => {
        if (isStaff) {
            setLoading(false);
            return;
        }

        const loadData = async () => {
            try {
                setLoading(true);
                setError("");

                const response = await fetch(`${API_URLS.PROJECTS}${id}/`, {
                    headers: getAuthHeaders(),
                });

                if (!response.ok) throw new Error("Project could not be loaded.");

                setProject(await response.json());
                await fetchCredentials();
            } catch (err) {
                console.error(err);
                setError("Unable to load project credentials.");
            } finally {
                setLoading(false);
            }
        };

        loadData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    const normalizeFields = (credential: Credential): CredentialField[] => {
        if (Array.isArray(credential.fields)) {
            return credential.fields.map((field) => ({
                id: field.id,
                name: field.name || "",
                type: field.type === "file" ? "file" : "text",
                value: field.value || "",
                file: null,
                document: field.document || null,
            }));
        }

        return Object.entries(credential.fields || {}).map(([name, value]) => ({
            name,
            type: "text",
            value: String(value ?? ""),
            file: null,
            document: null,
        }));
    };

    const resetForm = () => {
        setEditing(null);
        setFields([]);
    };

    const handleAdd = () => {
        resetForm();
        setFields([emptyField()]);
        setShowForm(true);
    };

    const handleEdit = (credential: Credential) => {
        setEditing(credential);
        setFields(normalizeFields(credential));
        setShowForm(true);
    };

    const handleCancel = () => {
        if (saving) return;
        setShowForm(false);
        resetForm();
    };

    const updateField = (
        index: number,
        changes: Partial<CredentialField>
    ) => {
        setFields((previous) =>
            previous.map((field, i) =>
                i === index ? { ...field, ...changes } : field
            )
        );
    };

    const handleSave = async () => {
        if (!fields.length) {
            alert("Please add at least one field.");
            return;
        }

        const names = new Set<string>();
        const fieldData = [];

        for (let index = 0; index < fields.length; index++) {
            const field = fields[index];
            const name = field.name.trim();
            const value = field.value.trim();

            if (!name) {
                alert(`Please enter the field name in row ${index + 1}.`);
                return;
            }

            if (names.has(name.toLowerCase())) {
                alert(`Duplicate field name: ${name}`);
                return;
            }

            names.add(name.toLowerCase());

            if (field.type === "text" && !value) {
                alert(`Please enter a value for ${name}.`);
                return;
            }

            fieldData.push({
                id: field.id,
                name,
                type: field.type,
                value,
                document: field.document,
                file_key: field.file ? `field_file_${index}` : null,
            });
        }

        const formData = new FormData();
        formData.append("project", String(Number(id)));
        formData.append("fields", JSON.stringify(fieldData));

        fields.forEach((field, index) => {
            if (field.file) {
                formData.append(`field_file_${index}`, field.file);
            }
        });

        try {
            setSaving(true);

            const response = await fetch(
                editing ? `${credentialsUrl}${editing.id}/` : credentialsUrl,
                {
                    method: editing ? "PATCH" : "POST",
                    headers: {
                        Authorization: `Token ${localStorage.getItem("token")}`,
                    },
                    body: formData,
                }
            );

            const responseText = await response.text();
            let responseData: any = null;

            try {
                responseData = responseText ? JSON.parse(responseText) : null;
            } catch {
                responseData = responseText;
            }

            if (!response.ok) {
                console.error(responseData);
                alert(
                    typeof responseData === "string"
                        ? responseData
                        : JSON.stringify(responseData, null, 2)
                );
                return;
            }

            setShowForm(false);
            resetForm();
            await fetchCredentials();
        } catch (err) {
            console.error(err);
            alert("Unable to save credentials.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (credential: Credential) => {
        if (!window.confirm(`Delete credential #${credential.id}?`)) return;

        try {
            const response = await fetch(
                `${credentialsUrl}${credential.id}/`,
                {
                    method: "DELETE",
                    headers: getAuthHeaders(),
                }
            );

            if (!response.ok) {
                alert("Failed to delete credential.");
                return;
            }

            await fetchCredentials();
        } catch (err) {
            console.error(err);
            alert("Unable to delete credential.");
        }
    };

    const copyText = async (value: string, key: string) => {
        if (!value) return;

        try {
            await navigator.clipboard.writeText(value);
            setCopied(key);
            window.setTimeout(() => setCopied(""), 1800);
        } catch {
            alert("Unable to copy value.");
        }
    };

    const togglePassword = (key: string) => {
        setVisiblePasswords((previous) =>
            previous.includes(key)
                ? previous.filter((item) => item !== key)
                : [...previous, key]
        );
    };

    const isPasswordField = (name: string) =>
        name.toLowerCase().includes("password");

    const getDocumentUrl = (document: string) => {
        if (/^https?:\/\//i.test(document)) return document;
        const base = API_URLS.PROJECTS.replace(/\/api\/.*$/i, "");
        return `${base}${document.startsWith("/") ? "" : "/"}${document}`;
    };

    const getDocumentName = (document: string) =>
        document.split("/").pop() || "Document";

    if (isStaff) {
        return (
            <div className="pc-page">
                <div className="pc-message">
                    <LockKeyhole size={30} />
                    <h2>Access Restricted</h2>
                    <p>You do not have permission to view project credentials.</p>
                    <button onClick={() => navigate("/projects")}>
                        <ArrowLeft size={17} /> Back to Projects
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="pc-page">
            <div className="pc-topbar">
                <div className="pc-heading">
                    <button
                        className="pc-back-icon"
                        onClick={() => navigate(`/projects/${id}`)}
                        aria-label="Back"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <div>
                        <h1>Credentials</h1>
                        <p>{project?.project_name || "Project credentials"}</p>
                    </div>
                </div>

                <button className="pc-primary-btn" onClick={handleAdd}>
                    <Plus size={18} /> Add Credential
                </button>
            </div>

            {loading && (
                <div className="pc-state">
                    <div className="pc-loader" />
                    Loading credentials...
                </div>
            )}

            {!loading && error && <div className="pc-error">{error}</div>}

            {!loading && !error && credentials.length === 0 && (
                <div className="pc-empty">
                    <div className="pc-empty-icon"><KeyRound size={27} /></div>
                    <h3>No credentials added</h3>
                    <p>Add project login details and related documents here.</p>
                    <button className="pc-primary-btn" onClick={handleAdd}>
                        <Plus size={17} /> Add First Credential
                    </button>
                </div>
            )}

            {!loading && !error && credentials.length > 0 && (
                <div className="pc-list">
                    {credentials.map((credential) => (
                        <article className="pc-card" key={credential.id}>
                            <div className="pc-card-content">
                                <div
                                    className="pc-card-title-row"
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "10px",
                                        marginBottom: "8px",
                                    }}
                                >
                                    <div className="pc-card-icon">
                                        <KeyRound size={21} />
                                    </div>
                                    <strong>Credential #{credential.id}</strong>
                                </div>

                               

                                <div className="pc-card-fields">
                                    {normalizeFields(credential).map((field, index) => {
                                        const key = `${credential.id}-${index}`;
                                        const password = isPasswordField(field.name);
                                        const showPassword = visiblePasswords.includes(key);

                                        return (
                                            <div className="pc-display-row" key={field.id || key}>
                                                <div className="pc-display-field">
                                                    <span>Field Name</span>
                                                    <strong>{field.name}</strong>
                                                </div>

                                                <div className="pc-display-value">
                                                    <span>Value</span>
                                                    <div className="pc-value-line">
                                                        {field.value ? (
                                                            <code>
                                                                {password && !showPassword
                                                                    ? "••••••••"
                                                                    : field.value}
                                                            </code>
                                                        ) : <em>No value</em>}

                                                        {field.value && password && (
                                                            <button
                                                                className="pc-icon-action"
                                                                onClick={() => togglePassword(key)}
                                                                title="Show or hide password"
                                                            >
                                                                {showPassword
                                                                    ? <EyeOff size={14} />
                                                                    : <Eye size={14} />}
                                                            </button>
                                                        )}

                                                        {field.value && (
                                                            <button
                                                                className="pc-copy-btn"
                                                                onClick={() => copyText(field.value, key)}
                                                            >
                                                                {copied === key
                                                                    ? <Check size={13} />
                                                                    : <Copy size={13} />}
                                                                {copied === key ? "Copied" : "Copy"}
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="pc-display-document">
                                                    <span>Document</span>
                                                    {field.document ? (
                                                        <a
                                                            className="pc-document-link"
                                                            href={getDocumentUrl(field.document)}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                        >
                                                            <FileText size={14} />
                                                            {getDocumentName(field.document)}
                                                            <ExternalLink size={12} />
                                                        </a>
                                                    ) : <em>No document</em>}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {credential.document && (
                                    <div className="pc-legacy-document">
                                        <FileText size={14} />
                                        Additional document:
                                        <a
                                            href={getDocumentUrl(credential.document)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >
                                            {getDocumentName(credential.document)}
                                            <ExternalLink size={12} />
                                        </a>
                                    </div>
                                )}
                            </div>

                            <div className="pc-card-actions">
                                <button
                                    className="pc-edit-action"
                                    onClick={() => handleEdit(credential)}
                                >
                                    <Pencil size={14} /> Edit
                                </button>
                                <button
                                    className="pc-delete-action"
                                    onClick={() => handleDelete(credential)}
                                >
                                    <Trash2 size={14} /> Delete
                                </button>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            {showForm && (
                <div
                    className="pc-overlay"
                    onMouseDown={(event) => {
                        if (
                            event.target === event.currentTarget &&
                            !saving
                        ) handleCancel();
                    }}
                >
                    <aside
                        className="pc-drawer"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="pc-drawer-title"
                    >
                        {/* Fixed header */}
                        <div className="pc-drawer-header">
                            <div className="pc-drawer-icon">
                                <KeyRound size={21} />
                            </div>
                            <div className="pc-drawer-heading">
                                <h2 id="pc-drawer-title">
                                    {editing ? "Edit Credentials" : "Add Credentials"}
                                </h2>
                                <p>Enter the credential details below</p>
                            </div>
                            <button
                                className="pc-close-btn"
                                onClick={handleCancel}
                                disabled={saving}
                                aria-label="Close"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Only this section scrolls */}
                        <div className="pc-drawer-body">
                            <div className="pc-field-labels">
                                <span>Field Name</span>
                                <span>Value</span>
                                <span>Upload Document</span>
                                <span />
                            </div>

                            <div className="pc-fields-list">
                                {fields.map((field, index) => (
                                    <div className="pc-field-group" key={field.id || `new-${index}`}>
                                        <div className="pc-form-row">
                                            <input
                                                type="text"
                                                value={field.name}
                                                placeholder="Field name"
                                                aria-label="Field name"
                                                onChange={(event) =>
                                                    updateField(index, { name: event.target.value })
                                                }
                                            />

                                            <input
                                                type="text"
                                                value={field.value}
                                                placeholder="Enter value"
                                                aria-label="Value"
                                                onChange={(event) =>
                                                    updateField(index, {
                                                        value: event.target.value,
                                                        type: "text",
                                                    })
                                                }
                                            />

                                            <label className="pc-inline-upload">
                                                <Upload size={15} />
                                                <span>
                                                    {field.file
                                                        ? field.file.name
                                                        : field.document
                                                            ? getDocumentName(field.document)
                                                            : "Upload"}
                                                </span>
                                                <input
                                                    type="file"
                                                    accept={ACCEPTED_FILES}
                                                    disabled={saving}
                                                    onChange={(event) =>
                                                        updateField(index, {
                                                            file: event.target.files?.[0] || null,
                                                        })
                                                    }
                                                />
                                            </label>

                                            <span className="pc-row-number">
                                                {index + 1}
                                            </span>
                                        </div>

                                        <div className="pc-field-delete-row">
                                            <button
                                                type="button"
                                                className="pc-remove-btn"
                                                onClick={() =>
                                                    setFields((previous) =>
                                                        previous.filter((_, i) => i !== index)
                                                    )
                                                }
                                                disabled={saving}
                                            >
                                                <Trash2 size={13} /> Delete field
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <button
                                type="button"
                                className="pc-add-field-btn"
                                onClick={() =>
                                    setFields((previous) => [...previous, emptyField()])
                                }
                                disabled={saving}
                            >
                                <Plus size={16} /> Add Another Field
                            </button>

                            <p className="pc-file-hint">
                                Documents: PDF, DOC, DOCX, XLS, XLSX, CSV, TXT,
                                PNG, JPG, PPT and PPTX. Maximum 20 MB.
                            </p>
                        </div>

                        {/* Fixed footer */}
                        <div className="pc-drawer-footer">
                            <button
                                className="pc-cancel-btn"
                                onClick={handleCancel}
                                disabled={saving}
                            >
                                Cancel
                            </button>
                            <button
                                className="pc-primary-btn"
                                onClick={handleSave}
                                disabled={saving}
                            >
                                <Save size={15} />
                                {saving ? "Saving..." : editing ? "Update" : "Save"}
                            </button>
                        </div>
                    </aside>
                </div>
            )}
        </div>
    );
}

export default ProjectCredentials;
