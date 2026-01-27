import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Eye, Trash2, Mail, FileText, CheckCircle2 } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export interface ReportHistoryItem {
  id: string;
  name: string;
  type: 'seller' | 'client' | 'manager';
  generatedAt: Date;
  filters: {
    branch?: string;
    seller?: string;
    client?: string;
    period?: string;
  };
  sentAt?: Date | null;
  sentToEmail?: string | null;
  sellerId?: string | null;
  clientId?: string | null;
}

interface ReportHistorySectionProps {
  reports: ReportHistoryItem[];
  onView: (report: ReportHistoryItem) => void;
  onDelete: (reportId: string) => void;
  onSendEmail: (reportIds: string[]) => void;
}

export function ReportHistorySection({ 
  reports, 
  onView, 
  onDelete, 
  onSendEmail 
}: ReportHistorySectionProps) {
  const [selectedReports, setSelectedReports] = useState<string[]>([]);

  if (reports.length === 0) {
    return null;
  }

  const handleSelectReport = (reportId: string, checked: boolean) => {
    if (checked) {
      setSelectedReports(prev => [...prev, reportId]);
    } else {
      setSelectedReports(prev => prev.filter(id => id !== reportId));
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedReports(reports.map(r => r.id));
    } else {
      setSelectedReports([]);
    }
  };

  const handleSendEmail = () => {
    onSendEmail(selectedReports);
    setSelectedReports([]);
  };

  const allSelected = reports.length > 0 && selectedReports.length === reports.length;

  const getTypeLabel = (type: ReportHistoryItem['type']) => {
    switch (type) {
      case 'seller': return 'Vendedor';
      case 'client': return 'Cliente';
      case 'manager': return 'Responsable';
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-lg">Historial de Reportes</CardTitle>
          <CardDescription>
            Reportes generados recientemente (se eliminan automáticamente después de 6 días)
          </CardDescription>
        </div>
        {selectedReports.length > 0 && (
          <Button 
            className="gap-2"
            onClick={handleSendEmail}
          >
            <Mail className="h-4 w-4" />
            Enviar por Email ({selectedReports.length})
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">
                <Checkbox 
                  checked={allSelected}
                  onCheckedChange={handleSelectAll}
                />
              </TableHead>
              <TableHead>Reporte</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Filtros</TableHead>
              <TableHead>Fecha</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reports.map((report) => (
              <TableRow key={report.id}>
                <TableCell>
                  <Checkbox 
                    checked={selectedReports.includes(report.id)}
                    onCheckedChange={(checked) => handleSelectReport(report.id, !!checked)}
                  />
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{report.name}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <span className="text-sm text-muted-foreground">
                    {getTypeLabel(report.type)}
                  </span>
                </TableCell>
                <TableCell>
                  <div className="text-sm text-muted-foreground">
                    {report.filters.branch && <span className="block">Sucursal: {report.filters.branch}</span>}
                    {report.filters.seller && <span className="block">Vendedor: {report.filters.seller}</span>}
                    {report.filters.client && <span className="block">Cliente: {report.filters.client}</span>}
                    {report.filters.period && <span className="block">Período: {report.filters.period}</span>}
                  </div>
                </TableCell>
                <TableCell>
                  <span className="text-sm text-muted-foreground">
                    {format(report.generatedAt, "dd MMM yyyy, HH:mm", { locale: es })}
                  </span>
                </TableCell>
                <TableCell>
                  {report.sentAt ? (
                    <Badge variant="secondary" className="gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      Enviado
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-muted-foreground">
                      Pendiente
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button 
                      variant="ghost" 
                      size="icon"
                      onClick={() => onView(report)}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="icon"
                      onClick={() => onDelete(report.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
