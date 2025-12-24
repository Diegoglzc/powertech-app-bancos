import { Bell, AlertCircle, CalendarClock, Check, ArrowUpRight, ArrowDownLeft, FileText, CheckCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePendingPayments, useUpdateChargeInstance, RecurringChargeInstance } from '@/hooks/useRecurringCharges';
import { useCashFlowEntries } from '@/hooks/useCashFlowEntries';
import { useCreateMovement } from '@/hooks/useMovements';
import { useNotifications } from '@/hooks/useNotifications';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency, Currency, formatDate } from '@/types';
import { useNavigate } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';

export function NotificationsDropdown() {
  const { isAdmin } = useAuth();
  const { data: pendingPayments = [] } = usePendingPayments();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const updateInstance = useUpdateChargeInstance();
  const createMovement = useCreateMovement();
  const navigate = useNavigate();
  const [processingInstance, setProcessingInstance] = useState<string | null>(null);

  const today = new Date().toISOString().split('T')[0];
  
  // Fetch cash flow entries for the next 7 days
  const sevenDaysLater = new Date();
  sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);
  const endDate = sevenDaysLater.toISOString().split('T')[0];
  
  // Fetch from 30 days ago to include overdue
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const startDate = thirtyDaysAgo.toISOString().split('T')[0];
  
  const { data: cashFlowEntries = [] } = useCashFlowEntries(startDate, endDate);
  
  // Filter pending (not executed) cash flow entries
  const pendingCashFlowEntries = useMemo(() => {
    return cashFlowEntries.filter(e => !e.is_executed && e.scheduled_date <= endDate);
  }, [cashFlowEntries, endDate]);
  
  const overduePayments = pendingPayments.filter(p => p.status === 'overdue' || p.due_date < today);
  const upcomingPayments = pendingPayments.filter(p => p.status === 'pending' && p.due_date >= today);
  
  // Separate overdue and upcoming cash flow entries
  const overdueCashFlow = pendingCashFlowEntries.filter(e => e.scheduled_date < today);
  const upcomingCashFlow = pendingCashFlowEntries.filter(e => e.scheduled_date >= today);
  
  const totalPaymentNotifications = pendingPayments.length + pendingCashFlowEntries.length;
  const totalOverdue = overduePayments.length + overdueCashFlow.length;
  
  // Total badge count: payment notifications + unread activity notifications (for admins)
  const totalNotifications = totalPaymentNotifications + (isAdmin ? unreadCount : 0);

  const handleMarkAsPaid = async (payment: RecurringChargeInstance & { recurring_charge?: any }) => {
    const charge = payment.recurring_charge;
    if (!charge?.account_id) {
      toast.error('No se encontró la cuenta de pago');
      return;
    }

    setProcessingInstance(payment.id);

    try {
      // 1. Create the bank movement FIRST
      const movement = await createMovement.mutateAsync({
        account_id: charge.account_id,
        category_id: charge.category_id || undefined,
        contact_id: charge.contact_id,
        type: 'expense',
        amount: payment.expected_amount,
        description: charge.description,
        movement_date: today,
        // Do not generate an artificial reference; prefer user-entered/meaningful descriptions
        reference: null,
      });

      // Validate movement was created successfully
      if (!movement || !movement.id) {
        throw new Error('El movimiento no se creó correctamente');
      }

      // 2. Update the instance with the movement_id ONLY after movement is confirmed
      await updateInstance.mutateAsync({
        id: payment.id,
        status: 'paid',
        actual_amount: payment.expected_amount,
        paid_date: today,
        movement_id: movement.id,
      });

      toast.success('Pago registrado y movimiento creado');
    } catch (error: any) {
      console.error('Error al procesar el pago:', error);
      toast.error(error?.message || 'Error al procesar el pago');
    } finally {
      setProcessingInstance(null);
    }
  };

  const getDaysUntil = (dueDate: string) => {
    const due = new Date(dueDate);
    const now = new Date();
    const diffTime = due.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {totalNotifications > 0 && (
            <Badge 
              className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs"
              variant={totalOverdue > 0 ? 'destructive' : 'default'}
            >
              {totalNotifications > 9 ? '9+' : totalNotifications}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-96">
        <div className="p-3 border-b">
          <h3 className="font-semibold">Notificaciones</h3>
          <p className="text-sm text-muted-foreground">Pagos, proyecciones y actividad</p>
        </div>
        
        {isAdmin ? (
          <Tabs defaultValue="payments" className="w-full">
            <TabsList className="w-full grid grid-cols-2 m-2 mr-4">
              <TabsTrigger value="payments" className="relative">
                Pagos
                {totalPaymentNotifications > 0 && (
                  <Badge 
                    className="ml-1 h-4 px-1 text-xs"
                    variant={totalOverdue > 0 ? 'destructive' : 'secondary'}
                  >
                    {totalPaymentNotifications}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="activity" className="relative">
                Actividad
                {unreadCount > 0 && (
                  <Badge className="ml-1 h-4 px-1 text-xs">
                    {unreadCount}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="payments" className="mt-0">
              <ScrollArea className="h-[350px]">
                {renderPaymentsContent()}
              </ScrollArea>
            </TabsContent>
            
            <TabsContent value="activity" className="mt-0">
              <ScrollArea className="h-[350px]">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground">
                    <FileText className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No hay actividad reciente</p>
                  </div>
                ) : (
                  <div className="p-2">
                    {unreadCount > 0 && (
                      <div className="flex justify-end mb-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => markAllAsRead.mutate()}
                          className="text-xs h-7"
                        >
                          <CheckCheck className="h-3 w-3 mr-1" />
                          Marcar todo como leído
                        </Button>
                      </div>
                    )}
                    {notifications.map((notification) => (
                      <div
                        key={notification.id}
                        className={`p-3 mb-2 rounded-lg border ${
                          notification.is_read ? 'bg-muted/30' : 'bg-primary/5 border-primary/20'
                        }`}
                        onClick={() => !notification.is_read && markAsRead.mutate(notification.id)}
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/10">
                            <FileText className="h-4 w-4 text-secondary" />
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-sm">{notification.title}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {notification.message}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                              {formatDistanceToNow(new Date(notification.created_at), { 
                                addSuffix: true, 
                                locale: es 
                              })}
                            </p>
                          </div>
                          {!notification.is_read && (
                            <div className="h-2 w-2 rounded-full bg-primary" />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>
          </Tabs>
        ) : (
          <ScrollArea className="h-[400px]">
            {renderPaymentsContent()}
          </ScrollArea>
        )}

        <div className="p-2 border-t">
          <Button 
            variant="ghost" 
            className="w-full" 
            onClick={() => navigate('/flujo-efectivo')}
          >
            Ver flujo de efectivo
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  
  function renderPaymentsContent() {
    if (totalPaymentNotifications === 0) {
      return (
        <div className="p-8 text-center text-muted-foreground">
          <CalendarClock className="h-12 w-12 mx-auto mb-2 opacity-50" />
          <p>No tienes pagos pendientes</p>
        </div>
      );
    }
    
    return (
      <div className="p-2">
        {/* Overdue Section */}
        {(overduePayments.length > 0 || overdueCashFlow.length > 0) && (
          <div className="mb-4">
            <h4 className="text-sm font-medium text-destructive flex items-center gap-2 px-2 mb-2">
              <AlertCircle className="h-4 w-4" />
              Vencidos ({overduePayments.length + overdueCashFlow.length})
            </h4>
            
            {/* Overdue recurring payments */}
            {overduePayments.map((payment) => {
              const charge = payment.recurring_charge;
              const currency = (charge?.currency || 'MXN') as Currency;
              return (
                <div
                  key={payment.id}
                  className="p-3 mb-2 rounded-lg bg-destructive/10 border border-destructive/20"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <p className="font-medium text-sm">{charge?.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {charge?.contact?.name} • Venció {formatDate(new Date(payment.due_date))}
                      </p>
                      <p className="text-sm font-semibold mt-1">
                        {formatCurrency(payment.expected_amount, currency)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleMarkAsPaid(payment)}
                      disabled={processingInstance === payment.id}
                    >
                      <Check className="h-3 w-3 mr-1" />
                      Pagado
                    </Button>
                  </div>
                </div>
              );
            })}
            
            {/* Overdue cash flow entries */}
            {overdueCashFlow.map((entry) => {
              const currency = (entry.account?.currency || 'MXN') as Currency;
              return (
                <div
                  key={entry.id}
                  className="p-3 mb-2 rounded-lg bg-destructive/10 border border-destructive/20"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        {entry.type === 'income' ? (
                          <ArrowDownLeft className="h-3 w-3 text-success" />
                        ) : (
                          <ArrowUpRight className="h-3 w-3 text-destructive" />
                        )}
                        <p className="font-medium text-sm">
                          {entry.category?.name || entry.description || 'Proyección'}
                        </p>
                        <Badge variant="outline" className="text-xs">Proyección</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {entry.contact?.name ? `${entry.contact.name} • ` : ''}
                        Venció {formatDate(new Date(entry.scheduled_date))}
                      </p>
                      <p className="text-sm font-semibold mt-1">
                        {formatCurrency(entry.amount, currency)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate('/flujo-efectivo')}
                    >
                      Ver
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Upcoming Section */}
        {(upcomingPayments.length > 0 || upcomingCashFlow.length > 0) && (
          <div>
            <h4 className="text-sm font-medium text-muted-foreground flex items-center gap-2 px-2 mb-2">
              <CalendarClock className="h-4 w-4" />
              Próximos ({upcomingPayments.length + upcomingCashFlow.length})
            </h4>
            
            {/* Upcoming recurring payments */}
            {upcomingPayments.map((payment) => {
              const charge = payment.recurring_charge;
              const currency = (charge?.currency || 'MXN') as Currency;
              const daysUntil = getDaysUntil(payment.due_date);
              return (
                <div
                  key={payment.id}
                  className="p-3 mb-2 rounded-lg bg-muted/50 border"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <p className="font-medium text-sm">{charge?.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {charge?.contact?.name} • Vence {formatDate(new Date(payment.due_date))}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <p className="text-sm font-semibold">
                          {formatCurrency(payment.expected_amount, currency)}
                        </p>
                        <Badge variant={daysUntil <= 3 ? 'destructive' : 'secondary'} className="text-xs">
                          {daysUntil === 0 ? 'Hoy' : daysUntil === 1 ? 'Mañana' : `${daysUntil} días`}
                        </Badge>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleMarkAsPaid(payment)}
                      disabled={processingInstance === payment.id}
                    >
                      <Check className="h-3 w-3 mr-1" />
                      Pagado
                    </Button>
                  </div>
                </div>
              );
            })}
            
            {/* Upcoming cash flow entries */}
            {upcomingCashFlow.map((entry) => {
              const currency = (entry.account?.currency || 'MXN') as Currency;
              const daysUntil = getDaysUntil(entry.scheduled_date);
              return (
                <div
                  key={entry.id}
                  className="p-3 mb-2 rounded-lg bg-muted/50 border"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        {entry.type === 'income' ? (
                          <ArrowDownLeft className="h-3 w-3 text-success" />
                        ) : (
                          <ArrowUpRight className="h-3 w-3 text-destructive" />
                        )}
                        <p className="font-medium text-sm">
                          {entry.category?.name || entry.description || 'Proyección'}
                        </p>
                        <Badge variant="outline" className="text-xs">Proyección</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {entry.contact?.name ? `${entry.contact.name} • ` : ''}
                        Vence {formatDate(new Date(entry.scheduled_date))}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <p className="text-sm font-semibold">
                          {formatCurrency(entry.amount, currency)}
                        </p>
                        <Badge variant={daysUntil <= 3 ? 'destructive' : 'secondary'} className="text-xs">
                          {daysUntil === 0 ? 'Hoy' : daysUntil === 1 ? 'Mañana' : `${daysUntil} días`}
                        </Badge>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate('/flujo-efectivo')}
                    >
                      Ver
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }
}
