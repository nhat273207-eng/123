import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import {
  createAuthMiddleware,
  hashPassword,
  issueToken,
  revokeToken,
  verifyPassword,
  verifyToken,
  type AuthedRequest,
} from './server/auth.ts';
import { store } from './server/store.ts';
import type { ExpenseCategory, MoodKey, RoleCode } from './src/shared/types.ts';

const PORT = Number(process.env['PORT'] || 3000);
const isProd = process.env['NODE_ENV'] === 'production';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: (origin, callback) => {
      // Allow same-origin requests and server-less/dev proxy requests
      if (!origin) return callback(null, true);
      callback(null, true);
    },
    credentials: false,
  },
});

io.use((socket, next) => {
  const token = typeof socket.handshake.auth?.['token'] === 'string' ? socket.handshake.auth['token'] : '';
  if (!token) {
    socket.data.role = 'guest';
    return next();
  }
  const payload = verifyToken(token);
  if (!payload) {
    socket.data.role = 'guest';
    return next();
  }
  const user = store.toSafeUser(payload.sub);
  socket.data.userId = user?.id;
  socket.data.role = user?.roleCode ?? 'guest';
  return next();
});

io.on('connection', (socket) => {
  socket.emit('mascot:updated', store.getLivingCafeHealth());
  if (socket.data.role && socket.data.role !== 'guest') {
    socket.join(`role:${socket.data.role}`);
    socket.join('staff');
  }
});

const { requireAuth, requireRole } = createAuthMiddleware((id) => store.toSafeUser(id));

