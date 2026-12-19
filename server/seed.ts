import { hashPassword } from './auth.ts';
import type {
  CafeTableRecord,
  CategoryRecord,
  CoffeeLotRecord,
  ExpenseCategory,
  IngredientRecord,
  MoodKey,
  OrderStatus,
  RecipeLine,
  RewardBadge,
  RoleRecord,
  ShopSettingsData,
  WeatherType,
} from '../src/shared/types.ts';

export interface UserEntity {
  id: number;
  username: string;
  passwordHash: string;
  fullName: string;
  email: string;
  phone: string;
  roleId: number;
  isActive: boolean;
  createdAt: string;
}

export interface MenuItemEntity {
  id: number;
  categoryId: number;
  name: string;
  description: string;
  price: number;
  emoji: string;
  moodTags: MoodKey[];
  isAvailable: boolean;
  isExperiment: boolean;
  deletedAt: string | null;
}

export interface OrderEntity {
  id: number;
  orderCode: string;
  tableId: number;
  createdBy: number;
  status: OrderStatus;
  note: string;
  subtotal: number;
  totalAmount: number;
  totalCost: number;
  profit: number;
  createdAt: string;
  completedAt: string | null;
}

export interface OrderItemEntity {
  id: number;
  orderId: number;
  menuItemId: number;
  itemNameSnapshot: string;
  qty: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
}

export interface StockReceiptEntity {
  id: number;
  receiptCode: string;
  createdBy: number;
  supplierName: string;
  totalCost: number;
  note: string;
  receiptDate: string;
}

export interface StockReceiptItemEntity {
  id: number;
  receiptId: number;
  ingredientId: number;
  qty: number;
  unitCost: number;
  lineTotal: number;
}

export interface ShiftEntity {
  id: number;
  userId: number;
  shiftDate: string;
  shiftName: 'Sáng' | 'Chiều' | 'Tối';
  startTime: string;
  endTime: string;
}

export interface AttendanceEntity {
  id: number;
  userId: number;
  shiftId: number;
  checkInAt: string | null;
  checkOutAt: string | null;
  status: 'present' | 'late' | 'completed';
}

export interface TaskEntity {
  id: number;
  title: string;
  description: string;
  shiftId: number;
  assignedTo: number;
  createdBy: number;
  rewardPoints: number;
  status: 'pending' | 'done';
  completedAt: string | null;
}

export interface RewardEntity {
  userId: number;
  totalPoints: number;
  level: number;
  badges: RewardBadge[];
  updatedAt: string;
}

export interface ExpenseEntity {
  id: number;
  category: ExpenseCategory;
  description: string;
  amount: number;
  expenseDate: string;
  refReceiptId: number | null;
  createdBy: number;
}

export interface CustomerReviewEntity {
  id: number;
  orderId: number | null;
  moodKey: MoodKey;
  rating: number;
  comment: string;
  hourOfDay: number;
  createdAt: string;
}

export interface RecipeExperimentEntity {
  id: number;
  menuItemId: number;
  hypothesis: string;
  startDate: string;
  endDate: string;
  targetOrders: number;
  status: 'testing' | 'promoted' | 'archived';
  notes: string;
}

