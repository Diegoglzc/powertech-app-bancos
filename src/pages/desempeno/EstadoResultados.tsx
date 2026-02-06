import { DesempenoLayout } from "@/components/layout/DesempenoLayout";
import { Card, CardContent } from "@/components/ui/card";
import { FileSpreadsheet } from "lucide-react";

const EstadoResultados = () => {
  return (
    <DesempenoLayout 
      title="Estado de Resultados" 
      subtitle="Vista interactiva del estado de resultados mensual"
    >
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center justify-center py-16">
          <FileSpreadsheet className="h-12 w-12 text-muted-foreground/50 mb-4" />
          <h3 className="text-lg font-semibold text-foreground mb-2">Estado de Resultados</h3>
          <p className="text-muted-foreground text-center max-w-md">
            Aquí podrás ver el estado de resultados detallado con drill-down por categoría, 
            comparativa vs presupuesto y vista acumulada anual. Importa datos para comenzar.
          </p>
        </CardContent>
      </Card>
    </DesempenoLayout>
  );
};

export default EstadoResultados;
