import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../lib/api.ts';
import {
  formatVnd,
  type ExpenseCategory,
  type ExpenseView,
  type ReportSummary,
} from '../shared/types.ts';

interface ReportsViewProps {
  report: ReportSummary | null;
  expenses: ExpenseView[];
  range: 'day' | 'week' | 'month';
  onChangeRange: (r: 'day' | 'week' | 'month') => void;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'warn' | 'bad') => void;
}

export function ReportsView({
  report,
  expenses,
  range,
  onChangeRange,
  onRefresh,
  onNotify,
}: ReportsViewProps) {
  const [category, setCategory] = useState<ExpenseCategory>('utility');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState(250000);
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/finance/expenses', {
        method: 'POST',
        body: JSON.stringify({ category, description, amount: Number(amount), expenseDate }),
      });
      setDescription('');
      onNotify('Đã ghi nhận khoản chi mới.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi thêm khoản chi.', 'bad');
    }
  }

  if (!report) {
    return (
      <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-8 text-center text-[var(--muted)]">
        Đang tổng hợp báo cáo tài chính...
      </div>
    );
  }

  const kpis = [
    { label: 'Doanh thu', val: formatVnd(report.revenue), sub: `${report.ordersCompleted} đơn hoàn tất` },
    { label: 'Giá vốn nguyên liệu', val: formatVnd(report.costOfGoods), sub: `Hao hụt ước tính ${formatVnd(report.wasteEstimate)}` },
    { label: 'Lợi nhuận gộp', val: formatVnd(report.grossProfit), sub: `TB đơn ${formatVnd(report.avgOrderValue)}` },
    { label: 'Lợi nhuận ròng', val: formatVnd(report.netProfit), sub: `Tổng chi phí ${formatVnd(report.expensesTotal)}` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold font-display">Thu chi & Báo cáo</h2>
          <p className="text-sm text-[var(--muted)]">
            Phân tích doanh thu, lợi nhuận, giá vốn và món bán chạy theo thời gian thực
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surface)] border border-[var(--line)]">
          {(
            [
              ['day', 'Hôm nay'],
              ['week', '7 ngày'],
              ['month', '30 ngày'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onChangeRange(val)}
              className={`h-9 px-3.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                range === val ? 'bg-[var(--accent)] text-white' : 'hover:bg-[var(--surface-alt)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4"
          >
            <div className="text-xs text-[var(--muted)]">{k.label}</div>
            <div className="text-2xl font-bold font-mono-num mt-1">{k.val}</div>
            <div className="text-xs text-[var(--muted)] mt-1">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
          <h3 className="font-bold font-display mb-4">Biểu đồ Doanh thu & Lợi nhuận</h3>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={report.series}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                <XAxis dataKey="label" stroke="var(--muted)" fontSize={12} />
                <YAxis
                  stroke="var(--muted)"
                  fontSize={12}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(v) => formatVnd(Number(v ?? 0))}
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--line)',
                    borderRadius: 12,
                    color: 'var(--ink)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Doanh thu"
                  stroke="#d9822b"
                  fill="#d9822b"
                  fillOpacity={0.22}
                  strokeWidth={2.5}
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  name="Lợi nhuận gộp"
                  stroke="#4f8a3c"
                  fill="#4f8a3c"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
          <h3 className="font-bold font-display mb-4">Món bán chạy nhất</h3>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.topItems} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                <XAxis type="number" stroke="var(--muted)" fontSize={12} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={115}
                  stroke="var(--muted)"
                  fontSize={12}
                />
                <Tooltip
                  formatter={(v) => `${v ?? 0} ly`}
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--line)',
                    borderRadius: 12,
                    color: 'var(--ink)',
                  }}
                />
                <Bar dataKey="qty" name="Số lượng" fill="#6b3f26" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Expense ledger + form */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
          <h3 className="font-bold font-display mb-3">Sổ khoản chi gần đây</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-[var(--muted)] border-b border-[var(--line)]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Ngày</th>
                  <th className="py-2 pr-3 font-medium">Loại</th>
                  <th className="py-2 pr-3 font-medium">Diễn giải</th>
                  <th className="py-2 text-right font-medium">Số tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {expenses.slice(0, 12).map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 pr-3 font-mono-num text-xs text-[var(--muted)] whitespace-nowrap">
                      {e.expenseDate}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {e.category === 'import'
                        ? 'Nhập hàng'
                        : e.category === 'salary'
                          ? 'Lương'
                          : e.category === 'utility'
                            ? 'Điện nước'
                            : 'Chi khác'}
                    </td>
                    <td className="py-2.5 pr-3">{e.description}</td>
                    <td className="py-2.5 text-right font-mono-num font-medium whitespace-nowrap">
                      {formatVnd(e.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
          <h3 className="font-bold font-display mb-3">Ghi nhận khoản chi mới</h3>
          <form onSubmit={handleAddExpense} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">Loại chi phí</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)]"
              >
                <option value="utility">Điện nước & internet</option>
                <option value="salary">Lương nhân viên</option>
                <option value="import">Nhập nguyên liệu lẻ</option>
                <option value="other">Chi phí khác</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">Diễn giải</label>
              <input
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ví dụ: Tiền điện tháng 12"
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">Số tiền (đ)</label>
                <input
                  type="number"
                  min={1000}
                  required
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">Ngày chi</label>
                <input
                  type="date"
                  required
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-[var(--accent)] text-white font-semibold"
            >
              Lưu khoản chi
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
