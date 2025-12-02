import { NavLink, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  ArrowLeftRight, 
  Building2, 
  Tags, 
  Users, 
  TrendingUp,
  FileText,
  Settings,
  LogOut
} from 'lucide-react';
import logo from '@/assets/logo-power-tech.png';
import { cn } from '@/lib/utils';

interface SidebarProps {
  isAdmin?: boolean;
}

const navigation = [
  { name: 'Dashboard', href: '/', icon: LayoutDashboard },
  { name: 'Movimientos', href: '/movimientos', icon: ArrowLeftRight },
  { name: 'Bancos y Cuentas', href: '/bancos', icon: Building2 },
  { name: 'Tipos de Movimiento', href: '/categorias', icon: Tags },
  { name: 'Clientes y Proveedores', href: '/contactos', icon: Users },
];

const adminNavigation = [
  { name: 'Flujo de Efectivo', href: '/flujo-efectivo', icon: TrendingUp },
  { name: 'Reportes', href: '/reportes', icon: FileText },
];

export function Sidebar({ isAdmin = true }: SidebarProps) {
  const location = useLocation();

  return (
    <aside className="fixed left-0 top-0 z-40 h-screen w-64 bg-sidebar" style={{ background: 'var(--gradient-sidebar)' }}>
      <div className="flex h-full flex-col">
        {/* Logo */}
        <div className="flex h-20 items-center justify-center border-b border-sidebar-border px-4">
          <img src={logo} alt="Power Tech" className="h-12 w-auto" />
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
                  className={cn(
                    'sidebar-link',
                    isActive && 'active'
                  )}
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
                      className={cn(
                        'sidebar-link',
                        isActive && 'active'
                      )}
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
        <div className="border-t border-sidebar-border p-3">
          <NavLink
            to="/configuracion"
            className={cn(
              'sidebar-link',
              location.pathname === '/configuracion' && 'active'
            )}
          >
            <Settings className="h-5 w-5" />
            <span>Configuración</span>
          </NavLink>
          <button className="sidebar-link w-full text-left hover:text-destructive">
            <LogOut className="h-5 w-5" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
