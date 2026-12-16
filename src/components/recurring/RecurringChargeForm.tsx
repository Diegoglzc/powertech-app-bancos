import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useCreateRecurringCharge, useUpdateRecurringCharge, RecurringCharge } from '@/hooks/useRecurringCharges';
import { CURRENCIES } from '@/types';
import { supplierAllowedForCategory, suppliersForCategory } from '@/lib/taxSuppliers';

const formSchema = z.object({
  description: z.string().min(1, 'La descripción es requerida'),
  contact_id: z.string().min(1, 'Selecciona un proveedor'),
  account_id: z.string().min(1, 'Selecciona una cuenta'),
  category_id: z.string().optional(),
  amount: z.coerce.number().positive('El monto debe ser mayor a 0'),
  currency: z.enum(['MXN', 'USD', 'EUR']),
  periodicity: z.enum(['weekly', 'biweekly', 'monthly', 'bimonthly', 'quarterly', 'semiannual', 'annual']),
  payment_day: z.coerce.number().min(1).max(31),
  start_date: z.string().min(1, 'La fecha de inicio es requerida'),
  end_date: z.string().optional(),
  is_automatic: z.boolean(),
});

type FormValues = z.infer<typeof formSchema>;

interface RecurringChargeFormProps {
  charge?: RecurringCharge | null;
  accounts: any[];
  suppliers: any[];
  categories: any[];
  onClose: () => void;
}

const PERIODICITY_OPTIONS = [
  { value: 'weekly', label: 'Semanal' },
  { value: 'biweekly', label: 'Quincenal' },
  { value: 'monthly', label: 'Mensual' },
  { value: 'bimonthly', label: 'Bimestral' },
  { value: 'quarterly', label: 'Trimestral' },
  { value: 'semiannual', label: 'Semestral' },
  { value: 'annual', label: 'Anual' },
];

export function RecurringChargeForm({ charge, accounts, suppliers, categories, onClose }: RecurringChargeFormProps) {
  const createCharge = useCreateRecurringCharge();
  const updateCharge = useUpdateRecurringCharge();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      description: charge?.description || '',
      contact_id: charge?.contact_id || '',
      account_id: charge?.account_id || '',
      category_id: charge?.category_id || '',
      amount: charge?.amount || 0,
      currency: charge?.currency || 'MXN',
      periodicity: charge?.periodicity || 'monthly',
      payment_day: charge?.payment_day || 1,
      start_date: charge?.start_date || new Date().toISOString().split('T')[0],
      end_date: charge?.end_date || '',
      is_automatic: charge?.is_automatic || false,
    },
  });

  // Categoría de impuestos: solo se ofrecen proveedores marcados para impuestos.
  const categoryId = form.watch('category_id');
  const offeredSuppliers = suppliersForCategory(suppliers, categories.find((c) => c.id === categoryId));

  const onSubmit = async (values: FormValues) => {
    if (charge) {
      await updateCharge.mutateAsync({ 
        id: charge.id, 
        ...values,
        end_date: values.end_date || undefined,
        category_id: values.category_id || undefined,
      });
    } else {
      await createCharge.mutateAsync({
        description: values.description,
        contact_id: values.contact_id,
        account_id: values.account_id,
        category_id: values.category_id || undefined,
        amount: values.amount,
        currency: values.currency,
        periodicity: values.periodicity,
        payment_day: values.payment_day,
        start_date: values.start_date,
        end_date: values.end_date || undefined,
        is_automatic: values.is_automatic,
      });
    }
    onClose();
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Descripción</FormLabel>
              <FormControl>
                <Input placeholder="Ej: Renta oficina, Servicio de luz, etc." {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="contact_id"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Proveedor</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar proveedor" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {offeredSuppliers.map((supplier) => (
                      <SelectItem key={supplier.id} value={supplier.id}>
                        {supplier.name}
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
            name="account_id"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Cuenta de Pago</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar cuenta" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {accounts.filter(a => a.is_active).map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.account_alias}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="category_id"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Categoría (opcional)</FormLabel>
              <Select
                onValueChange={(value) => {
                  field.onChange(value);
                  // Categoría de impuestos: un proveedor no marcado para impuestos se quita.
                  const supplier = suppliers.find((s) => s.id === form.getValues('contact_id'));
                  if (!supplierAllowedForCategory(supplier, categories.find((c) => c.id === value))) form.setValue('contact_id', '');
                }}
                value={field.value}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar categoría" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-3 gap-4">
          <FormField
            control={form.control}
            name="amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Monto</FormLabel>
                <FormControl>
                  <Input type="number" step="0.01" {...field} />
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
                    {CURRENCIES.map((curr) => (
                      <SelectItem key={curr.value} value={curr.value}>
                        {curr.symbol} {curr.value}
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
            name="payment_day"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Día de Pago</FormLabel>
                <FormControl>
                  <Input type="number" min={1} max={31} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-3 gap-4">
          <FormField
            control={form.control}
            name="periodicity"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Periodicidad</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {PERIODICITY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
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
            name="start_date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Fecha Inicio</FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="end_date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Fecha Término (opcional)</FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="is_automatic"
          render={({ field }) => (
            <FormItem className="flex items-center justify-between rounded-lg border p-4">
              <div className="space-y-0.5">
                <FormLabel className="text-base">Pago Domiciliado</FormLabel>
                <p className="text-sm text-muted-foreground">
                  El cargo se realiza automáticamente desde la cuenta
                </p>
              </div>
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
            </FormItem>
          )}
        />

        <div className="flex justify-end gap-2 pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={createCharge.isPending || updateCharge.isPending}>
            {charge ? 'Actualizar' : 'Crear'}
          </Button>
        </div>
      </form>
    </Form>
  );
}
