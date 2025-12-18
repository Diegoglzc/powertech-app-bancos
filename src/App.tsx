import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import Dashboard from "./pages/Dashboard";
import Movements from "./pages/Movements";
import Banks from "./pages/Banks";
import Categories from "./pages/Categories";
import Contacts from "./pages/Contacts";
import CashFlow from "./pages/CashFlow";
import Reports from "./pages/Reports";
import RecurringCharges from "./pages/RecurringCharges";
import UnidentifiedPayments from "./pages/UnidentifiedPayments";
import Collaborators from "./pages/Collaborators";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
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
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
