import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { API_URLS, getAuthHeaders } from "../api";
import LeaveManagement from "./LeaveManagement";
import EmployeeAttendanceCalendar from "../employee/EmployeeAttendanceCalendar";
import LeaveApplication from "../employee/LeaveApplication";
import "./Attendance.css";

interface Employee {
  id: number;
  employee_id?: string;
  first_name?: string;
  last_name?: string;
  username?: string;
  email?: string;
  is_active_employee?: boolean;
}

type AttendanceStatus = "PRESENT" | "LEAVE" | "HOLIDAY" | "WEEK_OFF";

interface AttendanceRecord {
  id: number;
  date: string;
  status: AttendanceStatus;
  remarks?: string;
}

interface CompanyHoliday {
  id: number;
  date: string;
  name: string;
  remarks?: string;
}

const STATUS_OPTIONS: Array<{ value: AttendanceStatus; label: string }> = [
  { value: "PRESENT", label: "Present at Office" },
  { value: "LEAVE", label: "Leave" },
  { value: "HOLIDAY", label: "Holiday" },
  { value: "WEEK_OFF", label: "Week Off" },
];

const getErrorMessage = (data: any, fallback: string) =>
  data?.detail || data?.error || data?.message || fallback;

const toDateString = (year: number, month: number, day: number) =>
  `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

const formatDate = (value: string) => {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

const isFixedHoliday = (year: number, monthIndex: number, day: number) => {
  const date = new Date(year, monthIndex, day);
  return (
    date.getDay() === 0 ||
    (date.getDay() === 6 &&
      (Math.ceil(day / 7) === 1 || Math.ceil(day / 7) === 3))
  );
};

// Derive the shared endpoint from the existing employee attendance URL.
const getCompanyHolidaysUrl = () => {
  const employeeAttendanceUrl = API_URLS.EMPLOYEE_ATTENDANCE(0);

  const sharedUrl = employeeAttendanceUrl.replace(
    /employees\/0\/attendance\/?$/,
    "company-holidays/"
  );

  if (sharedUrl === employeeAttendanceUrl) {
    throw new Error(
      "Could not determine the company-holidays API URL. Check API_URLS.EMPLOYEE_ATTENDANCE in frontend/src/api.ts."
    );
  }

  return sharedUrl;
};

const employeeName = (employee: Employee) => {
  const fullName =
    `${employee.first_name || ""} ${employee.last_name || ""}`.trim();

  return (
    fullName ||
    employee.username ||
    employee.email ||
    `Employee ${employee.id}`
  );
};

const employeeSubtitle = (employee: Employee) =>
  employee.employee_id || employee.email || "Employee";

const Attendance: React.FC = () => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [employeesLoading, setEmployeesLoading] = useState(true);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const pickerRef = useRef<HTMLDivElement | null>(null);

  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [companyHolidays, setCompanyHolidays] = useState<CompanyHoliday[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);

  const [selectedDate, setSelectedDate] = useState("");
  const [selectedStatus, setSelectedStatus] =
    useState<AttendanceStatus>("PRESENT");
  const [remarks, setRemarks] = useState("");

  const [holidayName, setHolidayName] = useState("");
  const [holidayRemarks, setHolidayRemarks] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const role = localStorage.getItem("role") || "";
  const canManageCompanyHolidays =
    role === "SUPER_ADMIN" || role === "HR";

  const selectedEmployee = employees.find(
    (employee) => String(employee.id) === selectedEmployeeId
  );

  const selectedEmployeeIndex = employees.findIndex(
    (employee) => String(employee.id) === selectedEmployeeId
  );

  const filteredEmployees = useMemo(() => {
    const query = employeeSearch.trim().toLowerCase();
    if (!query) return employees;

    return employees.filter((employee) =>
      [
        employeeName(employee),
        employee.employee_id,
        employee.email,
        employee.username,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [employees, employeeSearch]);

  const loadEmployees = useCallback(async () => {
    if (!canManageCompanyHolidays) {
      setEmployeesLoading(false);
      return;
    }

    try {
      setEmployeesLoading(true);
      setError("");

      const response = await fetch(API_URLS.EMPLOYEES, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(result, "Unable to load employees.")
        );
      }

      const list: Employee[] = Array.isArray(result)
        ? result
        : Array.isArray(result.employees)
          ? result.employees
          : Array.isArray(result.results)
            ? result.results
            : [];

      const activeEmployees = list.filter(
        (employee) => employee.is_active_employee !== false
      );

      setEmployees(activeEmployees);

      setSelectedEmployeeId((previous) =>
        previous &&
        activeEmployees.some(
          (employee) => String(employee.id) === previous
        )
          ? previous
          : activeEmployees.length
            ? String(activeEmployees[0].id)
            : ""
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load employees."
      );
    } finally {
      setEmployeesLoading(false);
    }
  }, [canManageCompanyHolidays]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  // Close the employee dropdown on outside click or Escape.
  useEffect(() => {
    if (!pickerOpen) return;

    const handleClick = (event: MouseEvent) => {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(event.target as Node)
      ) {
        setPickerOpen(false);
        setEmployeeSearch("");
      }
    };

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPickerOpen(false);
        setEmployeeSearch("");
      }
    };

    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [pickerOpen]);

  const loadCalendarData = useCallback(async () => {
    if (!selectedEmployeeId) {
      setRecords([]);
      setCompanyHolidays([]);
      return;
    }

    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth() + 1;

    try {
      setAttendanceLoading(true);
      setError("");

      const [attendanceResponse, holidaysResponse] = await Promise.all([
        fetch(
          `${API_URLS.EMPLOYEE_ATTENDANCE(
            Number(selectedEmployeeId)
          )}?year=${year}&month=${month}`,
          {
            headers: getAuthHeaders(),
            cache: "no-store",
          }
        ),
        fetch(`${getCompanyHolidaysUrl()}?year=${year}&month=${month}`, {
          headers: getAuthHeaders(),
          cache: "no-store",
        }),
      ]);

      const attendanceData = await attendanceResponse.json();
      const holidaysData = await holidaysResponse.json();

      if (!attendanceResponse.ok) {
        throw new Error(
          getErrorMessage(
            attendanceData,
            "Unable to load attendance."
          )
        );
      }

      if (!holidaysResponse.ok) {
        throw new Error(
          getErrorMessage(
            holidaysData,
            "Unable to load company holidays."
          )
        );
      }

      setRecords(
        Array.isArray(attendanceData.attendance)
          ? attendanceData.attendance
          : []
      );

      setCompanyHolidays(
        Array.isArray(holidaysData.holidays)
          ? holidaysData.holidays
          : []
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load calendar data."
      );

      setRecords([]);
      setCompanyHolidays([]);
    } finally {
      setAttendanceLoading(false);
    }
  }, [selectedEmployeeId, calendarDate]);

  useEffect(() => {
    setSelectedDate("");
    loadCalendarData();
  }, [loadCalendarData]);

  const recordByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    records.forEach((record) => map.set(record.date, record));
    return map;
  }, [records]);

  const companyHolidayByDate = useMemo(() => {
    const map = new Map<string, CompanyHoliday>();
    companyHolidays.forEach((holiday) =>
      map.set(holiday.date, holiday)
    );
    return map;
  }, [companyHolidays]);

  const chooseEmployee = (id: number | string) => {
    setSelectedEmployeeId(String(id));
    setPickerOpen(false);
    setEmployeeSearch("");
    setSelectedDate("");
    setError("");
    setSuccess("");
  };

  const stepEmployee = (direction: number) => {
    if (employees.length < 2 || selectedEmployeeIndex < 0) return;

    const nextIndex =
      (selectedEmployeeIndex + direction + employees.length) %
      employees.length;

    chooseEmployee(employees[nextIndex].id);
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
    setSelectedDate("");
  };

  const changeYear = (year: number) => {
    setCalendarDate(
      (previous) => new Date(year, previous.getMonth(), 1)
    );
    setSelectedDate("");
  };

  const selectDate = (dateString: string, day: number) => {
    const fixedHoliday = isFixedHoliday(
      calendarDate.getFullYear(),
      calendarDate.getMonth(),
      day
    );

    const companyHoliday = companyHolidayByDate.get(dateString);
    const existing = recordByDate.get(dateString);

    setSelectedDate(dateString);

    setSelectedStatus(
      fixedHoliday || companyHoliday
        ? "HOLIDAY"
        : existing?.status || "PRESENT"
    );

    setRemarks(
      existing?.remarks || (fixedHoliday ? "Weekly holiday" : "")
    );

    setHolidayName(companyHoliday?.name || "");
    setHolidayRemarks(companyHoliday?.remarks || "");

    setError("");
    setSuccess("");
  };

  const saveAttendance = async () => {
    if (!selectedEmployeeId || !selectedDate) return;

    const [year, month, day] = selectedDate.split("-").map(Number);

    if (
      isFixedHoliday(year, month - 1, day) ||
      companyHolidayByDate.has(selectedDate)
    ) {
      setError(
        "This date is a holiday for the whole company. Individual attendance cannot override it."
      );
      return;
    }

    try {
      setSaving(true);
      setError("");

      const response = await fetch(
        API_URLS.EMPLOYEE_ATTENDANCE(
          Number(selectedEmployeeId)
        ),
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            date: selectedDate,
            status: selectedStatus,
            remarks,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(result, "Unable to save attendance.")
        );
      }

      setSuccess("Attendance updated successfully.");

      await loadCalendarData();
      setSelectedDate("");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save attendance."
      );
    } finally {
      setSaving(false);
    }
  };

  const saveCompanyHoliday = async () => {
    if (!selectedDate) return;

    if (!holidayName.trim()) {
      setError("Enter a name for the company holiday.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const response = await fetch(getCompanyHolidaysUrl(), {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          date: selectedDate,
          name: holidayName.trim(),
          remarks: holidayRemarks.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(
            result,
            "Unable to save company holiday."
          )
        );
      }

      setSuccess(
        result.message ||
          "Company holiday saved successfully. It will apply to all employees."
      );

      await loadCalendarData();
      setSelectedDate("");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save company holiday."
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteCompanyHoliday = async (holiday: CompanyHoliday) => {
    if (
      !window.confirm(
        `Remove ${holiday.name} from the company holiday calendar?`
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      setError("");

      const response = await fetch(
        `${getCompanyHolidaysUrl()}${holiday.id}/`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          getErrorMessage(
            result,
            "Unable to delete company holiday."
          )
        );
      }

      setSuccess("Company holiday removed for all employees.");
      setSelectedDate("");

      await loadCalendarData();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete company holiday."
      );
    } finally {
      setSaving(false);
    }
  };

  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: Array<number | null> = [
    ...Array(firstDay).fill(null),
    ...Array.from(
      { length: daysInMonth },
      (_, index) => index + 1
    ),
  ];

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  const currentYear = new Date().getFullYear();

  const years = Array.from(
    { length: 31 },
    (_, index) => currentYear - 20 + index
  );

  if (!years.includes(year)) years.push(year);
  years.sort((a, b) => a - b);

  const presentCount = records.filter((record) => {
    if (
      record.status !== "PRESENT" ||
      companyHolidayByDate.has(record.date)
    ) {
      return false;
    }

    const [recordYear, recordMonth, recordDay] =
      record.date.split("-").map(Number);

    return !isFixedHoliday(
      recordYear,
      recordMonth - 1,
      recordDay
    );
  }).length;

  const holidayCount =
    companyHolidays.length +
    records.filter((record) => {
      if (
        record.status !== "HOLIDAY" &&
        record.status !== "WEEK_OFF"
      ) {
        return false;
      }

      const [recordYear, recordMonth, recordDay] =
        record.date.split("-").map(Number);

      return (
        !isFixedHoliday(
          recordYear,
          recordMonth - 1,
          recordDay
        ) &&
        !companyHolidayByDate.has(record.date)
      );
    }).length;

  if (role === "EMPLOYEE" || role === "MANAGER") {
    return (
      <main className="attendance-page">
        <header className="attendance-page-heading">
          <div>

            <h1>My Attendance</h1>
            <p>
              View your attendance and submit leave requests.
            </p>
          </div>
        </header>

        <div className="attendance-content-grid employee-attendance-content-grid">
          <EmployeeAttendanceCalendar />
          <LeaveApplication />
        </div>
      </main>
    );
  }

  return (
    <main className="attendance-page">

      {error && (
        <div className="attendance-error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="attendance-success" role="status">
          {success}
        </div>
      )}

      {employeesLoading ? (
        <div className="attendance-state">
          Loading employees...
        </div>
      ) : !selectedEmployee ? (
        <div className="attendance-state">
          No employee is available to display.
        </div>
      ) : (
        <div className="attendance-content-grid">
          <section className="attendance-calendar-card">
            <div className="attendance-calendar-topline">
              <div>
                <h2>Attendance Calendar</h2>
                <p>
                  Green: Present · Red: Holiday · Amber: Leave
                </p>
              </div>

              {attendanceLoading && (
                <span className="attendance-loading-label">
                  Loading...
                </span>
              )}
            </div>

            {/* EMPLOYEE SWITCHER — the only place the name is shown */}
            <div className="attendance-employee-bar">
              <button
                type="button"
                className="attendance-step-button"
                onClick={() => stepEmployee(-1)}
                disabled={employees.length < 2}
                aria-label="Previous employee"
                title="Previous employee"
              >
                ‹
              </button>

              <div className="attendance-picker" ref={pickerRef}>
                <button
                  type="button"
                  className={`attendance-picker-trigger ${
                    pickerOpen ? "open" : ""
                  }`}
                  onClick={() => {
                    setPickerOpen((open) => !open);
                    setEmployeeSearch("");
                  }}
                  aria-haspopup="listbox"
                  aria-expanded={pickerOpen}
                >
                  <span className="attendance-avatar">
                    {employeeName(selectedEmployee)
                      .charAt(0)
                      .toUpperCase()}
                  </span>

                  <span className="attendance-picker-text">
                    <strong>{employeeName(selectedEmployee)}</strong>
                    <small>{employeeSubtitle(selectedEmployee)}</small>
                  </span>

                  <span
                    className="attendance-picker-chevron"
                    aria-hidden="true"
                  >
                    ▾
                  </span>
                </button>

                {pickerOpen && (
                  <div className="attendance-picker-menu">
                    <input
                      type="search"
                      className="attendance-picker-search"
                      placeholder="Search name or ID..."
                      value={employeeSearch}
                      onChange={(event) =>
                        setEmployeeSearch(event.target.value)
                      }
                      autoFocus
                    />

                    <ul role="listbox">
                      {filteredEmployees.length === 0 ? (
                        <li className="attendance-picker-empty">
                          No employees found
                        </li>
                      ) : (
                        filteredEmployees.map((employee) => {
                          const active =
                            String(employee.id) === selectedEmployeeId;

                          return (
                            <li key={employee.id}>
                              <button
                                type="button"
                                role="option"
                                aria-selected={active}
                                className={`attendance-picker-option ${
                                  active ? "active" : ""
                                }`}
                                onClick={() =>
                                  chooseEmployee(employee.id)
                                }
                              >
                                <span className="attendance-avatar small">
                                  {employeeName(employee)
                                    .charAt(0)
                                    .toUpperCase()}
                                </span>

                                <span className="attendance-picker-text">
                                  <strong>{employeeName(employee)}</strong>
                                  <small>{employeeSubtitle(employee)}</small>
                                </span>

                                {active && (
                                  <span
                                    className="attendance-picker-check"
                                    aria-hidden="true"
                                  >
                                    ✓
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        })
                      )}
                    </ul>
                  </div>
                )}
              </div>

              <button
                type="button"
                className="attendance-step-button"
                onClick={() => stepEmployee(1)}
                disabled={employees.length < 2}
                aria-label="Next employee"
                title="Next employee"
              >
                ›
              </button>

              <span className="attendance-employee-count">
                {selectedEmployeeIndex + 1} / {employees.length}
              </span>
            </div>

            {/* MONTH STATS */}
            <div className="attendance-stat-row">
              <div className="attendance-stat-chip present">
                <strong>{presentCount}</strong>
                <span>Present this month</span>
              </div>

              <div className="attendance-stat-chip holiday">
                <strong>{holidayCount}</strong>
                <span>Holiday dates this month</span>
              </div>
            </div>

            <div className="attendance-calendar-controls">
              <div className="attendance-month-controls">
                <button
                  type="button"
                  onClick={() => changeMonth(-1)}
                  aria-label="Previous month"
                >
                  ‹
                </button>

                <h3>
                  {calendarDate.toLocaleDateString("en-IN", {
                    month: "long",
                  })}
                </h3>

                <button
                  type="button"
                  onClick={() => changeMonth(1)}
                  aria-label="Next month"
                >
                  ›
                </button>
              </div>

              <select
                aria-label="Choose year"
                value={year}
                onChange={(event) =>
                  changeYear(Number(event.target.value))
                }
              >
                {years.map((calendarYear) => (
                  <option
                    key={calendarYear}
                    value={calendarYear}
                  >
                    {calendarYear}
                  </option>
                ))}
              </select>
            </div>

            <div className="attendance-weekdays">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                (day) => (
                  <div key={day}>{day}</div>
                )
              )}
            </div>

            <div className="attendance-calendar-grid">
              {cells.map((day, index) => {
                if (!day) {
                  return (
                    <div
                      className="attendance-calendar-empty"
                      key={`empty-${index}`}
                    />
                  );
                }

                const dateString = toDateString(
                  year,
                  month,
                  day
                );

                const fixedHoliday = isFixedHoliday(
                  year,
                  month,
                  day
                );

                const companyHoliday =
                  companyHolidayByDate.get(dateString);

                const record = recordByDate.get(dateString);

                const holiday =
                  fixedHoliday ||
                  Boolean(companyHoliday) ||
                  record?.status === "HOLIDAY" ||
                  record?.status === "WEEK_OFF";

                const present =
                  !holiday && record?.status === "PRESENT";

                const leave =
                  !holiday && record?.status === "LEAVE";

                const today = new Date();

                const isToday =
                  today.getFullYear() === year &&
                  today.getMonth() === month &&
                  today.getDate() === day;

                const selected = selectedDate === dateString;

                const label =
                  companyHoliday?.name ||
                  (fixedHoliday
                    ? "Weekly Holiday"
                    : record?.status || "Not marked");

                return (
                  <button
                    type="button"
                    key={dateString}
                    className={`attendance-day ${
                      holiday
                        ? "holiday"
                        : present
                          ? "present"
                          : leave
                            ? "leave"
                            : ""
                    } ${selected ? "selected" : ""} ${
                      isToday ? "today" : ""
                    }`}
                    onClick={() =>
                      selectDate(dateString, day)
                    }
                    title={`${dateString} · ${label}`}
                  >
                    <span className="attendance-day-number">
                      {day}
                    </span>

                    {(holiday || present || leave) && (
                      <small>
                        {companyHoliday
                          ? "Company Holiday"
                          : holiday
                            ? "Holiday"
                            : present
                              ? "Present"
                              : "Leave"}
                      </small>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="attendance-calendar-legend">
              <span>
                <i className="legend-present" />
                Present at Office
              </span>

              <span>
                <i className="legend-holiday" />
                Sunday / 1st &amp; 3rd Saturday / Company Holiday
              </span>

              <span>
                <i className="legend-leave" />
                Leave
              </span>
            </div>

            {selectedDate &&
              (() => {
                const [selectedYear, selectedMonth, selectedDay] =
                  selectedDate.split("-").map(Number);

                const fixedHoliday = isFixedHoliday(
                  selectedYear,
                  selectedMonth - 1,
                  selectedDay
                );

                const existingCompanyHoliday =
                  companyHolidayByDate.get(selectedDate);

                return (
                  <div className="attendance-editor">
                    <div className="attendance-editor-heading">
                      <div>
                        <span>
                          {existingCompanyHoliday
                            ? "COMPANY HOLIDAY"
                            : "UPDATE ATTENDANCE"}
                        </span>

                        <h3>{formatDate(selectedDate)}</h3>
                      </div>

                      <button
                        type="button"
                        className="attendance-cancel"
                        onClick={() => setSelectedDate("")}
                      >
                        Close
                      </button>
                    </div>

                    {fixedHoliday ? (
                      <p className="attendance-fixed-note">
                        This is an automatic Sunday / 1st or 3rd
                        Saturday holiday.
                      </p>
                    ) : existingCompanyHoliday ? (
                      <>
                        <p className="attendance-company-holiday-note">
                          {existingCompanyHoliday.name} applies
                          to every employee.
                        </p>

                        {existingCompanyHoliday.remarks && (
                          <p className="attendance-editor-hint">
                            {existingCompanyHoliday.remarks}
                          </p>
                        )}

                        {canManageCompanyHolidays && (
                          <div className="attendance-editor-actions">
                            <button
                              type="button"
                              className="attendance-danger-button"
                              onClick={() =>
                                deleteCompanyHoliday(
                                  existingCompanyHoliday
                                )
                              }
                              disabled={saving}
                            >
                              Remove Company Holiday
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="attendance-editor-fields">
                          <div>
                            <label htmlFor="attendanceStatus">
                              Attendance Status
                            </label>

                            <select
                              id="attendanceStatus"
                              value={selectedStatus}
                              onChange={(event) =>
                                setSelectedStatus(
                                  event.target.value as AttendanceStatus
                                )
                              }
                            >
                              {STATUS_OPTIONS.map((option) => (
                                <option
                                  key={option.value}
                                  value={option.value}
                                >
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label htmlFor="attendanceRemarks">
                              Remarks
                            </label>

                            <input
                              id="attendanceRemarks"
                              value={remarks}
                              onChange={(event) =>
                                setRemarks(event.target.value)
                              }
                              placeholder="Optional remarks"
                            />
                          </div>
                        </div>

                        <div className="attendance-editor-actions">
                          <button
                            type="button"
                            onClick={saveAttendance}
                            disabled={saving}
                          >
                            {saving
                              ? "Saving..."
                              : "Save Attendance"}
                          </button>
                        </div>

                        {canManageCompanyHolidays && (
                          <div className="attendance-company-holiday-form">
                            <div className="attendance-company-holiday-title">
                              Declare a Company Holiday
                            </div>

                            <p>
                              This holiday will be displayed for
                              every employee, not just the selected
                              employee.
                            </p>

                            <div className="attendance-editor-fields">
                              <div>
                                <label htmlFor="companyHolidayName">
                                  Holiday Name
                                </label>

                                <input
                                  id="companyHolidayName"
                                  value={holidayName}
                                  onChange={(event) =>
                                    setHolidayName(event.target.value)
                                  }
                                  placeholder="e.g. Company Foundation Day"
                                  maxLength={150}
                                />
                              </div>

                              <div>
                                <label htmlFor="companyHolidayRemarks">
                                  Remarks (optional)
                                </label>

                                <input
                                  id="companyHolidayRemarks"
                                  value={holidayRemarks}
                                  onChange={(event) =>
                                    setHolidayRemarks(event.target.value)
                                  }
                                  placeholder="Additional information"
                                  maxLength={255}
                                />
                              </div>
                            </div>

                            <div className="attendance-editor-actions">
                              <button
                                type="button"
                                onClick={saveCompanyHoliday}
                                disabled={saving}
                              >
                                {saving
                                  ? "Saving..."
                                  : "Declare for All Employees"}
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })()}
          </section>

          <LeaveManagement />
        </div>
      )}
    </main>
  );
};

export default Attendance;