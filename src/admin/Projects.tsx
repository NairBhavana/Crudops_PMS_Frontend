import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Plus,
    Search,
    CalendarDays,
    Users,
    Eye,
    Pencil,
    Trash2,
    CircleCheck,
    ListTodo,
    FolderKanban,
    Activity,
} from "lucide-react";

import { API_URLS, getAuthHeaders } from "../api";
import "./Projects.css";

interface Project {
    id: number;
    project_name: string;
    description: string;
    start_date: string;
    end_date: string | null;
    status: string;
    team_members: number[];
    progress?: number | null;
    completed_tasks?: number | null;
    total_tasks?: number | null;
    client_company_name?: string;
    client_address?: string;
    client_email?: string;
    client_phone_number?: string;
    contact_person_name?: string;
    contact_phone_number?: string;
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

const PROJECT_STATUSES = ["ACTIVE", "ON_HOLD", "COMPLETED", "INACTIVE"] as const;

function isValidDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);

    return (
        date.getFullYear() === year &&
        date.getMonth() === month - 1 &&
        date.getDate() === day
    );
}

function isValidEmail(value: string): boolean {
    const email = value.trim();

    if (!email) return true;
    if (email.length > 254 || /\s/.test(email)) return false;

    return /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i.test(email);
}

function isValidPhoneNumber(value: string): boolean {
    const phone = value.trim();

    if (!phone) return true;

    // Accept 10-digit local numbers, or international numbers with a leading +.
    // Spaces, brackets and hyphens are allowed as visual separators.
    if (!/^\+?[0-9\s().-]+$/.test(phone)) return false;

    const digits = phone.replace(/\D/g, "");

    if (phone.startsWith("+")) {
        return digits.length >= 8 && digits.length <= 15 && !digits.startsWith("0");
    }

    return digits.length === 10;
}

