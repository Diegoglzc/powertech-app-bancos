import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

interface ExchangeRateResponse {
  rate: number;
  date: string;
  source: string;
}

export const useExchangeRate = () => {
  return useQuery({
    queryKey: ['exchange-rate'],
    queryFn: async (): Promise<ExchangeRateResponse> => {
      const { data, error } = await supabase.functions.invoke('get-exchange-rate');
      
      if (error) {
        console.error('Error fetching exchange rate:', error);
        throw error;
      }
      
      return data as ExchangeRateResponse;
    },
    staleTime: 1000 * 60 * 60, // Cache for 1 hour
    refetchOnWindowFocus: false,
  });
};
