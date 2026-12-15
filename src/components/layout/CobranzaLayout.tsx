import { ReactNode } from "react";
import { CobranzaSidebar } from "./CobranzaSidebar";
import { useAuth } from "@/contexts/AuthContext";
import { CollectionNotificationsDropdown } from "@/components/cobranza/CollectionNotificationsDropdown";
import { BackToAppSelectorButton } from "./BackToAppSelectorButton";

interface CobranzaLayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export const CobranzaLayout = ({ children, title, subtitle, actions }: CobranzaLayoutProps) => {
  const { isAdmin } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      <CobranzaSidebar isAdmin={isAdmin} />
      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 flex min-h-16 flex-col gap-3 border-b border-border bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/60 lg:h-16 lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:px-6 lg:py-0">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold text-foreground">{title}</h1>
            {subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BackToAppSelectorButton />
            <CollectionNotificationsDropdown />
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
