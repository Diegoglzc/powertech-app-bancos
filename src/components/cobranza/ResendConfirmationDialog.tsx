import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Mail, RotateCcw } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

interface ResendReport {
  id: string;
  name: string;
  sent_at: string;
  sent_to_email: string;
}

interface ResendConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reports: ResendReport[];
  onConfirm: () => void;
  onCancel: () => void;
}

export function ResendConfirmationDialog({
  open,
  onOpenChange,
  reports,
  onConfirm,
  onCancel,
}: ResendConfirmationDialogProps) {
  const handleCancel = () => {
    onCancel();
    onOpenChange(false);
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-warning" />
            Reportes Ya Enviados
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              <p>
                Los siguientes reportes ya fueron enviados anteriormente. 
                ¿Deseas volver a enviarlos?
              </p>
              <div className="rounded-md border bg-muted/50 p-3 space-y-2">
                {reports.map(report => (
                  <div key={report.id} className="flex items-start gap-2 text-sm">
                    <Mail className="h-4 w-4 mt-0.5 text-muted-foreground" />
                    <div>
                      <span className="font-medium text-foreground">{report.name}</span>
                      <p className="text-xs text-muted-foreground">
                        Enviado el {format(new Date(report.sent_at), "dd MMM yyyy, HH:mm", { locale: es })}
                        {report.sent_to_email && ` a ${report.sent_to_email}`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={handleCancel}>Cancelar Envío</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Volver a Enviar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
