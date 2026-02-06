import { DesempenoLayout } from "@/components/layout/DesempenoLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Receipt } from "lucide-react";

const Gastos = () => {
  return (
    <DesempenoLayout 
      title="Control de Gastos" 
      subtitle="Desglose de gastos por vendedor y categoría"
    >
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center justify-center py-16">
          <Receipt className="h-12 w-12 text-muted-foreground/50 mb-4" />
          <h3 className="text-lg font-semibold text-foreground mb-2">Control de Gastos</h3>
          <p className="text-muted-foreground text-center max-w-md">
            Aquí podrás ver el desglose de gastos por vendedor y generales, 
            comparativa mes a mes y alertas de gastos que exceden el presupuesto. Importa datos para comenzar.
          </p>
        </CardContent>
      </Card>
    </DesempenoLayout>
  );
};

export default Gastos;
