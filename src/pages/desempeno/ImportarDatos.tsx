import { useRef, useState, useEffect } from "react";
import { DesempenoLayout } from "@/components/layout/DesempenoLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  Download,
  AlertTriangle,
  Loader2,
  X,
  Check,
  UserPlus,
  MapPin,
} from "lucide-react";
import { usePerformanceImport, type EntityMatch, type CollaboratorMatch } from "@/hooks/usePerformanceImport";
import { extractBranchName, extractSellerNameParts } from "@/utils/importMatching";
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

// ==========================================
// Match indicator component
// ==========================================

const MatchIcon = ({
  match,
  original,
}: {
  match: EntityMatch | CollaboratorMatch | null;
  original: string;
}) => {
  if (!match) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <X className="h-3.5 w-3.5 text-destructive inline ml-1 shrink-0" />
          </TooltipTrigger>
          <TooltipContent>
            <p className="text-xs">No encontrado: "{original}"</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }
  if (match.matchType === "exact") {
    return <CheckCircle2 className="h-3.5 w-3.5 text-primary inline ml-1 shrink-0" />;
  }
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <AlertTriangle className="h-3.5 w-3.5 text-warning inline ml-1 shrink-0" />
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-xs">"{original}" → "{match.name}"</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

// ==========================================
// Main page component
// ==========================================

