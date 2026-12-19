import fs from 'node:fs';
import path from 'node:path';
import { createSeedDatabase, type DatabaseSchema } from './seed.ts';
import type {
  AuditLogView,
  CafeTableRecord,
  DemandForecastRow,
  ExpenseCategory,
  ExpenseView,
  LivingCafeHealth,
  MenuItemView,
  MoodKey,
  OrderView,
  RecipeExperimentView,
  ReportSummary,
  RewardBadge,
  RewardView,
  SafeUser,
  ShiftView,
  StockReceiptView,
  TaskView,
  AttendanceView,
} from '../src/shared/types.ts';
import { BADGE_RULES } from '../src/shared/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'living-cafe-store.json');

class CafeStore {
  public data: DatabaseSchema;

  constructor() {
    this.data = this.loadOrSeed();
  }

  private loadOrSeed(): DatabaseSchema {
    try {
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as DatabaseSchema;
        if (parsed && Array.isArray(parsed.roles) && Array.isArray(parsed.users)) {
          return parsed;
        }
      }
    } catch (error) {
      console.error('Không thể đọc dữ liệu lưu trữ cũ, tạo dữ liệu seed mới:', error);
    }
    const seed = createSeedDatabase();
    this.persist(seed);
    return seed;
  }

  public persist(snapshot: DatabaseSchema = this.data): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmpPath = `${STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), 'utf8');
      fs.renameSync(tmpPath, STORE_PATH);
    } catch (error) {
      console.error('Lỗi ghi dữ liệu xuống đĩa:', error);
    }
  }

  public nextId(table: string): number {
    const current = this.data.sequences[table] ?? 1;
    this.data.sequences[table] = current + 1;
    return current;
  }

  public runTransaction<T>(fn: () => T): T {
    const backup = structuredClone(this.data);
    try {
      const result = fn();
      this.persist(this.data);
      return result;
    } catch (error) {
      this.data = backup;
      throw error;
    }
  }

  public logAudit(
    userId: number,
    action: string,
    entityType: string,
    entityId: string | number,
    details: Record<string, unknown>,
  ): void {
    this.data.audit_logs.unshift({
      id: this.nextId('audit_logs'),
      userId,
      action,
      entityType,
      entityId: String(entityId),
      details,
      createdAt: new Date().toISOString(),
    });
    if (this.data.audit_logs.length > 500) {
      this.data.audit_logs.length = 500;
    }
  }

  public toSafeUser(userId: number): SafeUser | null {
    const u = this.data.users.find((x) => x.id === userId);
    if (!u) return null;
    const role = this.data.roles.find((r) => r.id === u.roleId);
    if (!role) return null;
    return {
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      roleId: u.roleId,
      roleCode: role.code,
      roleName: role.name,
      permissions: role.permissions,
      isActive: u.isActive,
      createdAt: u.createdAt,
    };
  }

  public getUsers(): SafeUser[] {
    return this.data.users
      .map((u) => this.toSafeUser(u.id))
      .filter((x): x is SafeUser => x !== null);
  }

  public getItemCost(menuItemId: number): number {
    return Math.round(
      this.data.recipes
        .filter((r) => r.menuItemId === menuItemId)
        .reduce((sum, r) => {
          const ing = this.data.ingredients.find((i) => i.id === r.ingredientId);
          return sum + (ing ? ing.avgUnitCost * r.qtyPerUnit : 0);
        }, 0),
    );
  }

  public getMenuViews(includeDeleted = false): MenuItemView[] {
    return this.data.menu_items
      .filter((m) => (includeDeleted ? true : !m.deletedAt))
      .map((m) => {
        const cat = this.data.categories.find((c) => c.id === m.categoryId);
        const recipes = this.data.recipes
          .filter((r) => r.menuItemId === m.id)
          .map((r) => {
            const ing = this.data.ingredients.find((i) => i.id === r.ingredientId);
            return {
              ...r,
              ingredientName: ing?.name ?? 'Nguyên liệu',
              unit: ing?.unit ?? '',
            };
          });
        const outReasons: string[] = [];
        if (!m.isAvailable) {
          outReasons.push('Đang tạm ngưng bán');
        }
        for (const r of recipes) {
          const ing = this.data.ingredients.find((i) => i.id === r.ingredientId);
          if (!ing || ing.stockQty < r.qtyPerUnit) {
            outReasons.push(`Thiếu ${ing?.name ?? 'nguyên liệu'}`);
          }
        }
        return {
          id: m.id,
          categoryId: m.categoryId,
          categoryName: cat?.name ?? 'Khác',
          name: m.name,
          description: m.description,
          price: m.price,
          costPrice: this.getItemCost(m.id),
          emoji: m.emoji,
          moodTags: m.moodTags,
          isAvailable: m.isAvailable,
          isExperiment: m.isExperiment,
          canMake: m.isAvailable && outReasons.length === 0,
          outOfStockReasons: outReasons,
          recipes,
        };
      });
  }

  public getTableViews(): CafeTableRecord[] {
    return this.data.cafe_tables.map((t) => {
      const activeOrders = this.data.orders.filter(
        (o) => o.tableId === t.id && (o.status === 'pending' || o.status === 'preparing'),
      );
      return {
        ...t,
        activeOrdersCount: activeOrders.length,
        activeOrderTotal: activeOrders.reduce((s, o) => s + o.totalAmount, 0),
      };
    });
  }

  public getOrderViews(filterStatus?: string): OrderView[] {
    return this.data.orders
      .filter((o) => (!filterStatus || filterStatus === 'all' ? true : o.status === filterStatus))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((o) => {
        const table = this.data.cafe_tables.find((t) => t.id === o.tableId);
        const creator = this.data.users.find((u) => u.id === o.createdBy);
        return {
          ...o,
          tableLabel: table?.label ?? `Bàn ${o.tableId}`,
          createdByName: creator?.fullName ?? 'Nhân viên',
          items: this.data.order_items.filter((oi) => oi.orderId === o.id),
        };
      });
  }

  public getLowStockItems() {
    return this.data.ingredients
      .filter((i) => i.stockQty < i.minStockQty)
      .map((i) => ({
        id: i.id,
        name: i.name,
        stockQty: i.stockQty,
        minStockQty: i.minStockQty,
        unit: i.unit,
      }));
  }

  public getLivingCafeHealth(): LivingCafeHealth {
    const now = Date.now();
    const todayStr = new Date().toISOString().slice(0, 10);
    const monthStr = todayStr.slice(0, 7);

    const completedOrders = this.data.orders.filter((o) => o.status === 'completed');
    const ordersLastHour = completedOrders.filter(
      (o) => o.completedAt && now - new Date(o.completedAt).getTime() <= 60 * 60 * 1000,
    ).length;
    const todayCompleted = completedOrders.filter(
      (o) => (o.completedAt ?? o.createdAt).slice(0, 10) === todayStr,
    );
    const monthCompleted = completedOrders.filter(
      (o) => (o.completedAt ?? o.createdAt).slice(0, 7) === monthStr,
    );

    const revenueToday = todayCompleted.reduce((s, o) => s + o.totalAmount, 0);
    const revenueMonth = monthCompleted.reduce((s, o) => s + o.totalAmount, 0);

    const ratios = this.data.ingredients.map((i) =>
      i.minStockQty > 0 ? i.stockQty / i.minStockQty : 2,
    );
    const lowestStockRatio = ratios.length ? Math.min(...ratios) : 2;
    const stockStatus: 'ok' | 'warn' | 'low' =
      lowestStockRatio >= 1.5 ? 'ok' : lowestStockRatio >= 1 ? 'warn' : 'low';

    const reviews = this.data.customer_reviews;
    const avgRating = reviews.length
      ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(2))
      : 5;

    const prepTimes = todayCompleted
      .filter((o) => o.completedAt)
      .map((o) => Math.max(1, (new Date(o.completedAt!).getTime() - new Date(o.createdAt).getTime()) / 60000));
    const avgPrepMinutes = prepTimes.length
      ? Number((prepTimes.reduce((s, t) => s + t, 0) / prepTimes.length).toFixed(1))
      : 4.5;

    const targetPrep = this.data.shop_settings.targetPrepMinutes || 6;
    const prepPenalty = avgPrepMinutes > targetPrep ? 0.5 : 0;
    const moodScore = avgRating - prepPenalty;
    const moodStatus: 'happy' | 'ok' | 'sad' = moodScore >= 4 ? 'happy' : moodScore >= 3 ? 'ok' : 'sad';

    const dailyTarget = Math.max(1, this.data.shop_settings.dailyRevenueTarget);
    const monthlyTarget = Math.max(1, this.data.shop_settings.monthlyRevenueTarget);
    const growthRatio = Math.min(1.5, revenueToday / dailyTarget);
    const monthlyGrowthRatio = Math.min(1.5, revenueMonth / monthlyTarget);

    const evolutionStage: LivingCafeHealth['evolutionStage'] =
      monthlyGrowthRatio >= 1
        ? 'Cổ thụ thịnh vượng'
        : growthRatio >= 0.85
          ? 'Kết trái'
          : growthRatio >= 0.55
            ? 'Đơm hoa'
            : growthRatio >= 0.25
              ? 'Ra lá'
              : 'Mầm non';

    return {
      bpm: Math.min(160, 60 + ordersLastHour * 10),
      ordersLastHour,
      ordersToday: todayCompleted.length,
      stockStatus,
      lowestStockRatio: Number(lowestStockRatio.toFixed(2)),
      lowStockItems: this.getLowStockItems(),
      moodStatus,
      avgRating,
      reviewCount: reviews.length,
      avgPrepMinutes,
      targetPrepMinutes: targetPrep,
      revenueToday,
      dailyTarget,
      revenueMonth,
      monthlyTarget,
      growthRatio: Number(growthRatio.toFixed(2)),
      monthlyGrowthRatio: Number(monthlyGrowthRatio.toFixed(2)),
      evolutionStage,
      updatedAt: new Date().toISOString(),
    };
  }

  public getReceiptViews(): StockReceiptView[] {
    return [...this.data.stock_receipts]
      .sort((a, b) => b.id - a.id)
      .map((r) => {
        const creator = this.data.users.find((u) => u.id === r.createdBy);
        const items = this.data.stock_receipt_items
          .filter((ri) => ri.receiptId === r.id)
          .map((ri) => {
            const ing = this.data.ingredients.find((i) => i.id === ri.ingredientId);
            return {
              id: ri.id,
              ingredientId: ri.ingredientId,
              ingredientName: ing?.name ?? 'Nguyên liệu',
              unit: ing?.unit ?? '',
              qty: ri.qty,
              unitCost: ri.unitCost,
              lineTotal: ri.lineTotal,
            };
          });
        return {
          ...r,
          createdByName: creator?.fullName ?? 'Quản lý',
          items,
        };
      });
  }

  public getShiftViews(): ShiftView[] {
    return [...this.data.shifts]
      .sort((a, b) => b.shiftDate.localeCompare(a.shiftDate) || a.startTime.localeCompare(b.startTime))
      .map((s) => {
        const user = this.data.users.find((u) => u.id === s.userId);
        const role = this.data.roles.find((r) => r.id === user?.roleId);
        return {
          ...s,
          userName: user?.fullName ?? 'Nhân viên',
          roleName: role?.name ?? '',
        };
      });
  }

  public getAttendanceViews(): AttendanceView[] {
    return [...this.data.attendances]
      .sort((a, b) => b.id - a.id)
      .map((a) => {
        const user = this.data.users.find((u) => u.id === a.userId);
        const shift = this.data.shifts.find((s) => s.id === a.shiftId);
        return {
          ...a,
          userName: user?.fullName ?? 'Nhân viên',
          shiftDate: shift?.shiftDate ?? '',
          shiftName: shift?.shiftName ?? '',
        };
      });
  }

  public getTaskViews(): TaskView[] {
    return [...this.data.tasks]
      .sort((a, b) => (a.status === b.status ? b.id - a.id : a.status === 'pending' ? -1 : 1))
      .map((t) => {
        const shift = this.data.shifts.find((s) => s.id === t.shiftId);
        const assignee = this.data.users.find((u) => u.id === t.assignedTo);
        return {
          ...t,
          shiftDate: shift?.shiftDate ?? '',
          shiftName: shift?.shiftName ?? '',
          assignedToName: assignee?.fullName ?? 'Nhân viên',
        };
      });
  }

  public getRewardViews(): RewardView[] {
    const staffUsers = this.data.users.filter((u) => {
      const role = this.data.roles.find((r) => r.id === u.roleId);
      return role && role.code !== 'customer';
    });
    return staffUsers
      .map((u) => {
        const role = this.data.roles.find((r) => r.id === u.roleId);
        const rw = this.data.rewards.find((r) => r.userId === u.id);
        const totalPoints = rw?.totalPoints ?? 0;
        const level = Math.floor(totalPoints / 30) + 1;
        const nextLevelAt = level * 30;
        return {
          userId: u.id,
          userName: u.fullName,
          roleName: role?.name ?? '',
          totalPoints,
          level,
          nextLevelAt,
          progressPct: Math.round(((totalPoints % 30) / 30) * 100),
          badges: rw?.badges ?? [],
        };
      })
      .sort((a, b) => b.totalPoints - a.totalPoints);
  }

  public addRewardPoints(userId: number, points: number): { totalPoints: number; level: number; newBadges: RewardBadge[] } {
    let rw = this.data.rewards.find((r) => r.userId === userId);
    if (!rw) {
      rw = {
        userId,
        totalPoints: 0,
        level: 1,
        badges: [],
        updatedAt: new Date().toISOString(),
      };
      this.data.rewards.push(rw);
    }
    rw.totalPoints += points;
    rw.level = Math.floor(rw.totalPoints / 30) + 1;
    rw.updatedAt = new Date().toISOString();

    const newBadges: RewardBadge[] = [];
    for (const rule of BADGE_RULES) {
      if (rw.totalPoints >= rule.minPoints && !rw.badges.some((b) => b.code === rule.code)) {
        const badge: RewardBadge = {
          code: rule.code,
          name: rule.name,
          minPoints: rule.minPoints,
          unlockedAt: new Date().toISOString(),
        };
        rw.badges.push(badge);
        newBadges.push(badge);
      }
    }
    return { totalPoints: rw.totalPoints, level: rw.level, newBadges };
  }

  public getExpenseViews(): ExpenseView[] {
    return [...this.data.expenses]
      .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate) || b.id - a.id)
      .map((e) => {
        const creator = this.data.users.find((u) => u.id === e.createdBy);
        return {
          ...e,
          createdByName: creator?.fullName ?? 'Chủ quán',
        };
      });
  }

  public getAuditLogViews(): AuditLogView[] {
    return this.data.audit_logs.map((log) => {
      const user = this.data.users.find((u) => u.id === log.userId);
      return {
        ...log,
        userName: user?.fullName ?? 'Hệ thống',
      };
    });
  }

  public getReportSummary(range: 'day' | 'week' | 'month'): ReportSummary {
    const days = range === 'day' ? 1 : range === 'week' ? 7 : 30;
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - (days - 1));

    const completed = this.data.orders.filter(
      (o) => o.status === 'completed' && new Date(o.completedAt ?? o.createdAt).getTime() >= cutoff.getTime(),
    );
    const expenses = this.data.expenses.filter((e) => new Date(`${e.expenseDate}T00:00:00`).getTime() >= cutoff.getTime());

    const revenue = completed.reduce((s, o) => s + o.totalAmount, 0);
    const costOfGoods = completed.reduce((s, o) => s + o.totalCost, 0);
    const grossProfit = revenue - costOfGoods;
    const expensesTotal = expenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = grossProfit - expenses.filter((e) => e.category !== 'import').reduce((s, e) => s + e.amount, 0);
    const wasteEstimate = Math.round(costOfGoods * 0.035);

    const seriesMap = new Map<string, { label: string; revenue: number; profit: number; cost: number; orders: number }>();
    if (range === 'day') {
      for (const h of [8, 10, 12, 14, 16, 18, 20]) {
        const key = String(h).padStart(2, '0');
        seriesMap.set(key, { label: `${key}h`, revenue: 0, profit: 0, cost: 0, orders: 0 });
      }
      for (const o of completed) {
        const h = new Date(o.completedAt ?? o.createdAt).getHours();
        const bucket = Math.max(8, Math.min(20, Math.floor(h / 2) * 2));
        const key = String(bucket).padStart(2, '0');
        const entry = seriesMap.get(key) ?? { label: `${key}h`, revenue: 0, profit: 0, cost: 0, orders: 0 };
        entry.revenue += o.totalAmount;
        entry.profit += o.profit;
        entry.cost += o.totalCost;
        entry.orders += 1;
        seriesMap.set(key, entry);
      }
    } else {
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        const label = `${d.getDate()}/${d.getMonth() + 1}`;
        seriesMap.set(key, { label, revenue: 0, profit: 0, cost: 0, orders: 0 });
      }
      for (const o of completed) {
        const key = (o.completedAt ?? o.createdAt).slice(0, 10);
        const entry = seriesMap.get(key);
        if (entry) {
          entry.revenue += o.totalAmount;
          entry.profit += o.profit;
          entry.cost += o.totalCost;
          entry.orders += 1;
        }
      }
    }

    const itemStats = new Map<number, { menuItemId: number; name: string; qty: number; revenue: number; profit: number }>();
    const orderIdSet = new Set(completed.map((o) => o.id));
    for (const oi of this.data.order_items) {
      if (!orderIdSet.has(oi.orderId)) continue;
      const cur = itemStats.get(oi.menuItemId) ?? {
        menuItemId: oi.menuItemId,
        name: oi.itemNameSnapshot,
        qty: 0,
        revenue: 0,
        profit: 0,
      };
      cur.qty += oi.qty;
      cur.revenue += oi.lineTotal;
      cur.profit += (oi.unitPrice - oi.unitCost) * oi.qty;
      itemStats.set(oi.menuItemId, cur);
    }

    const categoryLabels: Record<ExpenseCategory, string> = {
      import: 'Nhập hàng',
      salary: 'Lương nhân sự',
      utility: 'Điện nước',
      other: 'Chi khác',
    };
    const expenseBreakdown: ReportSummary['expenseBreakdown'] = (['import', 'salary', 'utility', 'other'] as ExpenseCategory[]).map(
      (cat) => ({
        category: cat,
        label: categoryLabels[cat],
        amount: expenses.filter((e) => e.category === cat).reduce((s, e) => s + e.amount, 0),
      }),
    );

    const reviews = this.data.customer_reviews;
    const avgRating = reviews.length
      ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1))
      : 5;

    return {
      range,
      revenue,
      costOfGoods,
      grossProfit,
      expensesTotal,
      netProfit,
      ordersCompleted: completed.length,
      wasteEstimate,
      avgOrderValue: completed.length ? Math.round(revenue / completed.length) : 0,
      avgRating,
      series: Array.from(seriesMap.values()),
      topItems: Array.from(itemStats.values()).sort((a, b) => b.qty - a.qty).slice(0, 6),
      expenseBreakdown,
    };
  }

  public getExperimentViews(): RecipeExperimentView[] {
    return this.data.recipe_experiments.map((exp) => {
      const menu = this.data.menu_items.find((m) => m.id === exp.menuItemId);
      const completedOrderIds = new Set(
        this.data.orders.filter((o) => o.status === 'completed').map((o) => o.id),
      );
      const matchingItems = this.data.order_items.filter(
        (oi) => oi.menuItemId === exp.menuItemId && completedOrderIds.has(oi.orderId),
      );
      const actualOrders = matchingItems.reduce((s, i) => s + i.qty, 0);
      const actualRevenue = matchingItems.reduce((s, i) => s + i.lineTotal, 0);
      const actualProfit = matchingItems.reduce((s, i) => s + (i.unitPrice - i.unitCost) * i.qty, 0);
      const orderIdsWithItem = new Set(matchingItems.map((i) => i.orderId));
      const reviews = this.data.customer_reviews.filter((r) => r.orderId && orderIdsWithItem.has(r.orderId));
      const avgRating = reviews.length
        ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1))
        : 4.5;

      return {
        ...exp,
        menuItemName: menu?.name ?? 'Món thử nghiệm',
        price: menu?.price ?? 0,
        costPrice: menu ? this.getItemCost(menu.id) : 0,
        actualOrders,
        actualRevenue,
        actualProfit,
        avgRating,
      };
    });
  }

  public getDemandForecast(overrideWeather?: string, overrideHoliday?: boolean): DemandForecastRow[] {
    const completed = this.data.orders.filter((o) => o.status === 'completed');
    const avgOrderVal = completed.length
      ? Math.round(completed.reduce((s, o) => s + o.totalAmount, 0) / completed.length)
      : 68000;

    // Average consumption per order based on historical completed orders
    const totalOrderCount = Math.max(1, completed.length);
    const completedIds = new Set(completed.map((o) => o.id));
    const ingPerOrder = new Map<number, number>();
    for (const oi of this.data.order_items) {
      if (!completedIds.has(oi.orderId)) continue;
      for (const rec of this.data.recipes.filter((r) => r.menuItemId === oi.menuItemId)) {
        ingPerOrder.set(rec.ingredientId, (ingPerOrder.get(rec.ingredientId) ?? 0) + rec.qtyPerUnit * oi.qty);
      }
    }

    const weekdayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return this.data.demand_calendar.slice(0, 7).map((row, idx) => {
      const weatherType = idx === 0 && overrideWeather ? (overrideWeather as DemandForecastRow['weatherType']) : row.weatherType;
      const isHoliday = idx === 0 && overrideHoliday !== undefined ? overrideHoliday : row.isHoliday;
      const wMul =
        weatherType === 'hot' ? 1.25 : weatherType === 'sunny' ? 1.1 : weatherType === 'rainy' ? 0.85 : 1.0;
      const hMul = isHoliday ? 1.3 : 1.0;
      const multiplier = Number((wMul * hMul).toFixed(2));
      const predictedOrders = Math.round(row.historicalOrders * multiplier);
      const d = new Date(`${row.recordDate}T00:00:00`);
      const ingredientNeeds = this.data.ingredients.slice(0, 6).map((ing) => {
        const avgPerOrd = (ingPerOrder.get(ing.id) ?? 15) / totalOrderCount;
        const estimatedQty = Math.round(avgPerOrd * predictedOrders);
        return {
          ingredientId: ing.id,
          name: ing.name,
          unit: ing.unit,
          estimatedQty,
          currentStock: ing.stockQty,
          shortage: Math.max(0, estimatedQty - ing.stockQty),
        };
      });

      return {
        date: row.recordDate,
        dayLabel: `${weekdayNames[d.getDay()]} (${d.getDate()}/${d.getMonth() + 1})`,
        weatherType,
        tempC: row.tempC,
        isHoliday,
        holidayName: isHoliday ? row.holidayName ?? 'Ngày lễ / Cuối tuần' : null,
        multiplier,
        predictedOrders,
        predictedRevenue: predictedOrders * avgOrderVal,
        recommendedStaff: Math.max(2, Math.ceil(predictedOrders / 12)),
        ingredientNeeds,
      };
    });
  }

  public getMoodStats() {
    const byMood: Record<MoodKey, number> = { happy: 0, tired: 0, relaxed: 0, sad: 0, hot: 0 };
    const hourlyMap = new Map<number, { hour: string; happy: number; tired: number; relaxed: number; sad: number; hot: number }>();
    for (const h of [8, 9, 10, 11, 14, 15, 16, 19]) {
      hourlyMap.set(h, { hour: `${h}h`, happy: 0, tired: 0, relaxed: 0, sad: 0, hot: 0 });
    }
    for (const r of this.data.customer_reviews) {
      byMood[r.moodKey] = (byMood[r.moodKey] ?? 0) + 1;
      const entry = hourlyMap.get(r.hourOfDay) ?? {
        hour: `${r.hourOfDay}h`,
        happy: 0,
        tired: 0,
        relaxed: 0,
        sad: 0,
        hot: 0,
      };
      entry[r.moodKey] += 1;
      hourlyMap.set(r.hourOfDay, entry);
    }
    return {
      byMood,
      hourly: Array.from(hourlyMap.values()).sort((a, b) => parseInt(a.hour, 10) - parseInt(b.hour, 10)),
      reviews: [...this.data.customer_reviews].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    };
  }
}

export const store = new CafeStore();
