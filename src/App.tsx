import { Suspense, lazy } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { PageLoader } from "@/components/layout/PageLoader";

// Lazy load pages for better performance
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Movements = lazy(() => import("./pages/Movements"));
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

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/auth" element={<Auth />} />
              <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/movimientos" element={<ProtectedRoute><Movements /></ProtectedRoute>} />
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
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
