export type RoleCode = 'owner' | 'manager' | 'cashier' | 'barista' | 'customer';

export type MoodKey = 'happy' | 'tired' | 'relaxed' | 'sad' | 'hot';

export type OrderStatus = 'pending' | 'preparing' | 'completed' | 'cancelled';

export type TableStatus = 'empty' | 'serving' | 'waiting_payment';

export type ExpenseCategory = 'import' | 'salary' | 'utility' | 'other';

export type WeatherType = 'sunny' | 'rainy' | 'cloudy' | 'cool' | 'hot';

export type NavTabId =
  | 'living'
  | 'pos'
  | 'tables'
  | 'barista'
  | 'inventory'
  | 'menu'
  | 'staff'
  | 'reports'
  | 'mood'
  | 'extended'
  | 'settings';

export interface RoleRecord {
  id: number;
  code: RoleCode;
  name: string;
  permissions: string[];
}

export interface SafeUser {
  id: number;
  username: string;
  fullName: string;
  email: string;
  phone: string;
  roleId: number;
  roleCode: RoleCode;
  roleName: string;
  permissions: string[];
  isActive: boolean;
  createdAt: string;
}

export interface CategoryRecord {
  id: number;
  name: string;
  slug: string;
  sortOrder: number;
}

export interface IngredientRecord {
  id: number;
  name: string;
  unit: string;
  stockQty: number;
  minStockQty: number;
  avgUnitCost: number;
  updatedAt: string;
}

export interface RecipeLine {
  id: number;
  menuItemId: number;
  ingredientId: number;
  qtyPerUnit: number;
  ingredientName?: string;
  unit?: string;
}

export interface MenuItemView {
  id: number;
  categoryId: number;
  categoryName: string;
  name: string;
  description: string;
  price: number;
  costPrice: number;
  emoji: string;
  moodTags: MoodKey[];
  isAvailable: boolean;
  isExperiment: boolean;
  canMake: boolean;
  outOfStockReasons: string[];
  recipes: RecipeLine[];
}

export interface CafeTableRecord {
  id: number;
  tableNumber: number;
  label: string;
  zone: string;
  capacity: number;
  status: TableStatus;
  activeOrdersCount?: number;
  activeOrderTotal?: number;
}

export interface OrderItemView {
  id: number;
  orderId: number;
  menuItemId: number;
  itemNameSnapshot: string;
  qty: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
}

export interface OrderView {
  id: number;
  orderCode: string;
  tableId: number;
  tableLabel: string;
  createdBy: number;
  createdByName: string;
  status: OrderStatus;
  note: string;
  subtotal: number;
  totalAmount: number;
  totalCost: number;
  profit: number;
  createdAt: string;
  completedAt: string | null;
  items: OrderItemView[];
}

export interface StockReceiptView {
  id: number;
  receiptCode: string;
  createdBy: number;
  createdByName: string;
  supplierName: string;
  totalCost: number;
  note: string;
  receiptDate: string;
  items: {
    id: number;
    ingredientId: number;
    ingredientName: string;
    unit: string;
    qty: number;
    unitCost: number;
    lineTotal: number;
  }[];
}

export interface ShiftView {
  id: number;
  userId: number;
  userName: string;
  roleName: string;
  shiftDate: string;
  shiftName: 'Sáng' | 'Chiều' | 'Tối';
  startTime: string;
  endTime: string;
}

export interface AttendanceView {
  id: number;
  userId: number;
  userName: string;
  shiftId: number;
  shiftDate: string;
  shiftName: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  status: 'present' | 'late' | 'completed';
}

export interface TaskView {
  id: number;
  title: string;
  description: string;
  shiftId: number;
  shiftDate: string;
  shiftName: string;
  assignedTo: number;
  assignedToName: string;
  createdBy: number;
  rewardPoints: number;
  status: 'pending' | 'done';
  completedAt: string | null;
}

export interface RewardBadge {
  code: string;
  name: string;
  minPoints: number;
  unlockedAt: string;
}

export interface RewardView {
  userId: number;
  userName: string;
  roleName: string;
  totalPoints: number;
  level: number;
  nextLevelAt: number;
  progressPct: number;
  badges: RewardBadge[];
}

export interface ExpenseView {
  id: number;
  category: ExpenseCategory;
  description: string;
  amount: number;
  expenseDate: string;
  refReceiptId: number | null;
  createdBy: number;
  createdByName: string;
}

export interface CustomerReviewView {
  id: number;
  orderId: number | null;
  moodKey: MoodKey;
  rating: number;
  comment: string;
  hourOfDay: number;
  createdAt: string;
}

export interface CoffeeLotRecord {
  id: number;
  lotCode: string;
  name: string;
  origin: string;
  farm: string;
  roastLevel: string;
  roastDate: string;
  processMethod: string;
  tastingNotes: string;
  isActive: boolean;
}

