import { ReactNode } from "react";
import { CobranzaSidebar } from "./CobranzaSidebar";
import { useAuth } from "@/contexts/AuthContext";

interface CobranzaLayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
}

export const CobranzaLayout = ({ children, title, subtitle }: CobranzaLayoutProps) => {
  const { isAdmin } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      <CobranzaSidebar isAdmin={isAdmin} />
      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 flex h-16 items-center border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-6">
          <div>
            <h1 className="text-xl font-semibold text-foreground">{title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
        </header>
        <main className="py-6">
          <div className="px-4 sm:px-6 lg:px-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
