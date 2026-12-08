import React, { useEffect, useMemo, useState } from "react";
import { API_URLS, getAuthHeaders } from "../api";
import "../admin/Attendance.css";

type AttendanceSession = "FULL_DAY" | "FORENOON" | "AFTERNOON";

interface AttendanceRecord {
  id: number;
  date: string;
  status: "PRESENT" | "LEAVE" | "HOLIDAY" | "WEEK_OFF" | "WFH";
  session?: AttendanceSession | null;
  remarks?: string;
}

interface CompanyHoliday {
  id: number;
  date: string;
  name: string;
  remarks?: string;
}

const SESSION_OPTIONS: {
  value: AttendanceSession;
  label: string;
  hint: string;
}[] = [
  { value: "FULL_DAY", label: "Full day", hint: "Forenoon + afternoon" },
  { value: "FORENOON", label: "Forenoon", hint: "Morning half only" },
  { value: "AFTERNOON", label: "Afternoon", hint: "Afternoon half only" },
];

const getSessionLabel = (session?: AttendanceSession | null) =>
  SESSION_OPTIONS.find((option) => option.value === session)?.label ||
  "Full day";

const getMyAttendanceUrl = () => {
  const attendanceUrl = API_URLS.EMPLOYEE_ATTENDANCE(0);

  const myAttendanceUrl = attendanceUrl.replace(
    /employees\/0\/attendance\/?$/,
    "my-attendance/"
  );

  if (myAttendanceUrl === attendanceUrl) {
    throw new Error(
      "Unable to determine the personal attendance API URL. Check API_URLS in frontend/src/api.ts."
    );
  }

  return myAttendanceUrl;
};

const getCompanyHolidaysUrl = () => {
  const attendanceUrl = API_URLS.EMPLOYEE_ATTENDANCE(0);

  const holidaysUrl = attendanceUrl.replace(
    /employees\/0\/attendance\/?$/,
    "company-holidays/"
  );

  if (holidaysUrl === attendanceUrl) {
    throw new Error("Unable to determine the company holidays API URL.");
  }

  return holidaysUrl;
};

const getErrorMessage = (data: any, fallback: string) =>
  data?.detail || data?.error || data?.message || fallback;

