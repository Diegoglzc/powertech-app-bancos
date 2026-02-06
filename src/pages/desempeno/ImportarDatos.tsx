import { DesempenoLayout } from "@/components/layout/DesempenoLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Upload, FileSpreadsheet, CheckCircle2 } from "lucide-react";

const ImportarDatos = () => {
  return (
    <DesempenoLayout 
      title="Importar Datos" 
      subtitle="Carga información financiera desde Excel"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload Section */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5" />
              Cargar Archivo Excel
            </CardTitle>
            <CardDescription>
              Sube un archivo Excel con los datos financieros del periodo
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="border-2 border-dashed border-border rounded-lg p-8 text-center hover:border-primary/50 transition-colors cursor-pointer">
              <FileSpreadsheet className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
              <p className="text-sm text-muted-foreground mb-2">
                Arrastra tu archivo Excel aquí o haz clic para seleccionar
              </p>
              <p className="text-xs text-muted-foreground">
                Formatos soportados: .xlsx, .xls
              </p>
              <Button variant="outline" className="mt-4">
                Seleccionar Archivo
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Format Guide */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5" />
              Formato del Archivo
            </CardTitle>
            <CardDescription>
              Tu archivo Excel debe incluir las siguientes pestañas
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
              <div className="w-2 h-2 rounded-full bg-primary mt-2 shrink-0" />
              <div>
                <p className="text-sm font-medium text-foreground">Ventas</p>
                <p className="text-xs text-muted-foreground">Cliente, Producto, Vendedor, Monto, Costo, Tipo</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
              <div className="w-2 h-2 rounded-full bg-secondary mt-2 shrink-0" />
              <div>
                <p className="text-sm font-medium text-foreground">Costos</p>
                <p className="text-xs text-muted-foreground">Categoría, Subcategoría, Monto</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
              <div className="w-2 h-2 rounded-full bg-destructive mt-2 shrink-0" />
              <div>
                <p className="text-sm font-medium text-foreground">Gastos</p>
                <p className="text-xs text-muted-foreground">Categoría, Subcategoría, Vendedor (o "General"), Monto</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
              <div className="w-2 h-2 rounded-full bg-warning mt-2 shrink-0" />
              <div>
                <p className="text-sm font-medium text-foreground">Presupuestos</p>
                <p className="text-xs text-muted-foreground">Vendedor, Meta Mensual</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </DesempenoLayout>
  );
};

export default ImportarDatos;
