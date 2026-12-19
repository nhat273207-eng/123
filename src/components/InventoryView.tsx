import { useState } from 'react';
import { AlertTriangle, ClipboardCheck, PackagePlus } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  formatVnd,
  type IngredientRecord,
  type StockReceiptView,
} from '../shared/types.ts';

interface InventoryViewProps {
  ingredients: IngredientRecord[];
  receipts: StockReceiptView[];
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'warn' | 'bad') => void;
}

export function InventoryView({ ingredients, receipts, onRefresh, onNotify }: InventoryViewProps) {
  const [supplierName, setSupplierName] = useState('Nhà cung cấp tổng hợp');
  const [note, setNote] = useState('');
  const [ingredientId, setIngredientId] = useState<number>(ingredients[0]?.id ?? 1);
  const [qty, setQty] = useState<number>(500);
  const [unitCost, setUnitCost] = useState<number>(ingredients[0]?.avgUnitCost ?? 300);
  const [submitting, setSubmitting] = useState(false);

  const [auditTarget, setAuditTarget] = useState<IngredientRecord | null>(null);
  const [actualQty, setActualQty] = useState<number>(0);
  const [auditReason, setAuditReason] = useState('Kiểm kê thực tế cuối ca');

  async function handleCreateReceipt(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/inventory/receipts', {
        method: 'POST',
        body: JSON.stringify({
          supplierName,
          note,
          items: [{ ingredientId, qty: Number(qty), unitCost: Number(unitCost) }],
        }),
      });
      setNote('');
      onNotify('Đã lập phiếu nhập kho, cộng tồn và tự động ghi khoản chi.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi lập phiếu nhập kho.', 'bad');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAuditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!auditTarget) return;
    try {
      await apiFetch(`/api/inventory/${auditTarget.id}/audit`, {
        method: 'POST',
        body: JSON.stringify({ actualQty: Number(actualQty), reason: auditReason }),
      });
      onNotify(`Đã cập nhật kiểm kho "${auditTarget.name}" và ghi nhật ký thao tác.`);
      setAuditTarget(null);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi kiểm kho.', 'bad');
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Stock list */}
        <section className="lg:col-span-7 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-lg font-bold font-display">Tồn kho nguyên liệu</h2>
            <p className="text-xs text-[var(--muted)]">
              Kho tự trừ theo công thức khi hoàn tất đơn · Dưới mức tối thiểu sẽ cảnh báo ngay trên Living Café
            </p>
          </div>

          <div className="space-y-4">
            {ingredients.map((ing) => {
              const low = ing.stockQty < ing.minStockQty;
              const pct = Math.min(100, Math.round((ing.stockQty / Math.max(1, ing.minStockQty * 3.5)) * 100));
              return (
                <div key={ing.id} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div className="flex items-center gap-2 font-medium">
                      <span>{ing.name}</span>
                      {low && (
                        <span className="inline-flex items-center gap-1 text-xs text-[var(--bad)] font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Sắp hết
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num">
                        <b>{ing.stockQty}</b> {ing.unit}{' '}
                        <span className="text-xs text-[var(--muted)]">
                          (tối thiểu {ing.minStockQty})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAuditTarget(ing);
                          setActualQty(ing.stockQty);
                        }}
                        className="text-xs text-[var(--accent)] hover:underline inline-flex items-center gap-1"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        Kiểm kho
                      </button>
                    </div>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--line)] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${low ? 'bg-[var(--bad)]' : 'bg-[var(--ok)]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[var(--muted)] font-mono-num">
                    Giá vốn TB: {formatVnd(ing.avgUnitCost)} / {ing.unit}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Quick stock receipt */}
        <section className="lg:col-span-5 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <PackagePlus className="w-5 h-5 text-[var(--accent)]" />
            <h2 className="text-lg font-bold font-display">Lập phiếu nhập kho</h2>
          </div>

          <form onSubmit={handleCreateReceipt} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                Nguyên liệu nhập
              </label>
              <select
                value={ingredientId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setIngredientId(id);
                  const found = ingredients.find((i) => i.id === id);
                  if (found) setUnitCost(found.avgUnitCost);
                }}
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)]"
              >
                {ingredients.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({i.unit})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">Số lượng</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                  className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--muted)] mb-1">Đơn giá nhập (đ)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={unitCost}
                  onChange={(e) => setUnitCost(Number(e.target.value))}
                  className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">Nhà cung cấp</label>
              <input
                type="text"
                required
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">Ghi chú phiếu</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Lô hàng mới, ngày sản xuất..."
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)]"
              />
            </div>

            <div className="pt-2 flex justify-between text-sm font-semibold">
              <span>Tổng tiền nhập</span>
              <span className="font-mono-num text-[var(--accent)]">
                {formatVnd(Number(qty || 0) * Number(unitCost || 0))}
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold transition-colors disabled:opacity-50"
            >
              {submitting ? 'Đang ghi phiếu...' : 'Xác nhận nhập kho'}
            </button>
          </form>
        </section>
      </div>

      {/* Receipt history */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
        <h3 className="font-bold font-display mb-3">Lịch sử phiếu nhập kho</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[var(--muted)] border-b border-[var(--line)]">
              <tr>
                <th className="py-2 pr-4 font-medium">Mã phiếu</th>
                <th className="py-2 pr-4 font-medium">Ngày</th>
                <th className="py-2 pr-4 font-medium">Nhà cung cấp</th>
                <th className="py-2 pr-4 font-medium">Chi tiết</th>
                <th className="py-2 text-right font-medium">Tổng tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {receipts.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-4 font-mono-num font-medium">{r.receiptCode}</td>
                  <td className="py-2.5 pr-4 font-mono-num text-[var(--muted)]">{r.receiptDate}</td>
                  <td className="py-2.5 pr-4">{r.supplierName}</td>
                  <td className="py-2.5 pr-4 text-[var(--muted)]">
                    {r.items.map((i) => `${i.ingredientName}: +${i.qty}${i.unit}`).join(', ')}
                  </td>
                  <td className="py-2.5 text-right font-mono-num font-medium">
                    {formatVnd(r.totalCost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Audit modal */}
      {auditTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAuditSubmit}
            className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl max-w-sm w-full p-6 space-y-4"
          >
            <h3 className="font-bold font-display text-lg">Kiểm kho: {auditTarget.name}</h3>
            <p className="text-sm text-[var(--muted)] font-mono-num">
              Số trên hệ thống: {auditTarget.stockQty} {auditTarget.unit}
            </p>
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                Số lượng thực tế ({auditTarget.unit})
              </label>
              <input
                type="number"
                min={0}
                required
                value={actualQty}
                onChange={(e) => setActualQty(Number(e.target.value))}
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">Lý do điều chỉnh</label>
              <input
                type="text"
                required
                value={auditReason}
                onChange={(e) => setAuditReason(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)]"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 h-11 rounded-xl bg-[var(--accent)] text-white font-semibold"
              >
                Lưu điều chỉnh
              </button>
              <button
                type="button"
                onClick={() => setAuditTarget(null)}
                className="h-11 px-4 rounded-xl border border-[var(--line)] bg-[var(--bg)]"
              >
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
