import { useClients } from "@/hooks/useClients";
import { useContacts } from "@/hooks/useContacts";
import { useAllCollaborators } from "@/hooks/useCollaborators";

export interface IncompleteRecordsCounts {
  clients: number;
  suppliers: number;
  collaborators: number;
  isLoading: boolean;
}

export function useCatalogIncompleteRecords(): IncompleteRecordsCounts {
  const { clients, isLoading: clientsLoading } = useClients();
  const { data: contacts = [], isLoading: contactsLoading } = useContacts();
  const { data: collaborators = [], isLoading: collaboratorsLoading } = useAllCollaborators();

  // Incomplete clients: missing RFC or missing contact info (email AND phone)
  const incompleteClients = clients.filter(
    (c) => !c.rfc || (!c.email && !c.phone)
  ).length;

  // Incomplete suppliers: missing RFC or missing contact info (email AND phone)
  const suppliers = contacts.filter((c) => c.type === "supplier");
  const incompleteSuppliers = suppliers.filter(
    (s) => !s.rfc || (!s.email && !s.phone)
  ).length;

  // Incomplete collaborators: active collaborators missing email AND phone
  const incompleteCollaborators = collaborators.filter(
    (c) => c.is_active && (!c.email && !c.phone)
  ).length;

  return {
    clients: incompleteClients,
    suppliers: incompleteSuppliers,
    collaborators: incompleteCollaborators,
    isLoading: clientsLoading || contactsLoading || collaboratorsLoading,
  };
}
