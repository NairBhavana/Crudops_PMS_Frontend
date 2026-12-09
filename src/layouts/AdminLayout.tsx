
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import AdminSidebar from "../admin/AdminSidebar";
import Header from "../components/Header";

interface AdminLayoutProps {
  children: ReactNode;
}

type DashboardTheme = "dark" | "light";

function AdminLayout({ children }: AdminLayoutProps) {
  const [theme, setTheme] = useState<DashboardTheme>(() => {
    const savedTheme = localStorage.getItem("admin_dashboard_theme");
    return savedTheme === "light" ? "light" : "dark";
  });

  // Listen for theme changes from the Dashboard or Sidebar.
  useEffect(() => {
    const handleThemeChange = (event: Event) => {
      const nextTheme = (event as CustomEvent<DashboardTheme>).detail;

      if (nextTheme === "dark" || nextTheme === "light") {
        setTheme(nextTheme);
        localStorage.setItem("admin_dashboard_theme", nextTheme);
      }
    };

    window.addEventListener("admin-theme-change", handleThemeChange);

    return () => {
      window.removeEventListener("admin-theme-change", handleThemeChange);
    };
  }, []);

  return (
    <div className="dashboard-page" data-theme={theme}>
      <AdminSidebar />

      <div className="dashboard-main">
        <div className="admin-common-header">
          <Header />
        </div>

        <main className="dashboard-content">
          {children}
        </main>
      </div>
    </div>
  );
}

export default AdminLayout;
