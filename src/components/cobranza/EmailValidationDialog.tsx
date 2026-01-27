import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Mail } from "lucide-react";

interface MissingEmailContact {
  id: string;
  name: string;
  type: 'seller' | 'client';
}

interface EmailValidationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  missingEmailContacts: MissingEmailContact[];
  onConfirm: (emails: Record<string, string>) => void;
  onCancel: () => void;
}

export function EmailValidationDialog({
  open,
  onOpenChange,
  missingEmailContacts,
  onConfirm,
  onCancel,
}: EmailValidationDialogProps) {
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleEmailChange = (id: string, email: string) => {
    setEmails(prev => ({ ...prev, [id]: email }));
    if (errors[id]) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[id];
        return newErrors;
      });
    }
  };

  const handleConfirm = () => {
    const newErrors: Record<string, string> = {};
    
    missingEmailContacts.forEach(contact => {
      const email = emails[contact.id]?.trim();
      if (!email) {
        newErrors[contact.id] = "El correo es requerido";
      } else if (!validateEmail(email)) {
        newErrors[contact.id] = "Ingresa un correo válido";
      }
    });

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    onConfirm(emails);
  };

  const handleClose = () => {
    setEmails({});
    setErrors({});
    onCancel();
    onOpenChange(false);
  };

  const getTypeLabel = (type: 'seller' | 'client') => {
    return type === 'seller' ? 'vendedor' : 'cliente';
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning" />
            Correos Electrónicos Faltantes
          </DialogTitle>
          <DialogDescription>
            Los siguientes destinatarios no tienen un correo registrado. 
            Ingresa el correo para continuar con el envío. 
            Este correo se guardará para futuras ocasiones.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {missingEmailContacts.map(contact => (
            <div key={contact.id} className="space-y-2">
              <Label htmlFor={`email-${contact.id}`} className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{contact.name}</span>
                <span className="text-xs text-muted-foreground">({getTypeLabel(contact.type)})</span>
              </Label>
              <Input
                id={`email-${contact.id}`}
                type="email"
                placeholder="correo@ejemplo.com"
                value={emails[contact.id] || ''}
                onChange={(e) => handleEmailChange(contact.id, e.target.value)}
                className={errors[contact.id] ? 'border-destructive' : ''}
              />
              {errors[contact.id] && (
                <p className="text-xs text-destructive">{errors[contact.id]}</p>
              )}
            </div>
          ))}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={handleClose}>
            Cancelar
          </Button>
          <Button onClick={handleConfirm}>
            Guardar y Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
