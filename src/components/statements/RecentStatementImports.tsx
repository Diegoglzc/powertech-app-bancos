import { FileText } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { openStatementFile, useRecentStatementImports } from '@/hooks/useBankStatements';

const formatDate = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '—');

export function RecentStatementImports() {
  const { user, isAdmin } = useAuth();
  const { data: imports = [], isLoading, isError } = useRecentStatementImports();

  const handleOpen = async (path: string) => {
    try {
      window.open(await openStatementFile(path), '_blank', 'noopener');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo abrir el archivo.');
    }
  };

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <h2 className="mb-3 text-base font-semibold">Cargas recientes</h2>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : isError ? (
        <p className="text-sm text-destructive">No se pudo consultar el historial de cargas.</p>
      ) : imports.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no se ha cargado ningún extracto.</p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Usuario</TableHead>
                <TableHead>Cuenta</TableHead>
                <TableHead>Periodo</TableHead>
                <TableHead className="text-right">Movimientos</TableHead>
                <TableHead>Archivo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {imports.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="whitespace-nowrap">
                    {new Date(item.created_at).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })}
                  </TableCell>
                  <TableCell>{item.created_by_name || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {item.account ? `${item.account.account_alias} (${item.account.currency})` : '—'}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(item.period_start)} – {formatDate(item.period_end)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{item.saved_count}</TableCell>
                  <TableCell>
                    {item.file_path && (isAdmin || item.created_by === user?.id) ? (
                      <Button variant="ghost" size="sm" onClick={() => handleOpen(item.file_path!)}>
                        <FileText className="mr-1 h-4 w-4" />
                        Ver archivo
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">Solo quien lo cargó</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
