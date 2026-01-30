import { useState, useRef, useEffect } from 'react';
import { Bell, Clock, AlertTriangle, Check, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useCollectionNotifications } from '@/hooks/useCollectionNotifications';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { useNavigate } from 'react-router-dom';

export function CollectionNotificationsDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useCollectionNotifications();
  
  const upcomingNotifications = notifications.filter(n => n.type === 'upcoming_invoice');
  const overdueNotifications = notifications.filter(n => n.type === 'overdue_invoice');

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNotificationClick = (notification: typeof notifications[0]) => {
    markAsRead(notification.id);
    if (notification.invoice_id) {
      navigate(`/cobranza/facturas/${notification.invoice_id}`);
      setIsOpen(false);
    }
  };

  const NotificationItem = ({ notification }: { notification: typeof notifications[0] }) => (
    <div
      onClick={() => handleNotificationClick(notification)}
      className={`p-3 border-b last:border-b-0 cursor-pointer hover:bg-accent/50 transition-colors ${
        !notification.is_read ? 'bg-primary/5' : ''
      }`}
    >
      <div className="flex items-start gap-3">
        <div className={`p-1.5 rounded-full ${
          notification.type === 'upcoming_invoice' 
            ? 'bg-amber-100 text-amber-600' 
            : 'bg-destructive/10 text-destructive'
        }`}>
          {notification.type === 'upcoming_invoice' ? (
            <Clock className="h-3.5 w-3.5" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium truncate">{notification.title}</p>
            {!notification.is_read && (
              <div className="h-2 w-2 rounded-full bg-primary flex-shrink-0" />
            )}
          </div>
          <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
            {notification.message}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true, locale: es })}
          </p>
        </div>
      </div>
    </div>
  );

  const EmptyState = ({ type }: { type: 'upcoming' | 'overdue' }) => (
    <div className="flex flex-col items-center justify-center py-8 text-center">
      <div className="p-3 rounded-full bg-muted mb-3">
        <FileText className="h-6 w-6 text-muted-foreground" />
      </div>
      <p className="text-sm text-muted-foreground">
        {type === 'upcoming' 
          ? 'No tienes facturas por vencer' 
          : 'No tienes facturas vencidas'}
      </p>
    </div>
  );

  return (
    <div className="relative" ref={dropdownRef}>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setIsOpen(!isOpen)}
        className="relative"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <Badge 
            className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs"
            variant="destructive"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </Badge>
        )}
      </Button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 bg-background border rounded-lg shadow-lg z-50">
          <div className="p-3 border-b">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold">Notificaciones</h3>
                <p className="text-xs text-muted-foreground">Alertas de facturas</p>
              </div>
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => markAllAsRead()}
                  className="text-xs h-7"
                >
                  <Check className="h-3 w-3 mr-1" />
                  Marcar todo
                </Button>
              )}
            </div>
          </div>

          <Tabs defaultValue="upcoming" className="w-full">
            <TabsList className="w-full grid grid-cols-2 h-10 p-1 m-0 rounded-none border-b">
              <TabsTrigger value="upcoming" className="text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Por Vencer
                {upcomingNotifications.filter(n => !n.is_read).length > 0 && (
                  <Badge variant="secondary" className="ml-1 h-4 text-[10px]">
                    {upcomingNotifications.filter(n => !n.is_read).length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="overdue" className="text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                Vencidas
                {overdueNotifications.filter(n => !n.is_read).length > 0 && (
                  <Badge variant="secondary" className="ml-1 h-4 text-[10px]">
                    {overdueNotifications.filter(n => !n.is_read).length}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="upcoming" className="m-0">
              <ScrollArea className="h-[300px]">
                {upcomingNotifications.length > 0 ? (
                  upcomingNotifications.map((notification) => (
                    <NotificationItem key={notification.id} notification={notification} />
                  ))
                ) : (
                  <EmptyState type="upcoming" />
                )}
              </ScrollArea>
            </TabsContent>

            <TabsContent value="overdue" className="m-0">
              <ScrollArea className="h-[300px]">
                {overdueNotifications.length > 0 ? (
                  overdueNotifications.map((notification) => (
                    <NotificationItem key={notification.id} notification={notification} />
                  ))
                ) : (
                  <EmptyState type="overdue" />
                )}
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </div>
      )}
    </div>
  );
}
