import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import { EXPENSE_CHART_COLORS, formatINR, formatShortINR } from '../../lib/financeConstants';

function CurrencyTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-[#0F172A] border border-[#263247] px-3.5 py-2.5 shadow-xl text-xs space-y-1">
      {label && <div className="font-semibold text-white mb-1">{label}</div>}
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4 tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
            {entry.name}
          </span>
          <span className="font-semibold text-white">{formatINR(entry.value)}</span>
        </div>
      ))}
    </div>
  );
}

function ChartEmpty({ message }) {
  return (
    <div className="h-56 flex items-center justify-center text-xs text-slate-400 dark:text-[#64748B] text-center px-4">
      {message}
    </div>
  );
}

export function FinanceCharts({ charts }) {
  const dailySeries = Array.isArray(charts?.dailySeries) ? charts.dailySeries : [];
  const categoryExpenses = Array.isArray(charts?.categoryExpenses) ? charts.categoryExpenses : [];
  const monthlySeries = Array.isArray(charts?.monthlySeries) ? charts.monthlySeries : [];
  const yearlySeries = Array.isArray(charts?.yearlySeries) ? charts.yearlySeries : [];
  const chartYear = charts?.chartYear || new Date().getFullYear();

  const hasMonthlyData = monthlySeries.some(
    (m) => Number(m?.income || 0) > 0 || Number(m?.expenses || 0) > 0
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* 1. Income vs Expenses Grouped Bar Chart */}
      <div className="xl:col-span-7 dt-card p-6">
        <h3 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
          Income vs Expenses
        </h3>
        <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 mb-4">
          Daily cash-flow comparison for the selected period
        </p>
        {dailySeries.length === 0 ? (
          <ChartEmpty message="No income or expense records in this period yet." />
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tickFormatter={formatShortINR} tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip content={<CurrencyTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="income" name="Income" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={24} />
                <Bar dataKey="expenses" name="Expenses" fill="#EF4444" radius={[6, 6, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 2. Category-wise Expenditure Donut Chart */}
      <div className="xl:col-span-5 dt-card p-6">
        <h3 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
          Category-wise Expenditure
        </h3>
        <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 mb-4">
          Where your money went in the selected period
        </p>
        {categoryExpenses.length === 0 ? (
          <ChartEmpty message="No expense categories recorded in this period." />
        ) : (
          <>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryExpenses}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {categoryExpenses.map((entry, idx) => (
                      <Cell key={entry.name} fill={EXPENSE_CHART_COLORS[idx % EXPENSE_CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CurrencyTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap justify-center gap-x-3.5 gap-y-1.5 mt-3">
              {categoryExpenses.slice(0, 8).map((c, idx) => (
                <span key={c.name} className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-[#94A3B8]">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: EXPENSE_CHART_COLORS[idx % EXPENSE_CHART_COLORS.length] }}
                  />
                  {c.name} ({formatShortINR(c.value)})
                </span>
              ))}
            </div>
          </>
        )}
      </div>

      {/* 3. Daily Spending Trend Line Chart */}
      <div className="xl:col-span-6 dt-card p-6">
        <h3 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
          Daily Spending Trend
        </h3>
        <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 mb-4">
          Day-to-day expenditure movement
        </p>
        {dailySeries.length === 0 ? (
          <ChartEmpty message="Record expenses to visualize your daily spending trend." />
        ) : (
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tickFormatter={formatShortINR} tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip content={<CurrencyTooltip />} />
                <Line
                  type="monotone"
                  dataKey="expenses"
                  name="Expenses"
                  stroke="#EF4444"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#EF4444' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 4. Yearly Financial Performance Chart */}
      <div className="xl:col-span-6 dt-card p-6">
        <h3 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
          Yearly Financial Performance
        </h3>
        <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 mb-4">
          Annual cash-flow income, expenses, and net profit/loss
        </p>
        {yearlySeries.length === 0 ? (
          <ChartEmpty message="Yearly performance will appear once transactions are logged." />
        ) : (
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearlySeries} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tickFormatter={formatShortINR} tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip content={<CurrencyTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="income" name="Income" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={26} />
                <Bar dataKey="expenses" name="Expenses" fill="#EF4444" radius={[6, 6, 0, 0]} maxBarSize={26} />
                <Bar dataKey="net" name="Net Cash-flow" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 5. Monthly Income & Expense Comparison (Jan–Dec) */}
      <div className="xl:col-span-12 dt-card p-6">
        <h3 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
          Monthly Income & Expense Comparison ({chartYear})
        </h3>
        <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 mb-4">
          Calendar months January to December (future-dated transactions excluded)
        </p>
        {!hasMonthlyData ? (
          <ChartEmpty message={`No transactions recorded for ${chartYear} yet.`} />
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tickFormatter={formatShortINR} tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip content={<CurrencyTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="income" name="Income" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={22} />
                <Bar dataKey="expenses" name="Expenses" fill="#EF4444" radius={[5, 5, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