function cleanText(str: string, maxLen = 200): string {
  return str.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

// Simple in-memory login throttle per IP
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
function checkLoginRate(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

// ---------------- PUBLIC (Customer mood ordering & QR lot lookup) ----------------
app.get('/api/public/menu', (_req, res) => {
  res.json({
    shopName: store.data.shop_settings.shopName,
    categories: store.data.categories,
    items: store.getMenuViews(false).map((m) => ({
      id: m.id,
      categoryId: m.categoryId,
      categoryName: m.categoryName,
      name: m.name,
      description: m.description,
      price: m.price,
      emoji: m.emoji,
      moodTags: m.moodTags,
      canMake: m.canMake,
      isExperiment: m.isExperiment,
    })),
  });
});

app.get('/api/public/mood', (_req, res) => {
  res.json(store.getMoodStats());
});

const reviewSchema = z.object({
  moodKey: z.enum(['happy', 'tired', 'relaxed', 'sad', 'hot']),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(400).optional().default(''),
  orderId: z.number().int().positive().nullable().optional().default(null),
});

app.post('/api/public/reviews', (req, res) => {
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dữ liệu đánh giá không hợp lệ.' });
    return;
  }
  const now = new Date();
  const review = store.runTransaction(() => {
    const rec = {
      id: store.nextId('customer_reviews'),
      orderId: parsed.data.orderId,
      moodKey: parsed.data.moodKey as MoodKey,
      rating: parsed.data.rating,
      comment: cleanText(parsed.data.comment, 400),
      hourOfDay: now.getHours(),
      createdAt: now.toISOString(),
    };
    store.data.customer_reviews.push(rec);
    return rec;
  });

  const health = store.getLivingCafeHealth();
  io.emit('review:created', { review, moodStats: store.getMoodStats() });
  io.emit('mascot:updated', health);
  res.status(201).json({ review, health });
});

app.get('/api/public/lots', (_req, res) => {
  res.json({ lots: store.data.coffee_lots.filter((l) => l.isActive) });
});

app.get('/api/public/lots/:lotCode', (req, res) => {
  const code = cleanText(req.params.lotCode, 64).toUpperCase();
  const lot = store.data.coffee_lots.find((l) => l.lotCode.toUpperCase() === code && l.isActive);
  if (!lot) {
    res.status(404).json({ error: 'Không tìm thấy lô hạt cà phê này.' });
    return;
  }
  res.json({ lot, shopName: store.data.shop_settings.shopName });
});

// ---------------- AUTH ----------------
const loginSchema = z.object({
  username: z.string().min(2).max(60),
  password: z.string().min(3).max(100),
});

app.post('/api/auth/login', (req, res) => {
  const ip = req.ip || 'local';
  if (!checkLoginRate(ip)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    return;
  }
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu.' });
    return;
  }
  const uname = parsed.data.username.trim().toLowerCase();
  const userEntity = store.data.users.find((u) => u.username.toLowerCase() === uname);
  if (!userEntity || !userEntity.isActive || !verifyPassword(parsed.data.password, userEntity.passwordHash)) {
    res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
    return;
  }
  const safeUser = store.toSafeUser(userEntity.id);
  if (!safeUser) {
    res.status(500).json({ error: 'Lỗi dữ liệu phân quyền tài khoản.' });
    return;
  }
  const { token, expiresAt } = issueToken(safeUser.id, safeUser.roleCode);
  res.json({ token, expiresAt, user: safeUser });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.authToken) {
    revokeToken(req.authToken);
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

// ---------------- LIVING CAFÉ ----------------
app.get('/api/living-cafe', requireAuth, requireRole('owner', 'manager'), (_req, res) => {
  res.json(store.getLivingCafeHealth());
});

// ---------------- TABLES ----------------
app.get('/api/tables', requireAuth, requireRole('owner', 'manager', 'cashier', 'barista'), (_req, res) => {
  res.json({ tables: store.getTableViews() });
});

const tableStatusSchema = z.object({
  status: z.enum(['empty', 'serving', 'waiting_payment']),
});

app.patch('/api/tables/:id', requireAuth, requireRole('owner', 'manager', 'cashier'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = tableStatusSchema.safeParse(req.body);
  if (!parsed.success || !Number.isInteger(id)) {
    res.status(400).json({ error: 'Trạng thái bàn không hợp lệ.' });
    return;
  }
  const table = store.data.cafe_tables.find((t) => t.id === id);
  if (!table) {
    res.status(404).json({ error: 'Không tìm thấy bàn.' });
    return;
  }
  store.runTransaction(() => {
    table.status = parsed.data.status;
  });
  const tables = store.getTableViews();
  io.to('staff').emit('tables:updated', { tables });
  res.json({ tables });
});

// ---------------- MENU & RECIPES ----------------
app.get('/api/menu', requireAuth, requireRole('owner', 'manager', 'cashier', 'barista'), (_req, res) => {
  res.json({
    categories: store.data.categories,
    items: store.getMenuViews(false),
    ingredients: store.data.ingredients,
  });
});

const menuItemSchema = z.object({
  categoryId: z.number().int().positive(),
  name: z.string().min(2).max(100),
  description: z.string().max(240).optional().default(''),
  price: z.number().int().min(5000).max(5000000),
  emoji: z.string().min(1).max(8).optional().default('☕'),
  moodTags: z.array(z.enum(['happy', 'tired', 'relaxed', 'sad', 'hot'])).max(5).optional().default(['happy']),
  isAvailable: z.boolean().optional().default(true),
  isExperiment: z.boolean().optional().default(false),
  recipes: z
    .array(
      z.object({
        ingredientId: z.number().int().positive(),
        qtyPerUnit: z.number().positive().max(10000),
      }),
    )
    .max(20)
    .optional()
    .default([]),
});

app.post('/api/menu', requireAuth, requireRole('owner', 'manager'), (req: AuthedRequest, res) => {
  const parsed = menuItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Thông tin món hoặc công thức chưa hợp lệ.' });
    return;
  }
  const catExists = store.data.categories.some((c) => c.id === parsed.data.categoryId);
  if (!catExists) {
    res.status(400).json({ error: 'Danh mục không tồn tại.' });
    return;
  }
  const created = store.runTransaction(() => {
    const id = store.nextId('menu_items');
    const item = {
      id,
      categoryId: parsed.data.categoryId,
      name: cleanText(parsed.data.name, 100),
      description: cleanText(parsed.data.description, 240),
      price: parsed.data.price,
      emoji: cleanText(parsed.data.emoji, 8) || '☕',
      moodTags: parsed.data.moodTags as MoodKey[],
      isAvailable: parsed.data.isAvailable,
      isExperiment: parsed.data.isExperiment,
      deletedAt: null,
    };
    store.data.menu_items.push(item);
    for (const r of parsed.data.recipes) {
      if (!store.data.ingredients.some((i) => i.id === r.ingredientId)) continue;
      store.data.recipes.push({
        id: store.nextId('recipes'),
        menuItemId: id,
        ingredientId: r.ingredientId,
        qtyPerUnit: r.qtyPerUnit,
      });
    }
    store.logAudit(req.user!.id, 'MENU_CREATE', 'menu_items', id, { name: item.name, price: item.price });
    return item;
  });
  io.to('staff').emit('menu:updated', { items: store.getMenuViews(false) });
  res.status(201).json({ item: store.getMenuViews(false).find((x) => x.id === created.id) });
});

app.put('/api/menu/:id', requireAuth, requireRole('owner', 'manager'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = menuItemSchema.partial().safeParse(req.body);
  if (!parsed.success || !Number.isInteger(id)) {
    res.status(400).json({ error: 'Dữ liệu cập nhật món không hợp lệ.' });
    return;
  }
  const item = store.data.menu_items.find((m) => m.id === id && !m.deletedAt);
  if (!item) {
    res.status(404).json({ error: 'Không tìm thấy món.' });
    return;
  }
  store.runTransaction(() => {
    if (parsed.data.categoryId !== undefined) item.categoryId = parsed.data.categoryId;
    if (parsed.data.name !== undefined) item.name = cleanText(parsed.data.name, 100);
    if (parsed.data.description !== undefined) item.description = cleanText(parsed.data.description, 240);
    if (parsed.data.price !== undefined) item.price = parsed.data.price;
    if (parsed.data.emoji !== undefined) item.emoji = cleanText(parsed.data.emoji, 8) || '☕';
    if (parsed.data.moodTags !== undefined) item.moodTags = parsed.data.moodTags as MoodKey[];
    if (parsed.data.isAvailable !== undefined) item.isAvailable = parsed.data.isAvailable;
    if (parsed.data.isExperiment !== undefined) item.isExperiment = parsed.data.isExperiment;
    if (parsed.data.recipes !== undefined) {
      store.data.recipes = store.data.recipes.filter((r) => r.menuItemId !== id);
      for (const r of parsed.data.recipes) {
        if (!store.data.ingredients.some((i) => i.id === r.ingredientId)) continue;
        store.data.recipes.push({
          id: store.nextId('recipes'),
          menuItemId: id,
          ingredientId: r.ingredientId,
          qtyPerUnit: r.qtyPerUnit,
        });
      }
    }
    store.logAudit(req.user!.id, 'MENU_UPDATE', 'menu_items', id, { name: item.name, isAvailable: item.isAvailable });
  });
  io.to('staff').emit('menu:updated', { items: store.getMenuViews(false) });
  res.json({ item: store.getMenuViews(false).find((x) => x.id === id) });
});

app.delete('/api/menu/:id', requireAuth, requireRole('owner', 'manager'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const item = store.data.menu_items.find((m) => m.id === id && !m.deletedAt);
  if (!item) {
    res.status(404).json({ error: 'Không tìm thấy món.' });
    return;
  }
  store.runTransaction(() => {
    item.deletedAt = new Date().toISOString();
    item.isAvailable = false;
    store.logAudit(req.user!.id, 'MENU_DELETE', 'menu_items', id, { name: item.name });
  });
  io.to('staff').emit('menu:updated', { items: store.getMenuViews(false) });
  res.json({ ok: true });
});

// ---------------- ORDERS & 5-STEP ATOMIC COMPLETION ----------------
app.get('/api/orders', requireAuth, requireRole('owner', 'manager', 'cashier', 'barista'), (req, res) => {
  const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
  res.json({ orders: store.getOrderViews(status) });
});

const createOrderSchema = z.object({
  tableId: z.number().int().positive(),
  note: z.string().max(300).optional().default(''),
  items: z
    .array(
      z.object({
        menuItemId: z.number().int().positive(),
        qty: z.number().int().min(1).max(50),
      }),
    )
    .min(1)
    .max(30),
});

app.post('/api/orders', requireAuth, requireRole('owner', 'manager', 'cashier'), (req: AuthedRequest, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Đơn hàng chưa hợp lệ, vui lòng chọn bàn và ít nhất 1 món.' });
    return;
  }
  const table = store.data.cafe_tables.find((t) => t.id === parsed.data.tableId);
  if (!table) {
    res.status(400).json({ error: 'Bàn được chọn không tồn tại.' });
    return;
  }

  try {
    const createdOrder = store.runTransaction(() => {
      const neededIngredients = new Map<number, number>();
      const preparedLines: { menuItemId: number; name: string; qty: number; unitPrice: number; unitCost: number }[] = [];

      for (const reqItem of parsed.data.items) {
        const menu = store.data.menu_items.find((m) => m.id === reqItem.menuItemId && !m.deletedAt);
        if (!menu) {
          throw new Error('Một món trong đơn không còn tồn tại.');
        }
        if (!menu.isAvailable) {
          throw new Error(`Món "${menu.name}" đang hết hàng / tạm ngưng bán.`);
        }
        const recs = store.data.recipes.filter((r) => r.menuItemId === menu.id);
        for (const r of recs) {
          neededIngredients.set(r.ingredientId, (neededIngredients.get(r.ingredientId) ?? 0) + r.qtyPerUnit * reqItem.qty);
        }
        preparedLines.push({
          menuItemId: menu.id,
          name: menu.name,
          qty: reqItem.qty,
          unitPrice: menu.price,
          unitCost: store.getItemCost(menu.id),
        });
      }

      // Check cumulative ingredient stock across all items in the order
      for (const [ingId, needQty] of neededIngredients.entries()) {
        const ing = store.data.ingredients.find((i) => i.id === ingId);
        if (!ing || ing.stockQty < needQty) {
          throw new Error(`Không đủ "${ing?.name ?? 'nguyên liệu'}" để nhận đơn (cần ${needQty} ${ing?.unit ?? ''}).`);
        }
      }

      const id = store.nextId('orders');
      const totalAmount = preparedLines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
      const totalCost = preparedLines.reduce((s, l) => s + l.unitCost * l.qty, 0);

      const order = {
        id,
        orderCode: `HD${String(id).padStart(4, '0')}`,
        tableId: table.id,
        createdBy: req.user!.id,
        status: 'pending' as const,
        note: cleanText(parsed.data.note, 300),
        subtotal: totalAmount,
        totalAmount,
        totalCost,
        profit: totalAmount - totalCost,
        createdAt: new Date().toISOString(),
        completedAt: null,
      };
      store.data.orders.push(order);

      for (const l of preparedLines) {
        store.data.order_items.push({
          id: store.nextId('order_items'),
          orderId: id,
          menuItemId: l.menuItemId,
          itemNameSnapshot: l.name,
          qty: l.qty,
          unitPrice: l.unitPrice,
          unitCost: l.unitCost,
          lineTotal: l.unitPrice * l.qty,
        });
      }

      table.status = 'serving';
      return order;
    });

    const view = store.getOrderViews().find((o) => o.id === createdOrder.id)!;
    io.to('staff').emit('order:created', { order: view });
    io.to('staff').emit('tables:updated', { tables: store.getTableViews() });
    res.status(201).json({ order: view });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Không thể tạo đơn hàng.' });
  }
});

