import type { ReactNode } from "react";
import Header from "../components/Header";

interface HeaderLayoutProps {
  children: ReactNode;
}

function HeaderLayout({ children }: HeaderLayoutProps) {
  return (
    <div className="header-only-layout">
      <Header />
      <main className="header-only-content">
        {children}
      </main>
    </div>
  );
}

export default HeaderLayout;
