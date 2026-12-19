import { apiFetch } from '../lib/api.ts';
import { formatVnd, type CafeTableRecord, type TableStatus } from '../shared/types.ts';

interface TablesViewProps {
  tables: CafeTableRecord[];
  canUpdate: boolean;
  onUpdated: (tables: CafeTableRecord[]) => void;
  onNotify: (msg: string, tone?: 'ok' | 'warn' | 'bad') => void;
}

const STATUS_META: Record<TableStatus, { label: string; style: string }> = {
  empty: {
    label: 'Trống',
    style: 'border-[var(--line)] bg-[var(--surface)]',
  },
  serving: {
    label: 'Đang phục vụ',
    style: 'border-[var(--accent)] bg-[var(--accent-soft)]',
  },
  waiting_payment: {
    label: 'Chờ thanh toán',
    style: 'border-[var(--warn)] bg-amber-100/60 dark:bg-amber-950/50',
  },
};

export function TablesView({ tables, canUpdate, onUpdated, onNotify }: TablesViewProps) {
  const zones = Array.from(new Set(tables.map((t) => t.zone)));

  async function setStatus(id: number, status: TableStatus) {
    try {
      const data = await apiFetch<{ tables: CafeTableRecord[] }>(`/api/tables/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onUpdated(data.tables);
      onNotify(`Đã cập nhật trạng thái bàn sang "${STATUS_META[status].label}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể đổi trạng thái bàn.', 'bad');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold font-display">Sơ đồ bàn</h2>
          <p className="text-sm text-[var(--muted)]">
            {tables.filter((t) => t.status === 'empty').length} bàn trống ·{' '}
            {tables.filter((t) => t.status === 'serving').length} đang phục vụ ·{' '}
            {tables.filter((t) => t.status === 'waiting_payment').length} chờ thanh toán
          </p>
        </div>
      </div>

      {zones.map((zone) => (
        <section key={zone} className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--muted)]">{zone}</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {tables
              .filter((t) => t.zone === zone)
              .map((table) => {
                const meta = STATUS_META[table.status];
                return (
                  <div
                    key={table.id}
                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${meta.style}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold font-display text-lg">{table.label}</span>
                        <span className="text-xs font-medium text-[var(--muted)]">
                          {table.capacity} ghế
                        </span>
                      </div>
                      <div className="text-sm font-medium mt-1">
                        {meta.label}
                        {table.activeOrdersCount ? (
                          <span className="text-[var(--muted)] font-mono-num">
                            {' '}· {table.activeOrdersCount} đơn · {formatVnd(table.activeOrderTotal ?? 0)}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {canUpdate && (
                      <div className="flex gap-1.5 pt-2 border-t border-[var(--line)]">
                        {(['empty', 'serving', 'waiting_payment'] as TableStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={table.status === st}
                            onClick={() => setStatus(table.id, st)}
                            className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-colors ${
                              table.status === st
                                ? 'bg-[var(--ink)] text-[var(--surface)] border-[var(--ink)] cursor-default'
                                : 'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--accent)]'
                            }`}
                          >
                            {st === 'empty' ? 'Trống' : st === 'serving' ? 'Phục vụ' : 'Tính tiền'}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}