// 5-Step Atomic Order Completion Transaction
app.post('/api/orders/:id/complete', requireAuth, requireRole('owner', 'manager', 'barista', 'cashier'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Mã đơn không hợp lệ.' });
    return;
  }

  try {
    const result = store.runTransaction(() => {
      const order = store.data.orders.find((o) => o.id === id);
      if (!order) throw new Error('Không tìm thấy đơn hàng.');
      if (order.status === 'completed') throw new Error('Đơn hàng này đã hoàn tất trước đó.');
      if (order.status === 'cancelled') throw new Error('Đơn hàng đã bị hủy.');

      // Step 1: Mark completed & update table status
      order.status = 'completed';
      order.completedAt = new Date().toISOString();

      const lines = store.data.order_items.filter((oi) => oi.orderId === order.id);

      // Step 2: Deduct ingredients according to recipe
      let recalculatedCost = 0;
      for (const line of lines) {
        const recs = store.data.recipes.filter((r) => r.menuItemId === line.menuItemId);
        let itemCost = 0;
        for (const r of recs) {
          const ing = store.data.ingredients.find((i) => i.id === r.ingredientId);
          if (ing) {
            const consume = r.qtyPerUnit * line.qty;
            ing.stockQty = Math.max(0, Number((ing.stockQty - consume).toFixed(2)));
            ing.updatedAt = new Date().toISOString();
            itemCost += ing.avgUnitCost * r.qtyPerUnit;
          }
        }
        line.unitCost = Math.round(itemCost);
        recalculatedCost += line.unitCost * line.qty;
      }

      // Step 3: Record revenue, COGS & profit
      order.totalCost = Math.round(recalculatedCost);
      order.profit = order.totalAmount - order.totalCost;

      const remainingOpenForTable = store.data.orders.some(
        (o) => o.tableId === order.tableId && o.id !== order.id && (o.status === 'pending' || o.status === 'preparing'),
      );
      if (!remainingOpenForTable) {
        const table = store.data.cafe_tables.find((t) => t.id === order.tableId);
        if (table) table.status = 'empty';
      }

      // Step 4: Detect low stock alerts
      const lowStock = store.getLowStockItems();

      // Step 5: Compute Living Café health
      const health = store.getLivingCafeHealth();

      return { orderId: order.id, lowStock, health };
    });

    const completedView = store.getOrderViews().find((o) => o.id === result.orderId)!;
    io.to('staff').emit('order:completed', { order: completedView });
    io.to('staff').emit('tables:updated', { tables: store.getTableViews() });
    io.to('staff').emit('menu:updated', { items: store.getMenuViews(false) });
    if (result.lowStock.length > 0) {
      io.to('staff').emit('stock:alert', { items: result.lowStock });
    }
    io.emit('mascot:updated', result.health);

    res.json({ order: completedView, lowStock: result.lowStock, health: result.health });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Không thể hoàn tất đơn.' });
  }
});

