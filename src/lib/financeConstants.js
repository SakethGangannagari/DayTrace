export const INCOME_CATEGORIES = [
  'Salary',
  'Business',
  'Freelancing',
  'Investment Income',
  'Bonus',
  'Rental Income',
  'Gifts',
  'Other Income',
];

export const EXPENSE_CATEGORIES = [
  'Food',
  'Travel',
  'Fuel',
  'Shopping',
  'Rent',
  'Electricity',
  'Mobile Recharge',
  'Entertainment',
  'Medical',
  'Education',
  'EMI',
  'Groceries',
  'Personal',
  'Business Expenses',
  'Other Expenses',
];

export const PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Debit Card',
  'Credit Card',
  'Bank Transfer',
  'Other',
];

export const ENTRY_KINDS = [
  { id: 'standard', label: 'Standard' },
  { id: 'refund', label: 'Refund' },
  { id: 'cashback', label: 'Cashback' },
  { id: 'self_transfer', label: 'Self Transfer' },
];

export const EXPENSE_CHART_COLORS = [
  '#7C3AED',
  '#EF4444',
  '#F59E0B',
  '#3B82F6',
  '#10B981',
  '#EC4899',
  '#6366F1',
  '#14B8A6',
  '#F97316',
  '#8B5CF6',
  '#06B6D4',
  '#84CC16',
  '#E11D48',
  '#0EA5E9',
  '#64748B',
];

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrCompactFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatINR(amount, { compact = false } = {}) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '₹0.00';
  return compact ? inrCompactFormatter.format(num) : inrFormatter.format(num);
}

export function formatShortINR(value) {
  const num = Number(value || 0);
  if (Math.abs(num) >= 10000000) return `₹${(num / 10000000).toFixed(1)}Cr`;
  if (Math.abs(num) >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  if (Math.abs(num) >= 1000) return `₹${(num / 1000).toFixed(1)}k`;
  return `₹${Math.round(num)}`;
}
