import { ReactNode, useState } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { useAuth } from '@/contexts/AuthContext';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

interface MainLayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
  hideSearch?: boolean;
}

export function MainLayout({ children, title, subtitle, hideSearch }: MainLayoutProps) {
  const { isAdmin } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <div className="hidden lg:block">
        <Sidebar isAdmin={isAdmin} />
      </div>

      <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
        <SheetContent
          side="left"
          className="w-64 border-sidebar-border p-0 sm:max-w-[16rem]"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Navegación de Bancos</SheetTitle>
            <SheetDescription>Selecciona una vista del sistema bancario.</SheetDescription>
          </SheetHeader>
          <Sidebar
            isAdmin={isAdmin}
            mobile
            onNavigate={() => setIsMobileMenuOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <div className="min-w-0 lg:pl-64">
        <Header
          title={title}
          subtitle={subtitle}
          hideSearch={hideSearch}
          onMenuClick={() => setIsMobileMenuOpen(true)}
        />
        <main className="min-w-0 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
