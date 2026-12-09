
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, Moon, Sun, X } from "lucide-react";
import { API_URLS, getAuthHeaders } from "../api";
import "./Header.css";

interface Notification {
  id: number | string;
  title?: string;
  message?: string;
  description?: string;
  created_at?: string;
  is_read?: boolean;
  read?: boolean;
}

interface EmployeeProfile {
  name?: string;
  full_name?: string;
  first_name?: string;
  last_name?: string;
  employee_name?: string;
  user?: {
    first_name?: string;
    last_name?: string;
    username?: string;
  };
}

type DashboardTheme = "dark" | "light";

const THEME_STORAGE_KEY = "admin_dashboard_theme";
const THEME_EVENT = "admin-theme-change";

const API_BASE_URL = "http://127.0.0.1:8000";

// =====================================================
// DARK MODE FOR THE OTHER ADMIN PAGES
// Finds elements that are actually white / light grey (cards, tables,
// inputs, stat boxes ...) and marks them, so the CSS in Header.css can
// turn them into the same dark blue as the dashboard. This does not depend
// on any page's class names, so Projects, Employees, Accounts, etc. all
// follow the toggle. Coloured elements (badges, yellow buttons) are kept.
// =====================================================

interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

const DK_SKIP_SELECTOR =
  "aside.sidebar, header.common-header, .admin-dashboard-content, .header-notification-dropdown";

const DK_IGNORED_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEMPLATE",
  "OPTION",
  "IMG",
  "VIDEO",
  "CANVAS",
  "IFRAME",
  "PICTURE",
  "HR",
]);

const DK_ROW_TAGS = new Set([
  "TR",
  "TD",
  "TH",
  "THEAD",
  "TBODY",
  "TFOOT",
  "CAPTION",
  "COLGROUP",
  "COL",
]);

const DK_TEXT_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT", "BUTTON", "svg"]);

const parseColor = (value: string): RGBA | null => {
  const match = value.match(/rgba?\(([^)]+)\)/);
  if (!match) return null;

  const parts = match[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map((part) =>
      part.endsWith("%") ? Number(part.slice(0, -1)) / 100 : Number(part)
    );

  if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) {
    return null;
  }

  return {
    r: parts[0],
    g: parts[1],
    b: parts[2],
    a: parts.length > 3 ? parts[3] : 1,
  };
};

