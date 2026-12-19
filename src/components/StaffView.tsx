import { useState } from 'react';
import { Award, CheckCircle2, Clock, Trophy } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  AttendanceView,
  RewardView,
  SafeUser,
  ShiftView,
  TaskView,
} from '../shared/types.ts';

interface StaffViewProps {
  currentUser: SafeUser;
  users: SafeUser[];
  shifts: ShiftView[];
  attendances: AttendanceView[];
  tasks: TaskView[];
  leaderboard: RewardView[];
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'warn' | 'bad') => void;
}

export function StaffView({
  currentUser,
  users,
  shifts,
  attendances,
  tasks,
  leaderboard,
  onRefresh,
  onNotify,
}: StaffViewProps) {
  const isManager = currentUser.roleCode === 'owner' || currentUser.roleCode === 'manager';
  const staffOnly = users.filter((u) => u.roleCode !== 'customer');

  const [shiftUserId, setShiftUserId] = useState<number>(staffOnly[0]?.id ?? currentUser.id);
  const [shiftDate, setShiftDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [shiftName, setShiftName] = useState<'Sáng' | 'Chiều' | 'Tối'>('Chiều');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskPoints, setTaskPoints] = useState(15);
  const [taskShiftId, setTaskShiftId] = useState<number>(shifts[0]?.id ?? 1);

  async function handleCompleteTask(task: TaskView) {
    try {
      const res = await apiFetch<{ reward: { totalPoints: number; level: number; newBadges: { name: string }[] } }>(
        `/api/staff/tasks/${task.id}/complete`,
        { method: 'POST' },
      );
      let msg = `Hoàn thành "${task.title}" (+${task.rewardPoints} điểm, tổng ${res.reward.totalPoints}đ · Cấp ${res.reward.level}).`;
      if (res.reward.newBadges.length) {
        msg += ` Mở khóa huy hiệu: ${res.reward.newBadges.map((b) => b.name).join(', ')}!`;
      }
      onNotify(msg);
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể hoàn thành nhiệm vụ.', 'bad');
    }
  }

  async function handleCheckAttendance(shiftId: number) {
    try {
      const res = await apiFetch<{ attendance: AttendanceView }>('/api/staff/attendance/check', {
        method: 'POST',
        body: JSON.stringify({ shiftId }),
      });
      onNotify(
        res.attendance.checkOutAt
          ? 'Đã chấm công tan ca thành công.'
          : 'Đã chấm công vào ca thành công.',
      );
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể chấm công.', 'bad');
    }
  }

  async function handleAddShift(e: React.FormEvent) {
    e.preventDefault();
    const times =
      shiftName === 'Sáng'
        ? { startTime: '07:00', endTime: '14:00' }
        : shiftName === 'Chiều'
          ? { startTime: '14:00', endTime: '21:30' }
          : { startTime: '17:00', endTime: '22:30' };
    try {
      await apiFetch('/api/staff/shifts', {
        method: 'POST',
        body: JSON.stringify({ userId: shiftUserId, shiftDate, shiftName, ...times }),
      });
      onNotify('Đã xếp ca làm việc mới.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể xếp ca.', 'bad');
    }
  }

  async function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    const shift = shifts.find((s) => s.id === taskShiftId);
    if (!shift) return;
    try {
      await apiFetch('/api/staff/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: taskTitle,
          description: '',
          shiftId: shift.id,
          assignedTo: shift.userId,
          rewardPoints: Number(taskPoints),
        }),
      });
      setTaskTitle('');
      onNotify('Đã giao nhiệm vụ mới cho ca làm.');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể giao nhiệm vụ.', 'bad');
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Tasks */}
        <section className="lg:col-span-7 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold font-display">Nhiệm vụ theo ca</h2>
              <p className="text-xs text-[var(--muted)]">
                Hoàn thành nhiệm vụ đúng ca để tích điểm, lên cấp và mở khóa huy hiệu
              </p>
            </div>
          </div>

          <div className="divide-y divide-[var(--line)]">
            {tasks.length === 0 ? (
              <p className="py-6 text-sm text-center text-[var(--muted)]">Chưa có nhiệm vụ được giao.</p>
            ) : (
              tasks.map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className={`font-semibold text-sm ${t.status === 'done' ? 'line-through text-[var(--muted)]' : ''}`}>
                      {t.title}
                    </div>
                    <div className="text-xs text-[var(--muted)] mt-0.5">
                      {t.assignedToName} · Ca {t.shiftName} ({t.shiftDate}) ·{' '}
                      <span className="font-mono-num text-[var(--accent)] font-medium">
                        +{t.rewardPoints} điểm
                      </span>
                    </div>
                  </div>
                  {t.status === 'done' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ok)] shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                      Xong
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleCompleteTask(t)}
                      className="h-9 px-3.5 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold shrink-0 hover:bg-[var(--accent-hover)]"
                    >
                      Hoàn thành
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {isManager && shifts.length > 0 && (
            <form onSubmit={handleAddTask} className="pt-4 border-t border-[var(--line)] space-y-3">
              <div className="text-xs font-semibold text-[var(--muted)]">Giao nhiệm vụ mới</div>
              <div className="grid sm:grid-cols-12 gap-2">
                <input
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Nội dung nhiệm vụ..."
                  className="sm:col-span-5 h-10 px-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
                />
                <select
                  value={taskShiftId}
                  onChange={(e) => setTaskShiftId(Number(e.target.value))}
                  className="sm:col-span-3 h-10 px-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs"
                >
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.userName} · {s.shiftName}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={5}
                  max={50}
                  value={taskPoints}
                  onChange={(e) => setTaskPoints(Number(e.target.value))}
                  className="sm:col-span-2 h-10 px-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] font-mono-num text-sm"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 h-10 rounded-xl bg-[var(--ink)] text-[var(--surface)] text-xs font-semibold"
                >
                  Giao việc
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Leaderboard */}
        <section className="lg:col-span-5 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[var(--accent)]" />
            <h2 className="text-lg font-bold font-display">Bảng xếp hạng điểm thưởng</h2>
          </div>

          <div className="space-y-4">
            {leaderboard.map((row, idx) => (
              <div key={row.userId} className="space-y-1.5 pb-3 border-b border-[var(--line)] last:border-0 last:pb-0">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num font-bold text-[var(--accent)] w-5">
                      #{idx + 1}
                    </span>
                    <div>
                      <div className="font-semibold">{row.userName}</div>
                      <div className="text-xs text-[var(--muted)]">{row.roleName}</div>
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="font-bold">{row.totalPoints} điểm</div>
                    <div className="text-xs text-[var(--muted)]">Cấp {row.level}</div>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-[var(--line)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent)] transition-all duration-300"
                    style={{ width: `${row.progressPct}%` }}
                  />
                </div>
                {row.badges.length > 0 && (
                  <div className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
                    <Award className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>{row.badges.map((b) => b.name).join(' · ')}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Shifts & Attendance */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-[var(--accent)]" />
            <h2 className="text-lg font-bold font-display">Lịch ca & Chấm công</h2>
          </div>

          {isManager && (
            <form onSubmit={handleAddShift} className="flex flex-wrap gap-2 items-center">
              <select
                value={shiftUserId}
                onChange={(e) => setShiftUserId(Number(e.target.value))}
                className="h-9 px-2.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs"
              >
                {staffOnly.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={shiftDate}
                onChange={(e) => setShiftDate(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs font-mono-num"
              />
              <select
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value as 'Sáng' | 'Chiều' | 'Tối')}
                className="h-9 px-2.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs"
              >
                <option value="Sáng">Ca Sáng</option>
                <option value="Chiều">Ca Chiều</option>
                <option value="Tối">Ca Tối</option>
              </select>
              <button
                type="submit"
                className="h-9 px-3 rounded-lg bg-[var(--accent)] text-white text-xs font-semibold"
              >
                + Xếp ca
              </button>
            </form>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[var(--muted)] border-b border-[var(--line)]">
              <tr>
                <th className="py-2 pr-4 font-medium">Nhân viên</th>
                <th className="py-2 pr-4 font-medium">Ngày</th>
                <th className="py-2 pr-4 font-medium">Ca làm</th>
                <th className="py-2 pr-4 font-medium">Giờ vào / ra</th>
                <th className="py-2 text-right font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {shifts.map((s) => {
                const att = attendances.find((a) => a.shiftId === s.id);
                return (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-4 font-medium">
                      {s.userName} <span className="text-xs text-[var(--muted)]">· {s.roleName}</span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono-num">{s.shiftDate}</td>
                    <td className="py-2.5 pr-4 font-mono-num">
                      {s.shiftName} ({s.startTime}–{s.endTime})
                    </td>
                    <td className="py-2.5 pr-4 font-mono-num text-xs text-[var(--muted)]">
                      {att?.checkInAt
                        ? `Vào ${new Date(att.checkInAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
                        : 'Chưa vào ca'}
                      {att?.checkOutAt
                        ? ` · Ra ${new Date(att.checkOutAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
                        : ''}
                    </td>
                    <td className="py-2.5 text-right">
                      {att?.checkOutAt ? (
                        <span className="text-xs text-[var(--ok)] font-medium">Đã hoàn tất ca</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleCheckAttendance(s.id)}
                          className="h-8 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs font-medium hover:border-[var(--accent)]"
                        >
                          {att?.checkInAt ? 'Chấm công ra' : 'Chấm công vào'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