const ImportarDatos = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    isLoading,
    parsedData,
    matchResults,
    serviceCostPercentage,
    setServiceCostPercentage,
    dbBranches,
    handleFileUpload,
    importData,
    clearData,
    generateTemplate,
    registerBranch,
    registerCollaborator,
  } = usePerformanceImport();

  // Inline registration form state
  const [branchForms, setBranchForms] = useState<Record<string, string>>({});
  const [collabForms, setCollabForms] = useState<
    Record<string, { name: string; branchId: string; isSeller: boolean }>
  >({});
  const [isRegistering, setIsRegistering] = useState(false);

  // Initialize form state when match results change
  useEffect(() => {
    if (matchResults) {
      const bForms: Record<string, string> = {};
      matchResults.unmatchedBranches.forEach((name) => {
        bForms[name] = extractBranchName(name);
      });
      setBranchForms(bForms);

      const cForms: Record<string, { name: string; branchId: string; isSeller: boolean }> = {};
      matchResults.unmatchedCollaborators.forEach((name) => {
        cForms[name] = {
          name: extractSellerNameParts(name).join(" ") || name,
          branchId: dbBranches[0]?.id || "",
          isSeller: false,
        };
      });
      setCollabForms(cForms);
    }
  }, [matchResults, dbBranches]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileUpload(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && (file.name.endsWith(".xlsx") || file.name.endsWith(".xls"))) {
      handleFileUpload(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => e.preventDefault();

  const handleRegisterBranch = async (originalName: string) => {
    setIsRegistering(true);
    await registerBranch(branchForms[originalName] || extractBranchName(originalName));
    setIsRegistering(false);
  };

  const handleRegisterCollaborator = async (originalName: string) => {
    const form = collabForms[originalName];
    if (!form?.branchId) {
      return;
    }
    setIsRegistering(true);
    await registerCollaborator(form.name, form.branchId, form.isSeller);
    setIsRegistering(false);
  };

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: "MXN",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);

  const infoBranchMissing = matchResults && !matchResults.infoBranch;
  const canImport =
    matchResults &&
    matchResults.infoBranch &&
    !isLoading &&
    (matchResults.sales.length > 0 || matchResults.expenses.length > 0);

  const skippedExpenseCount = matchResults
    ? matchResults.expenses.filter((e) => !e.branchMatch).length
    : 0;
  const unmatchedSellerCount = matchResults
    ? matchResults.sales.filter((s) => !s.sellerMatch).length
    : 0;

  return (
    <DesempenoLayout title="Importar Datos" subtitle="Carga información financiera desde Excel">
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
                  <span className="text-sm text-muted-foreground">Se aplica cuando el costo viene vacío</span>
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
              <CardDescription>Sube un archivo Excel con los datos financieros del periodo</CardDescription>
            </CardHeader>
            <CardContent>
              <input ref={fileInputRef} type="file" accept=".xlsx,.xls" onChange={handleFileChange} className="hidden" />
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
                <p className="text-xs text-muted-foreground">Formatos soportados: .xlsx, .xls</p>
                <Button variant="outline" className="mt-4" disabled={isLoading}>
                  {isLoading ? "Procesando..." : "Seleccionar Archivo"}
                </Button>
              </div>
              <Separator className="my-4" />
              <Button variant="secondary" className="w-full" onClick={generateTemplate}>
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
              <CardDescription>Tu archivo Excel debe incluir estas 4 pestañas</CardDescription>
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
                  <p className="text-xs text-muted-foreground/70 mt-1">
                    *Costo opcional: si viene vacío para Servicio/Proyecto, se aplica el % fijo
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                <div className="w-2 h-2 rounded-full bg-destructive mt-2 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-foreground">Gastos</p>
                  <p className="text-xs text-muted-foreground">Categoría, Subcategoría*, Sucursal*, Colaborador*, Monto</p>
                  <p className="text-xs text-muted-foreground/70 mt-1">
                    *Sucursal vacía = sucursal de pestaña Info. Colaborador vacío o no-vendedor = gasto general
                  </p>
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
        {matchResults && parsedData && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Vista Previa de Datos</CardTitle>
                {parsedData.info && (
                  <CardDescription className="flex items-center gap-1">
                    {matchResults.infoBranch?.name || parsedData.info.branchName}
                    {matchResults.infoBranch ? (
                      <MatchIcon match={matchResults.infoBranch} original={parsedData.info.branchName} />
                    ) : (
                      <Badge variant="destructive" className="ml-2 text-xs">Sucursal no encontrada</Badge>
                    )}
                    {" "}- {parsedData.info.month}/{parsedData.info.year}
                  </CardDescription>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={clearData}>
                  <X className="h-4 w-4 mr-2" />
                  Cancelar
                </Button>
                <Button onClick={importData} disabled={!canImport}>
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
              {/* Parse Errors */}
              {parsedData.errors.length > 0 && (
                <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle className="h-4 w-4 text-destructive" />
                    <span className="font-medium text-destructive">
                      Errores de formato ({parsedData.errors.length})
                    </span>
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

              {/* Unmatched Branches */}
              {matchResults.unmatchedBranches.length > 0 && (
                <div className="bg-destructive/5 border border-destructive/20 rounded-lg p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-destructive" />
                    <span className="font-medium text-destructive">
                      Sucursales no encontradas ({matchResults.unmatchedBranches.length})
                    </span>
                  </div>
                  {matchResults.unmatchedBranches.map((name) => (
                    <div key={name} className="flex items-center gap-3 bg-background rounded-lg p-3 border">
                      <span className="text-sm font-mono text-muted-foreground shrink-0">"{name}"</span>
                      <span className="text-muted-foreground">→</span>
                      <Input
                        value={branchForms[name] || ""}
                        onChange={(e) =>
                          setBranchForms((prev) => ({ ...prev, [name]: e.target.value }))
                        }
                        placeholder="Nombre de sucursal"
                        className="w-48"
                      />
                      <Button
                        size="sm"
                        onClick={() => handleRegisterBranch(name)}
                        disabled={isRegistering || !branchForms[name]?.trim()}
                      >
                        {isRegistering ? <Loader2 className="h-3 w-3 animate-spin" /> : <MapPin className="h-3 w-3 mr-1" />}
                        Registrar
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {/* Unmatched Collaborators */}
              {matchResults.unmatchedCollaborators.length > 0 && (
                <div className="bg-warning/5 border border-warning/20 rounded-lg p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-warning" />
                    <span className="font-medium">
                      Colaboradores no encontrados ({matchResults.unmatchedCollaborators.length})
                    </span>
                    <span className="text-xs text-muted-foreground">
                      — Se importarán sin asignar si no se registran
                    </span>
                  </div>
                  {matchResults.unmatchedCollaborators.map((name) => {
                    const form = collabForms[name];
                    return (
                      <div key={name} className="flex flex-wrap items-center gap-3 bg-background rounded-lg p-3 border">
                        <span className="text-sm font-mono text-muted-foreground shrink-0">"{name}"</span>
                        <span className="text-muted-foreground">→</span>
                        <Input
                          value={form?.name || ""}
                          onChange={(e) =>
                            setCollabForms((prev) => ({
                              ...prev,
                              [name]: { ...prev[name], name: e.target.value },
                            }))
                          }
                          placeholder="Nombre"
                          className="w-52"
                        />
                        <Select
                          value={form?.branchId || ""}
                          onValueChange={(v) =>
                            setCollabForms((prev) => ({
                              ...prev,
                              [name]: { ...prev[name], branchId: v },
                            }))
                          }
                        >
                          <SelectTrigger className="w-40">
                            <SelectValue placeholder="Sucursal" />
                          </SelectTrigger>
                          <SelectContent>
                            {dbBranches.map((b) => (
                              <SelectItem key={b.id} value={b.id}>
                                {b.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <div className="flex items-center gap-1.5">
                          <Switch
                            checked={form?.isSeller || false}
                            onCheckedChange={(v) =>
                              setCollabForms((prev) => ({
                                ...prev,
                                [name]: { ...prev[name], isSeller: v },
                              }))
                            }
                          />
                          <Label className="text-xs">Vendedor</Label>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => handleRegisterCollaborator(name)}
                          disabled={isRegistering || !form?.name?.trim() || !form?.branchId}
                        >
                          {isRegistering ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserPlus className="h-3 w-3 mr-1" />}
                          Registrar
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Import Warnings */}
              {(skippedExpenseCount > 0 || unmatchedSellerCount > 0) && !infoBranchMissing && (
                <div className="bg-muted/50 border rounded-lg p-3 text-sm text-muted-foreground space-y-1">
                  {skippedExpenseCount > 0 && (
                    <p>⚠ {skippedExpenseCount} gasto(s) se omitirán por sucursal no resuelta</p>
                  )}
                  {unmatchedSellerCount > 0 && (
                    <p>⚠ {unmatchedSellerCount} venta(s) se importarán sin vendedor asignado</p>
                  )}
                </div>
              )}

              {/* Summary Badges */}
              <div className="flex gap-4 flex-wrap">
                <Badge variant="outline" className="text-base py-2 px-4">
                  <FileSpreadsheet className="h-4 w-4 mr-2" />
                  {matchResults.sales.length} ventas
                </Badge>
                <Badge variant="outline" className="text-base py-2 px-4">
                  {matchResults.expenses.length} gastos
                </Badge>
                <Badge variant="outline" className="text-base py-2 px-4">
                  {matchResults.budgets.length} presupuestos
                </Badge>
              </div>

              {/* Sales Preview */}
              {matchResults.sales.length > 0 && (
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
                        {matchResults.sales.slice(0, 10).map((sale, i) => (
                          <TableRow key={i}>
                            <TableCell className="font-medium">{sale.cliente}</TableCell>
                            <TableCell>
                              <span className="inline-flex items-center">
                                {sale.sellerMatch?.name || sale.vendedor}
                                <MatchIcon match={sale.sellerMatch} original={sale.vendedor} />
                              </span>
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary" className="capitalize">
                                {sale.tipo}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">{formatCurrency(sale.monto)}</TableCell>
                            <TableCell className="text-right">
                              {sale.costo !== undefined ? (
                                formatCurrency(sale.costo)
                              ) : (
                                <span className="text-muted-foreground text-xs">
                                  {(serviceCostPercentage * 100).toFixed(0)}% auto
                                </span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                </div>
              )}

              {/* Expenses Preview */}
              {matchResults.expenses.length > 0 && (
                <div>
                  <h4 className="font-medium mb-2">Gastos (primeros 10)</h4>
                  <ScrollArea className="h-48 border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Categoría</TableHead>
                          <TableHead>Subcategoría</TableHead>
                          <TableHead>Sucursal</TableHead>
                          <TableHead>Colaborador</TableHead>
                          <TableHead className="text-right">Monto</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {matchResults.expenses.slice(0, 10).map((exp, i) => (
                          <TableRow key={i}>
                            <TableCell className="font-medium">{exp.categoria}</TableCell>
                            <TableCell>{exp.subcategoria || "-"}</TableCell>
                            <TableCell>
                              {exp.usesDefaultBranch ? (
                                <span className="text-muted-foreground text-xs">
                                  {exp.branchMatch?.name || "—"} (Info)
                                </span>
                              ) : exp.sucursal ? (
                                <span className="inline-flex items-center">
                                  {exp.branchMatch?.name || exp.sucursal}
                                  <MatchIcon match={exp.branchMatch} original={exp.sucursal} />
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {exp.colaborador ? (
                                <span className="inline-flex items-center">
                                  {exp.collaboratorMatch?.name || exp.colaborador}
                                  <MatchIcon match={exp.collaboratorMatch} original={exp.colaborador} />
                                  {exp.collaboratorMatch && !exp.collaboratorMatch.isSeller && (
                                    <Badge variant="outline" className="ml-1 text-[10px] py-0 px-1">
                                      General
                                    </Badge>
                                  )}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">General</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right">{formatCurrency(exp.monto)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                </div>
              )}

              {/* Budgets Preview */}
              {matchResults.budgets.length > 0 && (
                <div>
                  <h4 className="font-medium mb-2">Presupuestos</h4>
                  <ScrollArea className="h-36 border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Vendedor</TableHead>
                          <TableHead className="text-right">Meta</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {matchResults.budgets.map((b, i) => (
                          <TableRow key={i}>
                            <TableCell>
                              <span className="inline-flex items-center">
                                {b.sellerMatch?.name || b.vendedor}
                                <MatchIcon match={b.sellerMatch} original={b.vendedor} />
                              </span>
                            </TableCell>
                            <TableCell className="text-right">{formatCurrency(b.meta)}</TableCell>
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
