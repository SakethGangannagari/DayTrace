import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, IndianRupee, Loader2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { CustomDatePicker } from '../ui/CustomDatePicker';
import { CustomTimePicker } from '../ui/CustomTimePicker';
import {
  ENTRY_KINDS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
} from '../../lib/financeConstants';
import { LOCKED_DATE_MESSAGE, isPastCalendarDate } from '../../lib/dateUtils';

export function TransactionModal({
  open,
  onClose,
  initialType = 'expense',
  initialTransaction = null,
  defaultDate,
  todayDateStr,
  onSave,
}) {
  const isEditing = Boolean(initialTransaction);
  const [transactionType, setTransactionType] = useState(
    initialTransaction?.transactionType || initialType
  );
  const [entryKind, setEntryKind] = useState(initialTransaction?.entryKind || 'standard');
  const [amount, setAmount] = useState(
    initialTransaction ? String(initialTransaction.amount) : ''
  );
  const [transactionDate, setTransactionDate] = useState(
    initialTransaction?.transactionDate || defaultDate || todayDateStr
  );
  const [transactionTime, setTransactionTime] = useState(
    initialTransaction?.transactionTime || ''
  );
  const [category, setCategory] = useState(
    initialTransaction?.category ||
      ((initialTransaction?.transactionType || initialType) === 'income'
        ? INCOME_CATEGORIES[0]
        : EXPENSE_CATEGORIES[0])
  );
  const [description, setDescription] = useState(initialTransaction?.description || '');
  const [paymentMethod, setPaymentMethod] = useState(
    initialTransaction?.paymentMethod || 'UPI'
  );
  const [notes, setNotes] = useState(initialTransaction?.notes || '');
  const [dateValid, setDateValid] = useState(true);
  const [timeValid, setTimeValid] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const categories =
    transactionType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  // Ensure selected category matches active type
  useEffect(() => {
    if (!categories.includes(category)) {
      setCategory(categories[0]);
    }
  }, [transactionType, categories, category]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!amount || !Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Enter a valid amount greater than ₹0.');
      return;
    }
    if (!dateValid || !transactionDate) {
      setError('Please enter a valid Transaction Date (DD-MM-YYYY).');
      return;
    }
    if (isPastCalendarDate(transactionDate, todayDateStr)) {
      setError(LOCKED_DATE_MESSAGE);
      return;
    }
    if (!timeValid) {
      setError('Please enter a valid time (e.g. 09:30 AM) or clear it.');
      return;
    }
    if (!description.trim()) {
      setError('Reason / Description is required.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      await onSave({
        transactionType,
        entryKind,
        amount: Number(numAmount.toFixed(2)),
        transactionDate,
        transactionTime,
        category,
        description: description.trim(),
        paymentMethod,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not save transaction.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isEditing
          ? 'Edit Transaction'
          : transactionType === 'income'
          ? 'Add Income'
          : 'Add Expense'
      }
      subtitle="Recorded in INR (₹) · Multiple transactions per day supported"
      size="md"
      footer={
        <>
          <button type="button" onClick={onClose} className="dt-btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            form="finance-tx-form"
            disabled={saving}
            className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium text-sm px-4 py-2.5 text-white shadow-sm transition disabled:opacity-50 ${
              transactionType === 'income'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {isEditing
              ? 'Save Changes'
              : transactionType === 'income'
              ? 'Save Income'
              : 'Save Expense'}
          </button>
        </>
      }
    >
      <form id="finance-tx-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </div>
        )}

        {/* Transaction Type Segmented Switch */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#111827] border border-slate-200/70 dark:border-[#263247]">
          <button
            type="button"
            onClick={() => setTransactionType('income')}
            className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition ${
              transactionType === 'income'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white'
            }`}
          >
            <ArrowDownLeft className="w-4 h-4" />
            Income
          </button>
          <button
            type="button"
            onClick={() => setTransactionType('expense')}
            className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition ${
              transactionType === 'expense'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white'
            }`}
          >
            <ArrowUpRight className="w-4 h-4" />
            Expense
          </button>
        </div>

        {/* Amount in INR */}
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Amount (INR) *
          </label>
          <div className="relative">
            <IndianRupee className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError('');
              }}
              placeholder="0.00"
              className="dt-input pl-10 tabular-nums font-semibold text-base"
              required
            />
          </div>
        </div>

        {/* Date & Optional Time */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Transaction Date *
            </label>
            <CustomDatePicker
              value={transactionDate}
              todayDateStr={todayDateStr}
              minDate={todayDateStr}
              required
              allowClear={false}
              ariaLabel="Transaction Date"
              onChange={(iso) => {
                setTransactionDate(iso);
                setError('');
              }}
              onValidationChange={(st) => setDateValid(st.valid)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Transaction Time (Optional)
            </label>
            <CustomTimePicker
              value={transactionTime}
              ariaLabel="Transaction Time"
              onChange={(hhmm) => {
                setTransactionTime(hhmm);
                setError('');
              }}
              onValidationChange={(st) => setTimeValid(st.valid)}
            />
          </div>
        </div>

        {/* Category & Payment Method */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="dt-input"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Payment Method *
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="dt-input"
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>{pm}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Classification (keeps Refunds / Cashback / Self-Transfers separate from P/L) */}
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Entry Classification
          </label>
          <select
            value={entryKind}
            onChange={(e) => setEntryKind(e.target.value)}
            className="dt-input"
          >
            {ENTRY_KINDS.map((k) => (
              <option key={k.id} value={k.id}>{k.label}</option>
            ))}
          </select>
        </div>

        {/* Reason / Description */}
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Reason / Description *
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setError('');
            }}
            placeholder={
              transactionType === 'income'
                ? 'e.g. Monthly salary credit or freelance invoice'
                : 'e.g. Groceries at supermarket or fuel refill'
            }
            className="dt-input"
            required
          />
        </div>

        {/* Additional Notes */}
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Additional Notes (Optional)
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Receipt ref, client details, or memo..."
            className="dt-input resize-none"
          />
        </div>
      </form>
    </Modal>
  );
}
