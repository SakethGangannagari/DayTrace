import crypto from 'node:crypto';

export const VERIFIED_SUPER_MONEY_PACKAGE = 'money.super.payments';

const EXPENSE_RULES = [
  { category: 'Food', keywords: ['swiggy', 'zomato', 'domino', 'pizza', 'kfc', 'mcdonald', 'burger', 'cafe', 'coffee', 'chai', 'tea', 'bakery', 'restaurant', 'biryani', 'hotel', 'starbucks', 'subway', 'eats', 'food', 'dining', 'canteen', 'tiffin'] },
  { category: 'Groceries', keywords: ['blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'd-mart', 'reliance fresh', 'smart bazaar', 'more supermarket', 'grocery', 'groceries', 'kirana', 'milk', 'vegetable', 'fruits', 'meat', 'dairy', 'supermarket'] },
  { category: 'Fuel', keywords: ['hpcl', 'bpcl', 'iocl', 'indian oil', 'bharat petroleum', 'hindustan petroleum', 'shell', 'nayara', 'petrol', 'diesel', 'fuel', 'cng', 'filling station', 'pump'] },
  { category: 'Travel', keywords: ['uber', 'ola', 'rapido', 'namma yatri', 'irctc', 'railway', 'indigo', 'air india', 'spicejet', 'makemytrip', 'goibibo', 'redbus', 'abhibus', 'metro', 'fastag', 'toll', 'cab', 'auto', 'bus', 'flight', 'train'] },
  { category: 'Shopping', keywords: ['amazon', 'flipkart', 'myntra', 'meesho', 'ajio', 'nykaa', 'zudio', 'westside', 'croma', 'reliance digital', 'decathlon', 'ikea', 'mall', 'store', 'fashion', 'apparel', 'electronics'] },
  { category: 'Mobile Recharge', keywords: ['jio', 'airtel', 'vi ', 'vodafone', 'idea', 'bsnl', 'recharge', 'prepaid', 'postpaid', 'broadband', 'act fibernet', 'hathway'] },
  { category: 'Electricity', keywords: ['electricity', 'bescom', 'tneb', 'tgspdcl', 'tsspdcl', 'apspdcl', 'mseb', 'tata power', 'adani electricity', 'power bill', 'discom', 'eb bill', 'bijli'] },
  { category: 'Rent', keywords: ['rent', 'landlord', 'nobroker', 'housing', 'pg ', 'hostel', 'maintenance'] },
  { category: 'Medical', keywords: ['apollo', 'medplus', 'pharmeasy', '1mg', 'netmeds', 'hospital', 'clinic', 'pharmacy', 'medical', 'doctor', 'lab', 'diagnostic', 'health', 'dental'] },
  { category: 'Entertainment', keywords: ['netflix', 'prime video', 'hotstar', 'spotify', 'youtube', 'bookmyshow', 'pvr', 'inox', 'cinema', 'movie', 'game', 'playstation', 'steam'] },
  { category: 'Education', keywords: ['coursera', 'udemy', 'college', 'university', 'school', 'tuition', 'exam', 'books', 'stationery', 'academy', 'course', 'fee'] },
  { category: 'EMI', keywords: ['emi', 'loan', 'bajaj finserv', 'sbi card', 'hdfc card', 'icici card', 'credit card bill', 'cred'] },
];

const INCOME_RULES = [
  { category: 'Salary', keywords: ['salary', 'payroll', 'stipend'] },
  { category: 'Freelancing', keywords: ['freelance', 'invoice', 'consulting', 'client'] },
  { category: 'Business', keywords: ['business', 'settlement', 'merchant payout'] },
  { category: 'Bonus', keywords: ['bonus', 'incentive', 'reward'] },
  { category: 'Investment Income', keywords: ['dividend', 'interest', 'mutual fund', 'zerodha', 'groww'] },
  { category: 'Rental Income', keywords: ['rent received', 'tenant'] },
  { category: 'Gifts', keywords: ['gift', 'birthday', 'present'] },
];

/** Classifies special UPI payment types separately from ordinary income/expenses. */
export function classifyEntryKind({ merchant = '', description = '', explicitKind = '', direction = 'debit' }) {
  const validExplicit = ['standard', 'refund', 'cashback', 'self_transfer'];
  if (validExplicit.includes(explicitKind)) return explicitKind;

  const hay = `${merchant} ${description}`.toLowerCase();
  if (/\b(cashback|cash back|supercash|reward credited|super\.money reward)\b/.test(hay)) {
    return 'cashback';
  }
  if (/\b(refund|refunded|reversal|reversed|chargeback)\b/.test(hay)) {
    return 'refund';
  }
  if (/\b(self[- ]?transfer|own account|to self|between own accounts|internal transfer)\b/.test(hay)) {
    return 'self_transfer';
  }
  return 'standard';
}

export function suggestCategory({ merchant = '', description = '', transactionType = 'expense', entryKind = 'standard' }) {
  if (entryKind === 'cashback' || entryKind === 'refund') return 'Other Income';
  if (entryKind === 'self_transfer') return transactionType === 'income' ? 'Other Income' : 'Other Expenses';

  const hay = ` ${merchant} ${description} `.toLowerCase();
  const rules = transactionType === 'income' ? INCOME_RULES : EXPENSE_RULES;
  for (const rule of rules) {
    if (rule.keywords.some((kw) => hay.includes(kw))) {
      return rule.category;
    }
  }
  return transactionType === 'income' ? 'Other Income' : 'Other Expenses';
}

/** Deterministic duplicate-prevention key for auto-synced UPI transactions. */
export function buildUpiExternalRef(userId, { amountPaise, transactionDate, transactionTime, merchant, transactionType, entryKind, reference }) {
  const cleanRef = String(reference || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (cleanRef.length >= 6) {
    return `sm_ref_${cleanRef}`.slice(0, 120);
  }
  // 5-minute time bucket protects against duplicate/retried notifications without ref ID
  let timeBucket = '0000';
  const tm = /^(\d{2}):(\d{2})/.exec(String(transactionTime || ''));
  if (tm) {
    const mins = Math.floor(Number(tm[2]) / 5) * 5;
    timeBucket = `${tm[1]}${String(mins).padStart(2, '0')}`;
  }
  const normMerchant = String(merchant || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80);
  const raw = `${userId}|${transactionType}|${entryKind}|${amountPaise}|${transactionDate}|${timeBucket}|${normMerchant}`;
  const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32);
  return `sm_fp_${hash}`;
}
