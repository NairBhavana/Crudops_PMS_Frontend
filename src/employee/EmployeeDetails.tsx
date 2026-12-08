import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { API_URLS, getAuthHeaders, getMultipartHeaders } from "../api";
import "./EmployeeDetails.css";

interface Employee {
  id: number;
  employee_id: string;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  designation: string;
  current_salary: number | null;
  work_policy: string;
  joining_date: string | null;
  date_of_birth: string | null;
  lunch_start_time: string | null;
  lunch_end_time: string | null;
  is_active_employee: boolean;
  is_activated: boolean;
  approval_status: string;
  profile_photo: string | null;
}

interface Project {
  id: number;
  project_name: string;
  status: string;
  assigned_hours: number;
  completed_hours: number;
}

interface Task {
  id: number;
  project: number | null;
  parent_task: number | null;
  assigned_to: number;
  title: string;
  project_name: string | null;
  priority: string;
  status: string;
  due_date: string | null;
  time_limit_minutes: number;
  total_work_seconds: number;
  coin_reward: number;
}

interface AvailableTask {
  id: number;
  title: string;
  project_name: string | null;
  project_id: number | null;
}

interface AttendanceRecord {
  id: number;
  date: string;
  status: "PRESENT" | "LEAVE" | "HOLIDAY" | "WEEK_OFF";
  remarks: string;
}

interface Anniversary {
  employee_id: number;
  employee_name: string;
  designation: string;
  joining_date: string;
  anniversary_date: string;
  years_completed: number;
  days_remaining: number;
  message: string;
}

interface Birthday {
  employee_id: number;
  employee_code: string;
  employee_name: string;
  designation: string;
  date_of_birth: string;
  birthday_date: string;
  days_remaining: number;
  message: string;
}

interface DetailsResponse {
  employee: Employee;
  total_points_awarded?: number;
  projects: Project[];
  tasks: Task[];
  available_projects: Project[];
  available_tasks: AvailableTask[];
}

const FRAME_SIZE = 240;

const ATTENDANCE_STATUSES = [
  { value: "PRESENT", label: "Present", color: "#16a34a" },
  { value: "LEAVE", label: "Leave", color: "#dc2626" },
  { value: "HOLIDAY", label: "Holiday", color: "#2563eb" },
  { value: "WEEK_OFF", label: "Week Off", color: "#9333ea" },
] as const;

const getErrorMessage = (result: any, fallback: string) => {
  if (result?.detail) return result.detail;
  if (result?.error) return result.error;
  if (result?.details) return JSON.stringify(result.details);
  return fallback;
};

