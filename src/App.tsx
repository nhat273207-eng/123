import { useCallback, useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  BarChart3,
  BookOpen,
  Boxes,
  Coffee,
  Compass,
  LayoutGrid,
  LogOut,
  Moon,
  Receipt,
  Settings,
  Smile,
  Sprout,
  Sun,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LoginView } from './components/LoginView.tsx';
import { MascotView } from './components/MascotView.tsx';
import { PosView } from './components/PosView.tsx';
import { TablesView } from './components/TablesView.tsx';
import { BaristaView } from './components/BaristaView.tsx';
import { InventoryView } from './components/InventoryView.tsx';
import { MenuView } from './components/MenuView.tsx';
import { StaffView } from './components/StaffView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { MoodOrderView } from './components/MoodOrderView.tsx';
import { ExtendedView } from './components/ExtendedView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { apiFetch, getAuthToken, setAuthToken } from './lib/api.ts';
import { testFirestoreConnection } from './lib/firebase.ts';
import {
  ROLE_NAV_ACCESS,
  type AttendanceView,
  type CafeTableRecord,
  type CategoryRecord,
  type ExpenseView,
  type IngredientRecord,
  type LivingCafeHealth,
  type MenuItemView,
  type NavTabId,
  type OrderView,
  type ReportSummary,
  type RewardView,
  type SafeUser,
  type ShiftView,
  type StockReceiptView,
  type TaskView,
} from './shared/types.ts';

const NAV_ITEMS: { id: NavTabId; label: string; icon: React.ReactNode }[] = [
  { id: 'living', label: 'Living Café', icon: <Sprout className="w-4 h-4" /> },
  { id: 'pos', label: 'Bán hàng', icon: <Receipt className="w-4 h-4" /> },
  { id: 'tables', label: 'Sơ đồ bàn', icon: <LayoutGrid className="w-4 h-4" /> },
  { id: 'barista', label: 'Pha chế', icon: <UtensilsCrossed className="w-4 h-4" /> },
  { id: 'inventory', label: 'Kho', icon: <Boxes className="w-4 h-4" /> },
  { id: 'menu', label: 'Thực đơn', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'staff', label: 'Nhân viên', icon: <Users className="w-4 h-4" /> },
  { id: 'reports', label: 'Báo cáo', icon: <BarChart3 className="w-4 h-4" /> },
  { id: 'mood', label: 'Tâm trạng', icon: <Smile className="w-4 h-4" /> },
  { id: 'extended', label: 'Mở rộng', icon: <Compass className="w-4 h-4" /> },
  { id: 'settings', label: 'Cấu hình', icon: <Settings className="w-4 h-4" /> },
];

interface ToastItem {
  id: number;
  message: string;
  tone: 'ok' | 'warn' | 'bad';
}

