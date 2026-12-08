
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ChangeEvent,
    type FormEvent,
    type KeyboardEvent,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    ArrowLeft,
    FolderOpen,
    Upload,
    FileText,
    FileImage,
    File as FileIcon,
    Download,
    Trash2,
    Search,
    X,
    Loader2,
    CheckCircle2,
    AlertCircle,
    Plus,
} from "lucide-react";
import {
    API_URLS,
    getAuthHeaders,
    getMultipartHeaders,
} from "../api";
import "./AgreementVault.css";

interface VaultDocument {
    id: number;
    project: number;
    title: string;
    document: string;
    document_name: string;
    document_url: string;
    file_size: number;
    file_type: string;
    uploaded_at: string;
}

interface ApiError {
    detail?: string;
    title?: string[];
    document?: string[];
    non_field_errors?: string[];
}

function AgreementVault() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const projectId = Number(id);

    const [documents, setDocuments] = useState<VaultDocument[]>([]);
    const [search, setSearch] = useState("");
    const [title, setTitle] = useState("");
    const [selectedFile, setSelectedFile] = useState<File | null>(null);

    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [deletingId, setDeletingId] = useState<number | null>(null);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const formatFileSize = (bytes: number) => {
        if (!bytes || bytes < 0) return "0 B";
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) {
            return `${(bytes / 1024).toFixed(1)} KB`;
        }
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    };

    const formatDate = (dateString: string) => {
        if (!dateString) return "Recently added";

        const date = new Date(dateString);

        if (Number.isNaN(date.getTime())) {
            return "Recently added";
        }

        return date.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
        });
    };

    const getErrorMessage = async (response: Response) => {
        try {
            const data: ApiError = await response.json();

            return (
                data.detail ||
                data.title?.[0] ||
                data.document?.[0] ||
                data.non_field_errors?.[0] ||
                `Request failed (${response.status}). Please try again.`
            );
        } catch {
            return `Request failed (${response.status}). Please try again.`;
        }
    };

    const fetchDocuments = useCallback(async () => {
        if (!id || !Number.isInteger(projectId) || projectId <= 0) {
            setError("Invalid project ID.");
            setLoading(false);
            return;
        }

        setLoading(true);
        setError("");

        try {
            const response = await fetch(
                API_URLS.PROJECT_AGREEMENTS(projectId),
                {
                    method: "GET",
                    headers: getAuthHeaders(),
                }
            );

            if (!response.ok) {
                throw new Error(await getErrorMessage(response));
            }

            const data = await response.json();

            const results: VaultDocument[] = Array.isArray(data)
                ? data
                : Array.isArray(data.results)
                    ? data.results
                    : [];

            setDocuments(results);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load project agreements."
            );
        } finally {
            setLoading(false);
        }
    }, [id, projectId]);

    useEffect(() => {
        fetchDocuments();
    }, [fetchDocuments]);

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0] || null;
        setSelectedFile(file);
        setError("");
    };

    const handleFilePickerKeyDown = (
        event: KeyboardEvent<HTMLButtonElement>
    ) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            fileInputRef.current?.click();
        }
    };

    const handleUpload = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        const trimmedTitle = title.trim();

        if (!trimmedTitle) {
            setError("Please enter an agreement title.");
            return;
        }

        if (!selectedFile) {
            setError("Please select a document to upload.");
            return;
        }

        if (selectedFile.size > 20 * 1024 * 1024) {
            setError("The document size must not exceed 20 MB.");
            return;
        }

        if (!id || !Number.isInteger(projectId) || projectId <= 0) {
            setError("Invalid project ID.");
            return;
        }

        setUploading(true);
        setError("");
        setSuccess("");

        try {
            const formData = new FormData();
            formData.append("title", trimmedTitle);
            formData.append("document", selectedFile);

            const response = await fetch(
                API_URLS.PROJECT_AGREEMENTS(projectId),
                {
                    method: "POST",
                    headers: getMultipartHeaders(),
                    body: formData,
                }
            );

            if (!response.ok) {
                throw new Error(await getErrorMessage(response));
            }

            const uploadedDocument: VaultDocument = await response.json();

            setDocuments((previous) => [
                uploadedDocument,
                ...previous,
            ]);

            setTitle("");
            setSelectedFile(null);

            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }

            setSuccess("Agreement uploaded successfully.");
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to upload the agreement."
            );
        } finally {
            setUploading(false);
        }
    };

    const removeDocument = async (document: VaultDocument) => {
        const confirmed = window.confirm(
            `Are you sure you want to delete "${document.title}"? This will permanently remove the document.`
        );

        if (!confirmed) return;

        setDeletingId(document.id);
        setError("");
        setSuccess("");

        try {
            const response = await fetch(
                API_URLS.PROJECT_AGREEMENT_DETAIL(
                    projectId,
                    document.id
                ),
                {
                    method: "DELETE",
                    headers: getAuthHeaders(),
                }
            );

            if (!response.ok) {
                throw new Error(await getErrorMessage(response));
            }

            setDocuments((previous) =>
                previous.filter((item) => item.id !== document.id)
            );

            setSuccess("Agreement deleted successfully.");
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to delete the agreement."
            );
        } finally {
            setDeletingId(null);
        }
    };

    const handleDownload = async (document: VaultDocument) => {
        setError("");

        try {
            const response = await fetch(document.document_url, {
                headers: {
                    Authorization: `Token ${localStorage.getItem("token")}`,
                },
            });

            if (!response.ok) {
                throw new Error("Unable to download this document.");
            }

            const blob = await response.blob();
            const objectUrl = URL.createObjectURL(blob);

            const link = window.document.createElement("a");
            link.href = objectUrl;
            link.download = document.document_name || document.title;
            window.document.body.appendChild(link);
            link.click();
            link.remove();

            URL.revokeObjectURL(objectUrl);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to download the document."
            );
        }
    };

    const getFileIcon = (type: string) => {
        if (type.startsWith("image/")) {
            return <FileImage size={19} />;
        }

        if (
            type.includes("pdf") ||
            type.includes("word") ||
            type.includes("document") ||
            type.includes("spreadsheet") ||
            type.includes("excel")
        ) {
            return <FileText size={19} />;
        }

        return <FileIcon size={19} />;
    };

    const filteredDocuments = useMemo(() => {
        const searchValue = search.trim().toLowerCase();

        if (!searchValue) return documents;

        return documents.filter((document) =>
            `${document.title} ${document.document_name}`
                .toLowerCase()
                .includes(searchValue)
        );
    }, [documents, search]);

    return (
        <main className="av-page">
            <header className="av-header">
                <button
                    type="button"
                    className="av-back-btn"
                    onClick={() => navigate(`/projects/${id}`)}
                    aria-label="Back to project details"
                    title="Back to Project Details"
                >
                    <ArrowLeft size={19} />
                </button>

                <div className="av-title-area">
                    <h1>Agreement Vault</h1>
                    <p>Manage and access your project agreements.</p>
                </div>

                <div className="av-count">
                    <strong>{documents.length}</strong>
                    <span>
                        {documents.length === 1 ? "Agreement" : "Agreements"}
                    </span>
                </div>
            </header>

            {error && (
                <div className="av-alert av-alert-error" role="alert">
                    <AlertCircle size={17} />
                    <span>{error}</span>
                    <button
                        type="button"
                        onClick={() => setError("")}
                        aria-label="Dismiss error"
                    >
                        <X size={15} />
                    </button>
                </div>
            )}

            {success && (
                <div className="av-alert av-alert-success" role="status">
                    <CheckCircle2 size={17} />
                    <span>{success}</span>
                    <button
                        type="button"
                        onClick={() => setSuccess("")}
                        aria-label="Dismiss message"
                    >
                        <X size={15} />
                    </button>
                </div>
            )}

            <section className="av-upload-section">

                <form className="av-upload-form" onSubmit={handleUpload}>
                    <div className="av-form-group av-title-field">
                        <label htmlFor="agreement-title">
                            Agreement title
                        </label>
                        <input
                            id="agreement-title"
                            type="text"
                            placeholder="Enter agreement title"
                            value={title}
                            onChange={(event) => setTitle(event.target.value)}
                            maxLength={200}
                            required
                            disabled={uploading}
                        />
                    </div>

                    <div className="av-form-group av-document-field">
                        <label>Document</label>

                        <input
                            ref={fileInputRef}
                            id="agreement-document"
                            type="file"
                            hidden
                            accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.ppt,.pptx"
                            onChange={handleFileChange}
                            disabled={uploading}
                        />

                        <button
                            type="button"
                            className={`av-file-picker ${
                                selectedFile ? "av-file-selected" : ""
                            }`}
                            onClick={() => fileInputRef.current?.click()}
                            onKeyDown={handleFilePickerKeyDown}
                            disabled={uploading}
                        >
                            <Upload size={16} />
                            <span>
                                {selectedFile
                                    ? selectedFile.name
                                    : "Choose document"}
                            </span>
                            {selectedFile && (
                                <small>
                                    {formatFileSize(selectedFile.size)}
                                </small>
                            )}
                        </button>
                    </div>

                    <button
                        type="submit"
                        className="av-upload-btn"
                        disabled={uploading}
                    >
                        {uploading ? (
                            <>
                                <Loader2 size={16} className="av-spinner" />
                                Saving
                            </>
                        ) : (
                            <>
                                <Upload size={16} />
                                Add agreement
                            </>
                        )}
                    </button>
                </form>

                <p className="av-upload-hint">
                    PDF, Word, Excel, PowerPoint, text and image files · Maximum 20 MB
                </p>
            </section>

            <section className="av-documents-section">
                <div className="av-section-heading">
                    <div>
                        <h2>Saved agreements</h2>
                        <p>
                            {documents.length}{" "}
                            {documents.length === 1
                                ? "document"
                                : "documents"}{" "}
                            in this project
                        </p>
                    </div>

                    <div className="av-search">
                        <Search size={16} />
                        <input
                            type="text"
                            placeholder="Search documents"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            aria-label="Search agreements"
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => setSearch("")}
                                aria-label="Clear search"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                </div>

                <div className="av-document-panel">
                    {loading ? (
                        <div className="av-loading">
                            <Loader2 size={22} className="av-spinner" />
                            <span>Loading agreements...</span>
                        </div>
                    ) : documents.length === 0 ? (
                        <div className="av-empty">
                            <FolderOpen size={27} />
                            <h3>No agreements yet</h3>
                            <p>
                                Add your first agreement using the upload
                                section above.
                            </p>
                        </div>
                    ) : filteredDocuments.length === 0 ? (
                        <div className="av-empty">
                            <Search size={25} />
                            <h3>No matching documents</h3>
                            <p>Try another title or document name.</p>
                        </div>
                    ) : (
                        <div className="av-document-list">
                            {filteredDocuments.map((document) => (
                                <article
                                    className="av-document-row"
                                    key={document.id}
                                >
                                    <div className="av-file-icon">
                                        {getFileIcon(document.file_type || "")}
                                    </div>

                                    <div className="av-file-details">
                                        <h3 title={document.title}>
                                            {document.title}
                                        </h3>
                                        <span
                                            className="av-original-filename"
                                            title={document.document_name}
                                        >
                                            {document.document_name}
                                        </span>
                                    </div>

                                    <div className="av-file-meta">
                                        <span>
                                            {formatFileSize(document.file_size)}
                                        </span>
                                        <span className="av-meta-dot">·</span>
                                        <span>
                                            {formatDate(document.uploaded_at)}
                                        </span>
                                    </div>

                                    <div className="av-file-actions">
                                        <a
                                            href={document.document_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            title="Open document"
                                        >
                                            <FolderOpen size={16} />
                                            <span>Open</span>
                                        </a>

                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleDownload(document)
                                            }
                                            title="Download document"
                                        >
                                            <Download size={16} />
                                            <span>Download</span>
                                        </button>

                                        <button
                                            type="button"
                                            className="av-delete-btn"
                                            onClick={() =>
                                                removeDocument(document)
                                            }
                                            disabled={
                                                deletingId === document.id
                                            }
                                            title="Delete agreement"
                                            aria-label={`Delete ${document.title}`}
                                        >
                                            {deletingId === document.id ? (
                                                <Loader2
                                                    size={16}
                                                    className="av-spinner"
                                                />
                                            ) : (
                                                <Trash2 size={16} />
                                            )}
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </div>
            </section>

            <footer className="av-storage-note">
                <FolderOpen size={14} />
                <span>
                    Agreements are saved to this project and remain available
                    when you return.
                </span>
            </footer>
        </main>
    );
}

export default AgreementVault;
