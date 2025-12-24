import { ReactNode } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { useAuth } from '@/contexts/AuthContext';

interface MainLayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
  hideSearch?: boolean;
}

export function MainLayout({ children, title, subtitle, hideSearch }: MainLayoutProps) {
  const { isAdmin } = useAuth();
  
  return (
    <div className="min-h-screen bg-background">
      <Sidebar isAdmin={isAdmin} />
      <div className="pl-64">
        <Header title={title} subtitle={subtitle} hideSearch={hideSearch} />
        <main className="p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
