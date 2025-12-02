export type Currency = 'MXN' | 'USD' | 'EUR';

export type MovementType = 'income' | 'expense' | 'transfer';

export interface Bank {
  id: string;
  name: string;
  logoUrl?: string;
  createdAt: Date;
}

export interface BankAccount {
  id: string;
  bankId: string;
  bankName: string;
  accountNumber: string;
  accountAlias: string;
  currency: Currency;
  accountType: 'checking' | 'savings' | 'credit' | 'investment';
  initialBalance: number;
  currentBalance: number;
  creditLimit?: number;
  isActive: boolean;
  createdAt: Date;
}

export interface MovementCategory {
  id: string;
  name: string;
  type: MovementType;
  description?: string;
  isActive: boolean;
  createdAt: Date;
}

export interface Client {
  id: string;
  name: string;
  rfc?: string;
  email?: string;
  phone?: string;
  address?: string;
  isActive: boolean;
  createdAt: Date;
}

export interface Supplier {
  id: string;
  name: string;
  rfc?: string;
  email?: string;
  phone?: string;
  address?: string;
  isActive: boolean;
  createdAt: Date;
}

export interface BankMovement {
  id: string;
  accountId: string;
  accountAlias: string;
  date: Date;
  type: MovementType;
  categoryId: string;
  categoryName: string;
  amount: number;
  currency: Currency;
  description: string;
  reference?: string;
  clientId?: string;
  clientName?: string;
  supplierId?: string;
  supplierName?: string;
  destinationAccountId?: string;
  isVerified: boolean;
  createdBy: string;
  createdAt: Date;
}

export interface CashFlowEntry {
  id: string;
  date: Date;
  type: 'projected' | 'actual';
  categoryId: string;
  categoryName: string;
  movementType: MovementType;
  amount: number;
  currency: Currency;
  description: string;
  isCompleted: boolean;
  linkedMovementId?: string;
  createdAt: Date;
}

export interface DailyBankSummary {
  date: Date;
  accountId: string;
  accountAlias: string;
  bankName: string;
  currency: Currency;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  closingBalance: number;
  movements: BankMovement[];
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'user';
  isActive: boolean;
  createdAt: Date;
}

export const CURRENCIES: { value: Currency; label: string; symbol: string }[] = [
  { value: 'MXN', label: 'Peso Mexicano', symbol: '$' },
  { value: 'USD', label: 'Dólar Estadounidense', symbol: 'US$' },
  { value: 'EUR', label: 'Euro', symbol: '€' },
];

export const ACCOUNT_TYPES = [
  { value: 'checking', label: 'Cuenta de Cheques' },
  { value: 'savings', label: 'Cuenta de Ahorro' },
  { value: 'credit', label: 'Crédito / Línea de Crédito' },
  { value: 'investment', label: 'Inversión' },
] as const;

export const formatCurrency = (amount: number, currency: Currency): string => {
  const currencyInfo = CURRENCIES.find(c => c.value === currency);
  return `${currencyInfo?.symbol || '$'}${amount.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const formatDate = (date: Date): string => {
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
};

export const formatDateShort = (date: Date): string => {
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
};
