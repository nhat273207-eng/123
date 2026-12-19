import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Send, Star } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  formatVnd,
  MOOD_META,
  type CustomerReviewView,
  type MoodKey,
} from '../shared/types.ts';

interface PublicMenuItem {
  id: number;
  name: string;
  description: string;
  price: number;
  emoji: string;
  moodTags: MoodKey[];
  canMake: boolean;
}

interface MoodStatsResponse {
  byMood: Record<MoodKey, number>;
  hourly: { hour: string; happy: number; tired: number; relaxed: number; sad: number; hot: number }[];
  reviews: CustomerReviewView[];
}

interface MoodOrderViewProps {
  onNotify: (msg: string, tone?: 'ok' | 'warn' | 'bad') => void;
  refreshSignal?: number;
}

export function MoodOrderView({ onNotify, refreshSignal }: MoodOrderViewProps) {
  const [selectedMood, setSelectedMood] = useState<MoodKey>('happy');
  const [menu, setMenu] = useState<PublicMenuItem[]>([]);
  const [stats, setStats] = useState<MoodStatsResponse | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function loadPublic() {
    try {
      const [mRes, sRes] = await Promise.all([
        apiFetch<{ items: PublicMenuItem[] }>('/api/public/menu'),
        apiFetch<MoodStatsResponse>('/api/public/mood'),
      ]);
      setMenu(mRes.items);
      setStats(sRes);
    } catch {
      onNotify('Không tải được thực đơn tâm trạng.', 'bad');
    }
  }

  useEffect(() => {
    void loadPublic();
  }, [refreshSignal]);

  const suggested = menu.filter((m) => m.moodTags.includes(selectedMood));

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/public/reviews', {
        method: 'POST',
        body: JSON.stringify({ moodKey: selectedMood, rating, comment }),
      });
      setComment('');
      onNotify('Cảm ơn bạn đã chia sẻ tâm trạng & đánh giá cho Living Café!');
      await loadPublic();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể gửi đánh giá.', 'bad');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Mood picker */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="text-2xl font-bold font-display">Hôm nay tâm trạng của bạn thế nào?</h2>
          <p className="text-sm text-[var(--muted)] mt-1">
            Chọn một tâm trạng bên dưới để Living Café gợi ý ly nước hợp vị nhất.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {(Object.keys(MOOD_META) as MoodKey[]).map((key) => {
            const meta = MOOD_META[key];
            const active = selectedMood === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedMood(key)}
                className={`p-4 rounded-2xl border text-left transition-all ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--line)] bg-[var(--bg)] hover:border-[var(--accent)]/60'
                }`}
              >
                <div className="font-bold font-display text-base">{meta.label}</div>
                <p className="text-xs text-[var(--muted)] mt-1 leading-snug">{meta.subtitle}</p>
                {stats && (
                  <p className="text-xs font-mono-num text-[var(--accent)] mt-2">
                    {stats.byMood[key] ?? 0} lượt chọn
                  </p>
                )}
              </button>
            );
          })}
        </div>

        <div className="pt-4 border-t border-[var(--line)] space-y-3">
          <h3 className="font-bold font-display">
            Gợi ý dành cho tâm trạng &ldquo;{MOOD_META[selectedMood].label}&rdquo;
          </h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {suggested.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 flex gap-3 items-start"
              >
                <span className="text-3xl leading-none" aria-hidden="true">
                  {item.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{item.name}</span>
                    <span className="font-mono-num text-sm font-bold text-[var(--accent)] shrink-0">
                      {formatVnd(item.price)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--muted)] mt-1">{item.description}</p>
                  {!item.canMake && (
                    <p className="text-xs text-[var(--bad)] mt-1 font-medium">Tạm hết hàng</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Review form + hourly chart */}
      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-5 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 flex flex-col justify-between">
          <form onSubmit={handleSubmitReview} className="space-y-4">
            <div>
              <h3 className="text-lg font-bold font-display">Gửi cảm nhận của bạn</h3>
              <p className="text-xs text-[var(--muted)]">
                Phản hồi của bạn sẽ cập nhật trực tiếp tâm trạng linh vật quán.
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className={`h-10 px-3 rounded-xl border inline-flex items-center gap-1 text-sm font-mono-num transition-colors ${
                    rating >= n
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--line)] bg-[var(--bg)]'
                  }`}
                >
                  <span>{n}</span>
                  <Star
                    className={`w-3.5 h-3.5 ${
                      rating >= n ? 'fill-[var(--accent)] text-[var(--accent)]' : 'text-[var(--muted)]'
                    }`}
                  />
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Hương vị đồ uống, không gian hoặc phục vụ..."
              className="w-full p-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm resize-none"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-[var(--accent)] text-white font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Đang gửi...' : 'Gửi đánh giá'}</span>
            </button>
          </form>
        </section>

        <section className="lg:col-span-7 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
          <h3 className="text-lg font-bold font-display mb-3">Thống kê tâm trạng khách theo giờ</h3>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats?.hourly ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                <XAxis dataKey="hour" stroke="var(--muted)" fontSize={12} />
                <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--line)',
                    borderRadius: 12,
                    color: 'var(--ink)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="happy" name="Vui tươi" stackId="a" fill="#d9822b" />
                <Bar dataKey="tired" name="Mệt mỏi" stackId="a" fill="#6b3f26" />
                <Bar dataKey="relaxed" name="Thư giãn" stackId="a" fill="#4f8a3c" />
                <Bar dataKey="sad" name="Cần an ủi" stackId="a" fill="#9c5a3c" />
                <Bar dataKey="hot" name="Nóng bức" stackId="a" fill="#2e7d87" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
