
import type { ReactNode } from "react";
import EmployeeSidebar from "../employee/EmployeeSidebar";
import Header from "../components/Header";

interface EmployeeLayoutProps {
  children: ReactNode;
}

function EmployeeLayout({ children }: EmployeeLayoutProps) {
  return (
    <div className="employee-dashboard">
      <EmployeeSidebar />

      <main className="employee-main">
        <Header />

        <div className="employee-content">
          {children}
        </div>
      </main>
    </div>
  );
}

export default EmployeeLayout;