export interface AuditLogEntity {
  id: number;
  userId: number;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface DemandCalendarEntity {
  id: number;
  recordDate: string;
  weatherType: WeatherType;
  tempC: number;
  isHoliday: boolean;
  holidayName: string | null;
  multiplier: number;
  historicalOrders: number;
}

export interface DatabaseSchema {
  roles: RoleRecord[];
  users: UserEntity[];
  categories: CategoryRecord[];
  menu_items: MenuItemEntity[];
  ingredients: IngredientRecord[];
  recipes: RecipeLine[];
  cafe_tables: CafeTableRecord[];
  orders: OrderEntity[];
  order_items: OrderItemEntity[];
  stock_receipts: StockReceiptEntity[];
  stock_receipt_items: StockReceiptItemEntity[];
  shifts: ShiftEntity[];
  attendances: AttendanceEntity[];
  tasks: TaskEntity[];
  rewards: RewardEntity[];
  expenses: ExpenseEntity[];
  customer_reviews: CustomerReviewEntity[];
  coffee_lots: CoffeeLotRecord[];
  recipe_experiments: RecipeExperimentEntity[];
  audit_logs: AuditLogEntity[];
  shop_settings: ShopSettingsData;
  demand_calendar: DemandCalendarEntity[];
  sequences: Record<string, number>;
}

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function isoDateDaysFromNow(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

function timestampMinutesAgo(mins: number): string {
  return new Date(Date.now() - mins * 60 * 1000).toISOString();
}

function timestampDaysAgo(daysAgo: number, hour: number, minute = 15): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function createSeedDatabase(): DatabaseSchema {
  const today = isoDateDaysAgo(0);
  const roles: RoleRecord[] = [
    {
      id: 1,
      code: 'owner',
      name: 'Chủ quán',
      permissions: ['all', 'settings', 'users', 'reports', 'inventory', 'menu', 'pos', 'barista', 'staff', 'audit'],
    },
    {
      id: 2,
      code: 'manager',
      name: 'Quản lý',
      permissions: ['living', 'reports_ops', 'inventory', 'menu', 'pos', 'barista', 'staff', 'lots', 'experiments'],
    },
    {
      id: 3,
      code: 'cashier',
      name: 'Thu ngân',
      permissions: ['pos', 'tables', 'barista_view', 'menu_view', 'own_staff'],
    },
    {
      id: 4,
      code: 'barista',
      name: 'Pha chế',
      permissions: ['barista', 'tables_view', 'menu_view', 'own_staff'],
    },
    {
      id: 5,
      code: 'customer',
      name: 'Khách hàng',
      permissions: ['mood', 'review', 'lots_view'],
    },
  ];

  const ownerPw = process.env['SEED_OWNER_PASSWORD'] || 'owner123';
  const managerPw = process.env['SEED_MANAGER_PASSWORD'] || 'manager123';
  const cashierPw = process.env['SEED_CASHIER_PASSWORD'] || 'cashier123';
  const baristaPw = process.env['SEED_BARISTA_PASSWORD'] || 'barista123';
  const customerPw = process.env['SEED_CUSTOMER_PASSWORD'] || 'customer123';

  const users: UserEntity[] = [
    {
      id: 1,
      username: 'owner',
      passwordHash: hashPassword(ownerPw),
      fullName: 'Nguyễn Minh An',
      email: 'minhan@livingcafe.vn',
      phone: '0901234567',
      roleId: 1,
      isActive: true,
      createdAt: timestampDaysAgo(60, 8),
    },
    {
      id: 2,
      username: 'manager',
      passwordHash: hashPassword(managerPw),
      fullName: 'Trần Thu Hà',
      email: 'thuha@livingcafe.vn',
      phone: '0902345678',
      roleId: 2,
      isActive: true,
      createdAt: timestampDaysAgo(55, 8),
    },
    {
      id: 3,
      username: 'cashier',
      passwordHash: hashPassword(cashierPw),
      fullName: 'Lê Hoàng Nam',
      email: 'hoangnam@livingcafe.vn',
      phone: '0903456789',
      roleId: 3,
      isActive: true,
      createdAt: timestampDaysAgo(40, 8),
    },
    {
      id: 4,
      username: 'barista',
      passwordHash: hashPassword(baristaPw),
      fullName: 'Phạm Bảo Châu',
      email: 'baochau@livingcafe.vn',
      phone: '0904567890',
      roleId: 4,
      isActive: true,
      createdAt: timestampDaysAgo(35, 8),
    },
    {
      id: 5,
      username: 'customer',
      passwordHash: hashPassword(customerPw),
      fullName: 'Khách ghé quán',
      email: 'khach@livingcafe.vn',
      phone: '',
      roleId: 5,
      isActive: true,
      createdAt: timestampDaysAgo(10, 9),
    },
  ];

  const categories: CategoryRecord[] = [
    { id: 1, name: 'Cà phê', slug: 'ca-phe', sortOrder: 1 },
    { id: 2, name: 'Trà & Giải nhiệt', slug: 'tra', sortOrder: 2 },
    { id: 3, name: 'Sữa & Matcha', slug: 'sua-matcha', sortOrder: 3 },
    { id: 4, name: 'Bánh ngọt', slug: 'banh-ngot', sortOrder: 4 },
  ];

  const ingredients: IngredientRecord[] = [
    { id: 1, name: 'Cà phê hạt Arabica', unit: 'g', stockQty: 920, minStockQty: 400, avgUnitCost: 340, updatedAt: timestampMinutesAgo(15) },
    { id: 2, name: 'Sữa tươi thanh trùng', unit: 'ml', stockQty: 2600, minStockQty: 900, avgUnitCost: 35, updatedAt: timestampMinutesAgo(15) },
    { id: 3, name: 'Đường mía nguyên chất', unit: 'g', stockQty: 780, minStockQty: 250, avgUnitCost: 28, updatedAt: timestampMinutesAgo(15) },
    { id: 4, name: 'Trà ô long & trà đào', unit: 'g', stockQty: 310, minStockQty: 120, avgUnitCost: 420, updatedAt: timestampMinutesAgo(15) },
    { id: 5, name: 'Bột matcha Uji', unit: 'g', stockQty: 95, minStockQty: 80, avgUnitCost: 1100, updatedAt: timestampMinutesAgo(15) },
    { id: 6, name: 'Bột cacao nguyên chất', unit: 'g', stockQty: 140, minStockQty: 150, avgUnitCost: 480, updatedAt: timestampMinutesAgo(15) },
    { id: 7, name: 'Sốt đào & sả tươi', unit: 'ml', stockQty: 620, minStockQty: 250, avgUnitCost: 85, updatedAt: timestampMinutesAgo(15) },
    { id: 8, name: 'Bột bánh & mascarpone', unit: 'g', stockQty: 540, minStockQty: 220, avgUnitCost: 190, updatedAt: timestampMinutesAgo(15) },
  ];

  const menu_items: MenuItemEntity[] = [
    {
      id: 1,
      categoryId: 1,
      name: 'Cà phê đen',
      description: 'Chiết xuất phin truyền thống từ hạt Cầu Đất rang vừa.',
      price: 30000,
      emoji: '☕',
      moodTags: ['tired'],
      isAvailable: true,
      isExperiment: false,
      deletedAt: null,
    },
    {
      id: 2,
      categoryId: 1,
      name: 'Cà phê sữa',
      description: 'Vị đậm đà quyện sữa đặc béo ngọt cân bằng.',
      price: 35000,
      emoji: '🥛',
      moodTags: ['tired', 'happy'],
      isAvailable: true,
      isExperiment: false,
      deletedAt: null,
    },
    {
      id: 3,
      categoryId: 1,
      name: 'Bạc xỉu',
      description: 'Nhiều sữa, thơm dịu cà phê, phù hợp cho buổi chiều.',
      price: 39000,
      emoji: '🤍',
      moodTags: ['happy', 'sad'],
      isAvailable: true,
      isExperiment: false,
      deletedAt: null,
    },
    {
      id: 4,
      categoryId: 1,
      name: 'Cold brew cam sả',
      description: 'Ủ lạnh 16 giờ, thanh mát và thơm nhẹ tinh dầu cam.',
      price: 45000,
      emoji: '🧊',
      moodTags: ['tired', 'hot'],
      isAvailable: true,
      isExperiment: false,
      deletedAt: null,
    },
    {
      id: 5,
      categoryId: 2,
      name: 'Trà đào cam sả',
      description: 'Trà đen ủ tươi cùng đào miếng giòn và sả thơm.',
      price: 42000,
      emoji: '🍑',
      moodTags: ['happy', 'hot', 'relaxed'],
      isAvailable: true,
      isExperiment: false,
      deletedAt: null,
    },
    {
      id: 6,
      categoryId: 2,
      name: 'Trà ô long sương mai',
      description: 'Hương hoa thanh khiết, hậu vị ngọt dịu dễ chịu.',
      price: 40000,
      emoji: '🍃',
      moodTags: ['relaxed', 'hot'],
      isAvailable: true,
      isExperiment: false,
      deletedAt: null,
    },
    {
      id: 7,
      categoryId: 3,
      name: 'Matcha latte',
      description: 'Bột matcha Nhật đánh mịn hòa sữa tươi thanh trùng.',
      price: 49000,
      emoji: '🍵',
      moodTags: ['relaxed'],
      isAvailable: true,
      isExperiment: false,
      deletedAt: null,
    },
    {
      id: 8,
      categoryId: 3,
      name: 'Cacao nóng',
      description: 'Cacao nguyên chất ấm áp, chút ngọt dịu xua tan mệt mỏi.',
      price: 44000,
      emoji: '🍫',
      moodTags: ['sad'],
      isAvailable: true,
      isExperiment: false,
      deletedAt: null,
    },
    {
      id: 9,
      categoryId: 4,
      name: 'Tiramisu espresso',
      description: 'Bánh mascarpone mềm mịn thấm hương espresso của quán.',
      price: 48000,
      emoji: '🍰',
      moodTags: ['sad', 'happy'],
      isAvailable: true,
      isExperiment: false,
      deletedAt: null,
    },
    {
      id: 10,
      categoryId: 1,
      name: 'Espresso tonic dừa',
      description: 'Món thử nghiệm mùa hè: espresso trên nền nước dừa tươi.',
      price: 52000,
      emoji: '🥥',
      moodTags: ['hot', 'happy'],
      isAvailable: true,
      isExperiment: true,
      deletedAt: null,
    },
  ];

  const recipes: RecipeLine[] = [
    { id: 1, menuItemId: 1, ingredientId: 1, qtyPerUnit: 18 },
    { id: 2, menuItemId: 1, ingredientId: 3, qtyPerUnit: 10 },
    { id: 3, menuItemId: 2, ingredientId: 1, qtyPerUnit: 18 },
    { id: 4, menuItemId: 2, ingredientId: 2, qtyPerUnit: 60 },
    { id: 5, menuItemId: 2, ingredientId: 3, qtyPerUnit: 15 },
    { id: 6, menuItemId: 3, ingredientId: 1, qtyPerUnit: 12 },
    { id: 7, menuItemId: 3, ingredientId: 2, qtyPerUnit: 120 },
    { id: 8, menuItemId: 3, ingredientId: 3, qtyPerUnit: 12 },
    { id: 9, menuItemId: 4, ingredientId: 1, qtyPerUnit: 22 },
    { id: 10, menuItemId: 4, ingredientId: 7, qtyPerUnit: 35 },
    { id: 11, menuItemId: 5, ingredientId: 4, qtyPerUnit: 8 },
    { id: 12, menuItemId: 5, ingredientId: 7, qtyPerUnit: 40 },
    { id: 13, menuItemId: 5, ingredientId: 3, qtyPerUnit: 15 },
    { id: 14, menuItemId: 6, ingredientId: 4, qtyPerUnit: 9 },
    { id: 15, menuItemId: 6, ingredientId: 3, qtyPerUnit: 10 },
    { id: 16, menuItemId: 7, ingredientId: 5, qtyPerUnit: 10 },
    { id: 17, menuItemId: 7, ingredientId: 2, qtyPerUnit: 150 },
    { id: 18, menuItemId: 8, ingredientId: 6, qtyPerUnit: 18 },
    { id: 19, menuItemId: 8, ingredientId: 2, qtyPerUnit: 160 },
    { id: 20, menuItemId: 8, ingredientId: 3, qtyPerUnit: 15 },
    { id: 21, menuItemId: 9, ingredientId: 8, qtyPerUnit: 65 },
    { id: 22, menuItemId: 9, ingredientId: 1, qtyPerUnit: 6 },
    { id: 23, menuItemId: 10, ingredientId: 1, qtyPerUnit: 18 },
    { id: 24, menuItemId: 10, ingredientId: 7, qtyPerUnit: 30 },
  ];

  const cafe_tables: CafeTableRecord[] = [
    { id: 1, tableNumber: 1, label: 'Bàn 1', zone: 'Trong nhà', capacity: 2, status: 'empty' },
    { id: 2, tableNumber: 2, label: 'Bàn 2', zone: 'Trong nhà', capacity: 4, status: 'serving' },
    { id: 3, tableNumber: 3, label: 'Bàn 3', zone: 'Trong nhà', capacity: 4, status: 'empty' },
    { id: 4, tableNumber: 4, label: 'Bàn 4', zone: 'Cửa sổ', capacity: 2, status: 'empty' },
    { id: 5, tableNumber: 5, label: 'Bàn 5', zone: 'Sân vườn', capacity: 4, status: 'empty' },
    { id: 6, tableNumber: 6, label: 'Bàn 6', zone: 'Sân vườn', capacity: 6, status: 'empty' },
    { id: 7, tableNumber: 7, label: 'Mang đi', zone: 'Quầy', capacity: 1, status: 'empty' },
    { id: 8, tableNumber: 8, label: 'Bàn 8', zone: 'Ban công', capacity: 2, status: 'empty' },
  ];

  const calcCost = (menuItemId: number) =>
    recipes
      .filter((r) => r.menuItemId === menuItemId)
      .reduce((sum, r) => {
        const ing = ingredients.find((i) => i.id === r.ingredientId);
        return sum + (ing ? ing.avgUnitCost * r.qtyPerUnit : 0);
      }, 0);

  const orders: OrderEntity[] = [];
  const order_items: OrderItemEntity[] = [];
  let orderId = 1;
  let orderItemId = 1;

  // Seed 14 days of historical completed orders
  const historicPatterns: { dayAgo: number; items: [number, number][]; hour: number; tableId: number }[] = [
    { dayAgo: 13, items: [[2, 2], [5, 1]], hour: 9, tableId: 1 },
    { dayAgo: 12, items: [[1, 3], [7, 1]], hour: 10, tableId: 2 },
    { dayAgo: 11, items: [[3, 2], [8, 1], [9, 1]], hour: 15, tableId: 3 },
    { dayAgo: 10, items: [[5, 3], [4, 2]], hour: 14, tableId: 5 },
    { dayAgo: 9, items: [[2, 2], [6, 2]], hour: 8, tableId: 4 },
    { dayAgo: 8, items: [[1, 2], [3, 2], [9, 1]], hour: 16, tableId: 2 },
    { dayAgo: 7, items: [[7, 2], [5, 2]], hour: 11, tableId: 6 },
    { dayAgo: 6, items: [[2, 3], [4, 1], [10, 1]], hour: 9, tableId: 1 },
    { dayAgo: 5, items: [[3, 2], [5, 2], [8, 1]], hour: 15, tableId: 3 },
    { dayAgo: 4, items: [[1, 4], [2, 2]], hour: 8, tableId: 4 },
    { dayAgo: 3, items: [[5, 2], [7, 2], [10, 2]], hour: 14, tableId: 5 },
    { dayAgo: 2, items: [[2, 2], [3, 3], [9, 2]], hour: 10, tableId: 6 },
    { dayAgo: 1, items: [[1, 2], [5, 3], [7, 1], [10, 1]], hour: 16, tableId: 2 },
  ];

  for (const p of historicPatterns) {
    let totalAmount = 0;
    let totalCost = 0;
    const createdAt = timestampDaysAgo(p.dayAgo, p.hour, 10);
    const completedAt = timestampDaysAgo(p.dayAgo, p.hour, 17);
    const oid = orderId++;
    for (const [menuItemId, qty] of p.items) {
      const m = menu_items.find((x) => x.id === menuItemId)!;
      const unitCost = Math.round(calcCost(menuItemId));
      const lineTotal = m.price * qty;
      totalAmount += lineTotal;
      totalCost += unitCost * qty;
      order_items.push({
        id: orderItemId++,
        orderId: oid,
        menuItemId,
        itemNameSnapshot: m.name,
        qty,
        unitPrice: m.price,
        unitCost,
        lineTotal,
      });
    }
    orders.push({
      id: oid,
      orderCode: `HD${String(oid).padStart(4, '0')}`,
      tableId: p.tableId,
      createdBy: 3,
      status: 'completed',
      note: '',
      subtotal: totalAmount,
      totalAmount,
      totalCost,
      profit: totalAmount - totalCost,
      createdAt,
      completedAt,
    });
  }

  // Seed 3 completed orders today so Living Café starts alive
  const todayOrders: { minsAgo: number; items: [number, number][]; tableId: number; note: string }[] = [
    { minsAgo: 45, items: [[2, 2], [5, 1]], tableId: 1, note: 'Ít đá' },
    { minsAgo: 28, items: [[7, 1], [9, 1]], tableId: 4, note: '' },
    { minsAgo: 14, items: [[3, 1], [10, 1]], tableId: 7, note: 'Mang đi gấp' },
  ];

  for (const p of todayOrders) {
    let totalAmount = 0;
    let totalCost = 0;
    const oid = orderId++;
    for (const [menuItemId, qty] of p.items) {
      const m = menu_items.find((x) => x.id === menuItemId)!;
      const unitCost = Math.round(calcCost(menuItemId));
      totalAmount += m.price * qty;
      totalCost += unitCost * qty;
      order_items.push({
        id: orderItemId++,
        orderId: oid,
        menuItemId,
        itemNameSnapshot: m.name,
        qty,
        unitPrice: m.price,
        unitCost,
        lineTotal: m.price * qty,
      });
    }
    orders.push({
      id: oid,
      orderCode: `HD${String(oid).padStart(4, '0')}`,
      tableId: p.tableId,
      createdBy: 3,
      status: 'completed',
      note: p.note,
      subtotal: totalAmount,
      totalAmount,
      totalCost,
      profit: totalAmount - totalCost,
      createdAt: timestampMinutesAgo(p.minsAgo + 6),
      completedAt: timestampMinutesAgo(p.minsAgo),
    });
  }

  // Seed 1 live pending order for Barista queue
  const pendingOid = orderId++;
  const pendingItems: [number, number][] = [[2, 1], [5, 1]];
  let pTotal = 0;
  let pCost = 0;
  for (const [menuItemId, qty] of pendingItems) {
    const m = menu_items.find((x) => x.id === menuItemId)!;
    const unitCost = Math.round(calcCost(menuItemId));
    pTotal += m.price * qty;
    pCost += unitCost * qty;
    order_items.push({
      id: orderItemId++,
      orderId: pendingOid,
      menuItemId,
      itemNameSnapshot: m.name,
      qty,
      unitPrice: m.price,
      unitCost,
      lineTotal: m.price * qty,
    });
  }
  orders.push({
    id: pendingOid,
    orderCode: `HD${String(pendingOid).padStart(4, '0')}`,
    tableId: 2,
    createdBy: 3,
    status: 'pending',
    note: 'Cà phê ít ngọt, trà đào nhiều đào',
    subtotal: pTotal,
    totalAmount: pTotal,
    totalCost: pCost,
    profit: pTotal - pCost,
    createdAt: timestampMinutesAgo(4),
    completedAt: null,
  });

  const stock_receipts: StockReceiptEntity[] = [
    {
      id: 1,
      receiptCode: 'PN0001',
      createdBy: 2,
      supplierName: 'Nông trại Cầu Đất Xanh',
      totalCost: 680000,
      note: 'Nhập hạt Arabica lô mới rang',
      receiptDate: isoDateDaysAgo(5),
    },
    {
      id: 2,
      receiptCode: 'PN0002',
      createdBy: 2,
      supplierName: 'Nhà phân phối sữa Dalatmilk',
      totalCost: 245000,
      note: 'Sữa tươi thanh trùng định kỳ',
      receiptDate: isoDateDaysAgo(2),
    },
  ];

  const stock_receipt_items: StockReceiptItemEntity[] = [
    { id: 1, receiptId: 1, ingredientId: 1, qty: 2000, unitCost: 340, lineTotal: 680000 },
    { id: 2, receiptId: 2, ingredientId: 2, qty: 7000, unitCost: 35, lineTotal: 245000 },
  ];

  const shifts: ShiftEntity[] = [
    { id: 1, userId: 3, shiftDate: today, shiftName: 'Sáng', startTime: '07:00', endTime: '14:00' },
    { id: 2, userId: 4, shiftDate: today, shiftName: 'Sáng', startTime: '07:00', endTime: '14:00' },
    { id: 3, userId: 2, shiftDate: today, shiftName: 'Chiều', startTime: '14:00', endTime: '22:00' },
    { id: 4, userId: 3, shiftDate: isoDateDaysFromNow(1), shiftName: 'Sáng', startTime: '07:00', endTime: '14:00' },
  ];

  const attendances: AttendanceEntity[] = [
    { id: 1, userId: 3, shiftId: 1, checkInAt: timestampMinutesAgo(180), checkOutAt: null, status: 'present' },
    { id: 2, userId: 4, shiftId: 2, checkInAt: timestampMinutesAgo(170), checkOutAt: null, status: 'present' },
  ];

  const tasks: TaskEntity[] = [
    {
      id: 1,
      title: 'Vệ sinh máy pha espresso đầu ca',
      description: 'Xả nước nóng, lau sạch tay pha và vòi đánh sữa.',
      shiftId: 2,
      assignedTo: 4,
      createdBy: 2,
      rewardPoints: 15,
      status: 'pending',
      completedAt: null,
    },
    {
      id: 2,
      title: 'Kiểm tra tồn sữa tươi & cacao',
      description: 'Đối chiếu số hộp còn lại trong tủ mát trước giờ cao điểm.',
      shiftId: 1,
      assignedTo: 3,
      createdBy: 2,
      rewardPoints: 15,
      status: 'pending',
      completedAt: null,
    },
    {
      id: 3,
      title: 'Lau bàn khu sân vườn & cửa sổ',
      description: 'Kiểm tra khăn giấy, lọ hoa và sắp xếp ghế gọn gàng.',
      shiftId: 1,
      assignedTo: 3,
      createdBy: 2,
      rewardPoints: 10,
      status: 'done',
      completedAt: timestampMinutesAgo(95),
    },
    {
      id: 4,
      title: 'Chuẩn bị đá, ly và ống hút giấy',
      description: 'Đảm bảo đủ dụng cụ cho tối thiểu 50 đơn giờ trưa.',
      shiftId: 2,
      assignedTo: 4,
      createdBy: 2,
      rewardPoints: 10,
      status: 'done',
      completedAt: timestampMinutesAgo(110),
    },
    {
      id: 5,
      title: 'Cập nhật bảng giá món thử nghiệm',
      description: 'Đặt bảng nhỏ Espresso tonic dừa tại quầy order.',
      shiftId: 3,
      assignedTo: 2,
      createdBy: 1,
      rewardPoints: 15,
      status: 'pending',
      completedAt: null,
    },
  ];

  const rewards: RewardEntity[] = [
    {
      userId: 3,
      totalPoints: 55,
      level: 2,
      badges: [
        { code: 'diligent', name: 'Chăm chỉ', minPoints: 20, unlockedAt: timestampDaysAgo(12, 14) },
        { code: 'reliable', name: 'Đáng tin', minPoints: 50, unlockedAt: timestampDaysAgo(2, 18) },
      ],
      updatedAt: timestampMinutesAgo(95),
    },
    {
      userId: 4,
      totalPoints: 35,
      level: 2,
      badges: [
        { code: 'diligent', name: 'Chăm chỉ', minPoints: 20, unlockedAt: timestampDaysAgo(8, 12) },
      ],
      updatedAt: timestampMinutesAgo(110),
    },
    {
      userId: 2,
      totalPoints: 20,
      level: 1,
      badges: [
        { code: 'diligent', name: 'Chăm chỉ', minPoints: 20, unlockedAt: timestampDaysAgo(6, 17) },
      ],
      updatedAt: timestampDaysAgo(6, 17),
    },
  ];

  const expenses: ExpenseEntity[] = [
    {
      id: 1,
      category: 'import',
      description: 'Nhập hạt Arabica Cầu Đất (PN0001)',
      amount: 680000,
      expenseDate: isoDateDaysAgo(5),
      refReceiptId: 1,
      createdBy: 2,
    },
    {
      id: 2,
      category: 'import',
      description: 'Nhập sữa tươi thanh trùng (PN0002)',
      amount: 245000,
      expenseDate: isoDateDaysAgo(2),
      refReceiptId: 2,
      createdBy: 2,
    },
    {
      id: 3,
      category: 'utility',
      description: 'Tiền điện & nước sinh hoạt tháng',
      amount: 420000,
      expenseDate: isoDateDaysAgo(6),
      refReceiptId: null,
      createdBy: 1,
    },
    {
      id: 4,
      category: 'salary',
      description: 'Tạm ứng lương nhân viên ca sáng',
      amount: 850000,
      expenseDate: isoDateDaysAgo(3),
      refReceiptId: null,
      createdBy: 1,
    },
  ];

  const customer_reviews: CustomerReviewEntity[] = [
    { id: 1, orderId: 14, moodKey: 'happy', rating: 5, comment: 'Cà phê sữa thơm và đậm vị vừa miệng!', hourOfDay: 8, createdAt: timestampMinutesAgo(40) },
    { id: 2, orderId: 15, moodKey: 'relaxed', rating: 4, comment: 'Matcha béo dịu, nhạc quán rất dễ chịu.', hourOfDay: 9, createdAt: timestampMinutesAgo(25) },
    { id: 3, orderId: 16, moodKey: 'hot', rating: 5, comment: 'Espresso tonic dừa cực kỳ giải nhiệt.', hourOfDay: 11, createdAt: timestampMinutesAgo(10) },
    { id: 4, orderId: 12, moodKey: 'tired', rating: 4, comment: 'Ly cà phê đen sáng giúp tỉnh táo cả buổi.', hourOfDay: 8, createdAt: timestampDaysAgo(1, 8) },
    { id: 5, orderId: 11, moodKey: 'sad', rating: 5, comment: 'Cacao nóng rất ấm áp, nhân viên dễ thương.', hourOfDay: 19, createdAt: timestampDaysAgo(2, 19) },
    { id: 6, orderId: 10, moodKey: 'hot', rating: 4, comment: 'Trà đào mát lạnh, giao nhanh.', hourOfDay: 14, createdAt: timestampDaysAgo(3, 14) },
  ];

  const coffee_lots: CoffeeLotRecord[] = [
    {
      id: 1,
      lotCode: 'CD-2026-01',
      name: 'Arabica Cầu Đất Honey',
      origin: 'Cầu Đất, Đà Lạt, Lâm Đồng (1.550m)',
      farm: 'Nông trại Đồi Mây',
      roastLevel: 'Medium (Rang vừa)',
      roastDate: isoDateDaysAgo(4),
      processMethod: 'Honey Process',
      tastingNotes: 'Mật ong hoa rừng · Cam vàng · Hậu vị sô-cô-la sữa',
      isActive: true,
    },
    {
      id: 2,
      lotCode: 'BM-2026-02',
      name: 'Fine Robusta Buôn Ma Thuột',
      origin: 'Ea Tân, Đắk Lắk (720m)',
      farm: 'Hợp tác xã Đồi Nâu',
      roastLevel: 'Medium-Dark (Rang đậm vừa)',
      roastDate: isoDateDaysAgo(6),
      processMethod: 'Natural Process',
      tastingNotes: 'Caramel · Hạt phỉ rang · Body dày, ít chua',
      isActive: true,
    },
    {
      id: 3,
      lotCode: 'SL-2026-03',
      name: 'Arabica Sơn La Washed',
      origin: 'Chiềng Ban, Mai Sơn, Sơn La (1.200m)',
      farm: 'Nông hộ Lò Văn Minh',
      roastLevel: 'Light-Medium (Rang sáng vừa)',
      roastDate: isoDateDaysAgo(2),
      processMethod: 'Washed Process',
      tastingNotes: 'Hoa nhài · Mơ chín · Thanh mát cho Cold Brew',
      isActive: true,
    },
  ];

  const recipe_experiments: RecipeExperimentEntity[] = [
    {
      id: 1,
      menuItemId: 10,
      hypothesis: 'Khách trẻ buổi trưa nóng sẽ chuộng cà phê kết hợp nước dừa tươi thanh mát.',
      startDate: isoDateDaysAgo(7),
      endDate: isoDateDaysFromNow(14),
      targetOrders: 30,
      status: 'testing',
      notes: 'Theo dõi tỷ lệ gọi lại và phản hồi độ ngọt.',
    },
  ];

  const audit_logs: AuditLogEntity[] = [
    {
      id: 1,
      userId: 1,
      action: 'SETTINGS_INIT',
      entityType: 'shop_settings',
      entityId: '1',
      details: { message: 'Khởi tạo mục tiêu doanh thu quán Living Café' },
      createdAt: timestampDaysAgo(10, 8),
    },
    {
      id: 2,
      userId: 2,
      action: 'STOCK_RECEIPT_CREATE',
      entityType: 'stock_receipts',
      entityId: 'PN0002',
      details: { supplier: 'Nhà phân phối sữa Dalatmilk', totalCost: 245000 },
      createdAt: timestampDaysAgo(2, 10),
    },
  ];

  const shop_settings: ShopSettingsData = {
    shopName: 'Living Café',
    address: '42 Đường Hoa Sữa, Quận Phú Nhuận, TP.HCM',
    dailyRevenueTarget: 600000,
    monthlyRevenueTarget: 15000000,
    targetPrepMinutes: 6,
  };

  // Seed demand calendar with realistic weather & upcoming Vietnam holidays
  const demand_calendar: DemandCalendarEntity[] = [];
  const weathers: WeatherType[] = ['sunny', 'hot', 'cloudy', 'rainy', 'cool'];
  for (let i = 0; i < 10; i++) {
    const dStr = isoDateDaysFromNow(i);
    const d = new Date(dStr);
    const dayOfWeek = d.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const isSpecial = i === 3 || i === 6;
    const holidayName =
      i === 3 ? 'Dịp nghỉ lễ cuối tuần' : i === 6 ? 'Ngày hội đọc sách tại quán' : isWeekend ? 'Cuối tuần' : null;
    const weatherType: WeatherType = weathers[(i + 1) % weathers.length] ?? 'sunny';
    const weatherMul =
      weatherType === 'hot' ? 1.25 : weatherType === 'sunny' ? 1.1 : weatherType === 'rainy' ? 0.85 : 1.0;
    const holidayMul = isSpecial ? 1.35 : isWeekend ? 1.2 : 1.0;
    demand_calendar.push({
      id: i + 1,
      recordDate: dStr,
      weatherType,
      tempC: weatherType === 'hot' ? 35 : weatherType === 'rainy' ? 25 : weatherType === 'cool' ? 23 : 30,
      isHoliday: isSpecial || isWeekend,
      holidayName,
      multiplier: Number((weatherMul * holidayMul).toFixed(2)),
      historicalOrders: 18 + (i % 5) * 3,
    });
  }

  return {
    roles,
    users,
    categories,
    menu_items,
    ingredients,
    recipes,
    cafe_tables,
    orders,
    order_items,
    stock_receipts,
    stock_receipt_items,
    shifts,
    attendances,
    tasks,
    rewards,
    expenses,
    customer_reviews,
    coffee_lots,
    recipe_experiments,
    audit_logs,
    shop_settings,
    demand_calendar,
    sequences: {
      users: users.length + 1,
      categories: categories.length + 1,
      menu_items: menu_items.length + 1,
      ingredients: ingredients.length + 1,
      recipes: recipes.length + 1,
      cafe_tables: cafe_tables.length + 1,
      orders: orderId,
      order_items: orderItemId,
      stock_receipts: stock_receipts.length + 1,
      stock_receipt_items: stock_receipt_items.length + 1,
      shifts: shifts.length + 1,
      attendances: attendances.length + 1,
      tasks: tasks.length + 1,
      expenses: expenses.length + 1,
      customer_reviews: customer_reviews.length + 1,
      coffee_lots: coffee_lots.length + 1,
      recipe_experiments: recipe_experiments.length + 1,
      audit_logs: audit_logs.length + 1,
      demand_calendar: demand_calendar.length + 1,
    },
  };
}
