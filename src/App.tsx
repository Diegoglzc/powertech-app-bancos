import { Suspense, lazy } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { PageLoader } from "@/components/layout/PageLoader";
import { embedRedirectFor, isEmbedMode } from "@/lib/embedMode";

// Lazy load pages for better performance
const AppSelector = lazy(() => import("./pages/AppSelector"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Movements = lazy(() => import("./pages/Movements"));
const BankStatementImport = lazy(() => import("./pages/BankStatementImport"));
const Banks = lazy(() => import("./pages/Banks"));
const Categories = lazy(() => import("./pages/Categories"));
const Contacts = lazy(() => import("./pages/Contacts"));
const CashFlow = lazy(() => import("./pages/CashFlow"));
const Reports = lazy(() => import("./pages/Reports"));
const RecurringCharges = lazy(() => import("./pages/RecurringCharges"));
const UnidentifiedPayments = lazy(() => import("./pages/UnidentifiedPayments"));
const Collaborators = lazy(() => import("./pages/Collaborators"));
const Auth = lazy(() => import("./pages/Auth"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Profile = lazy(() => import("./pages/Profile"));
const Settings = lazy(() => import("./pages/Settings"));

// Cobranza pages
const CobranzaDashboard = lazy(() => import("./pages/cobranza/CobranzaDashboard"));
const Facturas = lazy(() => import("./pages/cobranza/Facturas"));
const CobranzaReportes = lazy(() => import("./pages/cobranza/Reportes"));
const FacturaDetalle = lazy(() => import("./pages/cobranza/FacturaDetalle"));
const CobranzaConfiguracion = lazy(() => import("./pages/cobranza/Configuracion"));
const PlantillasCorreo = lazy(() => import("./pages/cobranza/PlantillasCorreo"));

// Catálogos pages
const CatalogosClientes = lazy(() => import("./pages/catalogos/Clientes"));
const CatalogosProveedores = lazy(() => import("./pages/catalogos/Proveedores"));
const CatalogosColaboradores = lazy(() => import("./pages/catalogos/Colaboradores"));
const CatalogosSucursales = lazy(() => import("./pages/catalogos/Sucursales"));

// Desempeño pages
const DesempenoDashboard = lazy(() => import("./pages/desempeno/Dashboard"));
const EstadoResultados = lazy(() => import("./pages/desempeno/EstadoResultados"));
const VentasMetas = lazy(() => import("./pages/desempeno/VentasMetas"));
const Gastos = lazy(() => import("./pages/desempeno/Gastos"));
const ImportarDatos = lazy(() => import("./pages/desempeno/ImportarDatos"));

const queryClient = new QueryClient();

// En modo embebido (Odoo) solo existe Sistema Bancario: el inicio y los demás módulos llevan a Bancos.
const EmbedGuard = ({ children }: { children: React.ReactNode }) => {
  const { pathname } = useLocation();
  const target = isEmbedMode() ? embedRedirectFor(pathname) : null;
  return target ? <Navigate to={target} replace /> : <>{children}</>;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<PageLoader />}>
            <EmbedGuard>
            <Routes>
              <Route path="/auth" element={<Auth />} />
              
              {/* App Selector - Main entry point after login */}
              <Route path="/" element={<ProtectedRoute><AppSelector /></ProtectedRoute>} />
              
              {/* Banking System Routes */}
              <Route path="/bancos/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/bancos/movimientos" element={<ProtectedRoute><Movements /></ProtectedRoute>} />
              <Route path="/bancos/carga-extractos" element={<ProtectedRoute><BankStatementImport /></ProtectedRoute>} />
              <Route path="/bancos/cuentas" element={<ProtectedRoute><Banks /></ProtectedRoute>} />
              <Route path="/bancos/categorias" element={<ProtectedRoute><Categories /></ProtectedRoute>} />
              <Route path="/bancos/contactos" element={<ProtectedRoute><Contacts /></ProtectedRoute>} />
              <Route path="/bancos/cargos-recurrentes" element={<ProtectedRoute><RecurringCharges /></ProtectedRoute>} />
              <Route path="/bancos/pagos-no-identificados" element={<ProtectedRoute><UnidentifiedPayments /></ProtectedRoute>} />
              <Route path="/bancos/colaboradores" element={<ProtectedRoute><Collaborators /></ProtectedRoute>} />
              <Route path="/bancos/flujo-efectivo" element={<ProtectedRoute requireAdmin><CashFlow /></ProtectedRoute>} />
              <Route path="/bancos/reportes" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
              <Route path="/bancos/perfil" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
              <Route path="/bancos/configuracion" element={<ProtectedRoute requireAdmin><Settings /></ProtectedRoute>} />
              
              {/* Cobranza System Routes */}
              <Route path="/cobranza/dashboard" element={<ProtectedRoute requireAdmin><CobranzaDashboard /></ProtectedRoute>} />
              <Route path="/cobranza/facturas" element={<ProtectedRoute requireAdmin><Facturas /></ProtectedRoute>} />
              <Route path="/cobranza/reportes" element={<ProtectedRoute requireAdmin><CobranzaReportes /></ProtectedRoute>} />
              <Route path="/cobranza/facturas/:id" element={<ProtectedRoute requireAdmin><FacturaDetalle /></ProtectedRoute>} />
              <Route path="/cobranza/configuracion" element={<ProtectedRoute requireAdmin><CobranzaConfiguracion /></ProtectedRoute>} />
              <Route path="/cobranza/plantillas-correo" element={<ProtectedRoute requireAdmin><PlantillasCorreo /></ProtectedRoute>} />
              
              {/* Catálogos System Routes */}
              <Route path="/catalogos/clientes" element={<ProtectedRoute><CatalogosClientes /></ProtectedRoute>} />
              <Route path="/catalogos/proveedores" element={<ProtectedRoute><CatalogosProveedores /></ProtectedRoute>} />
              <Route path="/catalogos/colaboradores" element={<ProtectedRoute><CatalogosColaboradores /></ProtectedRoute>} />
              <Route path="/catalogos/sucursales" element={<ProtectedRoute><CatalogosSucursales /></ProtectedRoute>} />
              
              {/* Desempeño System Routes */}
              <Route path="/desempeno/dashboard" element={<ProtectedRoute requireAdmin><DesempenoDashboard /></ProtectedRoute>} />
              <Route path="/desempeno/estado-resultados" element={<ProtectedRoute requireAdmin><EstadoResultados /></ProtectedRoute>} />
              <Route path="/desempeno/ventas-metas" element={<ProtectedRoute requireAdmin><VentasMetas /></ProtectedRoute>} />
              <Route path="/desempeno/gastos" element={<ProtectedRoute requireAdmin><Gastos /></ProtectedRoute>} />
              <Route path="/desempeno/importar" element={<ProtectedRoute requireAdmin><ImportarDatos /></ProtectedRoute>} />
              
              {/* Legacy routes - redirect to new structure */}
              <Route path="/movimientos" element={<ProtectedRoute><Movements /></ProtectedRoute>} />
              <Route path="/carga-extractos" element={<ProtectedRoute><BankStatementImport /></ProtectedRoute>} />
              <Route path="/bancos" element={<ProtectedRoute><Banks /></ProtectedRoute>} />
              <Route path="/categorias" element={<ProtectedRoute><Categories /></ProtectedRoute>} />
              <Route path="/contactos" element={<ProtectedRoute><Contacts /></ProtectedRoute>} />
              <Route path="/cargos-recurrentes" element={<ProtectedRoute><RecurringCharges /></ProtectedRoute>} />
              <Route path="/pagos-no-identificados" element={<ProtectedRoute><UnidentifiedPayments /></ProtectedRoute>} />
              <Route path="/colaboradores" element={<ProtectedRoute><Collaborators /></ProtectedRoute>} />
              <Route path="/flujo-efectivo" element={<ProtectedRoute requireAdmin><CashFlow /></ProtectedRoute>} />
              <Route path="/reportes" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
              <Route path="/perfil" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
              <Route path="/configuracion" element={<ProtectedRoute requireAdmin><Settings /></ProtectedRoute>} />
              
              <Route path="*" element={<NotFound />} />
            </Routes>
            </EmbedGuard>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
