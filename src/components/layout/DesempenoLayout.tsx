import { ReactNode } from "react";
import { DesempenoSidebar } from "./DesempenoSidebar";
import { useAuth } from "@/contexts/AuthContext";
import { BackToAppSelectorButton } from "./BackToAppSelectorButton";

interface DesempenoLayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export const DesempenoLayout = ({ children, title, subtitle, actions }: DesempenoLayoutProps) => {
  const { isAdmin } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      <DesempenoSidebar isAdmin={isAdmin} />
      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-6">
          <div>
            <h1 className="text-xl font-semibold text-foreground">{title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
            <BackToAppSelectorButton />
            {actions}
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
