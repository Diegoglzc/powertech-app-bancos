import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { useCreateContact } from '@/hooks/useContacts';

interface SupplierQuickDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (supplierId: string) => void;
  /** El proveedor se registra marcado para pago de impuestos (solo administrador). */
  taxEntity?: boolean;
}

const EMPTY = { name: '', rfc: '', email: '', phone: '' };

/** Alta rápida de un proveedor sin salir de la pantalla actual. */
export function SupplierQuickDialog({ open, onOpenChange, onCreated, taxEntity = false }: SupplierQuickDialogProps) {
  const createContact = useCreateContact();
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (open) setForm(EMPTY);
  }, [open]);

  const submit = () => {
    if (!form.name.trim()) return;
    createContact.mutate(
      { name: form.name, type: 'supplier', rfc: form.rfc || null, email: form.email || null, phone: form.phone || null, is_tax_entity: taxEntity },
      {
        onSuccess: (created) => {
          onOpenChange(false);
          if (created?.id) onCreated?.(created.id);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar nuevo proveedor</DialogTitle>
          <DialogDescription>
            {taxEntity
              ? 'Quedará marcado para recibir pagos de impuestos.'
              : 'Quedará disponible en Catálogos y en esta hoja.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="quick-supplier-name">Nombre / Razón social *</Label>
            <Input id="quick-supplier-name" value={form.name} autoFocus
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="quick-supplier-rfc">RFC</Label>
            <Input id="quick-supplier-rfc" value={form.rfc} maxLength={13}
              onChange={(e) => setForm({ ...form, rfc: e.target.value.toUpperCase() })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="quick-supplier-email">Email</Label>
              <Input id="quick-supplier-email" type="email" value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-supplier-phone">Teléfono</Label>
              <Input id="quick-supplier-phone" value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="button" onClick={submit} disabled={!form.name.trim() || createContact.isPending}>
            {createContact.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Registrar proveedor
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
