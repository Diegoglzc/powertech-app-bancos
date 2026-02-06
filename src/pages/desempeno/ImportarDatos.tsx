import { useRef } from "react";
import { DesempenoLayout } from "@/components/layout/DesempenoLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { 
  Upload, 
  FileSpreadsheet, 
  CheckCircle2, 
  Download, 
  AlertTriangle,
  Loader2,
  X,
  Check
} from "lucide-react";
import { usePerformanceImport } from "@/hooks/usePerformanceImport";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const ImportarDatos = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    isLoading,
    parsedData,
    serviceCostPercentage,
    setServiceCostPercentage,
    handleFileUpload,
    importData,
    clearData,
    generateTemplate,
  } = usePerformanceImport();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileUpload(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && (file.name.endsWith(".xlsx") || file.name.endsWith(".xls"))) {
      handleFileUpload(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: "MXN",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  return (
    <DesempenoLayout 
      title="Importar Datos" 
      subtitle="Carga información financiera desde Excel"
    >
      <div className="space-y-6">
        {/* Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Configuración de Importación</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4">
              <div className="flex-1 max-w-xs">
                <Label htmlFor="serviceCost">Costo fijo para Servicios/Proyectos (%)</Label>
                <div className="flex items-center gap-2 mt-1">
                  <Input
                    id="serviceCost"
                    type="number"
                    min={0}
                    max={100}
                    value={serviceCostPercentage * 100}
                    onChange={(e) => setServiceCostPercentage(Number(e.target.value) / 100)}
                    className="w-24"
                  />
                  <span className="text-sm text-muted-foreground">
                    Se aplica cuando el costo viene vacío
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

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
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileChange}
                className="hidden"
              />
              
              <div 
                className="border-2 border-dashed border-border rounded-lg p-8 text-center hover:border-primary/50 transition-colors cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
              >
                {isLoading ? (
                  <Loader2 className="h-12 w-12 mx-auto text-primary animate-spin mb-4" />
                ) : (
                  <FileSpreadsheet className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
                )}
                <p className="text-sm text-muted-foreground mb-2">
                  Arrastra tu archivo Excel aquí o haz clic para seleccionar
                </p>
                <p className="text-xs text-muted-foreground">
                  Formatos soportados: .xlsx, .xls
                </p>
                <Button variant="outline" className="mt-4" disabled={isLoading}>
                  {isLoading ? "Procesando..." : "Seleccionar Archivo"}
                </Button>
              </div>
              
              <Separator className="my-4" />
              
              <Button 
                variant="secondary" 
                className="w-full"
                onClick={generateTemplate}
              >
                <Download className="h-4 w-4 mr-2" />
                Descargar Plantilla de Ejemplo
              </Button>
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
                Tu archivo Excel debe incluir estas 4 pestañas
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                <div className="w-2 h-2 rounded-full bg-foreground mt-2 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-foreground">Info</p>
                  <p className="text-xs text-muted-foreground">Año, Mes, Sucursal</p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                <div className="w-2 h-2 rounded-full bg-primary mt-2 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-foreground">Ventas</p>
                  <p className="text-xs text-muted-foreground">Cliente, Producto, Vendedor, Monto, Costo*, Tipo</p>
                  <p className="text-xs text-muted-foreground/70 mt-1">*Costo opcional: si viene vacío para Servicio/Proyecto, se aplica el % fijo</p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                <div className="w-2 h-2 rounded-full bg-destructive mt-2 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-foreground">Gastos</p>
                  <p className="text-xs text-muted-foreground">Categoria, Subcategoria*, Vendedor*, Monto</p>
                  <p className="text-xs text-muted-foreground/70 mt-1">*Vendedor vacío = gasto general de sucursal</p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                <div className="w-2 h-2 rounded-full bg-warning mt-2 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-foreground">Presupuestos (opcional)</p>
                  <p className="text-xs text-muted-foreground">Vendedor, Meta</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Preview Section */}
        {parsedData && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Vista Previa de Datos</CardTitle>
                {parsedData.info && (
                  <CardDescription>
                    {parsedData.info.branchName} - {parsedData.info.month}/{parsedData.info.year}
                  </CardDescription>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={clearData}>
                  <X className="h-4 w-4 mr-2" />
                  Cancelar
                </Button>
                <Button 
                  onClick={importData}
                  disabled={isLoading || !parsedData.info || parsedData.sales.length === 0}
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4 mr-2" />
                  )}
                  Importar Datos
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Errors */}
              {parsedData.errors.length > 0 && (
                <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle className="h-4 w-4 text-destructive" />
                    <span className="font-medium text-destructive">Advertencias ({parsedData.errors.length})</span>
                  </div>
                  <ScrollArea className="h-32">
                    <ul className="text-sm text-destructive space-y-1">
                      {parsedData.errors.map((error, i) => (
                        <li key={i}>• {error}</li>
                      ))}
                    </ul>
                  </ScrollArea>
                </div>
              )}

              {/* Summary */}
              <div className="flex gap-4">
                <Badge variant="outline" className="text-base py-2 px-4">
                  <FileSpreadsheet className="h-4 w-4 mr-2" />
                  {parsedData.sales.length} ventas
                </Badge>
                <Badge variant="outline" className="text-base py-2 px-4">
                  {parsedData.expenses.length} gastos
                </Badge>
                <Badge variant="outline" className="text-base py-2 px-4">
                  {parsedData.budgets.length} presupuestos
                </Badge>
              </div>

              {/* Sales Preview */}
              {parsedData.sales.length > 0 && (
                <div>
                  <h4 className="font-medium mb-2">Ventas (primeras 10)</h4>
                  <ScrollArea className="h-48 border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Cliente</TableHead>
                          <TableHead>Vendedor</TableHead>
                          <TableHead>Tipo</TableHead>
                          <TableHead className="text-right">Monto</TableHead>
                          <TableHead className="text-right">Costo</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {parsedData.sales.slice(0, 10).map((sale, i) => (
                          <TableRow key={i}>
                            <TableCell className="font-medium">{sale.cliente}</TableCell>
                            <TableCell>{sale.vendedor}</TableCell>
                            <TableCell>
                              <Badge variant="secondary" className="capitalize">{sale.tipo}</Badge>
                            </TableCell>
                            <TableCell className="text-right">{formatCurrency(sale.monto)}</TableCell>
                            <TableCell className="text-right">
                              {sale.costo !== undefined 
                                ? formatCurrency(sale.costo)
                                : <span className="text-muted-foreground text-xs">{(serviceCostPercentage * 100).toFixed(0)}% auto</span>
                              }
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                </div>
              )}

              {/* Expenses Preview */}
              {parsedData.expenses.length > 0 && (
                <div>
                  <h4 className="font-medium mb-2">Gastos (primeros 10)</h4>
                  <ScrollArea className="h-48 border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Categoría</TableHead>
                          <TableHead>Subcategoría</TableHead>
                          <TableHead>Vendedor</TableHead>
                          <TableHead className="text-right">Monto</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {parsedData.expenses.slice(0, 10).map((expense, i) => (
                          <TableRow key={i}>
                            <TableCell className="font-medium">{expense.categoria}</TableCell>
                            <TableCell>{expense.subcategoria || "-"}</TableCell>
                            <TableCell>{expense.vendedor || <span className="text-muted-foreground">General</span>}</TableCell>
                            <TableCell className="text-right">{formatCurrency(expense.monto)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </DesempenoLayout>
  );
};

export default ImportarDatos;
