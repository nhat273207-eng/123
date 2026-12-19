import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatVnd, type LivingCafeHealth, type OrderView } from '../shared/types.ts';

interface BaristaViewProps {
  orders: OrderView[];
  lowStockItems: { id: number; name: string; stockQty: number; minStockQty: number; unit: string }[];
  canComplete: boolean;
  canCancel: boolean;
  onOrderCompleted: (order: OrderView, health: LivingCafeHealth, lowStock: { id: number; name: string; stockQty: number; minStockQty: number; unit: string }[]) => void;
  onOrdersRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'warn' | 'bad') => void;
}

export function BaristaView({
  orders,
  lowStockItems,
  canComplete,
  canCancel,
  onOrderCompleted,
  onOrdersRefresh,
  onNotify,
}: BaristaViewProps) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const pending = orders.filter((o) => o.status === 'pending' || o.status === 'preparing');
  const recentCompleted = orders.filter((o) => o.status === 'completed').slice(0, 8);

  async function completeOrder(order: OrderView) {
    setBusyId(order.id);
    try {
      const res = await apiFetch<{
        order: OrderView;
        health: LivingCafeHealth;
        lowStock: { id: number; name: string; stockQty: number; minStockQty: number; unit: string }[];
      }>(`/api/orders/${order.id}/complete`, { method: 'POST' });
      onOrderCompleted(res.order, res.health, res.lowStock);
      onNotify(
        `Đã hoàn tất đơn ${res.order.orderCode} (trừ kho theo công thức & cập nhật Living Café).`,
      );
      if (res.lowStock.length > 0) {
        onNotify(
          `Cảnh báo kho: ${res.lowStock.map((i) => i.name).join(', ')} dưới mức tối thiểu!`,
          'warn',
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể hoàn tất đơn.', 'bad');
    } finally {
      setBusyId(null);
    }
  }

  async function cancelOrder(order: OrderView) {
    setBusyId(order.id);
    try {
      await apiFetch(`/api/orders/${order.id}/cancel`, { method: 'POST' });
      onOrdersRefresh();
      onNotify(`Đã hủy đơn ${order.orderCode}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể hủy đơn.', 'bad');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      {lowStockItems.length > 0 && (
        <div className="rounded-2xl border border-[var(--bad)]/40 bg-[var(--bad)]/10 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[var(--bad)] shrink-0 mt-0.5" />
          <div className="text-sm">
            <div className="font-semibold text-[var(--bad)]">
              Cảnh báo nguyên liệu sắp hết
            </div>
            <p className="text-[var(--ink)] mt-0.5">
              {lowStockItems.map((i) => `${i.name} (${i.stockQty}/${i.minStockQty} ${i.unit})`).join(' · ')}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold font-display">Hàng đợi pha chế</h2>
          <p className="text-sm text-[var(--muted)]">
            {pending.length} đơn đang chờ · tự động nhận đơn mới theo thời gian thực qua WebSocket
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className="h-10 px-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm font-medium hover:border-[var(--accent)]"
        >
          {showHistory ? 'Ẩn đơn đã hoàn tất' : 'Xem đơn vừa hoàn tất'}
        </button>
      </div>

      {pending.length === 0 ? (
        <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-10 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-[var(--ok)] mx-auto" />
          <h3 className="font-bold font-display text-lg">Không có đơn chờ pha chế</h3>
          <p className="text-sm text-[var(--muted)]">
            Khi thu ngân tạo đơn mới từ màn hình Bán hàng, đơn sẽ xuất hiện ngay tại đây.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {pending.map((order) => {
            const elapsedMins = Math.max(
              0,
              Math.floor((Date.now() - new Date(order.createdAt).getTime()) / 60000),
            );
            return (
              <article
                key={order.id}
                className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold font-display text-lg">
                        {order.orderCode} · {order.tableLabel}
                      </h3>
                      <p className="text-xs text-[var(--muted)] flex items-center gap-1 mt-0.5 font-mono-num">
                        <Clock className="w-3.5 h-3.5" />
                        Chờ {elapsedMins} phút · Tạo bởi {order.createdByName}
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-[var(--line)] border-t border-b border-[var(--line)]">
                    {order.items.map((it) => (
                      <div key={it.id} className="py-2 flex items-center justify-between text-sm">
                        <span className="font-medium">{it.itemNameSnapshot}</span>
                        <span className="font-mono-num font-bold">× {it.qty}</span>
                      </div>
                    ))}
                  </div>

                  {order.note && (
                    <p className="text-sm bg-[var(--accent-soft)] rounded-xl px-3 py-2 text-[var(--ink)]">
                      Ghi chú: {order.note}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs text-[var(--muted)] font-mono-num">
                    <span>Giá trị đơn</span>
                    <span>{formatVnd(order.totalAmount)}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={!canComplete || busyId === order.id}
                      onClick={() => completeOrder(order)}
                      className="flex-1 h-12 rounded-xl bg-[var(--ok)] text-white font-semibold hover:opacity-95 transition-opacity disabled:opacity-45"
                    >
                      {busyId === order.id ? 'Đang xử lý...' : 'Hoàn tất món'}
                    </button>
                    {canCancel && (
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => cancelOrder(order)}
                        className="h-12 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--bad)] hover:border-[var(--bad)]"
                        aria-label="Hủy đơn"
                      >
                        <XCircle className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showHistory && (
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
          <h3 className="font-bold font-display mb-3">Đơn vừa hoàn tất</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-[var(--muted)] border-b border-[var(--line)]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Mã đơn</th>
                  <th className="py-2 pr-4 font-medium">Bàn</th>
                  <th className="py-2 pr-4 font-medium">Món</th>
                  <th className="py-2 text-right font-medium">Doanh thu</th>
                  <th className="py-2 pl-4 text-right font-medium">Lợi nhuận gộp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {recentCompleted.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-4 font-mono-num font-medium">{o.orderCode}</td>
                    <td className="py-2.5 pr-4">{o.tableLabel}</td>
                    <td className="py-2.5 pr-4 text-[var(--muted)]">
                      {o.items.map((i) => `${i.itemNameSnapshot} ×${i.qty}`).join(', ')}
                    </td>
                    <td className="py-2.5 text-right font-mono-num">{formatVnd(o.totalAmount)}</td>
                    <td className="py-2.5 pl-4 text-right font-mono-num text-[var(--ok)]">
                      {formatVnd(o.profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
