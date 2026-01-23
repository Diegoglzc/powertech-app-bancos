import { ClientFormDialog } from "@/components/clients/ClientFormDialog";

interface InlineClientFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialName?: string;
  onClientCreated: (clientId: string) => void;
}

export function InlineClientForm({
  open,
  onOpenChange,
  initialName = "",
  onClientCreated,
}: InlineClientFormProps) {
  return (
    <ClientFormDialog
      open={open}
      onOpenChange={onOpenChange}
      initialName={initialName}
      onClientCreated={onClientCreated}
    />
  );
}
