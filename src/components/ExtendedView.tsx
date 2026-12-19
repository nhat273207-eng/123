import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CloudSun, FlaskConical, QrCode } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  formatVnd,
  type CoffeeLotRecord,
  type DemandForecastRow,
  type MenuItemView,
  type RecipeExperimentView,
  type WeatherType,
} from '../shared/types.ts';

interface ExtendedViewProps {
  isStaffManager: boolean;
  menuItems?: MenuItemView[];
  onNotify: (msg: string, tone?: 'ok' | 'warn' | 'bad') => void;
}

const WEATHER_LABELS: Record<WeatherType, string> = {
  sunny: 'Nắng đẹp',
  hot: 'Nắng nóng',
  cloudy: 'Nhiều mây',
  rainy: 'Mưa',
  cool: 'Se lạnh',
};

function LotQrCard({ lot, onSelect }: { lot: CoffeeLotRecord; onSelect: () => void }) {
  const [qrSvg, setQrSvg] = useState<string>('');

  useEffect(() => {
    const url = `${window.location.origin}/?lot=${encodeURIComponent(lot.lotCode)}`;
    QRCode.toDataURL(url, { width: 150, margin: 1, color: { dark: '#3b2314', light: '#fffdf9' } })
      .then(setQrSvg)
      .catch(() => setQrSvg(''));
  }, [lot.lotCode]);

  return (
    <article className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-mono-num text-[var(--accent)] font-semibold">
            {lot.lotCode}
          </div>
          <h3 className="font-bold font-display text-lg mt-0.5">{lot.name}</h3>
          <p className="text-xs text-[var(--muted)] mt-0.5">{lot.origin}</p>
        </div>
        {qrSvg && (
          <img
            src={qrSvg}
            alt={`Mã QR truy xuất lô ${lot.lotCode}`}
            className="w-20 h-20 rounded-lg border border-[var(--line)] bg-white p-1 shrink-0"
          />
        )}
      </div>
      <div className="text-xs space-y-1 text-[var(--muted)] border-t border-[var(--line)] pt-2.5">
        <div>Nông trại: <b className="text-[var(--ink)]">{lot.farm}</b></div>
        <div>Ngày rang: <b className="text-[var(--ink)] font-mono-num">{lot.roastDate}</b> · {lot.roastLevel}</div>
        <div>Sơ chế: <b className="text-[var(--ink)]">{lot.processMethod}</b></div>
        <div>Hương vị: {lot.tastingNotes}</div>
      </div>
      <button
        type="button"
        onClick={onSelect}
        className="h-9 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs font-medium hover:border-[var(--accent)]"
      >
        Xem phiếu truy xuất nguồn gốc
      </button>
    </article>
  );
}

