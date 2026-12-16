import { useState, useEffect, useCallback, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format } from "date-fns";
import { CalendarIcon, Upload, X, Loader2, FileText, UserPlus } from "lucide-react";
import { useCreateInvoice, useInvoices } from "@/hooks/useInvoices";
import { useClients } from "@/hooks/useClients";
import { useBranchesWithSellers } from "@/hooks/useBranchesWithSellers";
import { useVendedores } from "@/hooks/useVendedores";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { InlineClientForm } from "./InlineClientForm";

// Normalize name for matching
const normalizeName = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();

// Extract UUID from XML content
const extractUuidFromXml = (xmlContent: string): string => {
  const uuidRegex = /<[^:]*:?TimbreFiscalDigital[^>]*UUID="([^"]*)"/i;
  const match = xmlContent.match(uuidRegex);
  return match ? match[1].trim().toUpperCase() : "";
};

const invoiceFormSchema = z.object({
  invoice_number: z.string().min(1, "Número de factura requerido").max(50),
  uuid_sat: z.string().optional(),
  purchase_order: z.string().optional(),
  currency: z.enum(["MXN", "USD", "EUR"]).default("MXN"),
  client_id: z.string().min(1, "Cliente requerido"),
  branch_id: z.string().min(1, "Sucursal requerida"),
  collaborator_id: z.string().min(1, "Vendedor requerido"),
  amount: z
    .string()
    .min(1, "Monto requerido")
    .refine(
      (val) => {
        const cleaned = val.replace(/,/g, "");
        const num = Number(cleaned);
        return !Number.isNaN(num) && num > 0;
      },
      { message: "Monto debe ser mayor a 0" }
    ),
  issue_date: z.date({ required_error: "Fecha de emisión requerida" }),
  due_date: z.date({ required_error: "Fecha de vencimiento requerida" }),
  notes: z.string().optional(),
});

type InvoiceFormValues = z.infer<typeof invoiceFormSchema>;

