import { useMemo, useState } from 'react';
import { Minus, Plus, Printer, Trash2, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  formatVnd,
  type CafeTableRecord,
  type CategoryRecord,
  type MenuItemView,
  type OrderView,
} from '../shared/types.ts';

interface PosViewProps {
  categories: CategoryRecord[];
  items: MenuItemView[];
  tables: CafeTableRecord[];
  canCreateOrder: boolean;
  onOrderCreated: (order: OrderView) => void;
  onNotify: (msg: string, tone?: 'ok' | 'warn' | 'bad') => void;
}

export function PosView({
  categories,
  items,
  tables,
  canCreateOrder,
  onOrderCreated,
  onNotify,
}: PosViewProps) {
  const [selectedCat, setSelectedCat] = useState<number>(0);
  const [tableId, setTableId] = useState<number>(tables[0]?.id ?? 1);
  const [note, setNote] = useState('');
  const [cart, setCart] = useState<Record<number, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<OrderView | null>(null);

  const visibleItems = useMemo(
    () => items.filter((m) => (selectedCat === 0 ? true : m.categoryId === selectedCat)),
    [items, selectedCat],
  );

  const cartEntries = useMemo(
    () =>
      Object.entries(cart)
        .map(([idStr, qty]) => {
          const item = items.find((m) => m.id === Number(idStr));
          return item ? { item, qty } : null;
        })
        .filter((x): x is { item: MenuItemView; qty: number } => x !== null && x.qty > 0),
    [cart, items],
  );

  const totalAmount = cartEntries.reduce((s, e) => s + e.item.price * e.qty, 0);

  function addItem(item: MenuItemView) {
    if (!item.canMake) {
      onNotify(`${item.name}: ${item.outOfStockReasons[0] || 'Hết hàng'}`, 'warn');
      return;
    }
    setCart((prev) => ({ ...prev, [item.id]: (prev[item.id] ?? 0) + 1 }));
  }

  function changeQty(id: number, delta: number) {
    setCart((prev) => {
      const next = (prev[id] ?? 0) + delta;
      if (next <= 0) {
        const clone = { ...prev };
        delete clone[id];
        return clone;
      }
      return { ...prev, [id]: next };
    });
  }

  async function handleCheckout() {
    if (!cartEntries.length) return;
    setSubmitting(true);
    try {
      const data = await apiFetch<{ order: OrderView }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          tableId,
          note: note.trim(),
          items: cartEntries.map((e) => ({ menuItemId: e.item.id, qty: e.qty })),
        }),
      });
      setCart({});
      setNote('');
      setInvoiceOrder(data.order);
      onOrderCreated(data.order);
      onNotify(`Đã tạo đơn ${data.order.orderCode} và gửi tới quầy pha chế.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể tạo đơn hàng.', 'bad');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid lg:grid-cols-12 gap-5 items-start">
      {/* Menu selection */}
      <section className="lg:col-span-8 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-bold font-display">Thực đơn bán hàng</h2>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCat(0)}
              className={`h-9 px-3.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedCat === 0
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg)] border border-[var(--line)] hover:border-[var(--accent)]'
              }`}
            >
              Tất cả
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={`h-9 px-3.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedCat === cat.id
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg)] border border-[var(--line)] hover:border-[var(--accent)]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {visibleItems.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => addItem(m)}
              disabled={!m.canMake || !canCreateOrder}
              className={`min-h-[120px] p-3.5 rounded-xl border text-center flex flex-col items-center justify-center gap-1 transition-all ${
                m.canMake && canCreateOrder
                  ? 'bg-[var(--bg)] border-[var(--line)] hover:border-[var(--accent)] active:scale-[0.98]'
                  : 'bg-[var(--surface-alt)] border-[var(--line)] opacity-55 cursor-not-allowed'
              }`}
            >
              <span className="text-3xl leading-none mb-1" aria-hidden="true">
                {m.emoji}
              </span>
              <span className="font-semibold text-sm leading-snug">{m.name}</span>
              <span className={`font-mono-num text-xs font-medium ${m.canMake ? 'text-[var(--accent)]' : 'text-[var(--bad)]'}`}>
                {m.canMake ? formatVnd(m.price) : 'Hết hàng'}
              </span>
              {!m.canMake && m.outOfStockReasons[0] && (
                <span className="text-[11px] text-[var(--bad)] line-clamp-1">
                  {m.outOfStockReasons[0]}
                </span>
              )}
            </button>
          ))}
        </div>
      </section>

      {/* Order cart */}
      <aside className="lg:col-span-4 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 lg:sticky lg:top-20 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold font-display">Đơn hiện tại</h2>
          {cartEntries.length > 0 && (
            <button
              type="button"
              onClick={() => setCart({})}
              className="text-xs text-[var(--bad)] inline-flex items-center gap-1 hover:underline"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa giỏ
            </button>
          )}
        </div>

        <div>
          <label htmlFor="pos-table" className="block text-xs font-medium text-[var(--muted)] mb-1">
            Chọn bàn / Mang đi
          </label>
          <select
            id="pos-table"
            value={tableId}
            onChange={(e) => setTableId(Number(e.target.value))}
            className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] font-medium"
          >
            {tables.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label} · {t.zone} ({t.status === 'serving' ? 'Đang phục vụ' : t.status === 'waiting_payment' ? 'Chờ thanh toán' : 'Trống'})
              </option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-[var(--line)] min-h-[120px] max-h-[300px] overflow-y-auto">
          {cartEntries.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--muted)]">
              Chạm vào món bên trái để thêm vào đơn.
            </p>
          ) : (
            cartEntries.map(({ item, qty }) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{item.name}</div>
                  <div className="text-xs text-[var(--muted)] font-mono-num">
                    {formatVnd(item.price)} × {qty} = {formatVnd(item.price * qty)}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => changeQty(item.id, -1)}
                    className="w-9 h-9 rounded-lg border border-[var(--line)] bg-[var(--bg)] flex items-center justify-center hover:border-[var(--accent)]"
                    aria-label="Giảm số lượng"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-7 text-center font-mono-num text-sm font-semibold">{qty}</span>
                  <button
                    type="button"
                    onClick={() => changeQty(item.id, 1)}
                    className="w-9 h-9 rounded-lg border border-[var(--line)] bg-[var(--bg)] flex items-center justify-center hover:border-[var(--accent)]"
                    aria-label="Tăng số lượng"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div>
          <label htmlFor="pos-note" className="block text-xs font-medium text-[var(--muted)] mb-1">
            Ghi chú pha chế
          </label>
          <input
            id="pos-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ví dụ: Ít đá, 50% đường..."
            className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
          />
        </div>

        <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between">
          <span className="font-semibold">Tổng cộng</span>
          <span className="text-xl font-bold font-mono-num text-[var(--accent)]">
            {formatVnd(totalAmount)}
          </span>
        </div>

        <button
          type="button"
          disabled={!canCreateOrder || cartEntries.length === 0 || submitting}
          onClick={handleCheckout}
          className="w-full h-12 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold transition-colors disabled:opacity-45"
        >
          {submitting ? 'Đang gửi đơn...' : 'Xác nhận & gửi pha chế'}
        </button>
      </aside>

      {/* Printable Invoice Modal */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl max-w-sm w-full p-6 space-y-4 print-invoice">
            <div className="flex items-center justify-between no-print">
              <h3 className="font-bold font-display text-lg">Hóa đơn tạm tính</h3>
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                className="p-1.5 rounded-lg hover:bg-[var(--surface-alt)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-center border-b border-dashed border-[var(--line)] pb-3">
              <div className="text-xl font-bold font-display">Living Café</div>
              <div className="text-xs text-[var(--muted)]">
                Mã đơn: {invoiceOrder.orderCode} · {invoiceOrder.tableLabel}
              </div>
              <div className="text-xs text-[var(--muted)] font-mono-num">
                {new Date(invoiceOrder.createdAt).toLocaleString('vi-VN')}
              </div>
            </div>

            <div className="space-y-2 border-b border-dashed border-[var(--line)] pb-3 text-sm">
              {invoiceOrder.items.map((it) => (
                <div key={it.id} className="flex justify-between gap-2">
                  <span>
                    {it.itemNameSnapshot} × {it.qty}
                  </span>
                  <span className="font-mono-num">{formatVnd(it.lineTotal)}</span>
                </div>
              ))}
              {invoiceOrder.note && (
                <p className="text-xs text-[var(--muted)] pt-1">Ghi chú: {invoiceOrder.note}</p>
              )}
            </div>

            <div className="flex justify-between font-bold text-base">
              <span>Tổng thanh toán</span>
              <span className="font-mono-num">{formatVnd(invoiceOrder.totalAmount)}</span>
            </div>

            <p className="text-center text-xs text-[var(--muted)]">
              Cảm ơn quý khách đã ghé Living Café!
            </p>

            <div className="flex gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 h-11 rounded-xl bg-[var(--accent)] text-white font-semibold inline-flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                In hóa đơn
              </button>
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                className="h-11 px-4 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-medium"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