const brightness = (c: RGBA) =>
  (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;

// white, off-white and light greys (not pale yellow / green badges)
const isLightNeutral = (c: RGBA) => {
  const max = Math.max(c.r, c.g, c.b);
  const min = Math.min(c.r, c.g, c.b);

  return min >= 222 && max - min <= 28;
};

const lightenForDark = (c: RGBA): string => {
  const r = c.r / 255;
  const g = c.g / 255;
  const b = c.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;

  if (d < 0.08) {
    // neutral text: main text -> near white, grey text -> soft lavender grey
    return l < 0.4 ? "hsl(228, 100%, 95%)" : "hsl(228, 30%, 76%)";
  }

  const s = d / (1 - Math.abs(2 * l - 1));
  let h = 0;

  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;

  h = Math.round((h * 60 + 360) % 360);

  // keep the hue (red stays red, green stays green) but make it readable
  return `hsl(${h}, ${Math.round(Math.min(s, 0.85) * 100)}%, 76%)`;
};

const hasOwnText = (el: Element) =>
  Array.from(el.childNodes).some(
    (node) =>
      node.nodeType === 3 && (node.textContent || "").trim().length > 0
  );

const clearDarkMarks = () => {
  document
    .querySelectorAll<HTMLElement>("[data-dk], [data-dk-fg], [data-dk-bd]")
    .forEach((el) => {
      el.removeAttribute("data-dk");
      el.removeAttribute("data-dk-fg");
      el.removeAttribute("data-dk-bd");
      el.style.removeProperty("--dk-fg");
    });
};

const applyDarkPageTheme = () => {
  clearDarkMarks();

  const content = document.querySelector<HTMLElement>(".dashboard-content");
  const contentRect = content ? content.getBoundingClientRect() : null;

  const effectiveDark = new WeakMap<Element, boolean>();
  const surfaceDepth = new WeakMap<Element, number>();

  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_ELEMENT,
    {
      acceptNode: (node) =>
        (node as Element).matches(DK_SKIP_SELECTOR)
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
    }
  );

  let node = walker.nextNode() as HTMLElement | null;

  while (node) {
    const el = node;
    const parent = el.parentElement;
    const tag = el.tagName;
    const isSvgPart = el instanceof SVGElement;
    const isSvgText = isSvgPart && (tag === "text" || tag === "tspan");

    let ownDark = parent ? effectiveDark.get(parent) ?? true : true;
    let depth = parent ? surfaceDepth.get(parent) ?? 0 : 0;

    if (!DK_IGNORED_TAGS.has(tag)) {
      const cs = getComputedStyle(el);

      // ---------- background ----------
      if (!isSvgPart) {
        const bg = parseColor(cs.backgroundColor);

        if (bg && bg.a >= 0.6) {
          if (isLightNeutral(bg)) {
            const rect = el.getBoundingClientRect();
            let mark = depth > 0 ? "inner" : "surface";

            if (DK_ROW_TAGS.has(tag)) {
              mark = tag === "TH" ? "th" : "row";
            } else if (rect.height <= 12 || rect.width <= 12) {
              mark = "track"; // progress tracks, dividers
            } else if (
              contentRect &&
              rect.height > 300 &&
              rect.width >= contentRect.width * 0.95 &&
              rect.height >= contentRect.height * 0.9
            ) {
              mark = "clear"; // full-page white wrapper
            }

            el.setAttribute("data-dk", mark);

            if (mark === "surface" || mark === "inner") depth += 1;

            ownDark = true;
          } else {
            ownDark = brightness(bg) < 0.45;
          }
        }
      }

      if (ownDark) {
        // ---------- text ----------
        if (isSvgText || hasOwnText(el) || DK_TEXT_TAGS.has(tag)) {
          const color = parseColor(isSvgText ? cs.fill : cs.color);

          if (color && color.a > 0.3 && brightness(color) < 0.55) {
            el.setAttribute("data-dk-fg", "");
            el.style.setProperty("--dk-fg", lightenForDark(color));
          }
        }

        // ---------- light borders ----------
        if (!isSvgPart) {
          const lightBorder = ["top", "right", "bottom", "left"].some(
            (side) => {
              const width = parseFloat(
                cs.getPropertyValue(`border-${side}-width`)
              );
              const color = parseColor(
                cs.getPropertyValue(`border-${side}-color`)
              );

              return (
                width > 0 &&
                !!color &&
                color.a > 0.3 &&
                isLightNeutral({ ...color, a: 1 })
              );
            }
          );

          if (lightBorder) el.setAttribute("data-dk-bd", "");
        }
      }
    }

    effectiveDark.set(el, ownDark);
    surfaceDepth.set(el, depth);

    node = walker.nextNode() as HTMLElement | null;
  }
};

const startDarkPageTheme = () => {
  let timer = 0;

  const observer = new MutationObserver(() => schedule());

  const observe = () =>
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "hidden"],
    });

  const run = () => {
    // pause the observer so our own marking does not retrigger a scan
    observer.disconnect();
    applyDarkPageTheme();
    observe();
  };

  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(run, 90);
  };

  run();

  // second pass for data that finishes loading a moment later
  const lateTimer = window.setTimeout(run, 500);

  return () => {
    observer.disconnect();
    window.clearTimeout(timer);
    window.clearTimeout(lateTimer);
    clearDarkMarks();
  };
};

