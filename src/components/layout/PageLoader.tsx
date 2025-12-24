import { useCompanySettings } from '@/hooks/useCompanySettings';
import logoDefault from '@/assets/logo-power-tech.png';

export function PageLoader() {
  const { settings } = useCompanySettings();
  const logoUrl = settings?.logo_url || logoDefault;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-4">
        <div className="relative">
          <img 
            src={logoUrl} 
            alt="Logo" 
            className="h-16 w-auto animate-pulse"
          />
          <div className="absolute inset-0 animate-ping opacity-20">
            <img 
              src={logoUrl} 
              alt="" 
              className="h-16 w-auto"
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '0ms' }} />
          <div className="h-2 w-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '150ms' }} />
          <div className="h-2 w-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
        <p className="text-sm text-muted-foreground">Cargando...</p>
      </div>
    </div>
  );
}