export function ExtendedView({ isStaffManager, menuItems = [], onNotify }: ExtendedViewProps) {
  const [subTab, setSubTab] = useState<'qr' | 'forecast' | 'lab'>(isStaffManager ? 'forecast' : 'qr');
  const [lots, setLots] = useState<CoffeeLotRecord[]>([]);
  const [activeLot, setActiveLot] = useState<CoffeeLotRecord | null>(null);

  const [weatherSim, setWeatherSim] = useState<WeatherType>('hot');
  const [holidaySim, setHolidaySim] = useState<boolean>(false);
  const [forecast, setForecast] = useState<DemandForecastRow[]>([]);

  const [experiments, setExperiments] = useState<RecipeExperimentView[]>([]);
  const [expMenuId, setExpMenuId] = useState<number>(menuItems[0]?.id ?? 1);
  const [expHypothesis, setExpHypothesis] = useState('');
  const [expTarget, setExpTarget] = useState(25);

  const [newLotCode, setNewLotCode] = useState('');
  const [newLotName, setNewLotName] = useState('');
  const [newLotOrigin, setNewLotOrigin] = useState('Đà Lạt, Lâm Đồng');
  const [newLotFarm, setNewLotFarm] = useState('Nông trại Xanh');
  const [newLotNotes, setNewLotNotes] = useState('Caramel · Hoa cam · Sô-cô-la');

  async function loadLots() {
    try {
      const res = await apiFetch<{ lots: CoffeeLotRecord[] }>('/api/public/lots');
      setLots(res.lots);
      const paramLot = new URLSearchParams(window.location.search).get('lot');
      if (paramLot) {
        const match = res.lots.find((l) => l.lotCode.toUpperCase() === paramLot.toUpperCase());
        if (match) {
          setActiveLot(match);
          setSubTab('qr');
        }
      }
    } catch {
      onNotify('Không tải được danh sách lô hạt.', 'bad');
    }
  }

  async function loadForecast(w = weatherSim, h = holidaySim) {
    if (!isStaffManager) return;
    try {
      const res = await apiFetch<{ rows: DemandForecastRow[] }>(
        `/api/forecast?weather=${w}&holiday=${h}`,
      );
      setForecast(res.rows);
    } catch {
      onNotify('Không tải được dự báo nhu cầu.', 'bad');
    }
  }

  async function loadExperiments() {
    if (!isStaffManager) return;
    try {
      const res = await apiFetch<{ experiments: RecipeExperimentView[] }>('/api/experiments');
      setExperiments(res.experiments);
    } catch {
      onNotify('Không tải được phòng thí nghiệm công thức.', 'bad');
    }
  }

  useEffect(() => {
    void loadLots();
    if (isStaffManager) {
      void loadForecast();
      void loadExperiments();
    }
  }, [isStaffManager]);

  async function handleCreateLot(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/lots', {
        method: 'POST',
        body: JSON.stringify({
          lotCode: newLotCode,
          name: newLotName,
          origin: newLotOrigin,
          farm: newLotFarm,
          roastLevel: 'Medium (Rang vừa)',
          roastDate: new Date().toISOString().slice(0, 10),
          processMethod: 'Honey Process',
          tastingNotes: newLotNotes,
        }),
      });
      setNewLotCode('');
      setNewLotName('');
      onNotify('Đã thêm lô hạt cà phê và tạo mã QR mới.');
      await loadLots();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi tạo lô hạt.', 'bad');
    }
  }

  async function handleCreateExperiment(e: React.FormEvent) {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);
    const end = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    try {
      await apiFetch('/api/experiments', {
        method: 'POST',
        body: JSON.stringify({
          menuItemId: expMenuId,
          hypothesis: expHypothesis,
          startDate: today,
          endDate: end,
          targetOrders: Number(expTarget),
        }),
      });
      setExpHypothesis('');
      onNotify('Đã mở đợt thử nghiệm công thức mới.');
      await loadExperiments();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi tạo thử nghiệm.', 'bad');
    }
  }

  async function updateExpStatus(id: number, status: 'testing' | 'promoted' | 'archived') {
    try {
      await apiFetch(`/api/experiments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify('Đã cập nhật kết quả thử nghiệm công thức.');
      await loadExperiments();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể cập nhật.', 'bad');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold font-display">
            {isStaffManager ? 'Dự báo, Truy xuất QR & Phòng thí nghiệm' : 'Truy xuất nguồn gốc lô hạt'}
          </h2>
          <p className="text-sm text-[var(--muted)]">
            {isStaffManager
              ? 'Công cụ mở rộng hỗ trợ nhập hàng thông minh, minh bạch nguồn gốc và thử món mới.'
              : 'Quét mã QR trên gói hạt tại quán để xem vùng trồng và ngày rang mới nhất.'}
          </p>
        </div>

        {isStaffManager && (
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surface)] border border-[var(--line)]">
            <button
              type="button"
              onClick={() => setSubTab('forecast')}
              className={`h-9 px-3 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                subTab === 'forecast' ? 'bg-[var(--accent)] text-white' : ''
              }`}
            >
              <CloudSun className="w-4 h-4" />
              Dự báo
            </button>
            <button
              type="button"
              onClick={() => setSubTab('qr')}
              className={`h-9 px-3 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                subTab === 'qr' ? 'bg-[var(--accent)] text-white' : ''
              }`}
            >
              <QrCode className="w-4 h-4" />
              Lô hạt QR
            </button>
            <button
              type="button"
              onClick={() => setSubTab('lab')}
              className={`h-9 px-3 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                subTab === 'lab' ? 'bg-[var(--accent)] text-white' : ''
              }`}
            >
              <FlaskConical className="w-4 h-4" />
              Thử món mới
            </button>
          </div>
        )}
      </div>

      {/* FORECAST */}
      {subTab === 'forecast' && isStaffManager && (
        <div className="space-y-5">
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-sm font-medium">Thời tiết hôm nay:</label>
              <select
                value={weatherSim}
                onChange={(e) => {
                  const w = e.target.value as WeatherType;
                  setWeatherSim(w);
                  void loadForecast(w, holidaySim);
                }}
                className="h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
              >
                {(Object.keys(WEATHER_LABELS) as WeatherType[]).map((w) => (
                  <option key={w} value={w}>
                    {WEATHER_LABELS[w]}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={holidaySim}
                  onChange={(e) => {
                    setHolidaySim(e.target.checked);
                    void loadForecast(weatherSim, e.target.checked);
                  }}
                />
                <span>Mô phỏng ngày lễ / sự kiện đông khách</span>
              </label>
            </div>
          </div>

          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-[var(--muted)] border-b border-[var(--line)] bg-[var(--bg)]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Ngày</th>
                    <th className="py-3 px-3 font-medium">Thời tiết</th>
                    <th className="py-3 px-3 font-medium">Dịp</th>
                    <th className="py-3 px-3 text-right font-medium">Dự kiến đơn</th>
                    <th className="py-3 px-3 text-right font-medium">Dự kiến DT</th>
                    <th className="py-3 px-4 text-right font-medium">Nhân sự gợi ý</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {forecast.map((row) => (
                    <tr key={row.date}>
                      <td className="py-2.5 px-4 font-mono-num font-medium whitespace-nowrap">
                        {row.dayLabel}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {WEATHER_LABELS[row.weatherType]} ({row.tempC}°C)
                      </td>
                      <td className="py-2.5 px-3 text-[var(--muted)]">
                        {row.holidayName || 'Ngày thường'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold">
                        {row.predictedOrders} đơn
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-[var(--accent)]">
                        {formatVnd(row.predictedRevenue)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num">
                        {row.recommendedStaff} người
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {forecast[0] && (
            <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
              <h3 className="font-bold font-display mb-3">
                Gợi ý chuẩn bị nguyên liệu cho ngày {forecast[0].dayLabel}
              </h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {forecast[0].ingredientNeeds.map((ing) => (
                  <div
                    key={ing.ingredientId}
                    className={`p-3.5 rounded-xl border ${
                      ing.shortage > 0
                        ? 'border-[var(--bad)]/50 bg-[var(--bad)]/5'
                        : 'border-[var(--line)] bg-[var(--bg)]'
                    }`}
                  >
                    <div className="font-semibold text-sm">{ing.name}</div>
                    <div className="text-xs font-mono-num text-[var(--muted)] mt-1">
                      Cần ~{ing.estimatedQty} {ing.unit} · Hiện có {ing.currentStock} {ing.unit}
                    </div>
                    {ing.shortage > 0 && (
                      <div className="text-xs font-semibold text-[var(--bad)] mt-1">
                        Nên nhập thêm {ing.shortage} {ing.unit}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* COFFEE LOTS QR */}
      {subTab === 'qr' && (
        <div className="space-y-5">
          {activeLot && (
            <div className="rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-5 flex flex-wrap justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-mono-num font-semibold text-[var(--accent)]">
                  Phiếu truy xuất nguồn gốc · {activeLot.lotCode}
                </div>
                <h3 className="text-xl font-bold font-display">{activeLot.name}</h3>
                <p className="text-sm">
                  Vùng trồng: <b>{activeLot.origin}</b> · Nông trại: <b>{activeLot.farm}</b>
                </p>
                <p className="text-sm">
                  Rang ngày <b className="font-mono-num">{activeLot.roastDate}</b> ({activeLot.roastLevel}) · Sơ chế {activeLot.processMethod}
                </p>
                <p className="text-sm text-[var(--muted)]">Hương vị nổi bật: {activeLot.tastingNotes}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveLot(null)}
                className="h-9 px-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] text-xs font-medium self-start"
              >
                Đóng
              </button>
            </div>
          )}

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {lots.map((lot) => (
              <LotQrCard key={lot.id} lot={lot} onSelect={() => setActiveLot(lot)} />
            ))}
          </div>

          {isStaffManager && (
            <form
              onSubmit={handleCreateLot}
              className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-3"
            >
              <h3 className="font-bold font-display">Thêm lô hạt mới & tạo mã QR</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  required
                  value={newLotCode}
                  onChange={(e) => setNewLotCode(e.target.value)}
                  placeholder="Mã lô (VD: DL-2026-04)"
                  className="h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num text-sm"
                />
                <input
                  required
                  value={newLotName}
                  onChange={(e) => setNewLotName(e.target.value)}
                  placeholder="Tên hạt cà phê"
                  className="h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
                />
                <input
                  required
                  value={newLotOrigin}
                  onChange={(e) => setNewLotOrigin(e.target.value)}
                  placeholder="Vùng trồng"
                  className="h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
                />
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  required
                  value={newLotFarm}
                  onChange={(e) => setNewLotFarm(e.target.value)}
                  placeholder="Nông trại"
                  className="h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
                />
                <input
                  required
                  value={newLotNotes}
                  onChange={(e) => setNewLotNotes(e.target.value)}
                  placeholder="Ghi chú hương vị"
                  className="h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
                />
                <button
                  type="submit"
                  className="h-10 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold"
                >
                  Tạo lô hạt QR
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* RECIPE LAB */}
      {subTab === 'lab' && isStaffManager && (
        <div className="space-y-5">
          <div className="grid md:grid-cols-2 gap-4">
            {experiments.map((exp) => {
              const pct = Math.min(100, Math.round((exp.actualOrders / Math.max(1, exp.targetOrders)) * 100));
              return (
                <article
                  key={exp.id}
                  className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold font-display text-lg">{exp.menuItemName}</h3>
                      <p className="text-xs text-[var(--muted)] font-mono-num">
                        {exp.startDate} → {exp.endDate} · Giá bán {formatVnd(exp.price)}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[var(--accent)]">
                      {exp.status === 'testing'
                        ? 'Đang thử'
                        : exp.status === 'promoted'
                          ? 'Đã đưa lên menu chính'
                          : 'Ngưng thử'}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--muted)]">{exp.hypothesis}</p>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-mono-num">
                      <span>Tiến độ bán thử</span>
                      <span>
                        {exp.actualOrders} / {exp.targetOrders} ly ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--line)] overflow-hidden">
                      <div className="h-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="flex justify-between text-xs font-mono-num text-[var(--muted)] pt-1">
                    <span>DT: {formatVnd(exp.actualRevenue)}</span>
                    <span>LN: {formatVnd(exp.actualProfit)}</span>
                    <span>Đánh giá: {exp.avgRating}/5</span>
                  </div>
                  {exp.status === 'testing' && (
                    <div className="flex gap-2 pt-2 border-t border-[var(--line)]">
                      <button
                        type="button"
                        onClick={() => updateExpStatus(exp.id, 'promoted')}
                        className="flex-1 h-9 rounded-lg bg-[var(--ok)] text-white text-xs font-semibold"
                      >
                        Đưa vào thực đơn chính
                      </button>
                      <button
                        type="button"
                        onClick={() => updateExpStatus(exp.id, 'archived')}
                        className="h-9 px-3 rounded-lg border border-[var(--line)] text-xs font-medium"
                      >
                        Lưu trữ
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {menuItems.length > 0 && (
            <form
              onSubmit={handleCreateExperiment}
              className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-3"
            >
              <h3 className="font-bold font-display">Mở đợt thử nghiệm món mới</h3>
              <div className="grid sm:grid-cols-12 gap-3">
                <select
                  value={expMenuId}
                  onChange={(e) => setExpMenuId(Number(e.target.value))}
                  className="sm:col-span-3 h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
                >
                  {menuItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={expHypothesis}
                  onChange={(e) => setExpHypothesis(e.target.value)}
                  placeholder="Giả thuyết hiệu quả (VD: khách văn phòng chuộng buổi chiều)..."
                  className="sm:col-span-5 h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
                />
                <input
                  type="number"
                  min={5}
                  value={expTarget}
                  onChange={(e) => setExpTarget(Number(e.target.value))}
                  className="sm:col-span-2 h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num text-sm"
                  placeholder="Mục tiêu ly"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 h-10 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold"
                >
                  Bắt đầu thử
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