function Header() {
  const username = localStorage.getItem("username") || "User";
  const role = localStorage.getItem("role") || "";

  // Notifications are visible only in the Employee Portal.
  const canViewNotifications =
    role === "EMPLOYEE" || role === "MANAGER";

  // Dark/light theming is applied only in the admin portal.
  const isAdminPortal = role === "SUPER_ADMIN" || role === "HR";

  const [displayName, setDisplayName] = useState(username);

  // Current day and date below the Office PMS heading.
  const [currentDate, setCurrentDate] = useState(() => new Date());

  useEffect(() => {
    const dateInterval = window.setInterval(() => {
      setCurrentDate(new Date());
    }, 60 * 1000);

    return () => window.clearInterval(dateInterval);
  }, []);

  const formattedCurrentDate = currentDate.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  // Same theme source as the dashboard and sidebar.
  const [theme, setTheme] = useState<DashboardTheme>(() =>
    localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark"
  );

  // Follow the dashboard's toggle in real time (same event the sidebar uses).
  useEffect(() => {
    const handleThemeChange = (event: Event) => {
      const nextTheme = (event as CustomEvent<DashboardTheme>).detail;

      if (nextTheme === "dark" || nextTheme === "light") {
        setTheme(nextTheme);
      }
    };

    // Also covers theme changes made in another browser tab.
    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) {
        setTheme(event.newValue === "light" ? "light" : "dark");
      }
    };

    window.addEventListener(THEME_EVENT, handleThemeChange);
    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener(THEME_EVENT, handleThemeChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  // Expose the theme on <html> so every admin page (Projects, Employees, ...)
  // can react to it, not only the dashboard.
  useLayoutEffect(() => {
    if (!isAdminPortal) return;

    document.documentElement.setAttribute("data-admin-theme", theme);
  }, [isAdminPortal, theme]);

  // Dark mode for every other admin page: darken white cards, tables,
  // inputs and stat boxes wherever they are, and keep doing it as pages load.
  useEffect(() => {
    if (!isAdminPortal || theme !== "dark") return;

    return startDarkPageTheme();
  }, [isAdminPortal, theme]);

  // The toggle lives in the header and drives the whole admin panel:
  // sidebar, header, dashboard and every other admin page.
  const toggleTheme = () => {
    const nextTheme: DashboardTheme = theme === "dark" ? "light" : "dark";

    setTheme(nextTheme);

    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      /* storage unavailable - the theme still changes for this session */
    }

    window.dispatchEvent(
      new CustomEvent<DashboardTheme>(THEME_EVENT, { detail: nextTheme })
    );
  };

  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);

  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [dropdownPosition, setDropdownPosition] = useState({
    top: 0,
    left: 0,
  });

  // Fetch the employee's actual name instead of displaying username.
  useEffect(() => {
    let active = true;

    const fetchProfile = async () => {
      try {
        const response = await fetch(API_URLS.MY_PROFILE, {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Unable to fetch employee profile.");
        }

        const data: EmployeeProfile = await response.json();

        console.log("MY_PROFILE RESPONSE:", data);

        const firstLastName = [
          data.first_name || data.user?.first_name,
          data.last_name || data.user?.last_name,
        ]
          .filter(Boolean)
          .join(" ")
          .trim();

        const name =
          data.name ||
          data.full_name ||
          data.employee_name ||
          firstLastName ||
          username;

        if (active) {
          setDisplayName(name);
        }
      } catch (error) {
        console.error("Employee profile error:", error);

        if (active) {
          setDisplayName(username);
        }
      }
    };

    fetchProfile();

    return () => {
      active = false;
    };
  }, [username]);

  const getRoleName = () => {
    if (role === "SUPER_ADMIN") return "Super Admin";
    if (role === "MANAGER") return "Manager / Team Lead";
    if (role === "HR") return "HR";
    if (role === "EMPLOYEE") return "Employee / Developer";

    return role;
  };

  const unreadCount = notifications.filter(
    (notification) =>
      !(notification.is_read ?? notification.read ?? false)
  ).length;

  const fetchNotifications = async () => {
    const token =
      localStorage.getItem("token") ||
      localStorage.getItem("auth_token");

    if (!token) {
      setNotifications([]);
      return;
    }

    try {
      setLoadingNotifications(true);

      const response = await fetch(
        `${API_BASE_URL}/api/notifications/`,
        {
          method: "GET",
          headers: {
            Authorization: `Token ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (!response.ok) {
        throw new Error("Unable to fetch notifications");
      }

      const data = await response.json();

      setNotifications(
        Array.isArray(data) ? data : data.results || []
      );
    } catch (error) {
      console.error("Notification error:", error);
    } finally {
      setLoadingNotifications(false);
    }
  };

  const updateDropdownPosition = () => {
    const button = buttonRef.current;
    if (!button) return;

    const rect = button.getBoundingClientRect();
    const dropdownWidth = Math.min(360, window.innerWidth - 24);

    const left = Math.max(
      12,
      Math.min(
        rect.right - dropdownWidth,
        window.innerWidth - dropdownWidth - 12
      )
    );

    setDropdownPosition({
      top: rect.bottom + 12,
      left,
    });
  };

  const handleNotificationClick = () => {
    if (!canViewNotifications) return;

    if (showNotifications) {
      setShowNotifications(false);
      return;
    }

    updateDropdownPosition();
    setShowNotifications(true);
    fetchNotifications();
  };

  const formatDate = (date?: string) => {
    if (!date) return "";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "";

    return parsedDate.toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  useEffect(() => {
    if (!showNotifications || !canViewNotifications) return;

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;

      if (
        buttonRef.current?.contains(target) ||
        dropdownRef.current?.contains(target)
      ) {
        return;
      }

      setShowNotifications(false);
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowNotifications(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", updateDropdownPosition);
    window.addEventListener("scroll", updateDropdownPosition, true);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", updateDropdownPosition);
      window.removeEventListener("scroll", updateDropdownPosition, true);
    };
  }, [showNotifications, canViewNotifications]);

  return (
    <header
      className={`common-header${isAdminPortal ? " common-header--admin" : ""}`}
      data-theme={isAdminPortal ? theme : undefined}
    >
      <div
        className="header-left"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "center",
          gap: "3px",
        }}
      >
        <h1>Office PMS</h1>

        <span
          style={{
            fontSize: "10px",
            fontWeight: 500,
            lineHeight: 1.3,
            color: "var(--header-date-color, #888888)",
            letterSpacing: "0.2px",
          }}
        >
          {formattedCurrentDate}
        </span>
      </div>

      <div className="header-right">
        {/* NOTIFICATION BUTTON: EMPLOYEE AND MANAGER ONLY */}
        {canViewNotifications && (
          <button
            ref={buttonRef}
            type="button"
            className="header-notification-button"
            onClick={handleNotificationClick}
            aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
            aria-expanded={showNotifications}
            aria-haspopup="dialog"
            title="Notifications"
            style={{
              position: "relative",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 38,
              height: 38,
              padding: 0,
              border: "1px solid var(--header-border, #e5e7eb)",
              borderRadius: "50%",
              background: "transparent",
              color: "inherit",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <Bell size={19} />
            {unreadCount > 0 && (
              <span
                className="header-notification-badge"
                style={{
                  position: "absolute",
                  top: -3,
                  right: -3,
                  minWidth: 17,
                  height: 17,
                  padding: "0 4px",
                  borderRadius: 999,
                  background: "#ef4444",
                  color: "#ffffff",
                  fontSize: 10,
                  fontWeight: 700,
                  lineHeight: "17px",
                  textAlign: "center",
                  boxSizing: "border-box",
                }}
              >
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>
        )}

        {/* THEME TOGGLE: ADMIN PORTAL ONLY */}
        {isAdminPortal && (
          <button
            type="button"
            className="header-theme-switch"
            role="switch"
            aria-checked={theme === "dark"}
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            <span className="header-theme-switch-thumb" />
            <span className="header-theme-switch-icon header-theme-switch-sun">
              <Sun size={13} />
            </span>
            <span className="header-theme-switch-icon header-theme-switch-moon">
              <Moon size={13} />
            </span>
          </button>
        )}

        {/* USER DETAILS */}
        <div className="header-user">
          <div className="header-user-icon">
            {displayName.charAt(0).toUpperCase()}
          </div>

          <div className="header-user-details">
            <strong>{displayName}</strong>
            <span>{getRoleName()}</span>
          </div>
        </div>
      </div>

      {/* NOTIFICATION DROPDOWN: EMPLOYEE AND MANAGER ONLY */}
      {canViewNotifications &&
        showNotifications &&
        createPortal(
          <div
            ref={dropdownRef}
            className="header-notification-dropdown"
            style={{
              position: "fixed",
              top: dropdownPosition.top,
              left: dropdownPosition.left,
            }}
          >
            <div className="header-notification-heading">
              <div>
                <h3>Notifications</h3>
                <span>
                  {unreadCount > 0
                    ? `${unreadCount} unread notifications`
                    : "You're all caught up"}
                </span>
              </div>

              <button
                type="button"
                className="header-notification-close"
                onClick={() => setShowNotifications(false)}
                aria-label="Close notifications"
              >
                <X size={17} />
              </button>
            </div>

            <div className="header-notification-list">
              {loadingNotifications ? (
                <div className="header-notification-empty">
                  <div className="header-notification-loader" />
                  <p>Loading notifications...</p>
                </div>
              ) : notifications.length === 0 ? (
                <div className="header-notification-empty">
                  <div className="header-notification-empty-icon">
                    <Bell size={25} />
                  </div>

                  <h4>You're all caught up!</h4>

                  <p>
                    There are no new notifications at the moment.
                    We'll let you know when something needs your attention.
                  </p>
                </div>
              ) : (
                notifications.slice(0, 10).map((notification) => {
                  const isRead =
                    notification.is_read ??
                    notification.read ??
                    false;

                  return (
                    <div
                      key={notification.id}
                      className={`header-notification-item ${
                        !isRead ? "unread" : ""
                      }`}
                    >
                      <div className="header-notification-indicator" />

                      <div className="header-notification-content">
                        <div className="header-notification-title">
                          <strong>
                            {notification.title || "Notification"}
                          </strong>

                          {!isRead && (
                            <span className="header-notification-new">
                              New
                            </span>
                          )}
                        </div>

                        <p>
                          {notification.message ||
                            notification.description ||
                            "You have a new notification."}
                        </p>

                        {notification.created_at && (
                          <small>
                            {formatDate(notification.created_at)}
                          </small>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="header-notification-footer">
              <button
                type="button"
                onClick={() => {
                  setShowNotifications(false);
                  window.location.href = "/notifications";
                }}
              >
                View All Notifications →
              </button>
            </div>
          </div>,
          document.body
        )}
    </header>
  );
}

export default Header;