function LivingCafeApp() {
  const [dark, setDark] = useState<boolean>(false);
  const [user, setUser] = useState<SafeUser | null>(null);
  const [guestMode, setGuestMode] = useState<'mood' | 'extended' | null>(() => {
    return new URLSearchParams(window.location.search).get('lot') ? 'extended' : null;
  });
  const [activeTab, setActiveTab] = useState<NavTabId>('living');
  const [wsConnected, setWsConnected] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [moodRefreshSignal, setMoodRefreshSignal] = useState(0);

  // Operational state synced from Express REST + Socket.IO
  const [health, setHealth] = useState<LivingCafeHealth | null>(null);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemView[]>([]);
  const [ingredients, setIngredients] = useState<IngredientRecord[]>([]);
  const [receipts, setReceipts] = useState<StockReceiptView[]>([]);
  const [tables, setTables] = useState<CafeTableRecord[]>([]);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [staffUsers, setStaffUsers] = useState<SafeUser[]>([]);
  const [shifts, setShifts] = useState<ShiftView[]>([]);
  const [attendances, setAttendances] = useState<AttendanceView[]>([]);
  const [tasks, setTasks] = useState<TaskView[]>([]);
  const [leaderboard, setLeaderboard] = useState<RewardView[]>([]);
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [reportRange, setReportRange] = useState<'day' | 'week' | 'month'>('week');
  const [expenses, setExpenses] = useState<ExpenseView[]>([]);

  const notify = useCallback((message: string, tone: 'ok' | 'warn' | 'bad' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  const loadRoleData = useCallback(
    async (currentUser: SafeUser, range: 'day' | 'week' | 'month' = reportRange) => {
      const role = currentUser.roleCode;
      if (role === 'customer') return;

      const jobs: Promise<void>[] = [];

      if (role === 'owner' || role === 'manager') {
        jobs.push(
          apiFetch<LivingCafeHealth>('/api/living-cafe').then(setHealth).catch(() => {}),
          apiFetch<{ ingredients: IngredientRecord[]; receipts: StockReceiptView[] }>('/api/inventory')
            .then((d) => {
              setIngredients(d.ingredients);
              setReceipts(d.receipts);
            })
            .catch(() => {}),
          apiFetch<ReportSummary>(`/api/reports?range=${range}`).then(setReport).catch(() => {}),
          apiFetch<{ expenses: ExpenseView[] }>('/api/finance/expenses')
            .then((d) => setExpenses(d.expenses))
            .catch(() => {}),
        );
      }

      jobs.push(
        apiFetch<{ categories: CategoryRecord[]; items: MenuItemView[]; ingredients: IngredientRecord[] }>('/api/menu')
          .then((d) => {
            setCategories(d.categories);
            setMenuItems(d.items);
            if (role !== 'owner' && role !== 'manager') {
              setIngredients(d.ingredients);
            }
          })
          .catch(() => {}),
        apiFetch<{ tables: CafeTableRecord[] }>('/api/tables')
          .then((d) => setTables(d.tables))
          .catch(() => {}),
        apiFetch<{ orders: OrderView[] }>('/api/orders')
          .then((d) => setOrders(d.orders))
          .catch(() => {}),
        apiFetch<{
          users: SafeUser[];
          shifts: ShiftView[];
          attendances: AttendanceView[];
          tasks: TaskView[];
          leaderboard: RewardView[];
        }>('/api/staff/overview')
          .then((d) => {
            setStaffUsers(d.users);
            setShifts(d.shifts);
            setAttendances(d.attendances);
            setTasks(d.tasks);
            setLeaderboard(d.leaderboard);
          })
          .catch(() => {}),
      );

      await Promise.all(jobs);
    },
    [reportRange],
  );

  useEffect(() => {
    if (!user) return;
    void loadRoleData(user, reportRange);
  }, [user, reportRange, loadRoleData]);

  // Real-time Socket.IO connection
  useEffect(() => {
    const token = getAuthToken();
    const socket: Socket = io({
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => setWsConnected(true));
    socket.on('disconnect', () => setWsConnected(false));

    socket.on('mascot:updated', (nextHealth: LivingCafeHealth) => {
      setHealth(nextHealth);
    });

    socket.on('order:created', ({ order }: { order: OrderView }) => {
      setOrders((prev) => (prev.some((o) => o.id === order.id) ? prev : [order, ...prev]));
    });

    socket.on('order:completed', ({ order }: { order: OrderView }) => {
      setOrders((prev) => prev.map((o) => (o.id === order.id ? order : o)));
      if (user && (user.roleCode === 'owner' || user.roleCode === 'manager')) {
        void loadRoleData(user, reportRange);
      }
    });

    socket.on('order:updated', ({ orders: nextOrders }: { orders: OrderView[] }) => {
      setOrders(nextOrders);
    });

    socket.on('tables:updated', ({ tables: nextTables }: { tables: CafeTableRecord[] }) => {
      setTables(nextTables);
    });

    socket.on('menu:updated', ({ items: nextItems }: { items: MenuItemView[] }) => {
      setMenuItems(nextItems);
    });

    socket.on('task:completed', ({ leaderboard: nextBoard }: { leaderboard: RewardView[] }) => {
      setLeaderboard(nextBoard);
    });

    socket.on('review:created', () => {
      setMoodRefreshSignal((n) => n + 1);
    });

    return () => {
      socket.disconnect();
    };
  }, [user, loadRoleData, reportRange]);

  function handleLoginSuccess(token: string, loggedUser: SafeUser) {
    setAuthToken(token);
    setGuestMode(null);
    setUser(loggedUser);
    const allowed = ROLE_NAV_ACCESS[loggedUser.roleCode];
    setActiveTab(allowed[0] ?? 'mood');
    notify(`Chào ${loggedUser.fullName} (${loggedUser.roleName}).`);
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore if already expired
    }
    setAuthToken(null);
    setUser(null);
    setGuestMode(null);
    setHealth(null);
  }

  if (!user && guestMode) {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
        <header className="sticky top-0 z-30 bg-[var(--surface)]/95 backdrop-blur border-b border-[var(--line)] px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 font-display font-bold text-lg whitespace-nowrap shrink-0">
            <Coffee className="w-5 h-5 text-[var(--accent)]" />
            <span>Living Café</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGuestMode('mood')}
              className={`h-9 px-3 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 ${
                guestMode === 'mood' ? 'bg-[var(--accent)] text-white' : 'hover:bg-[var(--surface-alt)]'
              }`}
            >
              Gợi ý tâm trạng
            </button>
            <button
              type="button"
              onClick={() => setGuestMode('extended')}
              className={`h-9 px-3 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 ${
                guestMode === 'extended' ? 'bg-[var(--accent)] text-white' : 'hover:bg-[var(--surface-alt)]'
              }`}
            >
              Lô hạt QR
            </button>
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="w-9 h-9 rounded-lg border border-[var(--line)] flex items-center justify-center shrink-0"
              aria-label="Đổi giao diện sáng tối"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setGuestMode(null)}
              className="h-9 px-3.5 rounded-lg bg-[var(--ink)] text-[var(--surface)] text-sm font-medium whitespace-nowrap shrink-0"
            >
              Đăng nhập
            </button>
          </div>
        </header>
        <main className="max-w-6xl mx-auto p-4 sm:p-6">
          {guestMode === 'mood' ? (
            <MoodOrderView onNotify={notify} refreshSignal={moodRefreshSignal} />
          ) : (
            <ExtendedView isStaffManager={false} onNotify={notify} />
          )}
        </main>
        <ToastStack toasts={toasts} />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginView
          onSuccess={handleLoginSuccess}
          onGuestBrowse={(tab) => setGuestMode(tab)}
          dark={dark}
          onToggleTheme={() => setDark((d) => !d)}
        />
        <ToastStack toasts={toasts} />
      </>
    );
  }

  const allowedTabs = ROLE_NAV_ACCESS[user.roleCode];
  const visibleNav = NAV_ITEMS.filter((item) => allowedTabs.includes(item.id));
  const pendingCount = orders.filter((o) => o.status === 'pending' || o.status === 'preparing').length;
  const lowStockItems = ingredients
    .filter((i) => i.stockQty < i.minStockQty)
    .map((i) => ({ id: i.id, name: i.name, stockQty: i.stockQty, minStockQty: i.minStockQty, unit: i.unit }));
  const isManagerOrOwner = user.roleCode === 'owner' || user.roleCode === 'manager';

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 bg-[var(--surface)] border-r border-[var(--line)] z-30 no-print">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-[var(--line)] font-display font-bold text-lg">
          <Coffee className="w-5 h-5 text-[var(--accent)]" />
          <span>Living Café</span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full h-10 px-3 rounded-xl flex items-center justify-between text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--ink)] hover:bg-[var(--surface-alt)]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.id === 'barista' && pendingCount > 0 && (
                  <span className={`font-mono-num text-xs font-bold ${active ? 'text-white' : 'text-[var(--accent)]'}`}>
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--line)] space-y-2.5">
          <div className="text-sm font-semibold truncate">{user.fullName}</div>
          <div className="text-xs text-[var(--muted)]">{user.roleName}</div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-9 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:border-[var(--bad)] hover:text-[var(--bad)] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:pl-60 flex flex-col min-h-screen">
        <header className="sticky top-0 z-20 bg-[var(--surface)]/95 backdrop-blur border-b border-[var(--line)] no-print">
          <div className="h-14 px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="lg:hidden font-display font-bold flex items-center gap-1.5 shrink-0">
                <Coffee className="w-4 h-4 text-[var(--accent)]" />
                Living Café
              </span>
              <h1 className="text-base sm:text-lg font-bold font-display truncate">
                {visibleNav.find((n) => n.id === activeTab)?.label ?? 'Living Café'}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[var(--muted)] mr-1"
                title="Trạng thái đồng bộ thời gian thực WebSocket"
              >
                <span
                  className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-[var(--ok)]' : 'bg-[var(--warn)]'}`}
                />
                {wsConnected ? 'Trực tuyến' : 'Đang kết nối'}
              </span>
              <button
                type="button"
                onClick={() => setDark((d) => !d)}
                className="h-9 px-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                aria-label="Đổi chế độ sáng tối"
              >
                {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span className="hidden sm:inline">{dark ? 'Sáng' : 'Tối'}</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="lg:hidden h-9 px-2.5 rounded-lg border border-[var(--line)] bg-[var(--bg)]"
                aria-label="Đăng xuất"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile Horizontal Nav */}
          <nav className="lg:hidden flex gap-1.5 overflow-x-auto px-4 pb-2.5">
            {visibleNav.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--bg)] border border-[var(--line)]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.id === 'barista' && pendingCount > 0 && `(${pendingCount})`}
                </button>
              );
            })}
          </nav>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {activeTab === 'living' && (
            <MascotView
              health={health}
              onRefresh={() => void loadRoleData(user, reportRange)}
              onNotify={notify}
            />
          )}

          {activeTab === 'pos' && (
            <PosView
              categories={categories}
              items={menuItems}
              tables={tables}
              canCreateOrder={user.roleCode !== 'barista'}
              onOrderCreated={(order) => {
                setOrders((prev) => (prev.some((o) => o.id === order.id) ? prev : [order, ...prev]));
                void loadRoleData(user, reportRange);
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'tables' && (
            <TablesView
              tables={tables}
              canUpdate={user.roleCode !== 'barista'}
              onUpdated={setTables}
              onNotify={notify}
            />
          )}

          {activeTab === 'barista' && (
            <BaristaView
              orders={orders}
              lowStockItems={lowStockItems}
              canComplete={user.roleCode !== 'customer'}
              canCancel={user.roleCode !== 'barista'}
              onOrderCompleted={(_ord, nextHealth) => {
                setHealth(nextHealth);
                void loadRoleData(user, reportRange);
              }}
              onOrdersRefresh={() => void loadRoleData(user, reportRange)}
              onNotify={notify}
            />
          )}

          {activeTab === 'inventory' && isManagerOrOwner && (
            <InventoryView
              ingredients={ingredients}
              receipts={receipts}
              onRefresh={() => void loadRoleData(user, reportRange)}
              onNotify={notify}
            />
          )}

          {activeTab === 'menu' && (
            <MenuView
              categories={categories}
              items={menuItems}
              ingredients={ingredients}
              canEdit={isManagerOrOwner}
              onRefresh={() => void loadRoleData(user, reportRange)}
              onNotify={notify}
            />
          )}

          {activeTab === 'staff' && (
            <StaffView
              currentUser={user}
              users={staffUsers}
              shifts={shifts}
              attendances={attendances}
              tasks={tasks}
              leaderboard={leaderboard}
              onRefresh={() => void loadRoleData(user, reportRange)}
              onNotify={notify}
            />
          )}

          {activeTab === 'reports' && isManagerOrOwner && (
            <ReportsView
              report={report}
              expenses={expenses}
              range={reportRange}
              onChangeRange={(r) => setReportRange(r)}
              onRefresh={() => void loadRoleData(user, reportRange)}
              onNotify={notify}
            />
          )}

          {activeTab === 'mood' && (
            <MoodOrderView onNotify={notify} refreshSignal={moodRefreshSignal} />
          )}

          {activeTab === 'extended' && (
            <ExtendedView
              isStaffManager={isManagerOrOwner}
              menuItems={menuItems}
              onNotify={notify}
            />
          )}

          {activeTab === 'settings' && user.roleCode === 'owner' && (
            <SettingsView onNotify={notify} />
          )}
        </main>
      </div>

      <ToastStack toasts={toasts} />
    </div>
  );
}

function ToastStack({ toasts }: { toasts: ToastItem[] }) {
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto rounded-xl border px-4 py-3 text-sm font-medium bg-[var(--surface)] ${
            t.tone === 'bad'
              ? 'border-[var(--bad)] text-[var(--bad)]'
              : t.tone === 'warn'
                ? 'border-[var(--warn)] text-[var(--warn)]'
                : 'border-[var(--ok)] text-[var(--ok)]'
          }`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LivingCafeApp />
    </ErrorBoundary>
  );
}
