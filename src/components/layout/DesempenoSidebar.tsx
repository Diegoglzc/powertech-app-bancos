import { NavLink, useNavigate } from "react-router-dom";
import { 
  LayoutDashboard, 
  FileSpreadsheet, 
  TrendingUp,
  DollarSign,
  Receipt,
  Upload,
  LogOut,
  ArrowLeft
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanySettings } from "@/hooks/useCompanySettings";
import { toast } from "sonner";

interface DesempenoSidebarProps {
  isAdmin?: boolean;
}

const navigation = [
  { name: "Dashboard", href: "/desempeno/dashboard", icon: LayoutDashboard },
  { name: "Estado de Resultados", href: "/desempeno/estado-resultados", icon: FileSpreadsheet },
  { name: "Ventas y Metas", href: "/desempeno/ventas-metas", icon: TrendingUp },
  { name: "Gastos", href: "/desempeno/gastos", icon: Receipt },
];

const adminNavigation = [
  { name: "Importar Datos", href: "/desempeno/importar", icon: Upload },
];

export const DesempenoSidebar = ({ isAdmin = false }: DesempenoSidebarProps) => {
  const { signOut } = useAuth();
  const { settings: companySettings } = useCompanySettings();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    toast.success("Sesión cerrada correctamente");
  };

  return (
    <div className="hidden lg:fixed lg:inset-y-0 lg:z-50 lg:flex lg:w-72 lg:flex-col">
      <div className="flex grow flex-col gap-y-5 overflow-y-auto border-r border-border bg-card px-6 pb-4">
        <div className="flex h-16 shrink-0 items-center gap-3">
          {companySettings?.logo_url ? (
            <img 
              src={companySettings.logo_url} 
              alt="Logo" 
              className="h-8 w-auto"
            />
          ) : (
            <span className="text-xl font-bold text-foreground">
              Desempeño
            </span>
          )}
        </div>
        
        <nav className="flex flex-1 flex-col">
          <ul role="list" className="flex flex-1 flex-col gap-y-7">
            <li>
              <ul role="list" className="-mx-2 space-y-1">
                {navigation.map((item) => (
                  <li key={item.name}>
                    <NavLink
                      to={item.href}
                      className={({ isActive }) =>
                        `group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold ${
                          isActive
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground hover:bg-accent"
                        }`
                      }
                    >
                      <item.icon className="h-6 w-6 shrink-0" />
                      {item.name}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </li>

            {isAdmin && (
              <li>
                <div className="text-xs font-semibold leading-6 text-muted-foreground">
                  Administración
                </div>
                <ul role="list" className="-mx-2 mt-2 space-y-1">
                  {adminNavigation.map((item) => (
                    <li key={item.name}>
                      <NavLink
                        to={item.href}
                        className={({ isActive }) =>
                          `group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold ${
                            isActive
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:text-foreground hover:bg-accent"
                          }`
                        }
                      >
                        <item.icon className="h-6 w-6 shrink-0" />
                        {item.name}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </li>
            )}

            <li className="mt-auto space-y-1">
              <button
                onClick={() => navigate("/")}
                className="group -mx-2 flex w-full gap-x-3 rounded-md p-2 text-sm font-semibold leading-6 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <ArrowLeft className="h-6 w-6 shrink-0" />
                Cambiar aplicación
              </button>
              <button
                onClick={handleSignOut}
                className="group -mx-2 flex w-full gap-x-3 rounded-md p-2 text-sm font-semibold leading-6 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <LogOut className="h-6 w-6 shrink-0" />
                Cerrar sesión
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
};