app.post('/api/orders/:id/cancel', requireAuth, requireRole('owner', 'manager', 'cashier'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const order = store.data.orders.find((o) => o.id === id);
  if (!order || order.status === 'completed') {
    res.status(400).json({ error: 'Không thể hủy đơn đã hoàn tất hoặc không tồn tại.' });
    return;
  }
  store.runTransaction(() => {
    order.status = 'cancelled';
    const remainingOpen = store.data.orders.some(
      (o) => o.tableId === order.tableId && o.id !== order.id && (o.status === 'pending' || o.status === 'preparing'),
    );
    if (!remainingOpen) {
      const table = store.data.cafe_tables.find((t) => t.id === order.tableId);
      if (table) table.status = 'empty';
    }
    store.logAudit(req.user!.id, 'ORDER_CANCEL', 'orders', order.orderCode, { reason: 'Hủy thủ công' });
  });
  io.to('staff').emit('order:updated', { orders: store.getOrderViews() });
  io.to('staff').emit('tables:updated', { tables: store.getTableViews() });
  res.json({ ok: true });
});

// ---------------- INVENTORY ----------------
app.get('/api/inventory', requireAuth, requireRole('owner', 'manager'), (_req, res) => {
  res.json({
    ingredients: store.data.ingredients,
    receipts: store.getReceiptViews(),
    lowStock: store.getLowStockItems(),
  });
});

