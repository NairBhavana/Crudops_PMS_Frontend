import React, { useState } from "react";
import { API_URLS, getAuthHeaders } from "../api";
import "../admin/Attendance.css";
import "./EmployeeResponsive.css";

const LeaveApplication: React.FC = () => {
    const [leaveType, setLeaveType] = useState("CASUAL");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const submit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        setError("");
        setMessage("");

        if (!startDate || !endDate || !reason.trim()) {
            setError("Complete all required fields.");
            return;
        }

        if (endDate < startDate) {
            setError("End date cannot be earlier than start date.");
            return;
        }

        try {
            setSaving(true);

            const response = await fetch(API_URLS.LEAVE_REQUESTS, {
                method: "POST",
                headers: getAuthHeaders(),
                body: JSON.stringify({
                    leave_type: leaveType,
                    start_date: startDate,
                    end_date: endDate,
                    reason: reason.trim(),
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data?.error ||
                    data?.detail ||
                    "Unable to submit leave request."
                );
            }

            setMessage(
                data.message || "Leave request submitted successfully."
            );

            setStartDate("");
            setEndDate("");
            setReason("");
            setLeaveType("CASUAL");
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to submit leave request."
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="leave-application-card leave-responsive">
            <div>
                <span className="leave-eyebrow">TIME OFF</span>
                <h2>Apply for Leave</h2>
                <p>Submit your leave request for admin/HR approval.</p>
            </div>

            {error && (
                <div className="leave-inline-error" role="alert">
                    {error}
                </div>
            )}

            {message && (
                <div className="leave-inline-success" role="status">
                    {message}
                </div>
            )}

            <form onSubmit={submit} className="leave-application-form">
                <label>
                    Leave Type
                    <select
                        value={leaveType}
                        onChange={(event) => setLeaveType(event.target.value)}
                    >
                        <option value="CASUAL">Casual Leave</option>
                        <option value="SICK">Sick Leave</option>
                    </select>
                </label>

                <div className="leave-date-fields">
                    <label>
                        From
                        <input
                            type="date"
                            value={startDate}
                            onChange={(event) => setStartDate(event.target.value)}
                            required
                        />
                    </label>

                    <label>
                        To
                        <input
                            type="date"
                            value={endDate}
                            min={startDate || undefined}
                            onChange={(event) => setEndDate(event.target.value)}
                            required
                        />
                    </label>
                </div>

                <label>
                    Reason
                    <textarea
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        rows={3}
                        maxLength={1000}
                        placeholder="Explain the reason for your leave"
                    />
                </label>

                <button
                    type="submit"
                    className="leave-apply-button"
                    disabled={saving}
                >
                    {saving ? "Submitting..." : "Submit Leave Request"}
                </button>
            </form>
        </section>
    );
};

export default LeaveApplication;