import { useEffect, useState } from 'react';
import { Shield, UserPlus } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  AuditLogView,
  RoleCode,
  RoleRecord,
  SafeUser,
  ShopSettingsData,
} from '../shared/types.ts';

interface SettingsViewProps {
  onNotify: (msg: string, tone?: 'ok' | 'warn' | 'bad') => void;
}

export function SettingsView({ onNotify }: SettingsViewProps) {
  const [settings, setSettings] = useState<ShopSettingsData | null>(null);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogView[]>([]);

  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<RoleCode>('cashier');

  async function loadAll() {
    try {
      const res = await apiFetch<{
        settings: ShopSettingsData;
        users: SafeUser[];
        roles: RoleRecord[];
        auditLogs: AuditLogView[];
      }>('/api/settings');
      setSettings(res.settings);
      setUsers(res.users);
      setRoles(res.roles);
      setAuditLogs(res.auditLogs);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bạn không có quyền xem cấu hình.', 'bad');
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    try {
      await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      onNotify('Đã lưu cấu hình quán và cập nhật mục tiêu Living Café.');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể lưu cấu hình.', 'bad');
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          username: newUsername,
          password: newPassword,
          fullName: newFullName,
          email: newEmail,
          roleCode: newRole,
        }),
      });
      setNewUsername('');
      setNewPassword('');
      setNewFullName('');
      setNewEmail('');
      onNotify('Đã tạo tài khoản nhân viên mới (mật khẩu đã mã hóa bcrypt).');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi tạo tài khoản.', 'bad');
    }
  }

  async function toggleUser(userId: number) {
    try {
      await apiFetch(`/api/users/${userId}/toggle`, { method: 'PATCH' });
      onNotify('Đã cập nhật trạng thái tài khoản.');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể thay đổi trạng thái.', 'bad');
    }
  }

  if (!settings) {
    return (
      <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-8 text-center text-[var(--muted)]">
        Đang tải cấu hình hệ thống...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-6 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[var(--accent)]" />
            <h2 className="text-lg font-bold font-display">Cấu hình quán (Chỉ Chủ quán)</h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">Tên quán</label>
            <input
              required
              value={settings.shopName}
              onChange={(e) => setSettings({ ...settings, shopName: e.target.value })}
              className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">Địa chỉ</label>
            <input
              required
              value={settings.address}
              onChange={(e) => setSettings({ ...settings, address: e.target.value })}
              className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)]"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                Mục tiêu doanh thu ngày (đ)
              </label>
              <input
                type="number"
                required
                value={settings.dailyRevenueTarget}
                onChange={(e) =>
                  setSettings({ ...settings, dailyRevenueTarget: Number(e.target.value) })
                }
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                Mục tiêu doanh thu tháng (đ)
              </label>
              <input
                type="number"
                required
                value={settings.monthlyRevenueTarget}
                onChange={(e) =>
                  setSettings({ ...settings, monthlyRevenueTarget: Number(e.target.value) })
                }
                className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">
              Mục tiêu thời gian pha mỗi đơn (phút)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              required
              value={settings.targetPrepMinutes}
              onChange={(e) =>
                setSettings({ ...settings, targetPrepMinutes: Number(e.target.value) })
              }
              className="w-full h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num"
            />
          </div>
          <button
            type="submit"
            className="h-11 px-6 rounded-xl bg-[var(--accent)] text-white font-semibold"
          >
            Lưu cấu hình
          </button>
        </form>

        <section className="lg:col-span-6 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[var(--accent)]" />
            <h2 className="text-lg font-bold font-display">Tạo tài khoản mới</h2>
          </div>

          <form onSubmit={handleCreateUser} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="Tên đăng nhập (không dấu)"
                className="h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
              />
              <input
                required
                type="password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mật khẩu (>= 6 ký tự)"
                className="h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                required
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="Họ và tên"
                className="h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
              />
              <input
                required
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email"
                className="h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div className="flex gap-3">
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as RoleCode)}
                className="flex-1 h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.code}>
                    {r.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="h-10 px-5 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold"
              >
                Tạo tài khoản
              </button>
            </div>
          </form>

          <div className="pt-3 border-t border-[var(--line)] divide-y divide-[var(--line)]">
            {users.map((u) => (
              <div key={u.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <div className="font-semibold">
                    {u.fullName}{' '}
                    <span className="font-mono-num text-xs text-[var(--muted)]">({u.username})</span>
                  </div>
                  <div className="text-xs text-[var(--muted)]">
                    {u.roleName} · {u.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleUser(u.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium border ${
                    u.isActive
                      ? 'border-[var(--ok)]/50 text-[var(--ok)]'
                      : 'border-[var(--bad)]/50 text-[var(--bad)]'
                  }`}
                >
                  {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
        <h3 className="font-bold font-display mb-3">Nhật ký thao tác bảo mật</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[var(--muted)] border-b border-[var(--line)]">
              <tr>
                <th className="py-2 pr-4 font-medium">Thời gian</th>
                <th className="py-2 pr-4 font-medium">Người thực hiện</th>
                <th className="py-2 pr-4 font-medium">Hành động</th>
                <th className="py-2 font-medium">Đối tượng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-4 font-mono-num text-xs text-[var(--muted)] whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('vi-VN')}
                  </td>
                  <td className="py-2 pr-4 whitespace-nowrap">{log.userName}</td>
                  <td className="py-2 pr-4 font-mono-num text-xs">{log.action}</td>
                  <td className="py-2 text-xs text-[var(--muted)]">
                    {log.entityType} #{log.entityId}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