const receiptSchema = z.object({
  supplierName: z.string().min(2).max(120),
  note: z.string().max(240).optional().default(''),
  items: z
    .array(
      z.object({
        ingredientId: z.number().int().positive(),
        qty: z.number().positive().max(100000),
        unitCost: z.number().nonnegative().max(1000000),
      }),
    )
    .min(1)
    .max(30),
});

app.post('/api/inventory/receipts', requireAuth, requireRole('owner', 'manager'), (req: AuthedRequest, res) => {
  const parsed = receiptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Phiếu nhập kho chưa hợp lệ.' });
    return;
  }

  try {
    const receiptId = store.runTransaction(() => {
      const id = store.nextId('stock_receipts');
      const code = `PN${String(id).padStart(4, '0')}`;
      let totalCost = 0;

      for (const item of parsed.data.items) {
        const ing = store.data.ingredients.find((i) => i.id === item.ingredientId);
        if (!ing) throw new Error('Nguyên liệu không tồn tại.');
        const lineTotal = Math.round(item.qty * item.unitCost);
        totalCost += lineTotal;

        const prevValue = ing.stockQty * ing.avgUnitCost;
        const newQty = Number((ing.stockQty + item.qty).toFixed(2));
        ing.avgUnitCost = newQty > 0 ? Math.round((prevValue + lineTotal) / newQty) : item.unitCost;
        ing.stockQty = newQty;
        ing.updatedAt = new Date().toISOString();

        store.data.stock_receipt_items.push({
          id: store.nextId('stock_receipt_items'),
          receiptId: id,
          ingredientId: ing.id,
          qty: item.qty,
          unitCost: item.unitCost,
          lineTotal,
        });
      }

      const todayStr = new Date().toISOString().slice(0, 10);
      store.data.stock_receipts.push({
        id,
        receiptCode: code,
        createdBy: req.user!.id,
        supplierName: cleanText(parsed.data.supplierName, 120),
        totalCost,
        note: cleanText(parsed.data.note, 240),
        receiptDate: todayStr,
      });

      // Automatically record expense entry for stock import
      store.data.expenses.push({
        id: store.nextId('expenses'),
        category: 'import',
        description: `Nhập kho ${code} – ${cleanText(parsed.data.supplierName, 80)}`,
        amount: totalCost,
        expenseDate: todayStr,
        refReceiptId: id,
        createdBy: req.user!.id,
      });

      store.logAudit(req.user!.id, 'STOCK_RECEIPT_CREATE', 'stock_receipts', code, {
        supplier: cleanText(parsed.data.supplierName, 120),
        totalCost,
      });
      return id;
    });

    const health = store.getLivingCafeHealth();
    io.to('staff').emit('stock:alert', { items: store.getLowStockItems() });
    io.to('staff').emit('menu:updated', { items: store.getMenuViews(false) });
    io.emit('mascot:updated', health);

    res.status(201).json({
      receipt: store.getReceiptViews().find((r) => r.id === receiptId),
      ingredients: store.data.ingredients,
      health,
    });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Lỗi nhập kho.' });
  }
});

const stockAdjustSchema = z.object({
  actualQty: z.number().min(0).max(1000000),
  reason: z.string().min(2).max(200),
});

app.post('/api/inventory/:id/audit', requireAuth, requireRole('owner', 'manager'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = stockAdjustSchema.safeParse(req.body);
  if (!parsed.success || !Number.isInteger(id)) {
    res.status(400).json({ error: 'Số lượng kiểm kho và lý do chưa hợp lệ.' });
    return;
  }
  const ing = store.data.ingredients.find((i) => i.id === id);
  if (!ing) {
    res.status(404).json({ error: 'Không tìm thấy nguyên liệu.' });
    return;
  }
  const prev = ing.stockQty;
  const diff = Number((parsed.data.actualQty - prev).toFixed(2));
  store.runTransaction(() => {
    ing.stockQty = parsed.data.actualQty;
    ing.updatedAt = new Date().toISOString();
    store.logAudit(req.user!.id, 'STOCK_AUDIT_ADJUST', 'ingredients', id, {
      name: ing.name,
      previousQty: prev,
      actualQty: parsed.data.actualQty,
      diff,
      reason: cleanText(parsed.data.reason, 200),
    });
  });
  io.to('staff').emit('stock:alert', { items: store.getLowStockItems() });
  io.to('staff').emit('menu:updated', { items: store.getMenuViews(false) });
  io.emit('mascot:updated', store.getLivingCafeHealth());
  res.json({ ingredient: ing, diff });
});

// ---------------- STAFF, SHIFTS, ATTENDANCE, TASKS, REWARDS ----------------
app.get('/api/staff/overview', requireAuth, requireRole('owner', 'manager', 'cashier', 'barista'), (req: AuthedRequest, res) => {
  const isManager = req.user!.roleCode === 'owner' || req.user!.roleCode === 'manager';
  const shifts = store.getShiftViews();
  const tasks = store.getTaskViews();
  const attendances = store.getAttendanceViews();
  res.json({
    users: isManager ? store.getUsers() : [req.user!],
    roles: store.data.roles,
    shifts: isManager ? shifts : shifts.filter((s) => s.userId === req.user!.id),
    attendances: isManager ? attendances : attendances.filter((a) => a.userId === req.user!.id),
    tasks: isManager ? tasks : tasks.filter((t) => t.assignedTo === req.user!.id),
    leaderboard: store.getRewardViews(),
  });
});