const formatDate = (value: string) => {
  if (!value) return "—";

  const [year, month, day] = value.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

const EmployeeDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const photoInputRef = useRef<HTMLInputElement>(null);

  const dragRef = useRef<{
    pointerX: number;
    pointerY: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const [data, setData] = useState<DetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editingEmployee, setEditingEmployee] = useState(false);
  const [editingProjects, setEditingProjects] = useState(false);

  const [employeeForm, setEmployeeForm] = useState<Partial<Employee>>({});
  const [projectIds, setProjectIds] = useState<number[]>([]);
  const [assignedTasks, setAssignedTasks] = useState<Task[]>([]);
  const [expandedProjectId, setExpandedProjectId] = useState<number | null>(null);
  const [updatingTaskId, setUpdatingTaskId] = useState<number | null>(null);
  const [rewardEditTaskId, setRewardEditTaskId] = useState<number | null>(null);
  const [rewardInput, setRewardInput] = useState("1");
  const [savingReward, setSavingReward] = useState(false);
  const currentRole = localStorage.getItem("role") || "";
  const canManageTaskCoins =
    currentRole === "SUPER_ADMIN" || currentRole === "MANAGER";

  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoZoom, setPhotoZoom] = useState(1);
  const [photoOffset, setPhotoOffset] = useState({ x: 0, y: 0 });
  const [photoDimensions, setPhotoDimensions] = useState({
    width: 0,
    height: 0,
  });
  const [photoError, setPhotoError] = useState("");

  // Attendance calendar state
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [attendanceRecords, setAttendanceRecords] = useState<
    AttendanceRecord[]
  >([]);
  const [selectedAttendanceDate, setSelectedAttendanceDate] = useState("");
  const [selectedAttendanceStatus, setSelectedAttendanceStatus] =
    useState<AttendanceRecord["status"]>("PRESENT");
  const [attendanceRemarks, setAttendanceRemarks] = useState("");
  const [attendanceLoading, setAttendanceLoading] = useState(false);

  // Anniversary and birthday notification state
  const [anniversary, setAnniversary] = useState<Anniversary | null>(null);
  const [birthday, setBirthday] = useState<Birthday | null>(null);

  const loadEmployee = async () => {
    if (!id) return;

    try {
      setLoading(true);

      const response = await fetch(API_URLS.EMPLOYEE_DETAIL(Number(id)), {
        headers: getAuthHeaders(),
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(result, "Unable to load employee details.")
        );
      }

      const normalized: DetailsResponse = {
        employee: result.employee ?? result,
        total_points_awarded: Number(result.total_points_awarded ?? 0),
        projects: Array.isArray(result.projects) ? result.projects : [],
        tasks: Array.isArray(result.tasks) ? result.tasks : [],
        available_projects: Array.isArray(result.available_projects)
          ? result.available_projects
          : [],
        available_tasks: Array.isArray(result.available_tasks)
          ? result.available_tasks
          : [],
      };

      if (!normalized.employee?.id) {
        throw new Error("Employee information is missing.");
      }

      setData(normalized);
      setEmployeeForm({ ...normalized.employee });
      setProjectIds(normalized.projects.map((project) => project.id));

      // Load task records with their project, parent-task and coin fields.
      try {
        const tasksResponse = await fetch(API_URLS.TASKS, {
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        const tasksResult = await tasksResponse.json();

        if (!tasksResponse.ok) {
          throw new Error(
            getErrorMessage(tasksResult, "Unable to load employee tasks.")
          );
        }

        const allTasks: Task[] = Array.isArray(tasksResult)
          ? tasksResult
          : Array.isArray(tasksResult.results)
          ? tasksResult.results
          : [];

        setAssignedTasks(
          allTasks.filter(
            (task) =>
              Number(task.assigned_to) === Number(normalized.employee.id) &&
              (task.parent_task === null || task.parent_task === undefined)
          )
        );
      } catch (taskError) {
        console.error("Unable to load project tasks:", taskError);
        setAssignedTasks(
          normalized.tasks
            .filter((task: any) => !task.parent_task)
            .map((task: any) => ({
              ...task,
              project: Number(task.project ?? task.project_id ?? 0) || null,
              parent_task: null,
              assigned_to: normalized.employee.id,
              coin_reward: Number(task.coin_reward ?? 0),
            }))
        );
      }
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "Unable to load employee."
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEmployee();
  }, [id]);

  // Load attendance records for the selected month and year
  const loadAttendance = async () => {
    if (!id) return;

    try {
      setAttendanceLoading(true);

      const year = calendarDate.getFullYear();
      const month = calendarDate.getMonth() + 1;

      const response = await fetch(
        `${API_URLS.EMPLOYEE_ATTENDANCE(
          Number(id)
        )}?year=${year}&month=${month}`,
        { headers: getAuthHeaders() }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(result, "Unable to load attendance.")
        );
      }

      setAttendanceRecords(
        Array.isArray(result.attendance) ? result.attendance : []
      );
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "Unable to load attendance."
      );
    } finally {
      setAttendanceLoading(false);
    }
  };

  useEffect(() => {
    loadAttendance();
  }, [id, calendarDate]);

  // Load upcoming anniversary notifications
  const loadAnniversary = async () => {
    if (!id) return;

    try {
      const response = await fetch(API_URLS.EMPLOYEE_ANNIVERSARIES, {
        headers: getAuthHeaders(),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(result, "Unable to load anniversary information.")
        );
      }

      const notifications: Anniversary[] = Array.isArray(result.notifications)
        ? result.notifications
        : [];

      // Show the work-anniversary reminder only during the 15-day window.
      // Keep it visible from 15 days before the event through the event day.
      setAnniversary(
        notifications.find(
          (item) =>
            item.employee_id === Number(id) &&
            Number.isFinite(Number(item.days_remaining)) &&
            Number(item.days_remaining) >= 0 &&
            Number(item.days_remaining) <= 15
        ) ?? null
      );
    } catch (error) {
      console.error("Anniversary loading failed:", error);
    }
  };

  useEffect(() => {
    loadAnniversary();
  }, [id]);

  // Load upcoming birthday notifications for this employee.
  const loadBirthday = async () => {
    if (!id) return;

    try {
      const birthdayUrl = API_URLS.EMPLOYEE_ANNIVERSARIES.replace(
        /employee-anniversaries\/?$/,
        "employee-birthdays/"
      );

      const response = await fetch(birthdayUrl, {
        headers: getAuthHeaders(),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(result, "Unable to load birthday information.")
        );
      }

      const notifications: Birthday[] = Array.isArray(result.notifications)
        ? result.notifications
        : [];

      // Show the birthday reminder only during the 15-day window.
      // Keep it visible from 15 days before the event through the event day.
      setBirthday(
        notifications.find(
          (item) =>
            item.employee_id === Number(id) &&
            Number.isFinite(Number(item.days_remaining)) &&
            Number(item.days_remaining) >= 0 &&
            Number(item.days_remaining) <= 15
        ) ?? null
      );
    } catch (error) {
      console.error("Birthday loading failed:", error);
    }
  };

  useEffect(() => {
    loadBirthday();
  }, [id]);

  const updateEmployeeField = (
    field: keyof Employee,
    value: string | boolean | number | null
  ) => {
    setEmployeeForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const saveEmployee = async () => {
    if (!id) return;

    try {
      setSaving(true);

      const response = await fetch(API_URLS.EMPLOYEE_DETAIL(Number(id)), {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          first_name: employeeForm.first_name,
          last_name: employeeForm.last_name,
          username: employeeForm.username,
          email: employeeForm.email,
          employee_id: employeeForm.employee_id,
          role: employeeForm.role,
          designation: employeeForm.designation,
          current_salary: employeeForm.current_salary || null,
          work_policy: employeeForm.work_policy,
          joining_date: employeeForm.joining_date || null,
          date_of_birth: employeeForm.date_of_birth || null,
          lunch_start_time: employeeForm.lunch_start_time || null,
          lunch_end_time: employeeForm.lunch_end_time || null,
          is_active_employee: employeeForm.is_active_employee,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(result, "Unable to save employee details.")
        );
      }

      setEditingEmployee(false);

      // Reload the latest employee details and refresh date-based notifications.
      await Promise.all([loadEmployee(), loadAnniversary(), loadBirthday()]);

      alert("Employee details updated successfully.");
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "Unable to save changes."
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoSelection = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    setPhotoError("");

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("Select a JPG, PNG or WebP image.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("Image must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }

    const preview = URL.createObjectURL(file);

    setPhotoPreview((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return preview;
    });

    setPhotoZoom(1);
    setPhotoOffset({ x: 0, y: 0 });
    setPhotoDimensions({ width: 0, height: 0 });
  };

  const getPhotoGeometry = () => {
    const { width, height } = photoDimensions;

    if (!width || !height) return null;

    const baseScale = Math.max(
      FRAME_SIZE / width,
      FRAME_SIZE / height
    );

    const scale = baseScale * photoZoom;
    const renderedWidth = width * scale;
    const renderedHeight = height * scale;

    const maxX = Math.max(0, (renderedWidth - FRAME_SIZE) / 2);
    const maxY = Math.max(0, (renderedHeight - FRAME_SIZE) / 2);

    const offsetX = Math.max(-maxX, Math.min(maxX, photoOffset.x));
    const offsetY = Math.max(-maxY, Math.min(maxY, photoOffset.y));

    return {
      left: (FRAME_SIZE - renderedWidth) / 2 + offsetX,
      top: (FRAME_SIZE - renderedHeight) / 2 + offsetY,
      width: renderedWidth,
      height: renderedHeight,
    };
  };

  const handlePhotoPointerDown = (
    event: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!photoPreview || !photoDimensions.width) return;

    event.currentTarget.setPointerCapture(event.pointerId);

    dragRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      offsetX: photoOffset.x,
      offsetY: photoOffset.y,
    };
  };

  const handlePhotoPointerMove = (
    event: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!dragRef.current) return;

    const deltaX = event.clientX - dragRef.current.pointerX;
    const deltaY = event.clientY - dragRef.current.pointerY;

    setPhotoOffset({
      x: dragRef.current.offsetX + deltaX,
      y: dragRef.current.offsetY + deltaY,
    });
  };

  const stopPhotoDragging = () => {
    dragRef.current = null;
  };

  const cancelPhotoEditing = () => {
    setPhotoPreview((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return null;
    });

    setPhotoZoom(1);
    setPhotoOffset({ x: 0, y: 0 });
    setPhotoDimensions({ width: 0, height: 0 });
    setPhotoError("");

    if (photoInputRef.current) {
      photoInputRef.current.value = "";
    }
  };

  const savePhoto = async () => {
    if (!id || !photoPreview || !photoDimensions.width) {
      setPhotoError("Select a photo before saving.");
      return;
    }

    try {
      setSaving(true);

      const image = new Image();
      image.src = photoPreview;

      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () =>
          reject(new Error("Unable to read selected photo."));
      });

      const geometry = getPhotoGeometry();

      if (!geometry) {
        throw new Error("Unable to calculate photo position.");
      }

      const canvas = document.createElement("canvas");
      canvas.width = 600;
      canvas.height = 600;

      const context = canvas.getContext("2d");

      if (!context) {
        throw new Error("Unable to process photo.");
      }

      const ratio = 600 / FRAME_SIZE;

      context.drawImage(
        image,
        geometry.left * ratio,
        geometry.top * ratio,
        geometry.width * ratio,
        geometry.height * ratio
      );

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/jpeg", 0.92);
      });

      if (!blob) {
        throw new Error("Unable to create cropped photo.");
      }

      const formData = new FormData();
      formData.append("profile_photo", blob, "employee-profile.jpg");

      const response = await fetch(API_URLS.EMPLOYEE_DETAIL(Number(id)), {
        method: "PATCH",
        headers: getMultipartHeaders(),
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(result, "Unable to upload profile photo.")
        );
      }

      cancelPhotoEditing();
      await loadEmployee();

      alert("Profile photo updated successfully.");
    } catch (error) {
      alert(error instanceof Error ? error.message : "Photo upload failed.");
    } finally {
      setSaving(false);
    }
  };

  const saveProjects = async () => {
    if (!id) return;

    try {
      setSaving(true);

      const response = await fetch(API_URLS.EMPLOYEE_DETAIL(Number(id)), {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({ project_ids: projectIds }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(result, "Unable to update projects.")
        );
      }

      setEditingProjects(false);
      await loadEmployee();

      alert("Project assignments updated.");
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "Unable to update projects."
      );
    } finally {
      setSaving(false);
    }
  };

  // Save attendance for a selected calendar date
  const saveAttendance = async () => {
    if (!id || !selectedAttendanceDate) {
      alert("Select a calendar date first.");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(
        API_URLS.EMPLOYEE_ATTENDANCE(Number(id)),
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            date: selectedAttendanceDate,
            status: selectedAttendanceStatus,
            remarks: attendanceRemarks,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(result, "Unable to save attendance.")
        );
      }

      await loadAttendance();

      setSelectedAttendanceDate("");
      setAttendanceRemarks("");

      alert("Attendance saved successfully.");
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "Unable to save attendance."
      );
    } finally {
      setSaving(false);
    }
  };

  const selectCalendarDate = (dateString: string) => {
    setSelectedAttendanceDate(dateString);

    const existing = attendanceRecords.find(
      (record) => record.date === dateString
    );

    setSelectedAttendanceStatus(existing?.status || "PRESENT");
    setAttendanceRemarks(existing?.remarks || "");
  };

  const changeMonth = (amount: number) => {
    setCalendarDate(
      (previous) =>
        new Date(
          previous.getFullYear(),
          previous.getMonth() + amount,
          1
        )
    );
    setSelectedAttendanceDate("");
  };

  // Change the calendar year while keeping the selected month
  const changeYear = (year: number) => {
    setCalendarDate(
      (previous) => new Date(year, previous.getMonth(), 1)
    );
    setSelectedAttendanceDate("");
  };

  const renderCalendar = () => {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<number | null> = [
      ...Array(firstDay).fill(null),
      ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
    ];

    while (cells.length % 7 !== 0) {
      cells.push(null);
    }

    const today = new Date();
    const todayString = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("-");

    // Show 20 previous years and 10 future years.
    // Include the currently selected year if it falls outside that range.
    const currentYear = new Date().getFullYear();
    const calendarYears = Array.from(
      { length: 31 },
      (_, index) => currentYear - 20 + index
    );

    if (!calendarYears.includes(year)) {
      calendarYears.push(year);
      calendarYears.sort((a, b) => a - b);
    }

    return (
      <div className="attendance-calendar">
        <div className="calendar-header">
          <button
            type="button"
            className="calendar-arrow-button"
            onClick={() => changeMonth(-1)}
            aria-label="Previous month"
            title="Previous month"
          >
            &#8249;
          </button>

          <h4>
            {calendarDate.toLocaleDateString("en-IN", {
              month: "long",
            })}
          </h4>

          <button
            type="button"
            className="calendar-arrow-button"
            onClick={() => changeMonth(1)}
            aria-label="Next month"
            title="Next month"
          >
            &#8250;
          </button>

          <select
            className="calendar-year-select"
            aria-label="Choose calendar year"
            value={year}
            onChange={(event) => changeYear(Number(event.target.value))}
          >
            {calendarYears.map((calendarYear) => (
              <option key={calendarYear} value={calendarYear}>
                {calendarYear}
              </option>
            ))}
          </select>
        </div>

        <div className="calendar-weekdays">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <div key={day}>{day}</div>
          ))}
        </div>

        <div className="calendar-grid">
          {cells.map((day, index) => {
            if (!day) {
              return (
                <div className="calendar-empty" key={`empty-${index}`} />
              );
            }

            const dateString = [
              year,
              String(month + 1).padStart(2, "0"),
              String(day).padStart(2, "0"),
            ].join("-");

            const record = attendanceRecords.find(
              (item) => item.date === dateString
            );

            const statusInfo = ATTENDANCE_STATUSES.find(
              (item) => item.value === record?.status
            );

            const isSelected = selectedAttendanceDate === dateString;
            const isToday = todayString === dateString;

            return (
              <button
                type="button"
                key={dateString}
                className={`calendar-day ${isSelected ? "selected" : ""}`}
                onClick={() => selectCalendarDate(dateString)}
                style={{
                  border: isSelected
                    ? "2px solid #2563eb"
                    : isToday
                    ? "2px solid #64748b"
                    : "1px solid #e2e8f0",
                  background: statusInfo
                    ? `${statusInfo.color}18`
                    : "#ffffff",
                }}
                title={record?.status || "No attendance recorded"}
              >
                <span className="calendar-day-number">{day}</span>

                {statusInfo && (
                  <small
                    className={`calendar-day-status ${statusInfo.value.toLowerCase().replace("_", "-")}`}
                    style={{ color: statusInfo.color }}
                  >
                    {statusInfo.label}
                  </small>
                )}
              </button>
            );
          })}
        </div>

        <div className="calendar-legend">
          {ATTENDANCE_STATUSES.map((item) => (
            <span className="calendar-legend-item" key={item.value}>
              <i
                className={`calendar-legend-dot ${item.value
                  .toLowerCase()
                  .replace("_", "-")}`}
                style={{ background: item.color }}
              />
              {item.label}
            </span>
          ))}
        </div>

        {selectedAttendanceDate && (
          <div className="attendance-editor">
            <h4>Attendance for {formatDate(selectedAttendanceDate)}</h4>

            <div className="detail-field">
              <label htmlFor="attendanceStatus">Attendance Status</label>
              <select
                id="attendanceStatus"
                value={selectedAttendanceStatus}
                onChange={(event) =>
                  setSelectedAttendanceStatus(
                    event.target.value as AttendanceRecord["status"]
                  )
                }
              >
                {ATTENDANCE_STATUSES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="detail-field">
              <label htmlFor="attendanceRemarks">Remarks</label>
              <input
                id="attendanceRemarks"
                type="text"
                value={attendanceRemarks}
                onChange={(event) =>
                  setAttendanceRemarks(event.target.value)
                }
                placeholder="Optional remarks"
              />
            </div>

            <div className="attendance-editor-actions">
              <button
                className="primary-button"
                onClick={saveAttendance}
                disabled={saving}
              >
                {saving ? "Saving..." : "Save Attendance"}
              </button>

              <button
                className="text-button"
                onClick={() => setSelectedAttendanceDate("")}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="employee-details-loading">
        Loading employee details...
      </div>
    );
  }

  if (!data?.employee) {
    return (
      <div className="employee-details-loading">
        Employee information could not be loaded.
      </div>
    );
  }

  const {
    employee,
    projects,
    available_projects,
  } = data;

  const geometry = getPhotoGeometry();

  return (
    <main className="employee-details-page">
      <style>{`
        /* Keep every card on the employee details page compact. */
        .employee-details-page .employee-details-card {
          padding: 12px 14px;
          margin-bottom: 12px;
          border-radius: 12px;
        }
        .employee-details-page .profile-card {
          padding: 14px;
        }
        .employee-details-page .employee-accordion {
          padding: 0 14px 12px;
        }
        .employee-details-page .employee-accordion-summary {
          padding: 12px 2px;
          font-size: 14px;
        }
        .employee-details-page .employee-points-summary {
          min-width: 150px;
          padding: 10px 14px;
          border-radius: 10px;
          margin: 0;
          align-self: center;
          flex: 0 0 auto;
        }
        .employee-details-page .employee-points-summary-label {
          font-size: 11px;
        }
        .employee-details-page .employee-points-summary-value {
          margin-top: 3px;
          font-size: 22px;
        }
        .employee-details-page .employee-accordion p {
          margin: 6px 0;
          font-size: 13px;
        }
        .employee-accordion {
          padding-top: 0;
        }
        .employee-details-page select {
          font-size: 12px;
        }
        .employee-details-page select option {
          font-size: 12px;
          line-height: 1.25;
          padding: 3px 6px;
        }
        .employee-accordion-summary {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 18px 20px;
          cursor: pointer;
          list-style: none;
          font-weight: 700;
          color: #1e293b;
          user-select: none;
        }
        .employee-accordion-summary::-webkit-details-marker {
          display: none;
        }
        .employee-accordion-summary::marker {
          content: "";
        }
        .employee-accordion-chevron {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 22px;
          line-height: 1;
          transition: transform 0.2s ease;
        }
        .employee-accordion[open] .employee-accordion-chevron {
          transform: rotate(180deg);
        }
        .employee-accordion > .section-heading h3,
        .employee-accordion > h3 {
          display: none;
        }
        .employee-accordion > .section-heading {
          padding-top: 0;
        }
        .employee-points-summary {
          margin-left: 0;
          align-self: center;
          min-width: 190px;
          padding: 16px 22px;
          border: 1px solid #f1d48a;
          border-radius: 14px;
          background: #fffbeb;
          text-align: center;
        }
        .employee-points-summary-label {
          display: block;
          color: #92400e;
          font-size: 13px;
          font-weight: 600;
        }
        .employee-points-summary-value {
          display: block;
          margin-top: 5px;
          color: #78350f;
          font-size: 28px;
          font-weight: 800;
          line-height: 1.2;
        }
        @media (max-width: 700px) {
          .employee-points-summary {
            margin-left: 0;
            width: auto;
            min-width: 150px;
            box-sizing: border-box;
          }
          .employee-details-page .employee-details-card {
            padding: 10px 12px;
          }
          .employee-details-page .profile-card {
            padding: 12px;
          }
          .employee-details-page .employee-accordion-summary {
            padding: 10px 2px;
          }
        }
      `}</style>
      <header className="employee-details-header">
        <div>
          <button
            className="back-button"
            onClick={() => navigate("/employees")}
          >
            ←
          </button>
          <h2>Employee Details</h2>
        </div>
      </header>

      {/* Birthday notification */}
      {birthday && (
        <details
          className="employee-details-card employee-accordion"
          style={{
            borderLeft: "4px solid #db2777",
            background: "#fdf2f8",
          }}
        >
          <summary className="employee-accordion-summary">
            <span>🎂 Upcoming Birthday</span>
            <span className="employee-accordion-chevron" aria-hidden="true">⌄</span>
          </summary>
          <h3>🎂 Upcoming Birthday</h3>
          <p>{birthday.message}</p>
          <p>
            <strong>Birthday date:</strong> {formatDate(birthday.birthday_date)}
          </p>
          <p>
            {birthday.days_remaining === 0
              ? "Today is the employee's birthday!"
              : birthday.days_remaining === 1
              ? "The birthday is tomorrow."
              : `${birthday.days_remaining} day(s) remaining.`}
          </p>
        </details>
      )}

      {/* Anniversary notification */}
      {anniversary && (
        <details
          className="employee-details-card employee-accordion"
          style={{
            borderLeft: "4px solid #d97706",
            background: "#fffbeb",
          }}
        >
          <summary className="employee-accordion-summary">
            <span>🎉 Upcoming Work Anniversary</span>
            <span className="employee-accordion-chevron" aria-hidden="true">⌄</span>
          </summary>
          <h3>🎉 Upcoming Work Anniversary</h3>
          <p>{anniversary.message}</p>
          <p>
            <strong>Anniversary date:</strong>{" "}
            {formatDate(anniversary.anniversary_date)}
          </p>
          <p>
            <strong>Completed years:</strong> {anniversary.years_completed}
          </p>
          <p>
            {anniversary.days_remaining === 0
              ? "The anniversary is today!"
              : `${anniversary.days_remaining} day(s) remaining.`}
          </p>
        </details>
      )}

      <section className="employee-details-card profile-card">
        <div className="profile-layout">
          <div className="profile-photo-area">
            <div
              className={`profile-photo-frame ${
                photoPreview ? "photo-editing" : ""
              }`}
              onPointerDown={handlePhotoPointerDown}
              onPointerMove={handlePhotoPointerMove}
              onPointerUp={stopPhotoDragging}
              onPointerCancel={stopPhotoDragging}
            >
              {photoPreview ? (
                <img
                  src={photoPreview}
                  alt="Photo preview"
                  draggable={false}
                  onLoad={(event) => {
                    setPhotoDimensions({
                      width: event.currentTarget.naturalWidth,
                      height: event.currentTarget.naturalHeight,
                    });
                  }}
                  style={
                    geometry
                      ? {
                          position: "absolute",
                          width: geometry.width,
                          height: geometry.height,
                          left: geometry.left,
                          top: geometry.top,
                          maxWidth: "none",
                          maxHeight: "none",
                        }
                      : { visibility: "hidden" }
                  }
                />
              ) : employee.profile_photo ? (
                <img src={employee.profile_photo} alt="Employee profile" />
              ) : (
                <div className="profile-photo-placeholder">
                  {(employee.first_name?.[0] ||
                    employee.username?.[0] ||
                    "E").toUpperCase()}
                </div>
              )}

              {photoPreview && (
                <span className="photo-drag-hint">Drag to position</span>
              )}
            </div>

            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={handlePhotoSelection}
            />

            <button
              className="secondary-button photo-upload-button"
              onClick={() => photoInputRef.current?.click()}
            >
              {employee.profile_photo ? "Change Photo" : "Upload Photo"}
            </button>

            {photoPreview && (
              <div className="photo-controls">
                <div className="photo-zoom-label">
                  <label htmlFor="photoZoom">Zoom</label>
                  <span>{photoZoom.toFixed(1)}x</span>
                </div>

                <input
                  id="photoZoom"
                  type="range"
                  min="1"
                  max="3"
                  step="0.05"
                  value={photoZoom}
                  onChange={(event) =>
                    setPhotoZoom(Number(event.target.value))
                  }
                />

                <div className="photo-control-actions">
                  <button
                    className="secondary-button"
                    onClick={() => {
                      setPhotoZoom(1);
                      setPhotoOffset({ x: 0, y: 0 });
                    }}
                  >
                    Reset
                  </button>

                  <button
                    className="primary-button"
                    onClick={savePhoto}
                    disabled={saving || !photoDimensions.width}
                  >
                    {saving ? "Saving..." : "Save Photo"}
                  </button>

                  <button
                    className="text-button"
                    onClick={cancelPhotoEditing}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {photoError && <p className="form-error">{photoError}</p>}

            <small>JPG, PNG or WebP · Maximum 5 MB</small>
          </div>

          <div className="profile-summary">
            <h3>
              {employee.first_name} {employee.last_name}
            </h3>
            <p className="employee-code">{employee.employee_id}</p>
            <p>{employee.email}</p>

            <div className="profile-tags">
              <span>{employee.role}</span>
              {employee.designation && <span>{employee.designation}</span>}
              <span>{employee.work_policy}</span>
              <span
                className={
                  employee.is_active_employee
                    ? "status-active"
                    : "status-inactive"
                }
              >
                {employee.is_active_employee ? "Active" : "Inactive"}
              </span>
            </div>
          </div>

          <div className="employee-points-summary">
            <span className="employee-points-summary-label">
              Total Coins Earned
            </span>
            <span className="employee-points-summary-value">
              {Math.max(
                Number(data.total_points_awarded || 0),
                assignedTasks.reduce(
                  (total, task) =>
                    total +
                    (task.status === "COMPLETED"
                      ? Math.max(0, Number(task.coin_reward || 0))
                      : 0),
                  0
                )
              ).toLocaleString("en-IN")}
            </span>
          </div>
        </div>
      </section>

      <details className="employee-details-card employee-accordion">
        <summary className="employee-accordion-summary">
          <span>Personal & Work Details</span>
          <span className="employee-accordion-chevron" aria-hidden="true">⌄</span>
        </summary>
        <div className="section-heading">
          <h3>Personal & Work Details</h3>
          <button
            className="secondary-button"
            onClick={() => {
              if (editingEmployee) {
                setEmployeeForm({ ...employee });
              }
              setEditingEmployee(!editingEmployee);
            }}
          >
            {editingEmployee ? "Cancel" : "Edit"}
          </button>
        </div>

        <div className="details-grid">
          <div className="detail-field">
            <label>Employee ID</label>
            {editingEmployee ? (
              <input
                value={employeeForm.employee_id || ""}
                onChange={(event) =>
                  updateEmployeeField("employee_id", event.target.value)
                }
              />
            ) : (
              <p>{employee.employee_id}</p>
            )}
          </div>

          <div className="detail-field">
            <label>First Name</label>
            {editingEmployee ? (
              <input
                value={employeeForm.first_name || ""}
                onChange={(event) =>
                  updateEmployeeField("first_name", event.target.value)
                }
              />
            ) : (
              <p>{employee.first_name || "—"}</p>
            )}
          </div>

          <div className="detail-field">
            <label>Last Name</label>
            {editingEmployee ? (
              <input
                value={employeeForm.last_name || ""}
                onChange={(event) =>
                  updateEmployeeField("last_name", event.target.value)
                }
              />
            ) : (
              <p>{employee.last_name || "—"}</p>
            )}
          </div>

          <div className="detail-field">
            <label>Date of Birth</label>
            {editingEmployee ? (
              <input
                type="date"
                max={new Date().toISOString().split("T")[0]}
                value={employeeForm.date_of_birth || ""}
                onChange={(event) =>
                  updateEmployeeField("date_of_birth", event.target.value || null)
                }
              />
            ) : (
              <p>{employee.date_of_birth ? formatDate(employee.date_of_birth) : "—"}</p>
            )}
          </div>

          <div className="detail-field">
            <label>Username</label>
            {editingEmployee ? (
              <input
                value={employeeForm.username || ""}
                onChange={(event) =>
                  updateEmployeeField("username", event.target.value)
                }
              />
            ) : (
              <p>{employee.username}</p>
            )}
          </div>

          <div className="detail-field">
            <label>Email</label>
            {editingEmployee ? (
              <input
                type="email"
                value={employeeForm.email || ""}
                onChange={(event) =>
                  updateEmployeeField("email", event.target.value)
                }
              />
            ) : (
              <p>{employee.email}</p>
            )}
          </div>

          <div className="detail-field">
            <label>Job Designation</label>
            {editingEmployee ? (
              <input
                type="text"
                maxLength={100}
                value={employeeForm.designation || ""}
                placeholder="Enter designation"
                onChange={(event) =>
                  updateEmployeeField("designation", event.target.value)
                }
              />
            ) : (
              <p>{employee.designation || "—"}</p>
            )}
          </div>

          <div className="detail-field">
            <label>Current Salary</label>
            {editingEmployee ? (
              <input
                type="number"
                min="0"
                step="0.01"
                value={employeeForm.current_salary ?? ""}
                placeholder="Enter current salary"
                onChange={(event) =>
                  updateEmployeeField(
                    "current_salary",
                    event.target.value === ""
                      ? null
                      : Number(event.target.value)
                  )
                }
              />
            ) : (
              <p>
                {employee.current_salary !== null &&
                employee.current_salary !== undefined
                  ? `₹${Number(employee.current_salary).toLocaleString("en-IN")}`
                  : "—"}
              </p>
            )}
          </div>

          <div className="detail-field">
            <label>Joining Date</label>
            {editingEmployee ? (
              <input
                type="date"
                value={employeeForm.joining_date || ""}
                onChange={(event) =>
                  updateEmployeeField("joining_date", event.target.value)
                }
              />
            ) : (
              <p>{employee.joining_date || "—"}</p>
            )}
          </div>

          <div className="detail-field">
            <label>Role (System Permission)</label>
            {editingEmployee ? (
              <select
                value={employeeForm.role || "EMPLOYEE"}
                onChange={(event) =>
                  updateEmployeeField("role", event.target.value)
                }
              >
                <option value="SUPER_ADMIN">Super Admin</option>
                <option value="HR">HR</option>
                <option value="MANAGER">Manager</option>
                <option value="EMPLOYEE">Employee</option>
              </select>
            ) : (
              <p>{employee.role}</p>
            )}
          </div>

          <div className="detail-field">
            <label>Work Policy</label>
            {editingEmployee ? (
              <select
                value={employeeForm.work_policy || "OFFICE"}
                onChange={(event) =>
                  updateEmployeeField("work_policy", event.target.value)
                }
              >
                <option value="OFFICE">Office</option>
                <option value="WFH">Work From Home</option>
                <option value="HYBRID">Hybrid</option>
              </select>
            ) : (
              <p>{employee.work_policy}</p>
            )}
          </div>

          <div className="detail-field">
            <label>Lunch Start Time</label>
            {editingEmployee ? (
              <input
                type="time"
                value={employeeForm.lunch_start_time || ""}
                onChange={(event) =>
                  updateEmployeeField(
                    "lunch_start_time",
                    event.target.value || null
                  )
                }
              />
            ) : (
              <p>{employee.lunch_start_time || "—"}</p>
            )}
          </div>

          <div className="detail-field">
            <label>Lunch End Time</label>
            {editingEmployee ? (
              <input
                type="time"
                value={employeeForm.lunch_end_time || ""}
                onChange={(event) =>
                  updateEmployeeField(
                    "lunch_end_time",
                    event.target.value || null
                  )
                }
              />
            ) : (
              <p>{employee.lunch_end_time || "—"}</p>
            )}
          </div>

          <div className="detail-field">
            <label>Employment Status</label>
            {editingEmployee ? (
              <select
                value={String(employeeForm.is_active_employee ?? true)}
                onChange={(event) =>
                  updateEmployeeField(
                    "is_active_employee",
                    event.target.value === "true"
                  )
                }
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            ) : (
              <p>{employee.is_active_employee ? "Active" : "Inactive"}</p>
            )}
          </div>

          <div className="detail-field">
            <label>Activation Status</label>
            <p>{employee.is_activated ? "Activated" : "Not Activated"}</p>
          </div>

          <div className="detail-field">
            <label>Approval Status</label>
            <p>{employee.approval_status}</p>
          </div>
        </div>

        {editingEmployee && (
          <div className="form-actions">
            <button
              className="primary-button"
              onClick={saveEmployee}
              disabled={saving}
            >
              {saving ? "Saving..." : "Save Details"}
            </button>
          </div>
        )}
      </details>

      {/* Staff working days and leave calendar */}
      <details className="employee-details-card employee-accordion">
        <summary className="employee-accordion-summary">
          <span>Staff Working Days & Leave Calendar</span>
          <span className="employee-accordion-chevron" aria-hidden="true">⌄</span>
        </summary>
        <div className="section-heading">
          <h3>Staff Working Days & Leave Calendar</h3>
          {attendanceLoading && <span>Loading attendance...</span>}
        </div>

        <p>
          Select a date to record whether the employee was present, on leave,
          on holiday or on a weekly off.
        </p>

        {renderCalendar()}
      </details>

      <details className="employee-details-card employee-accordion">
        <summary className="employee-accordion-summary">
          <span>Assigned Projects</span>
          <span className="employee-accordion-chevron" aria-hidden="true">⌄</span>
        </summary>
        <div className="section-heading">
          <h3>
            Assigned Projects{" "}
            <span className="count-label">{projects.length}</span>
          </h3>

          <button
            className="secondary-button"
            onClick={() => {
              if (editingProjects) {
                setProjectIds(projects.map((project) => project.id));
              }
              setEditingProjects(!editingProjects);
            }}
          >
            {editingProjects ? "Cancel" : "Edit Projects"}
          </button>
        </div>

        {editingProjects && (
          <div className="assignment-editor">
            <div className="project-selection-grid">
              {available_projects.map((project) => (
                <label className="assignment-option" key={project.id}>
                  <input
                    type="checkbox"
                    checked={projectIds.includes(project.id)}
                    onChange={(event) =>
                      setProjectIds((previous) =>
                        event.target.checked
                          ? [...previous, project.id]
                          : previous.filter(
                              (projectId) => projectId !== project.id
                            )
                      )
                    }
                  />
                  <span>{project.project_name}</span>
                </label>
              ))}
            </div>

            <button
              className="primary-button"
              onClick={saveProjects}
              disabled={saving}
            >
              {saving ? "Saving..." : "Save Projects"}
            </button>
          </div>
        )}

        <div className="details-table-wrapper">
          <table className="details-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Status</th>
                <th>Hours Allotted</th>
                <th>Hours Completed</th>
              </tr>
            </thead>

            <tbody>
              {projects.length === 0 ? (
                <tr>
                  <td colSpan={4} className="empty-cell">
                    No projects assigned.
                  </td>
                </tr>
              ) : (
                projects.map((project) => {
                  const projectTasks = assignedTasks.filter(
                    (task) => Number(task.project) === Number(project.id)
                  );
                  const isExpanded = expandedProjectId === project.id;

                  return (
                    <React.Fragment key={project.id}>
                      <tr
                        onClick={() =>
                          setExpandedProjectId(isExpanded ? null : project.id)
                        }
                        style={{ cursor: "pointer" }}
                        title="Click to view parent tasks"
                      >
                        <td className="table-primary-text">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setExpandedProjectId(
                                isExpanded ? null : project.id
                              );
                            }}
                            style={{
                              border: 0,
                              background: "transparent",
                              color: "inherit",
                              cursor: "pointer",
                              padding: 0,
                              font: "inherit",
                              fontWeight: 700,
                              textAlign: "left",
                            }}
                          >
                            <span style={{ marginRight: 8 }}>
                              {isExpanded ? "▾" : "▸"}
                            </span>
                            {project.project_name}
                          </button>
                        </td>
                        <td>{project.status}</td>
                        <td>
                          {Number(project.assigned_hours || 0).toFixed(2)} hrs
                        </td>
                        <td>
                          {Number(project.completed_hours || 0).toFixed(2)} hrs
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr>
                          <td colSpan={4} style={{ padding: "12px 14px" }}>
                            <div style={{ display: "grid", gap: 10 }}>
                              <strong>Parent Tasks ({projectTasks.length})</strong>

                              {projectTasks.length === 0 ? (
                                <p className="empty-cell">
                                  No parent tasks are assigned under this project.
                                </p>
                              ) : (
                                <div className="details-table-wrapper">
                                  <table className="details-table task-details-table">
                                    <thead>
                                      <tr>
                                        <th>Task</th>
                                        <th>Priority</th>
                                        <th>Due Date</th>
                                        <th>Status</th>
                                        <th>Coins</th>
                                        {canManageTaskCoins && <th>Reward</th>}
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {projectTasks.map((task) => {
                                        const isCompleted = task.status === "COMPLETED";
                                        const currentReward = Math.max(
                                          0,
                                          Number(task.coin_reward || 0)
                                        );

                                        return (
                                          <tr key={task.id}>
                                            <td className="table-primary-text">{task.title}</td>
                                            <td>{task.priority || "—"}</td>
                                            <td>{task.due_date || "—"}</td>
                                            <td>
                                              {canManageTaskCoins ? (
                                                <select
                                                  value={isCompleted ? "COMPLETED" : "PENDING"}
                                                  disabled={updatingTaskId === task.id || isCompleted}
                                                  onChange={async (event) => {
                                                    if (event.target.value !== "COMPLETED") return;
                                                    const confirmed = window.confirm(
                                                      `Mark "${task.title}" as completed? This will automatically award 1 base coin.`
                                                    );
                                                    if (!confirmed) return;

                                                    try {
                                                      setUpdatingTaskId(task.id);
                                                      const response = await fetch(
                                                        API_URLS.TASK_DETAIL(task.id),
                                                        {
                                                          method: "PUT",
                                                          headers: getAuthHeaders(),
                                                          body: JSON.stringify({ status: "COMPLETED" }),
                                                        }
                                                      );
                                                      const result = await response.json();
                                                      if (!response.ok) {
                                                        throw new Error(
                                                          getErrorMessage(
                                                            result,
                                                            "Unable to complete this task. Ensure all subtasks are completed."
                                                          )
                                                        );
                                                      }
                                                      await loadEmployee();
                                                      alert(
                                                        "Task completed successfully. 1 base coin has been awarded."
                                                      );
                                                    } catch (error) {
                                                      alert(
                                                        error instanceof Error
                                                          ? error.message
                                                          : "Unable to complete task."
                                                      );
                                                    } finally {
                                                      setUpdatingTaskId(null);
                                                    }
                                                  }}
                                                >
                                                  <option value="PENDING">Pending</option>
                                                  <option value="COMPLETED">Completed</option>
                                                </select>
                                              ) : (
                                                <span>{isCompleted ? "Completed" : "Pending"}</span>
                                              )}
                                            </td>
                                            <td>{isCompleted ? currentReward : "—"}</td>
                                            {canManageTaskCoins && (
                                              <td>
                                                {isCompleted ? (
                                                  rewardEditTaskId === task.id ? (
                                                    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                                                      <input
                                                        type="number"
                                                        min="1"
                                                        step="1"
                                                        value={rewardInput}
                                                        onChange={(event) => setRewardInput(event.target.value)}
                                                        style={{ width: 76, padding: "5px 7px" }}
                                                      />
                                                      <button
                                                        type="button"
                                                        className="primary-button"
                                                        disabled={savingReward}
                                                        onClick={async () => {
                                                          const total = Number(rewardInput);
                                                          if (!Number.isSafeInteger(total) || total < 1) {
                                                            alert("Enter a whole number of at least 1 coin.");
                                                            return;
                                                          }
                                                          try {
                                                            setSavingReward(true);
                                                            const response = await fetch(
                                                              API_URLS.UPDATE_TASK_COIN_REWARD(task.id),
                                                              {
                                                                method: "PATCH",
                                                                headers: getAuthHeaders(),
                                                                body: JSON.stringify({ coin_reward: total }),
                                                              }
                                                            );
                                                            const result = await response.json();
                                                            if (!response.ok) {
                                                              throw new Error(
                                                                getErrorMessage(result, "Unable to update coin reward.")
                                                              );
                                                            }
                                                            setRewardEditTaskId(null);
                                                            await loadEmployee();
                                                            alert("Coin reward updated successfully.");
                                                          } catch (error) {
                                                            alert(
                                                              error instanceof Error
                                                                ? error.message
                                                                : "Unable to update coin reward."
                                                            );
                                                          } finally {
                                                            setSavingReward(false);
                                                          }
                                                        }}
                                                      >
                                                        Save
                                                      </button>
                                                      <button
                                                        type="button"
                                                        className="text-button"
                                                        onClick={() => setRewardEditTaskId(null)}
                                                        disabled={savingReward}
                                                      >
                                                        Cancel
                                                      </button>
                                                    </div>
                                                  ) : (
                                                    <button
                                                      type="button"
                                                      className="secondary-button"
                                                      onClick={() => {
                                                        setRewardEditTaskId(task.id);
                                                        setRewardInput(String(Math.max(1, currentReward)));
                                                      }}
                                                    >
                                                      Edit Coins
                                                    </button>
                                                  )
                                                ) : (
                                                  <span>Available after completion</span>
                                                )}
                                              </td>
                                            )}
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </details>
    </main>
  );
};

export default EmployeeDetails;