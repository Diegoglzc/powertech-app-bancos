import { describe, expect, it } from 'vitest';
import {
  buildTransferDescription, convertWithRate, exchangeConsistent, rateFromAmounts, transferKind,
} from './transfer';

describe('transferKind', () => {
  it('distingue misma moneda, compra y venta de divisas', () => {
    expect(transferKind('MXN', 'MXN')).toBe('same_currency');
    expect(transferKind('USD', 'USD')).toBe('same_currency');
    expect(transferKind('MXN', 'USD')).toBe('buy_currency');
    expect(transferKind('USD', 'MXN')).toBe('sell_currency');
  });

  it('no ofrece otras combinaciones de moneda', () => {
    expect(transferKind('EUR', 'MXN')).toBeNull();
    expect(transferKind('USD', 'EUR')).toBeNull();
  });
});

describe('tipo de cambio', () => {
  it('comprar 10,000 USD a 18 resta 180,000 MXN', () => {
    expect(convertWithRate(10000, 'USD', 18)).toBe(180000);
    expect(convertWithRate(180000, 'MXN', 18)).toBe(10000);
  });

  it('obtiene el tipo de cambio exacto de los dos montos', () => {
    expect(rateFromAmounts(180000, 10000)).toBe(18);
    expect(rateFromAmounts(183456.78, 10000)).toBe(18.3457);
  });

  it('acepta el redondeo del tipo de cambio y rechaza montos que no corresponden', () => {
    expect(exchangeConsistent(183456.78, 10000, 18.3457)).toBe(true);
    expect(exchangeConsistent(180000, 10000, 18)).toBe(true);
    expect(exchangeConsistent(180000, 10000, 17.5)).toBe(false);
    // Montos invertidos: los dólares donde van los pesos.
    expect(exchangeConsistent(10000, 180000, 18)).toBe(false);
    expect(exchangeConsistent(180000, 10000, 0)).toBe(false);
  });

  it('sin tipo de cambio no hay conversión', () => {
    expect(convertWithRate(100, 'MXN', 0)).toBeNaN();
    expect(rateFromAmounts(100, 0)).toBeNaN();
  });
});

describe('buildTransferDescription', () => {
  it('traspaso en la misma moneda', () => {
    expect(buildTransferDescription({ kind: 'same_currency', sourceAlias: 'Ban Regio 0019', destinationAlias: 'BBVA 8964' }))
      .toBe('TRASPASO DE BAN REGIO 0019 A BBVA 8964');
  });

  it('compra y venta de divisas llevan los dólares y el tipo de cambio exacto', () => {
    expect(buildTransferDescription({
      kind: 'buy_currency', sourceAlias: 'Ban Regio 0019', destinationAlias: 'BBVA 7280', usdAmount: 10000, rate: 18.3457,
    })).toBe('COMPRA DE DIVISA - USD 10,000.00 @ T.C. 18.3457 - DE BAN REGIO 0019 A BBVA 7280');
    expect(buildTransferDescription({
      kind: 'sell_currency', sourceAlias: 'BBVA 7280', destinationAlias: 'BBVA 8964', usdAmount: 2500.5, rate: 18,
    })).toBe('VENTA DE DIVISA - USD 2,500.50 @ T.C. 18.0000 - DE BBVA 7280 A BBVA 8964');
  });
});