const shiftSchema = z.object({
  userId: z.number().int().positive(),
  shiftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  shiftName: z.enum(['Sáng', 'Chiều', 'Tối']),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
});

app.post('/api/staff/shifts', requireAuth, requireRole('owner', 'manager'), (req: AuthedRequest, res) => {
  const parsed = shiftSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Thông tin ca làm chưa hợp lệ.' });
    return;
  }
  const shift = store.runTransaction(() => {
    const rec = { id: store.nextId('shifts'), ...parsed.data };
    store.data.shifts.push(rec);
    return rec;
  });
  res.status(201).json({ shift: store.getShiftViews().find((s) => s.id === shift.id) });
});

app.post('/api/staff/attendance/check', requireAuth, requireRole('owner', 'manager', 'cashier', 'barista'), (req: AuthedRequest, res) => {
  const shiftId = Number(req.body?.['shiftId']);
  const shift = store.data.shifts.find((s) => s.id === shiftId);
  if (!shift) {
    res.status(404).json({ error: 'Không tìm thấy ca làm.' });
    return;
  }
  if (shift.userId !== req.user!.id && req.user!.roleCode !== 'owner' && req.user!.roleCode !== 'manager') {
    res.status(403).json({ error: 'Bạn chỉ có thể chấm công ca của mình.' });
    return;
  }

  const record = store.runTransaction(() => {
    const existing = store.data.attendances.find((a) => a.shiftId === shiftId && a.userId === shift.userId);
    if (!existing) {
      const rec = {
        id: store.nextId('attendances'),
        userId: shift.userId,
        shiftId,
        checkInAt: new Date().toISOString(),
        checkOutAt: null,
        status: 'present' as const,
      };
      store.data.attendances.push(rec);
      return rec;
    }
    if (!existing.checkOutAt) {
      existing.checkOutAt = new Date().toISOString();
      existing.status = 'completed';
    }
    return existing;
  });
  res.json({ attendance: store.getAttendanceViews().find((a) => a.id === record.id) });
});

const taskSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().max(240).optional().default(''),
  shiftId: z.number().int().positive(),
  assignedTo: z.number().int().positive(),
  rewardPoints: z.number().int().min(1).max(100),
});

app.post('/api/staff/tasks', requireAuth, requireRole('owner', 'manager'), (req: AuthedRequest, res) => {
  const parsed = taskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Thông tin nhiệm vụ chưa hợp lệ.' });
    return;
  }
  const task = store.runTransaction(() => {
    const rec = {
      id: store.nextId('tasks'),
      title: cleanText(parsed.data.title, 120),
      description: cleanText(parsed.data.description, 240),
      shiftId: parsed.data.shiftId,
      assignedTo: parsed.data.assignedTo,
      createdBy: req.user!.id,
      rewardPoints: parsed.data.rewardPoints,
      status: 'pending' as const,
      completedAt: null,
    };
    store.data.tasks.push(rec);
    return rec;
  });
  res.status(201).json({ task: store.getTaskViews().find((t) => t.id === task.id) });
});

app.post('/api/staff/tasks/:id/complete', requireAuth, requireRole('owner', 'manager', 'cashier', 'barista'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const task = store.data.tasks.find((t) => t.id === id);
  if (!task) {
    res.status(404).json({ error: 'Không tìm thấy nhiệm vụ.' });
    return;
  }
  if (task.status === 'done') {
    res.status(400).json({ error: 'Nhiệm vụ đã hoàn thành trước đó.' });
    return;
  }
  if (task.assignedTo !== req.user!.id && req.user!.roleCode !== 'owner' && req.user!.roleCode !== 'manager') {
    res.status(403).json({ error: 'Bạn chỉ được xác nhận nhiệm vụ thuộc ca của mình.' });
    return;
  }
  const rewardResult = store.runTransaction(() => {
    task.status = 'done';
    task.completedAt = new Date().toISOString();
    return store.addRewardPoints(task.assignedTo, task.rewardPoints);
  });
  io.to('staff').emit('task:completed', { taskId: task.id, leaderboard: store.getRewardViews() });
  res.json({
    task: store.getTaskViews().find((t) => t.id === task.id),
    reward: rewardResult,
    leaderboard: store.getRewardViews(),
  });
});

// ---------------- FINANCE & REPORTS ----------------
app.get('/api/finance/expenses', requireAuth, requireRole('owner', 'manager'), (_req, res) => {
  res.json({ expenses: store.getExpenseViews() });
});

