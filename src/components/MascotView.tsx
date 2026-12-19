import { useState } from 'react';
import { CloudUpload, Heart, Leaf, Smile, Sprout, Star } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { syncSnapshotToCloud, signInWithGoogleCloud, auth } from '../lib/firebase.ts';
import { formatVnd, type LivingCafeHealth } from '../shared/types.ts';

interface MascotViewProps {
  health: LivingCafeHealth | null;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'warn' | 'bad') => void;
}

type PartKey = 'heart' | 'stomach' | 'mood' | 'growth';

export function MascotView({ health, onRefresh, onNotify }: MascotViewProps) {
  const [selectedPart, setSelectedPart] = useState<PartKey>('heart');
  const [submittingRating, setSubmittingRating] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);

  if (!health) {
    return (
      <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-8 animate-pulse text-center text-[var(--muted)]">
        Đang tải sức khỏe quán Living Café...
      </div>
    );
  }

  const leafColor =
    health.stockStatus === 'ok'
      ? '#4f8a3c'
      : health.stockStatus === 'warn'
        ? '#b6902b'
        : '#9a5a3a';
  const leafDarkColor =
    health.stockStatus === 'ok'
      ? '#3d6f2e'
      : health.stockStatus === 'warn'
        ? '#947420'
        : '#7a452b';

  const flowerCount = Math.min(4, Math.floor(health.growthRatio * 4));
  const cherryCount = health.growthRatio >= 0.9 ? 2 : health.monthlyGrowthRatio >= 1 ? 3 : 0;

  const mouthPath =
    health.moodStatus === 'happy'
      ? 'M94 218 Q120 240 146 218'
      : health.moodStatus === 'ok'
        ? 'M98 224 L142 224'
        : 'M96 232 Q120 212 144 232';

  const beatSeconds = Math.max(0.38, 60 / health.bpm).toFixed(2);

  async function submitQuickRating(rating: number) {
    setSubmittingRating(true);
    try {
      await apiFetch('/api/public/reviews', {
        method: 'POST',
        body: JSON.stringify({
          moodKey: rating >= 4 ? 'happy' : rating === 3 ? 'relaxed' : 'sad',
          rating,
          comment: `Đánh giá nhanh tại quầy (${rating} sao)`,
        }),
      });
      onNotify(`Đã ghi nhận đánh giá ${rating}/5 sao — tâm trạng linh vật vừa cập nhật.`);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi gửi đánh giá.', 'bad');
    } finally {
      setSubmittingRating(false);
    }
  }

  async function handleCloudBackup() {
    setSyncingCloud(true);
    try {
      if (!auth.currentUser) {
        await signInWithGoogleCloud();
      }
      await syncSnapshotToCloud({
        shopName: 'Living Café',
        dailyTarget: health!.dailyTarget,
        ordersCompleted: health!.ordersToday,
        revenueTotal: health!.revenueToday,
        lowStockCount: health!.lowStockItems.length,
        avgRating: health!.avgRating,
      });
      onNotify('Đã sao lưu trạng thái quán lên đám mây Firebase Firestore.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể sao lưu đám mây lúc này.', 'warn');
    } finally {
      setSyncingCloud(false);
    }
  }

  const statCards: { key: PartKey; title: string; value: string; sub: string; icon: React.ReactNode }[] = [
    {
      key: 'heart',
      title: 'Nhịp tim',
      value: `${health.bpm} bpm`,
      sub: `${health.ordersLastHour} đơn trong giờ qua`,
      icon: <Heart className="w-4 h-4 text-[var(--bad)]" />,
    },
    {
      key: 'stomach',
      title: 'Dạ dày',
      value:
        health.stockStatus === 'ok'
          ? 'No đủ'
          : health.stockStatus === 'warn'
            ? 'Hơi đói'
            : 'Đang đói',
      sub: `${health.lowStockItems.length} nguyên liệu dưới mức`,
      icon: <Leaf className="w-4 h-4 text-[var(--ok)]" />,
    },
    {
      key: 'mood',
      title: 'Tâm trạng',
      value:
        health.moodStatus === 'happy'
          ? 'Vui vẻ'
          : health.moodStatus === 'ok'
            ? 'Bình thường'
            : 'Cần chăm',
      sub: `${health.avgRating.toFixed(1)}/5 sao · TB ${health.avgPrepMinutes} phút/đơn`,
      icon: <Smile className="w-4 h-4 text-[var(--accent)]" />,
    },
    {
      key: 'growth',
      title: 'Sức lớn',
      value: `${Math.round(health.growthRatio * 100)}%`,
      sub: health.evolutionStage,
      icon: <Sprout className="w-4 h-4 text-[var(--ok)]" />,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        {/* Interactive Coffee Plant Mascot */}
        <section className="lg:col-span-5 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-6 flex flex-col items-center justify-between">
          <div className="w-full flex items-center justify-between mb-2">
            <div>
              <h2 className="text-lg font-bold font-display">Cây cà phê Living Café</h2>
              <p className="text-xs text-[var(--muted)]">
                Cấp tiến hóa: {health.evolutionStage} · Bấm từng bộ phận để xem chi tiết
              </p>
            </div>
          </div>

          <svg
            viewBox="0 0 240 270"
            className="w-full max-w-[310px] my-2 select-none"
            role="img"
            aria-label="Linh vật cây cà phê phản ánh sức khỏe vận hành của quán"
          >
            {/* Trunk */}
            <rect x="115" y="72" width="10" height="118" rx="5" fill="#6a8f3a" />

            {/* Leaves = Stomach / Inventory */}
            <g
              data-part="stomach"
              onClick={() => setSelectedPart('stomach')}
              className="cursor-pointer transition-opacity hover:opacity-85"
            >
              <ellipse
                cx="82"
                cy="148"
                rx="32"
                ry="12"
                fill={leafColor}
                transform={`rotate(${health.stockStatus === 'low' ? -15 : -35} 82 148)`}
              />
              <ellipse
                cx="158"
                cy="148"
                rx="32"
                ry="12"
                fill={leafColor}
                transform={`rotate(${health.stockStatus === 'low' ? 15 : 35} 158 148)`}
              />
              <ellipse
                cx="88"
                cy="112"
                rx="29"
                ry="11"
                fill={leafDarkColor}
                transform={`rotate(${health.stockStatus === 'low' ? -12 : -30} 88 112)`}
              />
              <ellipse
                cx="152"
                cy="112"
                rx="29"
                ry="11"
                fill={leafDarkColor}
                transform={`rotate(${health.stockStatus === 'low' ? 12 : 30} 152 112)`}
              />
              {selectedPart === 'stomach' && (
                <ellipse cx="120" cy="130" rx="68" ry="38" fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="5 4" />
              )}
            </g>

            {/* Crown / Flowers / Cherries = Growth / Revenue */}
            <g
              data-part="growth"
              onClick={() => setSelectedPart('growth')}
              className="cursor-pointer transition-opacity hover:opacity-85"
            >
              <circle cx="120" cy="54" r="18" fill={flowerCount >= 2 ? '#5d8e3b' : '#85a35a'} />
              {[
                [120, 56],
                [94, 78],
                [146, 78],
                [120, 82],
              ]
                .slice(0, flowerCount)
                .map(([cx, cy], idx) => (
                  <g key={idx}>
                    <circle cx={cx} cy={cy} r="9" fill="#faf3e7" stroke="#e7d8c2" strokeWidth="1" />
                    <circle cx={cx} cy={cy} r="3.5" fill="#d9822b" />
                  </g>
                ))}
              {[
                [106, 52],
                [134, 52],
                [120, 38],
              ]
                .slice(0, cherryCount)
                .map(([cx, cy], idx) => (
                  <circle key={`c-${idx}`} cx={cx} cy={cy} r="6.5" fill="#c0452f" />
                ))}
              {selectedPart === 'growth' && (
                <circle cx="120" cy="60" r="42" fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="5 4" />
              )}
            </g>

            {/* Pot face = Mood / Reviews & Prep speed */}
            <g
              data-part="mood"
              onClick={() => setSelectedPart('mood')}
              className="cursor-pointer transition-opacity hover:opacity-90"
            >
              <path d="M68 188 H172 L159 258 H81 Z" fill="#6b3f26" />
              <rect x="62" y="180" width="116" height="14" rx="5" fill="#824d2f" />
              <circle cx="100" cy="206" r="5" fill="#faf3e7" />
              <circle cx="140" cy="206" r="5" fill="#faf3e7" />
              <path d={mouthPath} stroke="#faf3e7" strokeWidth="4" fill="none" strokeLinecap="round" />
              {selectedPart === 'mood' && (
                <rect x="58" y="176" width="124" height="86" rx="12" fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="5 4" />
              )}
            </g>

            {/* Beating heart = Orders per hour */}
            <g
              data-part="heart"
              onClick={() => setSelectedPart('heart')}
              className="cursor-pointer"
            >
              <g className="mascot-beat" style={{ ['--bpm' as string]: `${beatSeconds}s` }}>
                <path
                  d="M196 42 C196 31, 180 31, 180 43 C180 53, 196 63, 196 63 C196 63, 212 53, 212 43 C212 31, 196 31, 196 42 Z"
                  fill="#c0452f"
                />
              </g>
              <text x="196" y="79" textAnchor="middle" fontSize="11" fill="var(--muted)" fontFamily="IBM Plex Mono">
                {health.bpm} bpm
              </text>
              {selectedPart === 'heart' && (
                <circle cx="196" cy="52" r="24" fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="4 3" />
              )}
            </g>
          </svg>

          <button
            type="button"
            onClick={handleCloudBackup}
            disabled={syncingCloud}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm font-medium hover:border-[var(--accent)] transition-colors disabled:opacity-50"
          >
            <CloudUpload className="w-4 h-4 text-[var(--accent)]" />
            <span>{syncingCloud ? 'Đang sao lưu...' : 'Sao lưu trạng thái lên đám mây'}</span>
          </button>
        </section>

        {/* Metrics & Detail Inspector */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          <div className="grid sm:grid-cols-2 gap-3">
            {statCards.map((s) => {
              const active = selectedPart === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setSelectedPart(s.key)}
                  className={`text-left p-4 rounded-2xl border transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                      : 'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--accent)]/60'
                  }`}
                >
                  <div className="flex items-center justify-between text-sm text-[var(--muted)] mb-1">
                    <span>{s.title}</span>
                    {s.icon}
                  </div>
                  <div className="text-2xl font-bold font-mono-num">{s.value}</div>
                  <div className="text-xs text-[var(--muted)] mt-1">{s.sub}</div>
                </button>
              );
            })}
          </div>

          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 flex-1">
            {selectedPart === 'heart' && (
              <div className="space-y-3">
                <h3 className="text-lg font-bold font-display">Nhịp tim · Tốc độ bán hàng</h3>
                <p className="text-sm text-[var(--muted)]">
                  Trong 1 giờ gần nhất quán đã hoàn tất <b className="text-[var(--ink)] font-mono-num">{health.ordersLastHour}</b> đơn (tổng hôm nay <b className="text-[var(--ink)] font-mono-num">{health.ordersToday}</b> đơn). Nhịp tim tăng nhanh trong khung giờ cao điểm để chủ quán kịp bổ sung nhân sự pha chế.
                </p>
                <div className="pt-2 border-t border-[var(--line)] grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-[var(--muted)] block text-xs">Nhịp hiện tại</span>
                    <span className="font-mono-num font-bold text-lg">{health.bpm} bpm</span>
                  </div>
                  <div>
                    <span className="text-[var(--muted)] block text-xs">Thời gian pha TB</span>
                    <span className="font-mono-num font-bold text-lg">{health.avgPrepMinutes} phút</span>
                  </div>
                </div>
              </div>
            )}

            {selectedPart === 'stomach' && (
              <div className="space-y-3">
                <h3 className="text-lg font-bold font-display">Dạ dày · Tình trạng nguyên liệu</h3>
                {health.lowStockItems.length === 0 ? (
                  <p className="text-sm text-[var(--ok)] font-medium">
                    Toàn bộ nguyên liệu đều đang trên mức tồn tối thiểu. Linh vật xanh tươi khỏe mạnh.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm text-[var(--bad)] font-medium">
                      Cảnh báo: Có {health.lowStockItems.length} nguyên liệu dưới mức tối thiểu, lá cây đang có dấu hiệu úa vàng.
                    </p>
                    <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                      {health.lowStockItems.map((item) => (
                        <div key={item.id} className="py-2 flex items-center justify-between text-sm">
                          <span className="font-medium">{item.name}</span>
                          <span className="font-mono-num text-[var(--bad)]">
                            {item.stockQty} / {item.minStockQty} {item.unit}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {selectedPart === 'mood' && (
              <div className="space-y-3">
                <h3 className="text-lg font-bold font-display">Tâm trạng · Đánh giá & Tốc độ ra món</h3>
                <p className="text-sm text-[var(--muted)]">
                  Điểm trung bình <b className="text-[var(--ink)] font-mono-num">{health.avgRating.toFixed(1)}/5</b> từ <b className="text-[var(--ink)] font-mono-num">{health.reviewCount}</b> lượt phản hồi. Tốc độ ra món trung bình <b className="text-[var(--ink)] font-mono-num">{health.avgPrepMinutes}</b> phút so với mục tiêu <b className="text-[var(--ink)] font-mono-num">{health.targetPrepMinutes}</b> phút.
                </p>
              </div>
            )}

            {selectedPart === 'growth' && (
              <div className="space-y-4">
                <h3 className="text-lg font-bold font-display">Sức lớn · Doanh thu so với mục tiêu</h3>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Mục tiêu ngày</span>
                    <span className="font-mono-num font-semibold">
                      {formatVnd(health.revenueToday)} / {formatVnd(health.dailyTarget)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--line)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.round(health.growthRatio * 100))}%` }}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Mục tiêu tháng</span>
                    <span className="font-mono-num font-semibold">
                      {formatVnd(health.revenueMonth)} / {formatVnd(health.monthlyTarget)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--line)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--ok)] transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.round(health.monthlyGrowthRatio * 100))}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </section>

          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold font-display">Khách đánh giá nhanh tại quầy</h3>
                <p className="text-xs text-[var(--muted)]">Bấm số sao để thử nghiệm tâm trạng linh vật thay đổi ngay lập tức</p>
              </div>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={submittingRating}
                    onClick={() => submitQuickRating(n)}
                    className="h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] inline-flex items-center gap-1 text-sm font-mono-num font-medium transition-colors disabled:opacity-50"
                  >
                    <span>{n}</span>
                    <Star className="w-3.5 h-3.5 fill-[var(--accent)] text-[var(--accent)]" />
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
