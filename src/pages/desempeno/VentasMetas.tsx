import { DesempenoLayout } from "@/components/layout/DesempenoLayout";
import { Card, CardContent } from "@/components/ui/card";
import { TrendingUp } from "lucide-react";

const VentasMetas = () => {
  return (
    <DesempenoLayout 
      title="Ventas y Metas" 
      subtitle="Ranking de vendedores, análisis Pareto y cumplimiento de metas"
    >
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center justify-center py-16">
          <TrendingUp className="h-12 w-12 text-muted-foreground/50 mb-4" />
          <h3 className="text-lg font-semibold text-foreground mb-2">Ventas y Metas</h3>
          <p className="text-muted-foreground text-center max-w-md">
            Aquí verás el ranking de vendedores, cumplimiento de metas individuales, 
            análisis Pareto de clientes y productos, y el mix de ventas. Importa datos para comenzar.
          </p>
        </CardContent>
      </Card>
    </DesempenoLayout>
  );
};

export default VentasMetas;