interface InvoiceFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InvoiceForm({ open, onOpenChange }: InvoiceFormProps) {
  const createInvoice = useCreateInvoice();
  const { data: existingInvoices = [] } = useInvoices();
  const { clients, isLoading: clientsLoading } = useClients();
  const { data: branches = [] } = useBranchesWithSellers();
  const { vendedores } = useVendedores();

  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadedPdf, setUploadedPdf] = useState<File | null>(null);
  const [uploadedXml, setUploadedXml] = useState<File | null>(null);
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);
  const [isDraggingXml, setIsDraggingXml] = useState(false);
  const [detectedClientName, setDetectedClientName] = useState("");
  const [isClientFormOpen, setIsClientFormOpen] = useState(false);
  const currentRequestIdRef = useRef(0);

  const form = useForm<InvoiceFormValues>({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues: {
      invoice_number: "",
      uuid_sat: "",
      purchase_order: "",
      currency: "MXN",
      client_id: "",
      branch_id: "",
      collaborator_id: "",
      amount: "",
      notes: "",
    },
  });

  // Reset form when dialog closes
  useEffect(() => {
    if (!open) {
      form.reset();
      setSelectedBranchId("");
      setUploadedPdf(null);
      setUploadedXml(null);
      setDetectedClientName("");
      setIsProcessing(false);
    }
  }, [open, form]);

  // Auto-select client when clients load
  useEffect(() => {
    if (!form.getValues("client_id") && detectedClientName && clients.length > 0) {
      const target = normalizeName(detectedClientName);
      const matched = clients.find((c) => {
        const n = normalizeName(c.name);
        return n === target || n.startsWith(target) || target.startsWith(n);
      });
      if (matched) {
        form.setValue("client_id", matched.id);
      }
    }
  }, [clients, detectedClientName, form]);

  const filteredVendedores = selectedBranchId
    ? vendedores.filter((v) => v.branch_id === selectedBranchId)
    : vendedores;

  const formatAmount = (value: string) => {
    const cleaned = value.replace(/,/g, "");
    if (!cleaned || isNaN(Number(cleaned))) return value;
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      useGrouping: true,
    }).format(Number(cleaned));
  };

  const handleFileUpload = useCallback(
    async (pdfFile: File, xmlFile: File) => {
      const reqId = Date.now();
      currentRequestIdRef.current = reqId;

      setIsProcessing(true);
      form.reset();
      setDetectedClientName("");

      try {
        // Step 1: Read XML and extract UUID
        const xmlReader = new FileReader();
        const xmlContent = await new Promise<string>((resolve, reject) => {
          xmlReader.onload = (e) => {
            const content = e.target?.result;
            if (typeof content === "string") {
              resolve(content);
            } else {
              reject(new Error("Error al leer el XML"));
            }
          };
          xmlReader.onerror = () => reject(new Error("Error al leer el XML"));
          xmlReader.readAsText(xmlFile);
        });

        const xmlUuid = extractUuidFromXml(xmlContent);
        if (!xmlUuid) {
          toast.error("No se pudo extraer el UUID del archivo XML. Verifica que sea un CFDI válido.");
          setUploadedPdf(null);
          setUploadedXml(null);
          setIsProcessing(false);
          return;
        }

        // Check for duplicate UUID in database
        const existingInvoice = existingInvoices.find(
          (inv) => inv.uuid_sat?.toUpperCase() === xmlUuid
        );
        if (existingInvoice) {
          toast.error(
            `Esta factura ya fue registrada con el número: ${existingInvoice.invoice_number}`
          );
          form.reset();
          setUploadedPdf(null);
          setUploadedXml(null);
          setIsProcessing(false);
          return;
        }

        // Step 2: Read PDF as base64
        const pdfReader = new FileReader();
        const pdfBase64 = await new Promise<string>((resolve, reject) => {
          pdfReader.onload = (e) => {
            try {
              const base64 = e.target?.result?.toString().split(",")[1];
              if (!base64) {
                reject(new Error("Error al leer el PDF"));
              } else {
                resolve(base64);
              }
            } catch (err) {
              reject(err);
            }
          };
          pdfReader.onerror = () => reject(new Error("Error al leer el PDF"));
          pdfReader.readAsDataURL(pdfFile);
        });

        // Step 3: Call backend function to extract data
        // Important: treat non-2xx (e.g. uuid_mismatch=400) as a normal validation response.
        // The function only answers a signed-in, approved account: never fall back to the publishable key.
        const functionUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/extract-invoice-data`;
        const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
        const sessionRes = await supabase.auth.getSession();
        const accessToken = sessionRes.data.session?.access_token;

        if (!accessToken) {
          if (currentRequestIdRef.current !== reqId) return;
          toast.error("Tu sesión expiró, vuelve a iniciar sesión");
          setUploadedPdf(null);
          setUploadedXml(null);
          form.reset();
          setIsProcessing(false);
          return;
        }

        const response = await fetch(functionUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: publishableKey,
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            pdfBase64,
            xmlContent,
            pdfFileName: pdfFile.name,
            xmlFileName: xmlFile.name,
          }),
        });

        if (currentRequestIdRef.current !== reqId) return;

        // Parse JSON safely (some error responses can be empty/non-JSON)
        let data: any = null;
        try {
          const raw = await response.text();
          data = raw ? JSON.parse(raw) : null;
        } catch {
          data = null;
        }

        // UUID mismatch is expected when files are different: show message + clear files
        if (data?.error === "uuid_mismatch") {
          toast.error("Los archivos PDF y XML no corresponden a la misma factura. Los folios fiscales (UUID) no coinciden.", {
            duration: 6000,
          });
          setUploadedPdf(null);
          setUploadedXml(null);
          form.reset();
          setIsProcessing(false);
          return;
        }

        // Check for other errors
        if (!response.ok || data?.error) {
          console.error("Error from edge function:", { status: response.status, data });
          const errMessage = data?.message || data?.error || "";
          if (response.status === 429 || errMessage?.includes("Límite")) {
            toast.error("Límite de solicitudes alcanzado. Intenta de nuevo en unos minutos.");
          } else if (response.status === 402 || errMessage?.includes("créditos")) {
            toast.error("Se requieren créditos. Contacta al administrador.");
          } else if (response.status === 401) {
            toast.error("Tu sesión expiró, vuelve a iniciar sesión");
          } else {
            toast.error(data?.message || `Error al procesar los archivos (HTTP ${response.status})`);
          }
          setUploadedPdf(null);
          setUploadedXml(null);
          form.reset();
          setIsProcessing(false);
          return;
        }

        // Step 4: Fill form with extracted data
        if (data && !data.error) {
          if (data.invoice_number) form.setValue("invoice_number", data.invoice_number);
          if (data.uuid) form.setValue("uuid_sat", data.uuid);
          if (data.purchase_order) form.setValue("purchase_order", data.purchase_order);
          if (data.currency) form.setValue("currency", data.currency as any);
          if (data.amount) {
            form.setValue("amount", formatAmount(String(data.amount)));
          }
          if (data.issue_date) {
            const [y, m, d] = data.issue_date.split("-").map(Number);
            form.setValue("issue_date", new Date(y, (m ?? 1) - 1, d ?? 1));
          }
          if (data.due_date) {
            const [y, m, d] = data.due_date.split("-").map(Number);
            form.setValue("due_date", new Date(y, (m ?? 1) - 1, d ?? 1));
          }

          // Try to match client
          if (data.client_name) {
            setDetectedClientName(data.client_name);

            if (clients.length > 0) {
              const target = normalizeName(data.client_name);
              const matchedClient = clients.find((c) => {
                const n = normalizeName(c.name);
                return n === target || n.startsWith(target) || target.startsWith(n);
              });

              if (matchedClient) {
                form.setValue("client_id", matchedClient.id);
                toast.success(`Datos extraídos. Cliente: ${matchedClient.name}`);
              } else {
                toast.warning(`Cliente "${data.client_name}" no encontrado. Selecciónalo manualmente.`);
              }
            }
          } else {
            toast.success("Datos extraídos correctamente");
          }
        }

        setIsProcessing(false);
      } catch (error) {
        console.error("Error processing files:", error);
        if (currentRequestIdRef.current !== reqId) return;
        toast.error(error instanceof Error ? error.message : "No se pudieron procesar los archivos");
        setUploadedPdf(null);
        setUploadedXml(null);
        setIsProcessing(false);
      }
    },
    [form, clients, existingInvoices]
  );

  // Drag & Drop handlers for PDF
  const handleDropPdf = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDraggingPdf(false);
      const file = e.dataTransfer.files[0];
      if (file && file.type === "application/pdf") {
        setUploadedPdf(file);
        if (uploadedXml) {
          handleFileUpload(file, uploadedXml);
        }
      } else {
        toast.error("Por favor sube un archivo PDF");
      }
    },
    [uploadedXml, handleFileUpload]
  );

  const handleDropXml = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDraggingXml(false);
      const file = e.dataTransfer.files[0];
      if (file && file.name.toLowerCase().endsWith(".xml")) {
        setUploadedXml(file);
        if (uploadedPdf) {
          handleFileUpload(uploadedPdf, file);
        }
      } else {
        toast.error("Por favor sube un archivo XML");
      }
    },
    [uploadedPdf, handleFileUpload]
  );

  const handleDragOverPdf = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingPdf(true);
  }, []);

  const handleDragOverXml = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingXml(true);
  }, []);

  const handleDragLeavePdf = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingPdf(false);
  }, []);

  const handleDragLeaveXml = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingXml(false);
  }, []);

  const handleFileInputPdf = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file && file.type === "application/pdf") {
        setUploadedPdf(file);
        if (uploadedXml) {
          handleFileUpload(file, uploadedXml);
        }
      } else {
        toast.error("Por favor sube un archivo PDF");
      }
    },
    [uploadedXml, handleFileUpload]
  );

  const handleFileInputXml = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file && file.name.toLowerCase().endsWith(".xml")) {
        setUploadedXml(file);
        if (uploadedPdf) {
          handleFileUpload(uploadedPdf, file);
        }
      } else {
        toast.error("Por favor sube un archivo XML");
      }
    },
    [uploadedPdf, handleFileUpload]
  );

  const removeFiles = useCallback(() => {
    setUploadedPdf(null);
    setUploadedXml(null);
    form.reset();
  }, [form]);

  const onSubmit = async (data: InvoiceFormValues) => {
    // Check for duplicate UUID
    if (data.uuid_sat) {
      const existingInvoice = existingInvoices.find(
        (inv) => inv.uuid_sat?.toUpperCase() === data.uuid_sat?.toUpperCase()
      );
      if (existingInvoice) {
        toast.error(`Esta factura ya fue registrada con el número: ${existingInvoice.invoice_number}`);
        form.reset();
        setUploadedPdf(null);
        setUploadedXml(null);
        setDetectedClientName("");
        return;
      }
    }

    const cleanAmount = data.amount.replace(/,/g, "");

    await createInvoice.mutateAsync(
      {
        invoice_number: data.invoice_number,
        uuid_sat: data.uuid_sat || null,
        purchase_order: data.purchase_order || null,
        currency: data.currency,
        client_id: data.client_id,
        branch_id: data.branch_id,
        collaborator_id: data.collaborator_id,
        amount: Number(cleanAmount),
        issue_date: format(data.issue_date, "yyyy-MM-dd"),
        due_date: format(data.due_date, "yyyy-MM-dd"),
        notes: data.notes || null,
      },
      {
        onSuccess: async (newInvoice) => {
          // Upload PDF and XML to storage if provided
          if (newInvoice && (uploadedPdf || uploadedXml)) {
            try {
              if (uploadedPdf) {
                const pdfPath = `${newInvoice.id}/pdf-${Date.now()}.pdf`;
                const { error: pdfError } = await supabase.storage
                  .from("invoice-documents")
                  .upload(pdfPath, uploadedPdf);

                if (!pdfError) {
                  const { data: urlData } = supabase.storage
                    .from("invoice-documents")
                    .getPublicUrl(pdfPath);

                  await (supabase as any)
                    .from("invoice_documents")
                    .insert([
                      {
                        invoice_id: newInvoice.id,
                        document_type: "pdf",
                        file_name: uploadedPdf.name,
                        file_url: urlData.publicUrl,
                        file_path: pdfPath,
                      },
                    ]);
                }
              }

              if (uploadedXml) {
                const xmlPath = `${newInvoice.id}/xml-${Date.now()}.xml`;
                const { error: xmlError } = await supabase.storage
                  .from("invoice-documents")
                  .upload(xmlPath, uploadedXml);

                if (!xmlError) {
                  const { data: urlData } = supabase.storage
                    .from("invoice-documents")
                    .getPublicUrl(xmlPath);

                  await (supabase as any)
                    .from("invoice_documents")
                    .insert([
                      {
                        invoice_id: newInvoice.id,
                        document_type: "xml",
                        file_name: uploadedXml.name,
                        file_url: urlData.publicUrl,
                        file_path: xmlPath,
                      },
                    ]);
                }
              }
            } catch (error) {
              console.error("Error uploading files:", error);
            }
          }

          form.reset();
          setSelectedBranchId("");
          setUploadedPdf(null);
          setUploadedXml(null);
          setDetectedClientName("");
          onOpenChange(false);
        },
      }
    );
  };

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nueva Factura</DialogTitle>
          <DialogDescription>
            Sube el PDF y el XML de la factura para extraer los datos automáticamente. De lo contrario ingresa los datos de forma manual.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {/* Client not found alert */}
            {detectedClientName && !form.watch("client_id") && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Cliente no encontrado</AlertTitle>
                <AlertDescription className="flex items-center justify-between">
                  <span>
                    El cliente "{detectedClientName}" no está registrado.
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsClientFormOpen(true)}
                    className="ml-4 shrink-0"
                  >
                    <UserPlus className="h-4 w-4 mr-2" />
                    Registrar Cliente
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            {/* Dual Upload Area */}
            <div className="grid grid-cols-2 gap-4">
              {/* PDF Upload */}
              <div
                onDrop={handleDropPdf}
                onDragOver={handleDragOverPdf}
                onDragLeave={handleDragLeavePdf}
                className={cn(
                  "border-2 border-dashed rounded-lg p-4 text-center transition-colors cursor-pointer",
                  isDraggingPdf ? "border-primary bg-primary/5" : "border-border",
                  uploadedPdf ? "bg-muted/50" : ""
                )}
              >
                <input
                  id="pdf-upload"
                  type="file"
                  accept=".pdf"
                  onChange={handleFileInputPdf}
                  className="hidden"
                  disabled={isProcessing}
                />

                {isProcessing ? (
                  <div className="flex flex-col items-center justify-center py-4">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                    <span className="text-sm text-muted-foreground mt-2">Procesando...</span>
                  </div>
                ) : uploadedPdf ? (
                  <div className="flex flex-col items-center py-2">
                    <FileText className="h-8 w-8 text-primary mb-2" />
                    <p className="text-sm font-medium truncate max-w-full">{uploadedPdf.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {(uploadedPdf.size / 1024).toFixed(1)} KB
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setUploadedPdf(null)}
                      disabled={isProcessing}
                      className="mt-2"
                    >
                      <X className="h-4 w-4 mr-1" />
                      Eliminar
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center py-4">
                    <Upload className="h-8 w-8 text-muted-foreground mb-2" />
                    <p className="text-sm font-medium">PDF de Factura</p>
                    <p className="text-xs text-muted-foreground">Arrastra o selecciona</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => document.getElementById("pdf-upload")?.click()}
                      disabled={isProcessing}
                      className="mt-2"
                    >
                      Seleccionar PDF
                    </Button>
                  </div>
                )}
              </div>

              {/* XML Upload */}
              <div
                onDrop={handleDropXml}
                onDragOver={handleDragOverXml}
                onDragLeave={handleDragLeaveXml}
                className={cn(
                  "border-2 border-dashed rounded-lg p-4 text-center transition-colors cursor-pointer",
                  isDraggingXml ? "border-primary bg-primary/5" : "border-border",
                  uploadedXml ? "bg-muted/50" : ""
                )}
              >
                <input
                  id="xml-upload"
                  type="file"
                  accept=".xml"
                  onChange={handleFileInputXml}
                  className="hidden"
                  disabled={isProcessing}
                />

                {isProcessing ? (
                  <div className="flex flex-col items-center justify-center py-4">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                    <span className="text-sm text-muted-foreground mt-2">Procesando...</span>
                  </div>
                ) : uploadedXml ? (
                  <div className="flex flex-col items-center py-2">
                    <FileText className="h-8 w-8 text-primary mb-2" />
                    <p className="text-sm font-medium truncate max-w-full">{uploadedXml.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {(uploadedXml.size / 1024).toFixed(1)} KB
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setUploadedXml(null)}
                      disabled={isProcessing}
                      className="mt-2"
                    >
                      <X className="h-4 w-4 mr-1" />
                      Eliminar
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center py-4">
                    <Upload className="h-8 w-8 text-muted-foreground mb-2" />
                    <p className="text-sm font-medium">XML CFDI</p>
                    <p className="text-xs text-muted-foreground">Arrastra o selecciona</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => document.getElementById("xml-upload")?.click()}
                      disabled={isProcessing}
                      className="mt-2"
                    >
                      Seleccionar XML
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Invoice Number */}
            <FormField
              control={form.control}
              name="invoice_number"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Número de Factura</FormLabel>
                  <FormControl>
                    <Input placeholder="FCGEN-XXXX" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* UUID and Purchase Order */}
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="uuid_sat"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>UUID (Folio Fiscal)</FormLabel>
                    <FormControl>
                      <Input placeholder="XXXXXXXX-XXXX-XXXX..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="purchase_order"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Orden de Compra *</FormLabel>
                    <FormControl>
                      <Input placeholder="Ingresa orden de compra" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Client */}
            <FormField
              control={form.control}
              name="client_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cliente</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecciona un cliente" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {clients.map((client) => (
                        <SelectItem key={client.id} value={client.id}>
                          {client.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Amount and Currency */}
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Monto</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="0.00"
                        {...field}
                        onChange={(e) => {
                          const value = e.target.value.replace(/,/g, "");
                          if (!isNaN(Number(value)) || value === "") {
                            field.onChange(formatAmount(value));
                          }
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="currency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Moneda</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="MXN">MXN</SelectItem>
                        <SelectItem value="USD">USD</SelectItem>
                        <SelectItem value="EUR">EUR</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Dates */}
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="issue_date"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Fecha de Emisión</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full pl-3 text-left font-normal",
                              !field.value && "text-muted-foreground"
                            )}
                          >
                            {field.value ? format(field.value, "dd/MM/yyyy") : "Selecciona fecha"}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="due_date"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Fecha de Vencimiento</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full pl-3 text-left font-normal",
                              !field.value && "text-muted-foreground"
                            )}
                          >
                            {field.value ? format(field.value, "dd/MM/yyyy") : "Selecciona fecha"}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Branch and Seller */}
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="branch_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Sucursal</FormLabel>
                    <Select
                      onValueChange={(value) => {
                        field.onChange(value);
                        setSelectedBranchId(value);
                        form.setValue("collaborator_id", "");
                      }}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar sucursal" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {branches.map((branch) => (
                          <SelectItem key={branch.id} value={branch.id}>
                            {branch.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="collaborator_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Vendedor</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                      disabled={!selectedBranchId}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue
                            placeholder={
                              selectedBranchId ? "Seleccionar vendedor" : "Primero selecciona sucursal"
                            }
                          />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {filteredVendedores.map((vendedor) => (
                          <SelectItem key={vendedor.id} value={vendedor.id}>
                            {vendedor.name}
                          </SelectItem>
                        ))}
                        {filteredVendedores.length === 0 && selectedBranchId && (
                          <div className="px-2 py-4 text-sm text-muted-foreground text-center">
                            No hay vendedores en esta sucursal
                          </div>
                        )}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Notes */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notas (opcional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Notas adicionales..."
                      className="resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex gap-3 justify-end pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={createInvoice.isPending || isProcessing}
                className="bg-accent text-accent-foreground hover:bg-accent/90"
              >
                {createInvoice.isPending ? "Guardando..." : "Crear Factura"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>

    {/* Inline Client Form Dialog */}
    <InlineClientForm
      open={isClientFormOpen}
      onOpenChange={setIsClientFormOpen}
      initialName={detectedClientName}
      onClientCreated={(clientId) => {
        form.setValue("client_id", clientId);
        setDetectedClientName("");
      }}
    />
  </>
  );
}