const expenseSchema = z.object({
  category: z.enum(['import', 'salary', 'utility', 'other']),
  description: z.string().min(2).max(180),
  amount: z.number().int().min(1000).max(500000000),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

app.post('/api/finance/expenses', requireAuth, requireRole('owner', 'manager'), (req: AuthedRequest, res) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Thông tin khoản chi chưa hợp lệ.' });
    return;
  }
  const exp = store.runTransaction(() => {
    const rec = {
      id: store.nextId('expenses'),
      category: parsed.data.category as ExpenseCategory,
      description: cleanText(parsed.data.description, 180),
      amount: parsed.data.amount,
      expenseDate: parsed.data.expenseDate,
      refReceiptId: null,
      createdBy: req.user!.id,
    };
    store.data.expenses.push(rec);
    store.logAudit(req.user!.id, 'EXPENSE_CREATE', 'expenses', rec.id, { amount: rec.amount, category: rec.category });
    return rec;
  });
  res.status(201).json({ expense: store.getExpenseViews().find((e) => e.id === exp.id) });
});

app.get('/api/reports', requireAuth, requireRole('owner', 'manager'), (req, res) => {
  const r = req.query['range'];
  const range = r === 'day' || r === 'week' || r === 'month' ? r : 'week';
  res.json(store.getReportSummary(range));
});

// ---------------- EXTENDED: FORECAST, COFFEE LOTS, EXPERIMENTS ----------------
app.get('/api/forecast', requireAuth, requireRole('owner', 'manager'), (req, res) => {
  const weather = typeof req.query['weather'] === 'string' ? req.query['weather'] : undefined;
  const holidayParam = req.query['holiday'];
  const isHoliday = holidayParam === 'true' ? true : holidayParam === 'false' ? false : undefined;
  res.json({ rows: store.getDemandForecast(weather, isHoliday) });
});

const lotSchema = z.object({
  lotCode: z.string().regex(/^[a-zA-Z0-9_-]{3,40}$/),
  name: z.string().min(2).max(120),
  origin: z.string().min(2).max(160),
  farm: z.string().min(2).max(120),
  roastLevel: z.string().min(2).max(80),
  roastDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  processMethod: z.string().min(2).max(80),
  tastingNotes: z.string().min(2).max(200),
});

app.post('/api/lots', requireAuth, requireRole('owner', 'manager'), (req: AuthedRequest, res) => {
  const parsed = lotSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Thông tin lô hạt chưa hợp lệ (mã lô chỉ gồm chữ, số, dấu - hoặc _).' });
    return;
  }
  const exists = store.data.coffee_lots.some((l) => l.lotCode.toUpperCase() === parsed.data.lotCode.toUpperCase());
  if (exists) {
    res.status(400).json({ error: 'Mã lô hạt này đã tồn tại.' });
    return;
  }
  const lot = store.runTransaction(() => {
    const rec = {
      id: store.nextId('coffee_lots'),
      lotCode: parsed.data.lotCode.toUpperCase(),
      name: cleanText(parsed.data.name, 120),
      origin: cleanText(parsed.data.origin, 160),
      farm: cleanText(parsed.data.farm, 120),
      roastLevel: cleanText(parsed.data.roastLevel, 80),
      roastDate: parsed.data.roastDate,
      processMethod: cleanText(parsed.data.processMethod, 80),
      tastingNotes: cleanText(parsed.data.tastingNotes, 200),
      isActive: true,
    };
    store.data.coffee_lots.push(rec);
    store.logAudit(req.user!.id, 'LOT_CREATE', 'coffee_lots', rec.lotCode, { name: rec.name });
    return rec;
  });
  res.status(201).json({ lot });
});

app.get('/api/experiments', requireAuth, requireRole('owner', 'manager'), (_req, res) => {
  res.json({ experiments: store.getExperimentViews() });
});

const expSchema = z.object({
  menuItemId: z.number().int().positive(),
  hypothesis: z.string().min(5).max(240),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  targetOrders: z.number().int().min(1).max(1000),
  notes: z.string().max(240).optional().default(''),
});

app.post('/api/experiments', requireAuth, requireRole('owner', 'manager'), (req: AuthedRequest, res) => {
  const parsed = expSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Thông tin thử nghiệm công thức chưa hợp lệ.' });
    return;
  }
  const menu = store.data.menu_items.find((m) => m.id === parsed.data.menuItemId && !m.deletedAt);
  if (!menu) {
    res.status(404).json({ error: 'Không tìm thấy món để thử nghiệm.' });
    return;
  }
  const exp = store.runTransaction(() => {
    menu.isExperiment = true;
    const rec = {
      id: store.nextId('recipe_experiments'),
      menuItemId: parsed.data.menuItemId,
      hypothesis: cleanText(parsed.data.hypothesis, 240),
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      targetOrders: parsed.data.targetOrders,
      status: 'testing' as const,
      notes: cleanText(parsed.data.notes, 240),
    };
    store.data.recipe_experiments.push(rec);
    return rec;
  });
  res.status(201).json({ experiment: store.getExperimentViews().find((e) => e.id === exp.id) });
});

