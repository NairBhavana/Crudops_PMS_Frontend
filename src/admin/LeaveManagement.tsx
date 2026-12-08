import React, { useCallback, useEffect, useState } from "react";
import { API_URLS, getAuthHeaders } from "../api";

type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "ALL";
interface LeaveRequest {
  id: number;
  employee_id: number;
  employee_name: string;
  employee_code?: string;
  leave_type: string;
  leave_type_display: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: Exclude<LeaveStatus, "ALL">;
  decision_remarks?: string;
  created_at: string;
}

const getLeaveApiUrl = () => {
  const attendanceUrl = API_URLS.EMPLOYEE_ATTENDANCE(0);
  const leaveUrl = attendanceUrl.replace(/employees\/0\/attendance\/?$/, "leave-requests/");
  if (leaveUrl === attendanceUrl) throw new Error("Unable to determine the leave request API URL from API_URLS.EMPLOYEE_ATTENDANCE.");
  return leaveUrl;
};
const getMessage = (data: any, fallback: string) => data?.detail || data?.error || data?.message || fallback;
const displayDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const LeaveManagement: React.FC = () => {
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [filter, setFilter] = useState<LeaveStatus>("PENDING");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [remarks, setRemarks] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const isAdmin = ["SUPER_ADMIN", "HR"].includes(localStorage.getItem("role") || "");

  const loadRequests = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const response = await fetch(`${getLeaveApiUrl()}?status=${filter}`, { headers: getAuthHeaders(), cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(getMessage(data, "Unable to load leave requests."));
      setRequests(Array.isArray(data.leave_requests) ? data.leave_requests : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load leave requests.");
      setRequests([]);
    } finally { setLoading(false); }
  }, [filter]);

  useEffect(() => { loadRequests(); }, [loadRequests]);

  const decide = async (item: LeaveRequest, action: "APPROVE" | "REJECT") => {
    const note = (remarks[item.id] || "").trim();
    if (action === "REJECT" && !note) {
      setError("Enter a reason before rejecting this leave request.");
      return;
    }
    try {
      setBusyId(item.id); setError(""); setSuccess("");
      const response = await fetch(`${getLeaveApiUrl()}${item.id}/decision/`, {
        method: "PATCH", headers: getAuthHeaders(),
        body: JSON.stringify({ action, remarks: note }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(getMessage(data, "Unable to update leave request."));
      setSuccess(data.message || "Leave request updated.");
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update leave request.");
    } finally { setBusyId(null); }
  };

  return (
    <aside className="leave-management-panel">
      <div className="leave-panel-heading">
        <div><span className="leave-eyebrow"></span><h2>Leave Management</h2></div>
      </div>
      <div className="leave-filter-tabs" role="tablist" aria-label="Leave request status">
        {(["PENDING", "APPROVED", "REJECTED", "ALL"] as LeaveStatus[]).map((value) => (
          <button type="button" role="tab" aria-selected={filter === value} className={filter === value ? "active" : ""} key={value} onClick={() => setFilter(value)}>{value === "ALL" ? "All" : value[0] + value.slice(1).toLowerCase()}</button>
        ))}
      </div>
      <div className="leave-count-row"><span>{filter === "ALL" ? "All requests" : `${filter[0]}${filter.slice(1).toLowerCase()} requests`}</span><strong>{requests.length}</strong></div>
      {error && <div className="leave-inline-error" role="alert">{error}</div>}
      {success && <div className="leave-inline-success" role="status">{success}</div>}
      {loading ? <div className="leave-empty-state">Loading leave requests...</div> : requests.length === 0 ? <div className="leave-empty-state">No {filter === "ALL" ? "leave" : filter.toLowerCase()} requests found.</div> : (
        <div className="leave-request-list">
          {requests.map((item) => (
            <article className="leave-request-card" key={item.id}>
              <div className="leave-request-top"><div className="leave-employee-avatar">{(item.employee_name || "E").charAt(0).toUpperCase()}</div><div className="leave-employee-info"><strong>{item.employee_name}</strong><span>{item.employee_code || `Employee #${item.employee_id}`}</span></div><span className={`leave-status-pill ${item.status.toLowerCase()}`}>{item.status}</span></div>
              <div className="leave-request-type">{item.leave_type_display}</div>
              <div className="leave-request-dates">{displayDate(item.start_date)} <span>to</span> {displayDate(item.end_date)}</div>
              <p className="leave-request-reason">{item.reason}</p>
              {item.decision_remarks && <p className="leave-decision-remarks">Decision: {item.decision_remarks}</p>}
              {isAdmin && item.status === "PENDING" && <div className="leave-review-actions"><textarea aria-label={`Decision remarks for ${item.employee_name}`} value={remarks[item.id] || ""} onChange={(event) => setRemarks((old) => ({ ...old, [item.id]: event.target.value }))} placeholder="Optional approval note / required rejection reason" maxLength={500} rows={2} /><div><button type="button" className="leave-approve-button" onClick={() => decide(item, "APPROVE")} disabled={busyId === item.id}>{busyId === item.id ? "Saving..." : "Approve"}</button><button type="button" className="leave-reject-button" onClick={() => decide(item, "REJECT")} disabled={busyId === item.id}>Reject</button></div></div>}
            </article>
          ))}
        </div>
      )}
      <div className="leave-panel-footnote">Approved leave is automatically reflected in the employee attendance calendar. Weekly and company holidays are excluded.</div>
    </aside>
  );
};

export default LeaveManagement;
