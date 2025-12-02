import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import Movements from "./pages/Movements";
import Banks from "./pages/Banks";
import Categories from "./pages/Categories";
import Contacts from "./pages/Contacts";
import CashFlow from "./pages/CashFlow";
import Reports from "./pages/Reports";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/movimientos" element={<Movements />} />
          <Route path="/bancos" element={<Banks />} />
          <Route path="/categorias" element={<Categories />} />
          <Route path="/contactos" element={<Contacts />} />
          <Route path="/flujo-efectivo" element={<CashFlow />} />
          <Route path="/reportes" element={<Reports />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