app.patch('/api/experiments/:id', requireAuth, requireRole('owner', 'manager'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const status = req.body?.['status'];
  if (!['testing', 'promoted', 'archived'].includes(status)) {
    res.status(400).json({ error: 'Trạng thái không hợp lệ.' });
    return;
  }
  const exp = store.data.recipe_experiments.find((e) => e.id === id);
  if (!exp) {
    res.status(404).json({ error: 'Không tìm thấy thử nghiệm.' });
    return;
  }
  store.runTransaction(() => {
    exp.status = status;
    const menu = store.data.menu_items.find((m) => m.id === exp.menuItemId);
    if (menu && status === 'promoted') menu.isExperiment = false;
    if (menu && status === 'archived') menu.isAvailable = false;
  });
  res.json({ experiment: store.getExperimentViews().find((e) => e.id === id) });
});

// ---------------- OWNER ONLY: SETTINGS, ACCOUNTS, AUDIT LOGS ----------------
app.get('/api/settings', requireAuth, requireRole('owner'), (_req, res) => {
  res.json({
    settings: store.data.shop_settings,
    users: store.getUsers(),
    roles: store.data.roles,
    auditLogs: store.getAuditLogViews().slice(0, 60),
  });
});

const settingsSchema = z.object({
  shopName: z.string().min(2).max(100),
  address: z.string().min(4).max(200),
  dailyRevenueTarget: z.number().int().min(50000).max(500000000),
  monthlyRevenueTarget: z.number().int().min(500000).max(5000000000),
  targetPrepMinutes: z.number().int().min(1).max(30),
});

app.put('/api/settings', requireAuth, requireRole('owner'), (req: AuthedRequest, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Thông số cấu hình không hợp lệ.' });
    return;
  }
  store.runTransaction(() => {
    store.data.shop_settings = {
      shopName: cleanText(parsed.data.shopName, 100),
      address: cleanText(parsed.data.address, 200),
      dailyRevenueTarget: parsed.data.dailyRevenueTarget,
      monthlyRevenueTarget: parsed.data.monthlyRevenueTarget,
      targetPrepMinutes: parsed.data.targetPrepMinutes,
    };
    store.logAudit(req.user!.id, 'SETTINGS_UPDATE', 'shop_settings', '1', { ...store.data.shop_settings });
  });
  io.emit('mascot:updated', store.getLivingCafeHealth());
  res.json({ settings: store.data.shop_settings });
});

const newUserSchema = z.object({
  username: z.string().regex(/^[a-zA-Z0-9_]{3,32}$/),
  password: z.string().min(6).max(64),
  fullName: z.string().min(2).max(100),
  email: z.string().email().max(120),
  phone: z.string().max(20).optional().default(''),
  roleCode: z.enum(['owner', 'manager', 'cashier', 'barista', 'customer']),
});

app.post('/api/users', requireAuth, requireRole('owner'), (req: AuthedRequest, res) => {
  const parsed = newUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Thông tin tài khoản chưa hợp lệ (mật khẩu tối thiểu 6 ký tự).' });
    return;
  }
  const uname = parsed.data.username.toLowerCase();
  if (store.data.users.some((u) => u.username.toLowerCase() === uname)) {
    res.status(400).json({ error: 'Tên đăng nhập này đã tồn tại.' });
    return;
  }
  const role = store.data.roles.find((r) => r.code === (parsed.data.roleCode as RoleCode));
  if (!role) {
    res.status(400).json({ error: 'Vai trò không hợp lệ.' });
    return;
  }
  const created = store.runTransaction(() => {
    const id = store.nextId('users');
    const user = {
      id,
      username: uname,
      passwordHash: hashPassword(parsed.data.password),
      fullName: cleanText(parsed.data.fullName, 100),
      email: cleanText(parsed.data.email, 120),
      phone: cleanText(parsed.data.phone, 20),
      roleId: role.id,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    store.data.users.push(user);
    store.logAudit(req.user!.id, 'USER_CREATE', 'users', id, { username: user.username, role: role.code });
    return user;
  });
  res.status(201).json({ user: store.toSafeUser(created.id) });
});

app.patch('/api/users/:id/toggle', requireAuth, requireRole('owner'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (id === req.user!.id) {
    res.status(400).json({ error: 'Bạn không thể tự khóa tài khoản đang đăng nhập.' });
    return;
  }
  const user = store.data.users.find((u) => u.id === id);
  if (!user) {
    res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    return;
  }
  store.runTransaction(() => {
    user.isActive = !user.isActive;
    store.logAudit(req.user!.id, 'USER_STATUS_CHANGE', 'users', id, { username: user.username, isActive: user.isActive });
  });
  res.json({ user: store.toSafeUser(id) });
});

// Unknown /api route returns 404 JSON
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Không tìm thấy API yêu cầu.' });
});

// Error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Đã xảy ra lỗi hệ thống.' });
});

async function bootstrap() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Living Café server đang chạy tại http://localhost:${PORT}`);
  });
}

bootstrap();
