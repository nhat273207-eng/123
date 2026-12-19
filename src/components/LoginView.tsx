import { useState } from 'react';
import { Coffee, Eye, EyeOff, Lock, Sparkles, User, Moon, Sun } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { SafeUser } from '../shared/types.ts';

interface LoginViewProps {
  onSuccess: (token: string, user: SafeUser) => void;
  onGuestBrowse: (tab: 'mood' | 'extended') => void;
  dark: boolean;
  onToggleTheme: () => void;
}

const DEMO_ACCOUNTS = [
  { role: 'Chủ quán', username: 'owner', pass: 'owner123', desc: 'Toàn quyền & cấu hình' },
  { role: 'Quản lý', username: 'manager', pass: 'manager123', desc: 'Menu, kho, ca & báo cáo' },
  { role: 'Thu ngân', username: 'cashier', pass: 'cashier123', desc: 'POS, bàn & in hóa đơn' },
  { role: 'Pha chế', username: 'barista', pass: 'barista123', desc: 'Đơn chờ & hoàn tất món' },
  { role: 'Khách hàng', username: 'customer', pass: 'customer123', desc: 'Gợi ý tâm trạng & QR' },
];

export function LoginView({ onSuccess, onGuestBrowse, dark, onToggleTheme }: LoginViewProps) {
  const [username, setUsername] = useState('owner');
  const [password, setPassword] = useState('owner123');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: SafeUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      onSuccess(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight">
          <Coffee className="w-6 h-6 text-[var(--accent)]" />
          <span>Living Café</span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm font-medium hover:bg-[var(--surface-alt)] transition-colors whitespace-nowrap shrink-0"
        >
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{dark ? 'Sáng' : 'Tối'}</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 pb-12 pt-4">
        <div className="max-w-5xl w-full grid lg:grid-cols-12 gap-6 items-stretch">
          {/* Brand showcase column */}
          <section className="lg:col-span-6 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-8 flex flex-col justify-between">
            <div className="space-y-4">
              <p className="text-xs font-medium text-[var(--accent)]">
                Quản lý quán cà phê thế hệ mới
              </p>
              <h1 className="text-3xl sm:text-4xl font-bold font-display leading-tight text-[var(--ink)]">
                Mỗi quán cà phê là một sinh vật đang sống
              </h1>
              <p className="text-[var(--muted)] leading-relaxed">
                Theo dõi nhịp bán hàng, tồn kho nguyên liệu, đánh giá khách và doanh thu mục tiêu ngay trên linh vật cây cà phê thời gian thực — kết hợp POS cảm ứng và nhiệm vụ điểm thưởng cho nhân viên.
              </p>
            </div>

            <div className="py-6 flex justify-center">
              <svg viewBox="0 0 240 240" className="w-52 h-52 mascot-sway" aria-label="Linh vật cây cà phê Living Café">
                <rect x="115" y="72" width="10" height="106" rx="5" fill="#6a8f3a" />
                <ellipse cx="83" cy="140" rx="31" ry="12" fill="#4f8a3c" transform="rotate(-34 83 140)" />
                <ellipse cx="157" cy="140" rx="31" ry="12" fill="#4f8a3c" transform="rotate(34 157 140)" />
                <ellipse cx="90" cy="105" rx="28" ry="11" fill="#5e9c47" transform="rotate(-28 90 105)" />
                <ellipse cx="150" cy="105" rx="28" ry="11" fill="#5e9c47" transform="rotate(28 150 105)" />
                <circle cx="120" cy="54" r="16" fill="#6a8f3a" />
                <circle cx="120" cy="58" r="8" fill="#d9822b" />
                <circle cx="120" cy="58" r="3" fill="#fae8d2" />
                <circle cx="96" cy="76" r="7" fill="#c0452f" />
                <circle cx="144" cy="76" r="7" fill="#c0452f" />
                <path d="M72 174 H168 L155 232 H85 Z" fill="#6b3f26" />
                <rect x="66" y="166" width="108" height="14" rx="5" fill="#824d2f" />
                <circle cx="101" cy="196" r="5" fill="#faf3e7" />
                <circle cx="139" cy="196" r="5" fill="#faf3e7" />
                <path d="M97 210 Q120 227 143 210" stroke="#faf3e7" strokeWidth="4" fill="none" strokeLinecap="round" />
                <g className="mascot-beat" style={{ ['--bpm' as string]: '0.85s' }}>
                  <path
                    d="M196 46 C196 36, 182 36, 182 47 C182 55, 196 64, 196 64 C196 64, 210 55, 210 47 C210 36, 196 36, 196 46 Z"
                    fill="#c0452f"
                  />
                </g>
              </svg>
            </div>

            <div className="pt-4 border-t border-[var(--line)] flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onGuestBrowse('mood')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm font-medium hover:border-[var(--accent)] transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                <span>Trang khách gọi món theo tâm trạng</span>
              </button>
              <button
                type="button"
                onClick={() => onGuestBrowse('extended')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm font-medium hover:border-[var(--accent)] transition-colors"
              >
                <span>Truy xuất lô hạt QR</span>
              </button>
            </div>
          </section>

          {/* Login form column */}
          <section className="lg:col-span-6 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-8 flex flex-col justify-between">
            <div>
              <h2 className="text-2xl font-bold font-display mb-1">Đăng nhập hệ thống</h2>
              <p className="text-sm text-[var(--muted)] mb-6">
                Xác thực bảo mật bcrypt theo đúng phân quyền 5 vai trò.
              </p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="login-user" className="block text-sm font-medium mb-1.5">
                    Tên đăng nhập
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-user"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      required
                      className="w-full h-11 pl-10 pr-4 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 focus:border-[var(--accent)]"
                      placeholder="owner, manager, cashier..."
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="login-pass" className="block text-sm font-medium mb-1.5">
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-pass"
                      type={showPass ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      required
                      className="w-full h-11 pl-10 pr-11 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 focus:border-[var(--accent)]"
                      placeholder="Nhập mật khẩu"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--ink)] p-1"
                      aria-label={showPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl border border-[var(--bad)]/40 bg-[var(--bad)]/10 text-[var(--bad)] text-sm">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold transition-colors disabled:opacity-50"
                >
                  {loading ? 'Đang xác thực...' : 'Đăng nhập'}
                </button>
              </form>
            </div>

            <div className="mt-8 pt-6 border-t border-[var(--line)]">
              <p className="text-xs font-medium text-[var(--muted)] mb-3">
                Chọn nhanh tài khoản mẫu để kiểm thử 5 vai trò
              </p>
              <div className="grid sm:grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => {
                  const selected = username === acc.username;
                  return (
                    <button
                      key={acc.username}
                      type="button"
                      onClick={() => {
                        setUsername(acc.username);
                        setPassword(acc.pass);
                        setError('');
                      }}
                      className={`text-left px-3 py-2.5 rounded-xl border transition-colors ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--line)] bg-[var(--bg)] hover:border-[var(--accent)]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between text-sm font-semibold">
                        <span>{acc.role}</span>
                        <span className="font-mono-num text-xs text-[var(--muted)]">{acc.username}</span>
                      </div>
                      <p className="text-xs text-[var(--muted)] mt-0.5 truncate">{acc.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
