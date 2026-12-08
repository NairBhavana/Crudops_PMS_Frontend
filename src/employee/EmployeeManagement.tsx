
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./EmployeeManagement.css";
import { API_URLS, getAuthHeaders } from "../api";

interface Employee {
  id: number;
  employee_id: string;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  designation: string;
  phone_number: string;
  work_policy: string;
  joining_date: string | null;
  date_of_birth: string | null;
  current_salary: string | number | null;
  is_activated: boolean;
  is_active_employee: boolean;
  approval_status: string;
}

const emptyForm = {
  employeeId: "",
  username: "",
  fullName: "",
  email: "",
  role: "EMPLOYEE",
  workPolicy: "OFFICE",
  status: "ACTIVE",
  joiningDate: "",
  dateOfBirth: "",
  phoneNumber: "",
  designation: "",
  currentSalary: "",
};

function EmployeeManagement() {
  const navigate = useNavigate();

  const openEmployeeDetails = (employee: Employee) => {
    navigate(`/employees/${employee.id}`);
  };

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);

  const [form, setForm] = useState(emptyForm);

  const getEmployeeUrl = (id: number) => {
    const baseUrl = API_URLS.EMPLOYEES.endsWith("/")
      ? API_URLS.EMPLOYEES
      : `${API_URLS.EMPLOYEES}/`;

    return `${baseUrl}${id}/`;
  };

  const [identifierLoading, setIdentifierLoading] = useState(false);

  const getNextEmployeeIdFromDatabase = async () => {
    const separator = API_URLS.EMPLOYEES.includes("?") ? "&" : "?";
    const response = await fetch(
      `${API_URLS.EMPLOYEES}${separator}next_employee_id=1`,
      {
        method: "GET",
        headers: getAuthHeaders(),
      }
    );

    const data = await readResponse(response);

    if (!response.ok || !data.employee_id) {
      throw new Error(
        data.error || data.detail || "Unable to fetch the next Employee ID from the database."
      );
    }

    return String(data.employee_id);
  };

  const readResponse = async (response: Response) => {
    const text = await response.text();

    if (!text) return {};

    try {
      return JSON.parse(text);
    } catch {
      return { detail: text };
    }
  };

  // Convert Django REST Framework validation responses into readable messages.
  const getApiErrorMessage = (data: any, fallback: string) => {
    const details = data?.details || data?.errors;

    if (details && typeof details === "object") {
      const fieldLabels: Record<string, string> = {
        employee_id: "Employee ID",
        username: "Username",
        email: "Email ID",
        first_name: "Full Name",
        last_name: "Full Name",
        non_field_errors: "Details",
      };

      const messages: string[] = [];

      Object.entries(details).forEach(([field, value]) => {
        const label = fieldLabels[field] || field.replace(/_/g, " ");
        const fieldMessages = Array.isArray(value) ? value : [value];

        fieldMessages.forEach((message) => {
          if (typeof message === "string") {
            messages.push(`${label}: ${message}`);
          } else if (message && typeof message === "object") {
            messages.push(`${label}: ${JSON.stringify(message)}`);
          }
        });
      });

      if (messages.length > 0) {
        return `Please correct the following details:\n\n${messages
          .map((message, index) => `${index + 1}. ${message}`)
          .join("\n")}`;
      }
    }

    if (data?.error) return data.error;
    if (data?.detail) return data.detail;
    if (typeof data === "string") return data;

    return fallback;
  };

  const fetchEmployees = async () => {
    try {
      setLoading(true);

      const response = await fetch(API_URLS.EMPLOYEES, {
        method: "GET",
        headers: getAuthHeaders(),
      });

      const data = await readResponse(response);

      if (!response.ok) {
        console.error("Failed to load employees:", data);
        alert(data.detail || data.error || "Unable to load employees.");
        return;
      }

      if (Array.isArray(data)) {
        setEmployees(data);
      } else if (Array.isArray(data.employees)) {
        setEmployees(data.employees);
      } else if (Array.isArray(data.results)) {
        setEmployees(data.results);
      } else {
        setEmployees([]);
      }
    } catch (error) {
      console.error("Error loading employees:", error);
      alert("Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const updateForm = (field: keyof typeof emptyForm, value: string) => {
    let updatedValue = value;

    if (field === "employeeId" || field === "fullName") {
      updatedValue = value.toUpperCase();
    }

    if (field === "role") {
      setForm((previous) => ({
        ...previous,
        role: value,
        employeeId: value === "EMPLOYEE" ? previous.employeeId : "",
      }));

      if (!editingEmployee && value === "EMPLOYEE") {
        setIdentifierLoading(true);
        getNextEmployeeIdFromDatabase()
          .then((employeeId) => {
            setForm((previous) =>
              previous.role === "EMPLOYEE"
                ? { ...previous, employeeId }
                : previous
            );
          })
          .catch((error) => {
            console.error("Unable to fetch next Employee ID:", error);
            alert(
              error instanceof Error
                ? error.message
                : "Unable to fetch the next Employee ID from the database."
            );
          })
          .finally(() => setIdentifierLoading(false));
      }
      return;
    }

    setForm((previous) => ({
      ...previous,
      [field]: updatedValue,
    }));
  };

  const getNameParts = (fullName: string) => {
    const nameParts = fullName.trim().split(/\s+/).filter(Boolean);

    return {
      first_name: nameParts[0] || "",
      last_name: nameParts.slice(1).join(" "),
    };
  };

  const getEmployeePayload = () => {
    const name = getNameParts(form.fullName);

    return {
      employee_id: form.employeeId.trim().toUpperCase(),
      username: form.username.trim(),
      first_name: name.first_name,
      last_name: name.last_name,
      email: form.email.trim(),
      role: form.role,
      work_policy: form.workPolicy,
      is_active_employee: form.status === "ACTIVE",
      joining_date: form.joiningDate || null,
      date_of_birth: form.dateOfBirth || null,
      phone_number: form.phoneNumber.trim(),
      designation: form.designation.trim(),
      current_salary: form.currentSalary.trim() === ""
        ? null
        : form.currentSalary,
    };
  };

  const openAddForm = async () => {
    setEditingEmployee(null);
    setForm({ ...emptyForm, role: "EMPLOYEE", employeeId: "", username: "" });
    setShowForm(true);
    setIdentifierLoading(true);

    try {
      const employeeId = await getNextEmployeeIdFromDatabase();
      setForm((previous) =>
        previous.role === "EMPLOYEE"
          ? { ...previous, employeeId }
          : previous
      );
    } catch (error) {
      console.error("Unable to fetch next Employee ID:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Unable to fetch the next Employee ID from the database."
      );
    } finally {
      setIdentifierLoading(false);
    }
  };

  const openEditForm = (employee: Employee) => {
    setEditingEmployee(employee);

    setForm({
      employeeId: (employee.employee_id || "").toUpperCase(),
      username: employee.username || "",
      fullName: `${employee.first_name || ""} ${employee.last_name || ""}`.trim().toUpperCase(),
      email: employee.email || "",
      role: employee.role || "EMPLOYEE",
      workPolicy: employee.work_policy || "OFFICE",
      status: employee.is_active_employee ? "ACTIVE" : "INACTIVE",
      joiningDate: employee.joining_date || "",
      dateOfBirth: employee.date_of_birth || "",
      phoneNumber: employee.phone_number || "",
      designation: employee.designation || "",
      currentSalary: employee.current_salary == null
        ? ""
        : String(employee.current_salary),
    });

    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingEmployee(null);
    setForm(emptyForm);
  };

  const validateForm = () => {
    const errors: string[] = [];
    const employeeId = form.employeeId.trim().toUpperCase();
    const username = form.username.trim();
    const fullName = form.fullName.trim();
    const email = form.email.trim();

    if (!employeeId) {
      errors.push(identifierLoading
        ? "Please wait while the Employee ID is fetched from the database."
        : "Employee ID is required. Open the form again to fetch the next ID.");
    } else if (!/^CRD-DEV-\d{3}$/.test(employeeId)) {
      errors.push(
        "Employee ID must follow the format CRD-DEV-000 (exactly 3 digits after CRD-DEV-)."
      );
    }

    if (!username) {
      errors.push("Username is required. Please enter a username.");
    } else if (!/^[A-Za-z0-9]{1,10}$/.test(username)) {
      errors.push(
        "Username must contain only uppercase letters, lowercase letters, and numbers, with a maximum length of 10 characters."
      );
    }

    if (!fullName) {
      errors.push("Full Name is required.");
    } else if (!/^[\p{L}\s.'’-]+$/u.test(fullName)) {
      errors.push(
        "Full Name must contain letters only. Numbers and special characters are not allowed (spaces, periods, hyphens, and apostrophes are permitted)."
      );
    }

    if (!email) {
      errors.push("Email ID is required.");
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push("Please enter a valid email address, for example name@example.com.");
    }

    // Check uniqueness against the employees currently loaded from the API.
    // Exclude the employee being edited so unchanged values remain valid.
    const otherEmployees = employees.filter(
      (employee) => employee.id !== editingEmployee?.id
    );

    if (
      editingEmployee &&
      employeeId &&
      otherEmployees.some(
        (employee) =>
          (employee.employee_id || "").trim().toUpperCase() === employeeId
      )
    ) {
      errors.push(
        `Employee ID \"${employeeId}\" is already in use. Please enter a different Employee ID.`
      );
    }

    if (
      editingEmployee &&
      username &&
      otherEmployees.some(
        (employee) =>
          (employee.username || "").trim().toLowerCase() ===
          username.toLowerCase()
      )
    ) {
      errors.push(
        `Username \"${username}\" is already in use. Please choose a different username.`
      );
    }

    if (
      email &&
      otherEmployees.some(
        (employee) =>
          (employee.email || "").trim().toLowerCase() ===
          email.toLowerCase()
      )
    ) {
      errors.push(
        `Email ID \"${email}\" is already registered. Please use a different email address.`
      );
    }

    if (errors.length > 0) {
      alert(`Please correct the following details:\n\n${errors
        .map((error, index) => `${index + 1}. ${error}`)
        .join("\n")}`);
      return false;
    }

    return true;
  };

  const handleCreateEmployee = async () => {
    if (!validateForm()) return;

    try {
      setSaving(true);

      const response = await fetch(API_URLS.EMPLOYEES, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(getEmployeePayload()),
      });

      const data = await readResponse(response);

      if (!response.ok) {
        alert(
          getApiErrorMessage(
            data,
            "Unable to create employee. Please check the entered details."
          )
        );
        return;
      }

      closeForm();

      alert("Employee created successfully.");

      await fetchEmployees();
    } catch (error) {
      console.error("Create employee error:", error);
      alert("Unable to connect to the server.");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateEmployee = async () => {
    if (!editingEmployee || !validateForm()) return;

    try {
      setSaving(true);

      const response = await fetch(getEmployeeUrl(editingEmployee.id), {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify(getEmployeePayload()),
      });

      const data = await readResponse(response);

      if (!response.ok) {
        alert(
          getApiErrorMessage(
            data,
            "Unable to update employee. Please check the entered details."
          )
        );
        return;
      }

      alert("Employee updated successfully.");
      closeForm();
      await fetchEmployees();
    } catch (error) {
      console.error("Update employee error:", error);
      alert("Unable to connect to the server.");
    } finally {
      setSaving(false);
    }
  };

  // =========================================
  // PERMANENTLY DELETE EMPLOYEE
  // =========================================

  const handleDeleteEmployee = async (employee: Employee) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete ${employee.first_name} ${employee.last_name} (${employee.employee_id})? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      const response = await fetch(getEmployeeUrl(employee.id), {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      const data = await readResponse(response);

      if (!response.ok) {
        alert(
          data.detail ||
            data.error ||
            "Unable to delete employee."
        );
        return;
      }

      setEmployees((previous) =>
        previous.filter((item) => item.id !== employee.id)
      );

      alert("Employee permanently deleted successfully.");
    } catch (error) {
      console.error("Delete employee error:", error);
      alert("Unable to connect to the server.");
    }
  };

  const handleApproveEmployee = async (employee: Employee) => {
    const confirmed = window.confirm(
      `Are you sure you want to approve employee ${employee.employee_id}?`
    );

    if (!confirmed) return;

    try {
      const response = await fetch(API_URLS.APPROVE_EMPLOYEE(employee.id), {
        method: "POST",
        headers: getAuthHeaders(),
      });

      const data = await readResponse(response);

      if (!response.ok) {
        alert(data.error || data.detail || "Unable to approve employee.");
        return;
      }

      alert("Employee approved successfully.");
      await fetchEmployees();
    } catch (error) {
      console.error("Approve employee error:", error);
      alert("Unable to connect to the server.");
    }
  };

  const getRoleName = (role: string) => {
    if (role === "EMPLOYEE") return "Employee / Developer";
    if (role === "MANAGER") return "Manager / Team Lead";
    if (role === "HR") return "HR";
    if (role === "SUPER_ADMIN") return "Super Admin";

    return role || "";
  };

  const getWorkPolicyName = (policy: string) => {
    if (policy === "OFFICE") return "Office";
    if (policy === "WFH") return "Work From Home";
    if (policy === "HYBRID") return "Hybrid";

    return policy || "";
  };

  // SEARCH EMPLOYEES BY NAME, ID, ROLE, POLICY, STATUS AND APPROVAL
  const filteredEmployees = employees.filter((employee) => {
    const searchText = search.trim().toLowerCase();

    if (!searchText) return true;

    const employeeName =
      `${employee.first_name || ""} ${employee.last_name || ""}`;

    const roleName = getRoleName(employee.role);
    const workPolicyName = getWorkPolicyName(employee.work_policy);

    const status = employee.is_active_employee ? "Active" : "Inactive";

    const searchableDetails = [
      employee.first_name,
      employee.last_name,
      employeeName,
      employee.employee_id,
      employee.username,
      employee.email,
      employee.role,
      roleName,
      employee.work_policy,
      workPolicyName,
      status,
      employee.is_active_employee ? "ACTIVE" : "INACTIVE",
      employee.approval_status,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return searchableDetails.includes(searchText);
  });

  const handleSubmit = () => {
    if (editingEmployee) {
      handleUpdateEmployee();
    } else {
      handleCreateEmployee();
    }
  };

  return (
    <div className="employee-management-page">

      {/* SUMMARY CARDS */}
      <div className="employee-summary">

        <div className="employee-summary-card">
          <div className="employee-summary-icon total-icon">👥</div>
          <div>
            <span>Total Employees</span>
            <strong>{employees.length}</strong>
          </div>
        </div>

        <div className="employee-summary-card">
          <div className="employee-summary-icon active-icon">✓</div>
          <div>
            <span>Active Employees</span>
            <strong>
              {employees.filter((item) => item.is_active_employee).length}
            </strong>
          </div>
        </div>

        <div className="employee-summary-card">
          <div className="employee-summary-icon pending-icon">◷</div>
          <div>
            <span>Pending Approval</span>
            <strong>
              {employees.filter(
                (item) => item.approval_status === "PENDING"
              ).length}
            </strong>
          </div>
        </div>

      </div>

      {/* EMPLOYEE TABLE CARD */}
      <div className="employee-table-card">

        <div className="employee-table-toolbar">

          <div className="employee-table-title">
            <h2>All Employees</h2>
            <p>
              {filteredEmployees.length} employee
              {filteredEmployees.length !== 1 ? "s" : ""} found
            </p>
          </div>

          {/* SEARCH */}
          <div className="employee-search employee-search-centered">
            <span>⌕</span>

            <input
              type="text"
              placeholder="Search by name, ID, email, role, policy or status..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                title="Clear search"
              >
                ×
              </button>
            )}
          </div>

          {/* ADD EMPLOYEE BUTTON */}
          <div className="employee-page-actions">
            <button
              className="employee-add-button"
              onClick={openAddForm}
              type="button"
            >
              <span>＋</span>
              Add Employee
            </button>
          </div>

        </div>

        {/* EMPLOYEE TABLE */}
        <div className="employee-table-scroll">
          <table className="employee-management-table">

            <thead>
              <tr>
                <th>EMPLOYEE</th>
                <th>EMPLOYEE ID</th>
                <th>ROLE</th>
                <th>WORK POLICY</th>
                <th>STATUS</th>
                <th>APPROVAL</th>
                <th className="employee-actions-heading">ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="employee-table-message">
                    Loading employees...
                  </td>
                </tr>
              ) : filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={7} className="employee-table-message">
                    <div className="employee-empty-state">
                      <span>👥</span>
                      <strong>No employees found</strong>
                      <p>Try another search or add a new employee.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((employee) => (
                  <tr
                    key={employee.id}
                    onClick={() => openEmployeeDetails(employee)}
                    onKeyDown={(event) => {
                      if (
                        event.target === event.currentTarget &&
                        (event.key === "Enter" || event.key === " ")
                      ) {
                        event.preventDefault();
                        openEmployeeDetails(employee);
                      }
                    }}
                    tabIndex={0}
                    role="link"
                    aria-label={`View details of ${employee.first_name} ${employee.last_name}`}
                    style={{ cursor: "pointer" }}
                  >

                    <td>
                      <div className="employee-person">
                        <div className="employee-avatar">
                          {(employee.first_name?.charAt(0) || "E").toUpperCase()}
                        </div>
                        <div>
                          <strong>
                            {employee.first_name} {employee.last_name}
                          </strong>
                          <span>{employee.email}</span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="employee-id-text">
                        {employee.employee_id}
                      </span>
                    </td>

                    <td>
                      <span className="employee-role">
                        {getRoleName(employee.role)}
                      </span>
                    </td>

                    <td>{getWorkPolicyName(employee.work_policy)}</td>

                    <td>
                      <span
                        className={`employee-status ${
                          employee.is_active_employee
                            ? "status-active"
                            : "status-inactive"
                        }`}
                      >
                        <span className="status-dot"></span>
                        {employee.is_active_employee ? "Active" : "Inactive"}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`employee-approval ${
                          employee.approval_status === "APPROVED"
                            ? "approval-approved"
                            : employee.approval_status === "REJECTED"
                            ? "approval-rejected"
                            : "approval-pending"
                        }`}
                      >
                        {employee.approval_status || "PENDING"}
                      </span>
                    </td>

                    <td>
                      <div
                        className="employee-action-buttons"
                        onClick={(event) => event.stopPropagation()}
                        onKeyDown={(event) => event.stopPropagation()}
                      >

                        {employee.approval_status === "PENDING" && (
                          <button
                            className="employee-action-button approve-action"
                            title="Approve employee"
                            onClick={() => handleApproveEmployee(employee)}
                          >
                            ✓
                          </button>
                        )}

                        <button
                          className="employee-action-button edit-action"
                          title="Edit employee"
                          onClick={() => openEditForm(employee)}
                        >
                          ✎
                        </button>

                        <button
                          className="employee-action-button delete-action"
                          title="Permanently delete employee"
                          onClick={() => handleDeleteEmployee(employee)}
                        >
                          🗑
                        </button>

                      </div>
                    </td>

                  </tr>
                ))
              )}
            </tbody>

          </table>
        </div>
      </div>

      {/* ADD / EDIT EMPLOYEE MODAL */}
      {showForm && (
        <div className="employee-modal-overlay">
          <div className="employee-edit-modal">

            <div className="employee-modal-heading">
              <div>
                <span className="employee-modal-icon">
                  {editingEmployee ? "✎" : "＋"}
                </span>

                <div>
                  <h2>
                    {editingEmployee ? "Edit Employee" : "Add New Employee"}
                  </h2>
                  <p>
                    {editingEmployee
                      ? "Update the employee information below."
                      : "Enter the employee details below."}
                  </p>
                </div>
              </div>

              <button
                className="employee-modal-close"
                onClick={closeForm}
                type="button"
              >
                ×
              </button>
            </div>

            <div className="employee-form-content">

              {/* PERSONAL INFORMATION */}
              <div className="employee-form-section-title">
                PERSONAL INFORMATION
              </div>

              <div className="employee-form-grid">
                <div className="employee-form-group">
                  <label>Name *</label>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(e) => updateForm("fullName", e.target.value)}
                    placeholder="ENTER FULL NAME"
                    required
                    style={{ textTransform: "uppercase" }}
                  />
                </div>

                <div className="employee-form-group">
                  <label>Role *</label>
                  <select
                    value={form.role}
                    onChange={(e) => updateForm("role", e.target.value)}
                    required
                  >
                    <option value="EMPLOYEE">Employee</option>
                    <option value="MANAGER">Management</option>
                  </select>
                </div>

                <div className="employee-form-group">
                  <label>Username *</label>
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) => updateForm("username", e.target.value)}
                    placeholder="Enter username"
                    maxLength={10}
                    required
                  />
                </div>

                <div className="employee-form-group">
                  <label>ID *</label>
                  <input
                    type="text"
                    value={form.employeeId}
                    onChange={(e) => updateForm("employeeId", e.target.value)}
                    placeholder={form.role === "EMPLOYEE" && identifierLoading ? "Fetching from database..." : "Enter Employee ID"}
                    maxLength={11}
                    required
                    readOnly={!editingEmployee && form.role === "EMPLOYEE"}
                    style={{
                      textTransform: "uppercase",
                      backgroundColor: !editingEmployee && form.role === "EMPLOYEE" ? "#f3f4f6" : undefined,
                      cursor: !editingEmployee && form.role === "EMPLOYEE" ? "not-allowed" : "text",
                    }}
                  />
                  {!editingEmployee && form.role === "EMPLOYEE" && (
                    <small>Automatically fetched from the database for Employee role.</small>
                  )}
                </div>

                <div className="employee-form-group">
                  <label>Phone Number</label>
                  <input
                    type="tel"
                    value={form.phoneNumber}
                    onChange={(e) => updateForm("phoneNumber", e.target.value)}
                    placeholder="Enter phone number"
                    maxLength={20}
                  />
                </div>

                <div className="employee-form-group">
                  <label>Email ID *</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => updateForm("email", e.target.value)}
                    placeholder="employee@gmail.com"
                    required
                  />
                </div>

                <div className="employee-form-group">
                  <label>Date of Birth</label>
                  <input
                    type="date"
                    value={form.dateOfBirth}
                    max={new Date().toISOString().split("T")[0]}
                    onChange={(e) => updateForm("dateOfBirth", e.target.value)}
                  />
                </div>
              </div>

              {/* WORK INFORMATION */}
              <div className="employee-form-section-title">
                WORK INFORMATION
              </div>

              <div className="employee-form-grid">
                <div className="employee-form-group">
                  <label>Designation</label>
                  <input
                    type="text"
                    value={form.designation}
                    onChange={(e) => updateForm("designation", e.target.value)}
                    placeholder="Enter designation"
                    maxLength={100}
                  />
                </div>

                <div className="employee-form-group">
                  <label>Joining Date</label>
                  <input
                    type="date"
                    value={form.joiningDate}
                    onChange={(e) => updateForm("joiningDate", e.target.value)}
                  />
                </div>

                <div className="employee-form-group">
                  <label>Work Policy</label>
                  <select
                    value={form.workPolicy}
                    onChange={(e) => updateForm("workPolicy", e.target.value)}
                  >
                    <option value="OFFICE">Office</option>
                    <option value="WFH">Work From Home</option>
                    <option value="HYBRID">Hybrid</option>
                  </select>
                </div>

                <div className="employee-form-group">
                  <label>Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => updateForm("status", e.target.value)}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>

                <div className="employee-form-group">
                  <label>Salary</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.currentSalary}
                    onChange={(e) => updateForm("currentSalary", e.target.value)}
                    placeholder="Enter salary"
                  />
                </div>
              </div>
            </div>

            <div className="employee-modal-actions">

              <button
                className="employee-cancel-button"
                onClick={closeForm}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                className="employee-save-button"
                onClick={handleSubmit}
                disabled={saving || (!editingEmployee && form.role === "EMPLOYEE" && identifierLoading)}
              >
                {saving
                  ? "Saving..."
                  : editingEmployee
                  ? "Save Changes"
                  : "Create Employee"}
              </button>

            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default EmployeeManagement;
