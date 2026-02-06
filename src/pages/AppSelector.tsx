import { useNavigate } from "react-router-dom";
import { Building2, Receipt, BookOpen, TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCompanySettings } from "@/hooks/useCompanySettings";

const AppSelector = () => {
  const navigate = useNavigate();
  const { settings: companySettings } = useCompanySettings();

  const apps = [
    {
      id: "banking",
      title: "Sistema Bancario",
      description: "Gestión de cuentas, movimientos y flujo de efectivo",
      icon: Building2,
      path: "/bancos/dashboard",
      gradient: "from-blue-500 to-blue-700",
    },
    {
      id: "collections",
      title: "Cobranza",
      description: "Seguimiento de facturas y gestión de cobros",
      icon: Receipt,
      path: "/cobranza/dashboard",
      gradient: "from-emerald-500 to-emerald-700",
    },
    {
      id: "catalogos",
      title: "Catálogos",
      description: "Clientes, proveedores, colaboradores y sucursales",
      icon: BookOpen,
      path: "/catalogos/clientes",
      gradient: "from-purple-500 to-purple-700",
    },
    {
      id: "desempeno",
      title: "Desempeño",
      description: "Reportes de utilidad, KPIs y análisis por sucursal",
      icon: TrendingUp,
      path: "/desempeno/dashboard",
      gradient: "from-orange-500 to-orange-700",
    },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <div className="text-center mb-12">
        {companySettings?.logo_url ? (
          <img 
            src={companySettings.logo_url} 
            alt="Logo" 
            className="h-16 mx-auto mb-4"
          />
        ) : (
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Sistema Empresarial
          </h1>
        )}
        <p className="text-muted-foreground">Selecciona la aplicación a la que deseas acceder</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl w-full">
        {apps.map((app) => (
          <Card 
            key={app.id}
            className="cursor-pointer hover:shadow-xl transition-all duration-300 hover:-translate-y-1 border-2 hover:border-primary/50"
            onClick={() => navigate(app.path)}
          >
            <CardHeader className="text-center pb-2">
              <div className={`w-16 h-16 mx-auto rounded-full bg-gradient-to-br ${app.gradient} flex items-center justify-center mb-4`}>
                <app.icon className="w-8 h-8 text-white" />
              </div>
              <CardTitle className="text-xl">{app.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <CardDescription className="text-center">
                {app.description}
              </CardDescription>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default AppSelector;