function isValidPersonName(value: string): boolean {
    const name = value.trim();

    if (!name) return true;
    if (name.length > 150) return false;

    // Allows Unicode letters, combining marks, spaces, apostrophes, periods and hyphens.
    return /^[\p{L}\p{M}]+(?:[ .'-][\p{L}\p{M}]+)*$/u.test(name);
}

function hasNoControlCharacters(value: string): boolean {
    return !/[\u0000-\u001F\u007F]/.test(value);
}

function Projects() {
    const navigate = useNavigate();

    const [projects, setProjects] = useState<Project[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [employees, setEmployees] = useState<Employee[]>([]);

    const [showForm, setShowForm] = useState(false);
    const [editingProject, setEditingProject] = useState<Project | null>(null);

    const [projectName, setProjectName] = useState("");
    const [description, setDescription] = useState("");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [selectedEmployees, setSelectedEmployees] = useState<number[]>([]);
    const [status, setStatus] = useState("ACTIVE");

    const [clientCompanyName, setClientCompanyName] = useState("");
    const [clientAddress, setClientAddress] = useState("");
    const [clientEmail, setClientEmail] = useState("");
    const [clientPhoneNumber, setClientPhoneNumber] = useState("");
    const [contactPersonName, setContactPersonName] = useState("");
    const [contactPhoneNumber, setContactPhoneNumber] = useState("");

    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");

    useEffect(() => {
        fetchProjects();
        fetchEmployees();
    }, []);

    const fetchProjects = async () => {
        try {
            setLoading(true);

            const response = await fetch(API_URLS.PROJECTS, {
                method: "GET",
                headers: getAuthHeaders(),
            });

            if (!response.ok) {
                throw new Error("Failed to fetch projects");
            }

            const data = await response.json();

            setProjects(
                Array.isArray(data)
                    ? data
                    : data.results || []
            );

            setError("");
        } catch (error) {
            console.error(error);
            setError("Unable to load projects.");
        } finally {
            setLoading(false);
        }
    };

    const fetchEmployees = async () => {
        try {
            const response = await fetch(API_URLS.EMPLOYEES, {
                method: "GET",
                headers: getAuthHeaders(),
            });

            if (!response.ok) {
                throw new Error("Failed to fetch employees");
            }

            const data = await response.json();

            setEmployees(
                Array.isArray(data)
                    ? data
                    : data.employees || data.results || []
            );
        } catch (error) {
            console.error("Employee loading error:", error);
        }
    };

    const resetForm = () => {
        setEditingProject(null);
        setProjectName("");
        setDescription("");
        setStartDate("");
        setEndDate("");
        setSelectedEmployees([]);
        setStatus("ACTIVE");

        setClientCompanyName("");
        setClientAddress("");
        setClientEmail("");
        setClientPhoneNumber("");
        setContactPersonName("");
        setContactPhoneNumber("");
    };

    const closeForm = () => {
        setShowForm(false);
        resetForm();
    };

    const handleSaveProject = async () => {
        const trimmedProjectName = projectName.trim();
        const trimmedDescription = description.trim();
        const trimmedCompanyName = clientCompanyName.trim();
        const trimmedAddress = clientAddress.trim();
        const trimmedEmail = clientEmail.trim();
        const trimmedClientPhone = clientPhoneNumber.trim();
        const trimmedContactName = contactPersonName.trim();
        const trimmedContactPhone = contactPhoneNumber.trim();

        if (!trimmedProjectName) {
            alert("Project title is required.");
            return;
        }

        if (trimmedProjectName.length > 200) {
            alert("Project title cannot exceed 200 characters.");
            return;
        }

        if (!trimmedDescription) {
            alert("Project description is required.");
            return;
        }

        if (trimmedDescription.length > 5000) {
            alert("Project description cannot exceed 5000 characters.");
            return;
        }

        if (trimmedCompanyName.length > 200 || !hasNoControlCharacters(trimmedCompanyName)) {
            alert("Enter a valid client/company name (maximum 200 characters).");
            return;
        }

        if (trimmedAddress.length > 500 || !hasNoControlCharacters(trimmedAddress)) {
            alert("Client address cannot exceed 500 characters or contain invalid control characters.");
            return;
        }

        if (!isValidEmail(trimmedEmail)) {
            alert("Enter a valid client email address.");
            return;
        }

        if (!isValidPhoneNumber(trimmedClientPhone)) {
            alert("Enter a valid client phone number. Use 10 digits or an international number with country code.");
            return;
        }

        if (!isValidPersonName(trimmedContactName)) {
            alert("Enter a valid contact person name using letters, spaces, apostrophes, periods or hyphens.");
            return;
        }

        if (!isValidPhoneNumber(trimmedContactPhone)) {
            alert("Enter a valid contact person's phone number. Use 10 digits or an international number with country code.");
            return;
        }

        if (startDate && !isValidDate(startDate)) {
            alert("Enter a valid project start date.");
            return;
        }

        if (endDate && !isValidDate(endDate)) {
            alert("Enter a valid expected finish date.");
            return;
        }

        if (startDate && endDate && endDate < startDate) {
            alert("Expected finish date cannot be earlier than the start date.");
            return;
        }

        if (!PROJECT_STATUSES.includes(status as (typeof PROJECT_STATUSES)[number])) {
            alert("Select a valid project status.");
            return;
        }

        const validEmployeeIds = new Set(employees.map((employee) => employee.id));
        const uniqueSelectedEmployees = [...new Set(selectedEmployees)];

        if (
            uniqueSelectedEmployees.some(
                (id) => !Number.isInteger(id) || id <= 0 || !validEmployeeIds.has(id)
            )
        ) {
            alert("One or more selected team members are invalid. Please select employees from the list.");
            return;
        }

        try {
            const isEditing = editingProject !== null;

            // A new client portal account is created when a project is created.
            // Company name becomes the username and credentials are emailed to client_email.
            if (!isEditing && !trimmedCompanyName) {
                alert("Client/company name is required to create the client account.");
                return;
            }

            if (!isEditing && !trimmedEmail) {
                alert("Client email address is required to send the client login details.");
                return;
            }

            const url = isEditing
                ? `${API_URLS.PROJECTS}${editingProject.id}/`
                : API_URLS.PROJECTS;

            const response = await fetch(url, {
                method: isEditing ? "PATCH" : "POST",
                headers: getAuthHeaders(),
                body: JSON.stringify({
                    project_name: trimmedProjectName,
                    description: trimmedDescription,
                    start_date: startDate || null,
                    end_date: endDate || null,
                    status,
                    team_members: uniqueSelectedEmployees,
                    client_company_name: trimmedCompanyName,
                    client_address: trimmedAddress,
                    client_email: trimmedEmail,
                    client_phone_number: trimmedClientPhone,
                    contact_person_name: trimmedContactName,
                    contact_phone_number: trimmedContactPhone,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                console.error("Project save error:", data);
                alert(`Failed to save project: ${JSON.stringify(data)}`);
                return;
            }

            alert(
                isEditing
                    ? "Project updated successfully."
                    : "Project created successfully."
            );

            closeForm();
            await fetchProjects();
        } catch (error) {
            console.error("Project save error:", error);
            alert("Something went wrong while saving the project.");
        }
    };

    const handleEditProject = (project: Project) => {
        setEditingProject(project);
        setProjectName(project.project_name);
        setDescription(project.description);
        setStartDate(project.start_date || "");
        setEndDate(project.end_date || "");
        setStatus(project.status);
        setSelectedEmployees(project.team_members || []);

        setClientCompanyName(project.client_company_name || "");
        setClientAddress(project.client_address || "");
        setClientEmail(project.client_email || "");
        setClientPhoneNumber(project.client_phone_number || "");
        setContactPersonName(project.contact_person_name || "");
        setContactPhoneNumber(project.contact_phone_number || "");

        setShowForm(true);
    };

    const handleDeleteProject = async (project: Project) => {
        if (project.status === "ACTIVE") {
            alert(
                "This project is currently running and cannot be deleted."
            );
            return;
        }

        const confirmDelete = window.confirm(
            `Are you sure you want to delete "${project.project_name}"?`
        );

        if (!confirmDelete) return;

        try {
            const response = await fetch(
                `${API_URLS.PROJECTS}${project.id}/`,
                {
                    method: "DELETE",
                    headers: getAuthHeaders(),
                }
            );

            let data = null;

            try {
                data = await response.json();
            } catch {
                data = null;
            }

            if (!response.ok) {
                console.error("Project delete error:", data);
                alert(data?.message || "Failed to delete project.");
                return;
            }

            alert("Project deleted successfully.");

            await fetchProjects();
        } catch (error) {
            console.error("Project delete error:", error);
            alert("Something went wrong while deleting the project.");
        }
    };

    const handleViewDetails = (project: Project) => {
        navigate(`/projects/${project.id}`);
    };

    const handleViewTasks = (project: Project) => {
        navigate("/tasks", {
            state: {
                projectId: project.id,
                projectName: project.project_name,
                openForm: false,
            },
        });
    };

    const handleAddProject = () => {
        resetForm();
        setShowForm(true);
    };

    const handleRemoveEmployee = (employeeId: number) => {
        setSelectedEmployees((previous) =>
            previous.filter((id) => id !== employeeId)
        );
    };

    const getAssignedEmployees = (project: Project) => {
        return (project.team_members || [])
            .map((employeeId) =>
                employees.find(
                    (employee) => employee.id === employeeId
                )
            )
            .filter(
                (employee): employee is Employee => Boolean(employee)
            );
    };

    const getEmployeeInitials = (employee: Employee) => {
        const first =
            employee.first_name?.trim().charAt(0) || "";

        const last =
            employee.last_name?.trim().charAt(0) || "";

        return (
            first + last
        ).toUpperCase() ||
            employee.username.slice(0, 2).toUpperCase();
    };

    const formatStatus = (projectStatus: string) => {
        switch (projectStatus) {
            case "ACTIVE":
                return "Active";

            case "ON_HOLD":
                return "On Hold";

            case "COMPLETED":
                return "Completed";

            case "INACTIVE":
                return "Inactive";

            default:
                return projectStatus.replace(/_/g, " ");
        }
    };

    const formatDate = (date: string | null) => {
        if (!date) return "Not set";

        const parsedDate = new Date(`${date}T00:00:00`);

        if (Number.isNaN(parsedDate.getTime())) {
            return "Not set";
        }

        return parsedDate.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
        });
    };

    const totalProjects = projects.length;

    const ongoingProjects = projects.filter(
        (project) => project.status === "ACTIVE"
    ).length;

    const completedProjects = projects.filter(
        (project) => project.status === "COMPLETED"
    ).length;

    const filteredProjects = projects.filter((project) => {
        const assignedEmployees = getAssignedEmployees(project);

        const searchText = [
            project.project_name,
            project.description,
            ...assignedEmployees.map(
                (employee) =>
                    `${employee.first_name} ${employee.last_name} ${employee.username}`
            ),
        ]
            .join(" ")
            .toLowerCase();

        const matchesSearch = searchText.includes(
            searchTerm.toLowerCase()
        );

        const matchesStatus =
            statusFilter === "ALL" ||
            project.status === statusFilter;

        return matchesSearch && matchesStatus;
    });

    return (
        <div className="projects-page">
            <div className="projects-summary">
                <div className="project-summary-item">
                    <FolderKanban className="summary-total-icon" />
                    <strong>
                        {loading ? "—" : totalProjects}
                    </strong>
                    <span>Total Projects</span>
                </div>

                <div className="project-summary-divider" />

                <div className="project-summary-item">
                    <Activity className="summary-ongoing-icon" />
                    <strong>
                        {loading ? "—" : ongoingProjects}
                    </strong>
                    <span>Ongoing</span>
                </div>

                <div className="project-summary-divider" />

                <div className="project-summary-item">
                    <CircleCheck className="summary-completed-icon" />
                    <strong>
                        {loading ? "—" : completedProjects}
                    </strong>
                    <span>Completed</span>
                </div>
            </div>

            <div className="projects-toolbar">
                <div className="projects-search">
                    <Search />
                    <input
                        type="text"
                        placeholder="Search projects or assigned employees..."
                        value={searchTerm}
                        onChange={(e) =>
                            setSearchTerm(e.target.value)
                        }
                    />
                </div>

                <select
                    className="projects-status-filter"
                    value={statusFilter}
                    onChange={(e) =>
                        setStatusFilter(e.target.value)
                    }
                    aria-label="Filter projects by status"
                >
                    <option value="ALL">All Statuses</option>
                    <option value="ACTIVE">Active</option>
                    <option value="ON_HOLD">On Hold</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="INACTIVE">Inactive</option>
                </select>

                <button
                    type="button"
                    className="add-project-btn"
                    onClick={handleAddProject}
                >
                    <Plus />
                    Create Project
                </button>
            </div>

            {showForm && (
                <div
                    className="project-form-container"
                    onMouseDown={(e) => {
                        if (e.target === e.currentTarget) {
                            closeForm();
                        }
                    }}
                >
                    <div className="project-form">
                        <h3>
                            {editingProject
                                ? "Edit Project"
                                : "Create Project"}
                        </h3>

                        <div className="form-group">
                            <label>
                                Project Title <span>*</span>
                            </label>
                            <input
                                type="text"
                                value={projectName}
                                onChange={(e) =>
                                    setProjectName(e.target.value)
                                }
                                placeholder="Enter project title"
                                maxLength={200}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label>
                                Description <span>*</span>
                            </label>
                            <textarea
                                value={description}
                                onChange={(e) =>
                                    setDescription(e.target.value)
                                }
                                placeholder="Enter project description"
                                rows={4}
                                maxLength={5000}
                                required
                            />
                        </div>

                        <div className="form-section-heading" style={{ marginTop: "8px", marginBottom: "4px" }}>
                            <h4 style={{ margin: 0 }}>Client Account Details</h4>
                            <p style={{ margin: "5px 0 0", color: "#737b89", fontSize: "12px", lineHeight: 1.5 }}>
                                Enter the client company and contact details. When a new project is created, a separate Client Portal account is created automatically. The company name is used as the username and a unique 5-character key is emailed to the client. Existing client accounts with the same email are reused; employee login details remain separate.
                            </p>
                        </div>

                        <div className="form-group">
                            <label>Client / Company Name <span>*</span></label>
                            <input
                                type="text"
                                value={clientCompanyName}
                                onChange={(e) =>
                                    setClientCompanyName(e.target.value)
                                }
                                placeholder="Enter client or company name"
                                maxLength={200}
                                required={!editingProject}
                            />
                        </div>

                        <div className="form-group">
                            <label>Client Address</label>
                            <textarea
                                value={clientAddress}
                                onChange={(e) =>
                                    setClientAddress(e.target.value)
                                }
                                placeholder="Enter client address"
                                rows={3}
                                maxLength={500}
                            />
                        </div>

                        <div className="form-group">
                            <label>Client Email Address</label>
                            <input
                                type="email"
                                maxLength={254}
                                autoComplete="email"
                                value={clientEmail}
                                onChange={(e) =>
                                    setClientEmail(e.target.value)
                                }
                                placeholder="Enter client email address"
                                required={!editingProject}
                            />
                        </div>

                        <div className="form-group">
                            <label>Client Phone Number</label>
                            <input
                                type="tel"
                                maxLength={20}
                                inputMode="tel"
                                autoComplete="tel"
                                value={clientPhoneNumber}
                                onChange={(e) =>
                                    setClientPhoneNumber(e.target.value)
                                }
                                placeholder="Enter client phone number"
                            />
                        </div>

                        <div className="form-group">
                            <label>Contact Person Name</label>
                            <input
                                type="text"
                                value={contactPersonName}
                                onChange={(e) =>
                                    setContactPersonName(e.target.value)
                                }
                                placeholder="Enter contact person name"
                                maxLength={150}
                                autoComplete="name"
                            />
                        </div>

                        <div className="form-group">
                            <label>Contact Person Phone Number</label>
                            <input
                                type="tel"
                                maxLength={20}
                                inputMode="tel"
                                autoComplete="tel"
                                value={contactPhoneNumber}
                                onChange={(e) =>
                                    setContactPhoneNumber(e.target.value)
                                }
                                placeholder="Enter contact person's phone number"
                            />
                        </div>

                        <div className="form-group">
                            <label>Assign Team Members</label>
                            <select
                                className="employee-select"
                                value=""
                                onChange={(e) => {
                                    const employeeId = Number(
                                        e.target.value
                                    );

                                    if (
                                        employeeId &&
                                        !selectedEmployees.includes(employeeId)
                                    ) {
                                        setSelectedEmployees((previous) => [
                                            ...previous,
                                            employeeId,
                                        ]);
                                    }
                                }}
                            >
                                <option value="">
                                    Select Employee
                                </option>

                                {employees
                                    .filter(
                                        (employee) =>
                                            !selectedEmployees.includes(
                                                employee.id
                                            )
                                    )
                                    .map((employee) => (
                                        <option
                                            key={employee.id}
                                            value={employee.id}
                                        >
                                            {employee.first_name}{" "}
                                            {employee.last_name} (
                                            {employee.username})
                                        </option>
                                    ))}
                            </select>

                            {selectedEmployees.length > 0 && (
                                <div className="selected-employees">
                                    {selectedEmployees.map((employeeId) => {
                                        const employee = employees.find(
                                            (item) =>
                                                item.id === employeeId
                                        );

                                        if (!employee) return null;

                                        return (
                                            <div
                                                key={employee.id}
                                                className="selected-employee"
                                            >
                                                <span>
                                                    {employee.first_name}{" "}
                                                    {employee.last_name} (
                                                    {employee.username})
                                                </span>

                                                <button
                                                    type="button"
                                                    className="remove-employee-btn"
                                                    onClick={() =>
                                                        handleRemoveEmployee(
                                                            employee.id
                                                        )
                                                    }
                                                    aria-label={`Remove ${employee.username}`}
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="form-group">
                            <label>Start Date</label>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) =>
                                    setStartDate(e.target.value)
                                }
                            />
                        </div>

                        <div className="form-group">
                            <label>Expected Finish Date</label>
                            <input
                                type="date"
                                value={endDate}
                                min={startDate || undefined}
                                onChange={(e) =>
                                    setEndDate(e.target.value)
                                }
                            />
                        </div>

                        <div className="form-group">
                            <label>Status</label>
                            <select
                                value={status}
                                onChange={(e) =>
                                    setStatus(e.target.value)
                                }
                            >
                                <option value="ACTIVE">Active</option>
                                <option value="ON_HOLD">On Hold</option>
                                <option value="COMPLETED">Completed</option>
                                <option value="INACTIVE">Inactive</option>
                            </select>
                        </div>

                        <div className="project-form-actions">
                            <button
                                type="button"
                                className="cancel-project-btn"
                                onClick={closeForm}
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                className="save-project-btn"
                                onClick={handleSaveProject}
                            >
                                {editingProject
                                    ? "Update Project"
                                    : "Save Project"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {loading && (
                <div className="projects-message">
                    Loading projects...
                </div>
            )}

            {!loading && error && (
                <div className="projects-error">
                    {error}
                </div>
            )}

            {!loading &&
                !error &&
                filteredProjects.length === 0 && (
                    <div className="projects-empty">
                        <div className="projects-empty-icon">
                            <ListTodo />
                        </div>

                        <h3>No projects found</h3>

                        <p>
                            {searchTerm || statusFilter !== "ALL"
                                ? "Try changing your search or status filter."
                                : "Create your first project to get started."}
                        </p>
                    </div>
                )}

            {!loading &&
                !error &&
                filteredProjects.length > 0 && (
                    <div className="projects-grid">
                        {filteredProjects.map((project) => {
                            const assignedEmployees =
                                getAssignedEmployees(project);

                            const progress =
                                typeof project.progress === "number" &&
                                Number.isFinite(project.progress)
                                    ? Math.min(
                                        100,
                                        Math.max(0, project.progress)
                                    )
                                    : null;

                            const visibleEmployees =
                                assignedEmployees.slice(0, 2);

                            const remainingEmployees =
                                assignedEmployees.length -
                                visibleEmployees.length;

                            return (
                                <article
                                    className="project-card"
                                    key={project.id}
                                >
                                    <div className="project-card-top">
                                        <div className="project-card-title">
                                            <h3>
                                                {project.project_name}
                                            </h3>
                                            <p>
                                                {project.description ||
                                                    "No description provided."}
                                            </p>
                                        </div>

                                        <span
                                            className={`project-status ${project.status.toLowerCase()}`}
                                        >
                                            <span className="status-dot" />
                                            {formatStatus(project.status)}
                                        </span>
                                    </div>

                                    <div className="project-card-divider" />

                                    <div className="project-card-meta">
                                        <div className="project-meta-item">
                                            <CalendarDays />
                                            <span>
                                                <strong>Start:</strong>{" "}
                                                {formatDate(
                                                    project.start_date
                                                )}
                                            </span>
                                        </div>

                                        <div className="project-meta-separator" />

                                        <div className="project-meta-item">
                                            <CalendarDays />
                                            <span>
                                                <strong>End:</strong>{" "}
                                                {formatDate(
                                                    project.end_date
                                                )}
                                            </span>
                                        </div>

                                        <div className="project-meta-separator" />

                                        <div className="project-meta-item">
                                            <Users />
                                            <span>
                                                {assignedEmployees.length}{" "}
                                                {assignedEmployees.length === 1
                                                    ? "Member"
                                                    : "Members"}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="project-card-bottom">
                                        <div className="project-progress-section">
                                            <div className="project-progress-track">
                                                <div
                                                    className={`project-progress-fill ${project.status.toLowerCase()}`}
                                                    style={{
                                                        width: `${progress ?? 0}%`,
                                                    }}
                                                />
                                            </div>

                                            <strong className="project-progress-percentage">
                                                {project.completed_tasks ?? 0}/{project.total_tasks ?? 0}
                                            </strong>
                                        </div>

                                        <div className="project-card-team">
                                            {visibleEmployees.map(
                                                (employee, index) => (
                                                    <div
                                                        key={employee.id}
                                                        className={`project-avatar avatar-${index}`}
                                                        title={`${employee.first_name} ${employee.last_name}`}
                                                    >
                                                        {getEmployeeInitials(
                                                            employee
                                                        )}
                                                    </div>
                                                )
                                            )}

                                            {remainingEmployees > 0 && (
                                                <div
                                                    className="project-avatar avatar-more"
                                                    title={`${remainingEmployees} more members`}
                                                >
                                                    +{remainingEmployees}
                                                </div>
                                            )}

                                            {assignedEmployees.length === 0 && (
                                                <span className="project-no-assignees">
                                                    No members
                                                </span>
                                            )}
                                        </div>

                                        <div className="project-card-actions">
                                            <button
                                                type="button"
                                                className="project-action-btn"
                                                onClick={() =>
                                                    handleViewDetails(project)
                                                }
                                                title="View project details"
                                                aria-label={`View ${project.project_name}`}
                                            >
                                                <Eye />
                                            </button>

                                            <button
                                                type="button"
                                                className="project-action-btn"
                                                onClick={() =>
                                                    handleViewTasks(project)
                                                }
                                                title="Manage project tasks"
                                                aria-label={`Manage tasks for ${project.project_name}`}
                                            >
                                                <ListTodo />
                                            </button>

                                            <button
                                                type="button"
                                                className="project-action-btn"
                                                onClick={() =>
                                                    handleEditProject(project)
                                                }
                                                title="Edit project"
                                                aria-label={`Edit ${project.project_name}`}
                                            >
                                                <Pencil />
                                            </button>

                                            <button
                                                type="button"
                                                className="project-action-btn delete-action"
                                                onClick={() =>
                                                    handleDeleteProject(project)
                                                }
                                                title="Delete project"
                                                aria-label={`Delete ${project.project_name}`}
                                            >
                                                <Trash2 />
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
        </div>
    );
}

export default Projects;