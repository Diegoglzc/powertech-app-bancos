import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, ArrowLeftRight, Building2, Tags, Users, TrendingUp, FileText, CalendarClock, LogOut, HelpCircle, FileUp, UserCheck, ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { useCompanySettings } from '@/hooks/useCompanySettings';
import { isEmbedMode } from '@/lib/embedMode';

interface SidebarProps {
  isAdmin?: boolean;
  mobile?: boolean;
  onNavigate?: () => void;
}

const navigation = [
  {
    name: 'Dashboard',
    href: '/bancos/dashboard',
    icon: LayoutDashboard
  },
  {
    name: 'Movimientos',
    href: '/bancos/movimientos',
    icon: ArrowLeftRight
  },
  {
    name: 'Cargar extracto',
    href: '/bancos/carga-extractos',
    icon: FileUp
  },
  {
    name: 'Bancos y Cuentas',
    href: '/bancos/cuentas',
    icon: Building2
  },
  {
    name: 'Tipos de Movimiento',
    href: '/bancos/categorias',
    icon: Tags
  },
  {
    name: 'Cargos Recurrentes',
    href: '/bancos/cargos-recurrentes',
    icon: CalendarClock
  },
  {
    name: 'Pagos No Identificados',
    href: '/bancos/pagos-no-identificados',
    icon: HelpCircle
  }
];

const adminNavigation = [
  {
    name: 'Flujo de Efectivo',
    href: '/flujo-efectivo',
    icon: TrendingUp
  },
  {
    name: 'Reportes',
    href: '/reportes',
    icon: FileText
  }
];

export function Sidebar({ isAdmin = false, mobile = false, onNavigate }: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { settings } = useCompanySettings();

  const handleSignOut = async () => {
    onNavigate?.();
    await signOut();
    toast.success('Sesión cerrada correctamente');
  };

  const handleBackToSelector = () => {
    onNavigate?.();
    navigate('/');
  };

  // Use custom logo or default
  const logoUrl = settings?.logo_url || '/lovable-uploads/e5453cd0-d0ec-4ff0-acaa-e9fb2a3de0e9.png';

  return (
    <aside
      className={cn(
        'bg-sidebar',
        mobile ? 'h-full w-full' : 'fixed left-0 top-0 z-40 h-screen w-64'
      )}
      style={{ background: 'var(--gradient-sidebar)' }}
    >
      <div className="flex h-full flex-col">
        {/* Logo */}
        <div className="flex h-16 items-center justify-center border-b border-sidebar-border px-3">
          <img
            alt="Logo"
            className="h-10 w-full max-w-[200px] object-contain"
            src={logoUrl}
          />
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto scrollbar-thin">
          <div className="space-y-1">
            {navigation.map((item) => {
              const isActive = location.pathname === item.href;
              return (
                <NavLink
                  key={item.name}
                  to={item.href}
                  onClick={onNavigate}
                  className={cn('sidebar-link', isActive && 'active')}
                >
                  <item.icon className="h-5 w-5" />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </div>

          {isAdmin && (
            <>
              <div className="my-4 border-t border-sidebar-border" />
              <p className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/50">
                Administración
              </p>
              <div className="space-y-1">
                {adminNavigation.map((item) => {
                  const isActive = location.pathname === item.href;
                  return (
                    <NavLink
                      key={item.name}
                      to={item.href}
                      onClick={onNavigate}
                      className={cn('sidebar-link', isActive && 'active')}
                    >
                      <item.icon className="h-5 w-5" />
                      <span>{item.name}</span>
                    </NavLink>
                  );
                })}
              </div>
            </>
          )}
        </nav>

        {/* Footer */}
        <div className="border-t border-sidebar-border p-3 space-y-1">
          {!isEmbedMode() && (
            <button
              onClick={handleBackToSelector}
              className="sidebar-link w-full text-left"
            >
              <ArrowLeft className="h-5 w-5" />
              <span>Cambiar aplicación</span>
            </button>
          )}
          <button
            onClick={handleSignOut}
            className="sidebar-link w-full text-left hover:text-destructive"
          >
            <LogOut className="h-5 w-5" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
