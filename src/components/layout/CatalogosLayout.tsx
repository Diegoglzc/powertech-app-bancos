import { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { 
  Users, 
  Truck, 
  UserCheck, 
  Building2, 
  LogOut,
  ArrowLeft,
  Database
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanySettings } from "@/hooks/useCompanySettings";
import { toast } from "sonner";

interface CatalogosLayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
}

const navigation = [
  { name: "Clientes", href: "/catalogos/clientes", icon: Users },
  { name: "Proveedores", href: "/catalogos/proveedores", icon: Truck },
  { name: "Colaboradores", href: "/catalogos/colaboradores", icon: UserCheck },
  { name: "Sucursales", href: "/catalogos/sucursales", icon: Building2 },
];

export const CatalogosLayout = ({ children, title, subtitle }: CatalogosLayoutProps) => {
  const { signOut } = useAuth();
  const { settings: companySettings } = useCompanySettings();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    toast.success("Sesión cerrada correctamente");
  };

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
          
          <button
            onClick={() => navigate("/")}
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al selector
          </button>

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

              <li className="mt-auto">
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
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-foreground">{title}</h1>
            {subtitle && (
              <p className="text-sm text-muted-foreground">{subtitle}</p>
            )}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
};