const toDateString = (year: number, month: number, day: number) =>
  `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

const isFixedHoliday = (year: number, monthIndex: number, day: number) => {
  const date = new Date(year, monthIndex, day);

  return (
    date.getDay() === 0 ||
    (date.getDay() === 6 &&
      (Math.ceil(day / 7) === 1 || Math.ceil(day / 7) === 3))
  );
};

/* Loads attendance + company holidays for one month (month is 1-12). */
const fetchMonthData = async (year: number, month: number) => {
  const [attendanceResponse, holidaysResponse] = await Promise.all([
    fetch(`${getMyAttendanceUrl()}?year=${year}&month=${month}`, {
      headers: getAuthHeaders(),
      cache: "no-store",
    }),
    fetch(`${getCompanyHolidaysUrl()}?year=${year}&month=${month}`, {
      headers: getAuthHeaders(),
      cache: "no-store",
    }),
  ]);

  const attendanceData = await attendanceResponse.json();
  const holidaysData = await holidaysResponse.json();

  if (!attendanceResponse.ok) {
    throw new Error(
      getErrorMessage(attendanceData, "Unable to load your attendance.")
    );
  }

  if (!holidaysResponse.ok) {
    throw new Error(
      getErrorMessage(holidaysData, "Unable to load company holidays.")
    );
  }

  return {
    attendance: (Array.isArray(attendanceData.attendance)
      ? attendanceData.attendance
      : []) as AttendanceRecord[],
    holidays: (Array.isArray(holidaysData.holidays)
      ? holidaysData.holidays
      : []) as CompanyHoliday[],
  };
};

const markStyles = `
.employee-mark-card {
  margin-bottom: 18px;
  padding: 16px;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #fafbfc;
}
.employee-mark-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.employee-mark-head h3 { margin: 0; font-size: 15px; color: #1f2937; }
.employee-mark-head p { margin: 4px 0 0; font-size: 12px; color: #6b7280; }
.employee-mark-status {
  padding: 4px 10px;
  border-radius: 999px;
  background: #dcfce7;
  color: #166534;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}
.employee-mark-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.employee-mark-option {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 12px 14px;
  border: 1px solid #d1d5db;
  border-radius: 10px;
  background: #ffffff;
  color: #1f2937;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.employee-mark-option strong { font-size: 14px; }
.employee-mark-option span { font-size: 12px; color: #6b7280; }
.employee-mark-option:hover:not(:disabled) { border-color: #16a34a; background: #f0fdf4; }
.employee-mark-option.selected { border-color: #16a34a; background: #dcfce7; }
.employee-mark-option:focus-visible { outline: 2px solid #16a34a; outline-offset: 2px; }
.employee-mark-option:disabled { opacity: 0.55; cursor: not-allowed; }
.employee-mark-notice { margin: 12px 0 0; font-size: 13px; }
.employee-mark-notice.info { color: #92400e; }
.employee-mark-notice.success { color: #166534; }
.employee-mark-notice.error { color: #b91c1c; }
@media (max-width: 600px) {
  .employee-mark-options { grid-template-columns: minmax(0, 1fr); }
  .employee-mark-option { min-height: 52px; }
}
`;

const EmployeeAttendanceCalendar: React.FC = () => {
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [companyHolidays, setCompanyHolidays] = useState<CompanyHoliday[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Daily marking
  const [refreshKey, setRefreshKey] = useState(0);
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null);
  const [todayHoliday, setTodayHoliday] = useState<CompanyHoliday | null>(null);
  const [todayLoaded, setTodayLoaded] = useState(false);
  const [markingSession, setMarkingSession] =
    useState<AttendanceSession | null>(null);
  const [markMessage, setMarkMessage] = useState("");
  const [markError, setMarkError] = useState("");

  const now = new Date();
  const todayString = toDateString(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  /* Calendar month data */
  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        setLoading(true);
        setError("");

        const data = await fetchMonthData(
          calendarDate.getFullYear(),
          calendarDate.getMonth() + 1
        );

        if (!active) return;

        setRecords(data.attendance);
        setCompanyHolidays(data.holidays);
      } catch (err) {
        if (!active) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load attendance calendar."
        );

        setRecords([]);
        setCompanyHolidays([]);
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [calendarDate, refreshKey]);

  /* Today's status (independent of the month being viewed) */
  useEffect(() => {
    let active = true;

    const loadToday = async () => {
      try {
        const today = new Date();

        const data = await fetchMonthData(
          today.getFullYear(),
          today.getMonth() + 1
        );

        if (!active) return;

        setTodayRecord(
          data.attendance.find((record) => record.date === todayString) || null
        );
        setTodayHoliday(
          data.holidays.find((holiday) => holiday.date === todayString) || null
        );
      } catch {
        if (!active) return;

        setTodayRecord(null);
        setTodayHoliday(null);
      } finally {
        if (active) setTodayLoaded(true);
      }
    };

    loadToday();

    return () => {
      active = false;
    };
  }, [refreshKey, todayString]);

  const recordByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();

    records.forEach((record) => {
      map.set(record.date, record);
    });

    return map;
  }, [records]);

  const companyHolidayByDate = useMemo(() => {
    const map = new Map<string, CompanyHoliday>();

    companyHolidays.forEach((holiday) => {
      map.set(holiday.date, holiday);
    });

    return map;
  }, [companyHolidays]);

  const changeMonth = (amount: number) => {
    setCalendarDate(
      (previous) =>
        new Date(
          previous.getFullYear(),
          previous.getMonth() + amount,
          1
        )
    );
  };

  const changeYear = (year: number) => {
    setCalendarDate(
      (previous) => new Date(year, previous.getMonth(), 1)
    );
  };

  /* ---------- Mark today's attendance ---------- */

  const todayIsFixedHoliday = isFixedHoliday(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  const markBlockedReason = todayIsFixedHoliday
    ? "Today is a weekly holiday, so attendance can't be marked."
    : todayHoliday
      ? `Today is a company holiday (${todayHoliday.name}), so attendance can't be marked.`
      : todayRecord?.status === "LEAVE"
        ? "You are on approved leave today, so attendance can't be marked."
        : todayRecord?.status === "HOLIDAY" ||
            todayRecord?.status === "WEEK_OFF"
          ? "Today is marked as a holiday, so attendance can't be marked."
          : "";

  const markedSession: AttendanceSession | null =
    todayRecord?.status === "PRESENT"
      ? todayRecord.session || "FULL_DAY"
      : null;

  const markAttendance = async (session: AttendanceSession) => {
    if (markingSession || markBlockedReason) return;

    try {
      setMarkingSession(session);
      setMarkError("");
      setMarkMessage("");

      const response = await fetch(getMyAttendanceUrl(), {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          date: todayString,
          status: "PRESENT",
          session,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          getErrorMessage(data, "Unable to mark your attendance.")
        );
      }

      setMarkMessage(
        data?.message || `Attendance marked for today: ${getSessionLabel(session)}.`
      );

      setRefreshKey((key) => key + 1);
    } catch (err) {
      setMarkError(
        err instanceof Error
          ? err.message
          : "Unable to mark your attendance."
      );
    } finally {
      setMarkingSession(null);
    }
  };

  /* ---------- Calendar ---------- */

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

  const currentYear = new Date().getFullYear();

  const years = Array.from(
    { length: 31 },
    (_, index) => currentYear - 20 + index
  );

  if (!years.includes(year)) {
    years.push(year);
  }

  years.sort((a, b) => a - b);

  // A half day (forenoon / afternoon) counts as 0.5 of a present day
  const presentCount = records
    .filter((record) => record.status === "PRESENT")
    .reduce(
      (total, record) =>
        total +
        (record.session === "FORENOON" || record.session === "AFTERNOON"
          ? 0.5
          : 1),
      0
    );

  const leaveCount = records.filter(
    (record) => record.status === "LEAVE"
  ).length;

  return (
    <section className="attendance-calendar-card employee-self-calendar-card">
      <style>{markStyles}</style>

      {/* Mark today's attendance */}
      <div className="employee-mark-card">
        <div className="employee-mark-head">
          <div>
            <h3>Mark today&apos;s attendance</h3>
            <p>
              {now.toLocaleDateString("en-IN", {
                weekday: "long",
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </p>
          </div>

          {markedSession && (
            <span className="employee-mark-status">
              Marked: {getSessionLabel(markedSession)}
            </span>
          )}
        </div>

        <div className="employee-mark-options" role="group" aria-label="Attendance session">
          {SESSION_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`employee-mark-option${
                markedSession === option.value ? " selected" : ""
              }`}
              onClick={() => markAttendance(option.value)}
              disabled={
                !todayLoaded ||
                Boolean(markBlockedReason) ||
                markingSession !== null
              }
              aria-pressed={markedSession === option.value}
            >
              <strong>
                {markingSession === option.value ? "Saving..." : option.label}
              </strong>
              <span>{option.hint}</span>
            </button>
          ))}
        </div>

        {markBlockedReason && (
          <p className="employee-mark-notice info">{markBlockedReason}</p>
        )}

        {markMessage && (
          <p className="employee-mark-notice success" role="status">
            {markMessage}
          </p>
        )}

        {markError && (
          <p className="employee-mark-notice error" role="alert">
            {markError}
          </p>
        )}
      </div>

      <div className="attendance-calendar-topline">
        <div>
          <h2>My Attendance Calendar</h2>
          <p>Green: Present · Red: Holiday · Amber: Leave</p>
        </div>

        {loading && (
          <span className="attendance-loading-label">
            Loading calendar...
          </span>
        )}
      </div>

      {error && (
        <div className="attendance-error" role="alert">
          {error}
        </div>
      )}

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
          onChange={(event) => changeYear(Number(event.target.value))}
        >
          {years.map((calendarYear) => (
            <option key={calendarYear} value={calendarYear}>
              {calendarYear}
            </option>
          ))}
        </select>
      </div>

      <div className="attendance-weekdays">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
          <div key={day}>{day}</div>
        ))}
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

          const dateString = toDateString(year, month, day);
          const fixedHoliday = isFixedHoliday(year, month, day);
          const companyHoliday = companyHolidayByDate.get(dateString);
          const record = recordByDate.get(dateString);

          const holiday =
            fixedHoliday ||
            Boolean(companyHoliday) ||
            record?.status === "HOLIDAY" ||
            record?.status === "WEEK_OFF";

          const present = !holiday && record?.status === "PRESENT";
          const leave = !holiday && record?.status === "LEAVE";

          const isToday = dateString === todayString;

          const presentLabel =
            record?.session === "FORENOON" || record?.session === "AFTERNOON"
              ? getSessionLabel(record.session)
              : "Present";

          const label = companyHoliday?.name
            ? companyHoliday.name
            : fixedHoliday
              ? "Weekly Holiday"
              : record?.status === "PRESENT"
                ? presentLabel
                : record?.status === "LEAVE"
                  ? "Leave"
                  : holiday
                    ? "Holiday"
                    : "Not marked";

          return (
            <div
              key={dateString}
              className={`attendance-day employee-attendance-day ${
                holiday ? "holiday" : present ? "present" : leave ? "leave" : ""
              } ${isToday ? "today" : ""}`}
              title={`${dateString} · ${label}`}
              aria-label={`${dateString}: ${label}`}
            >
              <span className="attendance-day-number">{day}</span>

              {(holiday || present || leave) && (
                <small>
                  {companyHoliday
                    ? companyHoliday.name
                    : holiday
                      ? "Holiday"
                      : present
                        ? presentLabel
                        : "Leave"}
                </small>
              )}
            </div>
          );
        })}
      </div>

      <div className="attendance-calendar-legend">
        <span>
          <i className="legend-present" />
          Present at Office ({presentCount})
        </span>

        <span>
          <i className="legend-holiday" />
          Sunday / 1st &amp; 3rd Saturday / Company Holiday
        </span>

        <span>
          <i className="legend-leave" />
          Approved Leave ({leaveCount})
        </span>
      </div>

      <p className="employee-calendar-note">
        You can mark today&apos;s attendance above. Earlier days can only be
        changed from the Attendance page.
      </p>
    </section>
  );
};

export default EmployeeAttendanceCalendar;