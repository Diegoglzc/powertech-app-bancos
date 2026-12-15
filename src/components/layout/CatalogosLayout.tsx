import { ReactNode } from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import { 
  Users, 
  Truck, 
  UserCheck, 
  Building2, 
  LogOut,
  ArrowLeft,
  Database,
  AlertTriangle
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanySettings } from "@/hooks/useCompanySettings";
import { useCatalogIncompleteRecords } from "@/hooks/useCatalogIncompleteRecords";
import { toast } from "sonner";
import { BackToAppSelectorButton } from "./BackToAppSelectorButton";

interface CatalogosLayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
}

const navigation = [
  { name: "Clientes", href: "/catalogos/clientes", icon: Users, key: "clients" },
  { name: "Proveedores", href: "/catalogos/proveedores", icon: Truck, key: "suppliers" },
  { name: "Colaboradores", href: "/catalogos/colaboradores", icon: UserCheck, key: "collaborators" },
  { name: "Sucursales", href: "/catalogos/sucursales", icon: Building2, key: "branches" },
];

export const CatalogosLayout = ({ children, title, subtitle }: CatalogosLayoutProps) => {
  const { signOut } = useAuth();
  const { settings: companySettings } = useCompanySettings();
  const navigate = useNavigate();
  const location = useLocation();
  const incompleteCounts = useCatalogIncompleteRecords();

  const handleSignOut = async () => {
    await signOut();
    toast.success("Sesión cerrada correctamente");
  };

  // Get incomplete count for a given catalog key
  const getIncompleteCount = (key: string): number => {
    switch (key) {
      case "clients":
        return incompleteCounts.clients;
      case "suppliers":
        return incompleteCounts.suppliers;
      case "collaborators":
        return incompleteCounts.collaborators;
      default:
        return 0;
    }
  };

  // Check if current page has incomplete records for warning banner
  const getCurrentPageIncompleteCount = (): number => {
    if (location.pathname.includes("/clientes")) return incompleteCounts.clients;
    if (location.pathname.includes("/proveedores")) return incompleteCounts.suppliers;
    if (location.pathname.includes("/colaboradores")) return incompleteCounts.collaborators;
    return 0;
  };

  const currentIncomplete = getCurrentPageIncompleteCount();

  return (
    <div className="min-h-screen bg-background">
      {/* Sidebar */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:z-50 lg:flex lg:w-72 lg:flex-col">
        <div className="flex grow flex-col gap-y-5 overflow-y-auto border-r border-border bg-card px-6 pb-4">
          <div className="flex h-16 shrink-0 items-center">
            {companySettings?.logo_url ? (
              <img 
                src={companySettings.logo_url} 
                alt="Logo" 
                className="h-8 w-auto"
              />
            ) : (
              <div className="flex items-center gap-2">
                <Database className="h-6 w-6 text-primary" />
                <span className="text-xl font-bold text-foreground">
                  Catálogos
                </span>
              </div>
            )}
          </div>
          
          <nav className="flex flex-1 flex-col">
            <ul role="list" className="flex flex-1 flex-col gap-y-7">
              <li>
                <ul role="list" className="-mx-2 space-y-1">
                  {navigation.map((item) => {
                    const incompleteCount = getIncompleteCount(item.key);
                    return (
                      <li key={item.name}>
                        <NavLink
                          to={item.href}
                          className={({ isActive }) =>
                            `group flex items-center gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold ${
                              isActive
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground hover:text-foreground hover:bg-accent"
                            }`
                          }
                        >
                          <item.icon className="h-6 w-6 shrink-0" />
                          <span className="flex-1">{item.name}</span>
                          {incompleteCount > 0 && (
                            <span className="relative flex h-2.5 w-2.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-destructive"></span>
                            </span>
                          )}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </li>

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

      {/* Main content */}
      <div className="lg:pl-72">
        <main className="py-6 px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-foreground">{title}</h1>
              {subtitle && (
                <p className="text-sm text-muted-foreground">{subtitle}</p>
              )}
            </div>
            <BackToAppSelectorButton />
          </div>
          
          {/* Incomplete records warning banner */}
          {currentIncomplete > 0 && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 p-3">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4" />
                <span className="text-sm font-medium">
                  Hay {currentIncomplete} registro{currentIncomplete !== 1 ? "s" : ""} con información incompleta
                </span>
              </div>
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                Completa la información faltante (RFC, email o teléfono) para mantener una base de datos confiable.
              </p>
            </div>
          )}
          
          {children}
        </main>
      </div>
    </div>
  );
};