export interface RecipeExperimentView {
  id: number;
  menuItemId: number;
  menuItemName: string;
  price: number;
  costPrice: number;
  hypothesis: string;
  startDate: string;
  endDate: string;
  targetOrders: number;
  actualOrders: number;
  actualRevenue: number;
  actualProfit: number;
  avgRating: number;
  status: 'testing' | 'promoted' | 'archived';
  notes: string;
}

export interface AuditLogView {
  id: number;
  userId: number;
  userName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface ShopSettingsData {
  shopName: string;
  address: string;
  dailyRevenueTarget: number;
  monthlyRevenueTarget: number;
  targetPrepMinutes: number;
}

export interface LivingCafeHealth {
  bpm: number;
  ordersLastHour: number;
  ordersToday: number;
  stockStatus: 'ok' | 'warn' | 'low';
  lowestStockRatio: number;
  lowStockItems: { id: number; name: string; stockQty: number; minStockQty: number; unit: string }[];
  moodStatus: 'happy' | 'ok' | 'sad';
  avgRating: number;
  reviewCount: number;
  avgPrepMinutes: number;
  targetPrepMinutes: number;
  revenueToday: number;
  dailyTarget: number;
  revenueMonth: number;
  monthlyTarget: number;
  growthRatio: number;
  monthlyGrowthRatio: number;
  evolutionStage: 'Mầm non' | 'Ra lá' | 'Đơm hoa' | 'Kết trái' | 'Cổ thụ thịnh vượng';
  updatedAt: string;
}

export interface DemandForecastRow {
  date: string;
  dayLabel: string;
  weatherType: WeatherType;
  tempC: number;
  isHoliday: boolean;
  holidayName: string | null;
  multiplier: number;
  predictedOrders: number;
  predictedRevenue: number;
  recommendedStaff: number;
  ingredientNeeds: {
    ingredientId: number;
    name: string;
    unit: string;
    estimatedQty: number;
    currentStock: number;
    shortage: number;
  }[];
}

export interface ReportSummary {
  range: 'day' | 'week' | 'month';
  revenue: number;
  costOfGoods: number;
  grossProfit: number;
  expensesTotal: number;
  netProfit: number;
  ordersCompleted: number;
  wasteEstimate: number;
  avgOrderValue: number;
  avgRating: number;
  series: { label: string; revenue: number; profit: number; cost: number; orders: number }[];
  topItems: { menuItemId: number; name: string; qty: number; revenue: number; profit: number }[];
  expenseBreakdown: { category: ExpenseCategory; label: string; amount: number }[];
}

export const MOOD_META: Record<
  MoodKey,
  { label: string; subtitle: string; color: string; accentBg: string }
> = {
  happy: {
    label: 'Vui tươi',
    subtitle: 'Tươi mát, ngọt ngào tiếp thêm năng lượng',
    color: '#d9822b',
    accentBg: 'bg-amber-50 dark:bg-amber-950/40',
  },
  tired: {
    label: 'Mệt mỏi',
    subtitle: 'Đậm vị cà phê, tỉnh táo ngay tức thì',
    color: '#6b3f26',
    accentBg: 'bg-stone-100 dark:bg-stone-900/50',
  },
  relaxed: {
    label: 'Thư giãn',
    subtitle: 'Dịu êm, cân bằng cho buổi trò chuyện nhẹ',
    color: '#4f8a3c',
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/40',
  },
  sad: {
    label: 'Cần an ủi',
    subtitle: 'Ấm áp, béo dịu vỗ về tâm trạng',
    color: '#9c5a3c',
    accentBg: 'bg-orange-50 dark:bg-orange-950/40',
  },
  hot: {
    label: 'Nóng bức',
    subtitle: 'Mát lạnh giải nhiệt cho ngày nắng gắt',
    color: '#2e7d87',
    accentBg: 'bg-cyan-50 dark:bg-cyan-950/40',
  },
};

export const BADGE_RULES = [
  { code: 'diligent', name: 'Chăm chỉ', minPoints: 20 },
  { code: 'reliable', name: 'Đáng tin', minPoints: 50 },
  { code: 'star', name: 'Ngôi sao ca', minPoints: 90 },
  { code: 'master', name: 'Bậc thầy quán', minPoints: 150 },
] as const;

export const ROLE_NAV_ACCESS: Record<RoleCode, NavTabId[]> = {
  owner: ['living', 'pos', 'tables', 'barista', 'inventory', 'menu', 'staff', 'reports', 'mood', 'extended', 'settings'],
  manager: ['living', 'pos', 'tables', 'barista', 'inventory', 'menu', 'staff', 'reports', 'mood', 'extended'],
  cashier: ['pos', 'tables', 'barista', 'menu', 'staff', 'mood'],
  barista: ['barista', 'tables', 'menu', 'staff', 'mood'],
  customer: ['mood', 'extended'],
};

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}
