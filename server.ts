import express, { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { db, hashPassword, initDatabase, verifyPassword } from './src/server/db.ts';
import type { User, UserRole } from './src/types.ts';

initDatabase();

const app = express();
const PORT = 3000;
const SESSION_COOKIE = 'fdm_session';

const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

interface AuthRequest extends Request {
  user?: User;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      result[key] = val;
    }
  }
  return result;
}

function getUserWithFarmer(userId: number): User | null {
  const userRow = db.prepare(`
    SELECT user_id, name, email, phone, role, status, created_at
    FROM users
    WHERE user_id = ?
  `).get(userId) as Omit<User, 'farmer'> | undefined;

  if (!userRow) return null;

  let farmer = null;
  if (userRow.role === 'farmer') {
    farmer = db.prepare(`
      SELECT farmer_id, user_id, farm_name, address, location, bio, specialty
      FROM farmers
      WHERE user_id = ?
    `).get(userId) || null;
  }

  return {
    ...userRow,
    farmer: farmer as User['farmer'],
  };
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE] || null;
}

function attachUser(req: AuthRequest, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    return next();
  }
  const session = db.prepare(`
    SELECT user_id, expires_at FROM sessions WHERE token = ?
  `).get(token) as { user_id: number; expires_at: string } | undefined;

  if (!session || new Date(session.expires_at).getTime() < Date.now()) {
    if (session) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    return next();
  }

  const user = getUserWithFarmer(session.user_id);
  if (user && user.status === 'Active') {
    req.user = user;
  }
  next();
}

app.use(attachUser);

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  next();
}

function requireRole(roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission for this action.' });
      return;
    }
    next();
  };
}

function createSession(req: Request, res: Response, userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const cookieAttrs = isHttps
    ? `Path=/; HttpOnly; SameSite=None; Secure; Max-Age=${7 * 24 * 60 * 60}`
    : `Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`;
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${encodeURIComponent(token)}; ${cookieAttrs}`);
  return token;
}

// ---------------- AUTH ROUTES ----------------

app.get('/api/auth/me', (req: AuthRequest, res: Response) => {
  res.json({ user: req.user || null });
});

app.post('/api/auth/register', (req: Request, res: Response) => {
  const { name, email, password, phone, role, farm_name, address, location, specialty, bio } = req.body ?? {};
  if (!name || !email || !password || !phone || !role) {
    res.status(400).json({ error: 'Name, email, phone, password, and role are required.' });
    return;
  }
  if (!['farmer', 'customer'].includes(role)) {
    res.status(400).json({ error: 'Registration role must be farmer or customer.' });
    return;
  }
  if (String(password).length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT user_id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  if (role === 'farmer' && (!farm_name || !location || !address)) {
    res.status(400).json({ error: 'Farmers must provide farm name, location, and farm address.' });
    return;
  }

  const now = new Date().toISOString();
  const passwordHash = hashPassword(String(password));

  const userId = db.transaction(() => {
    const resUser = db.prepare(`
      INSERT INTO users (name, email, password_hash, phone, role, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'Active', ?)
    `).run(String(name).trim(), normalizedEmail, passwordHash, String(phone).trim(), role, now);
    const uid = Number(resUser.lastInsertRowid);

    if (role === 'farmer') {
      db.prepare(`
        INSERT INTO farmers (user_id, farm_name, address, location, bio, specialty)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        uid,
        String(farm_name).trim(),
        String(address).trim(),
        String(location).trim(),
        String(bio || '').trim(),
        String(specialty || 'Seasonal Produce').trim()
      );
    }
    return uid;
  })();

  const token = createSession(req, res, userId);
  res.status(201).json({ user: getUserWithFarmer(userId), token });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const row = db.prepare(`
    SELECT user_id, password_hash, status FROM users WHERE email = ?
  `).get(normalizedEmail) as { user_id: number; password_hash: string; status: string } | undefined;

  if (!row || !verifyPassword(String(password), row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (row.status === 'Suspended') {
    res.status(403).json({ error: 'This account is currently suspended by the administrator.' });
    return;
  }

  const token = createSession(req, res, row.user_id);
  res.json({ user: getUserWithFarmer(row.user_id), token });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const token = extractToken(req);
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const clearAttrs = isHttps
    ? 'Path=/; HttpOnly; SameSite=None; Secure; Max-Age=0'
    : 'Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; ${clearAttrs}`);
  res.json({ ok: true });
});

// ---------------- PUBLIC MARKETPLACE & STATS ----------------

app.get('/api/stats', (_req: Request, res: Response) => {
  const activeFarms = (db.prepare(`
    SELECT COUNT(*) as cnt FROM farmers f
    JOIN users u ON u.user_id = f.user_id
    WHERE u.status = 'Active'
  `).get() as { cnt: number }).cnt;

  const listedProducts = (db.prepare(`
    SELECT COUNT(*) as cnt FROM products WHERE review_status = 'Approved'
  `).get() as { cnt: number }).cnt;

  const fulfilledOrders = (db.prepare(`
    SELECT COUNT(*) as cnt FROM order_requests WHERE status IN ('Accepted', 'Fulfilled')
  `).get() as { cnt: number }).cnt;

  const totalEnquiries = (db.prepare(`
    SELECT COUNT(*) as cnt FROM enquiries
  `).get() as { cnt: number }).cnt;

  res.json({
    active_farms: activeFarms,
    listed_products: listedProducts,
    fulfilled_orders: fulfilledOrders,
    total_enquiries: totalEnquiries,
  });
});

app.get('/api/products', (req: Request, res: Response) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim();
  const availability = String(req.query.availability || '').trim();
  const farmerId = req.query.farmer_id ? Number(req.query.farmer_id) : null;
  const sort = String(req.query.sort || 'newest');

  let sql = `
    SELECT
      p.*,
      f.farm_name,
      f.address as farmer_address,
      u.name as farmer_name,
      u.phone as farmer_phone,
      (SELECT ROUND(AVG(rating), 1) FROM feedback fb WHERE fb.farmer_id = p.farmer_id) as avg_rating,
      (SELECT COUNT(*) FROM feedback fb WHERE fb.farmer_id = p.farmer_id) as review_count
    FROM products p
    JOIN farmers f ON f.farmer_id = p.farmer_id
    JOIN users u ON u.user_id = f.user_id
    WHERE p.review_status = 'Approved' AND u.status = 'Active'
  `;
  const params: unknown[] = [];

  if (search) {
    sql += ` AND (LOWER(p.product_name) LIKE ? OR LOWER(p.location) LIKE ? OR LOWER(f.farm_name) LIKE ? OR LOWER(p.category) LIKE ?)`;
    const term = `%${search}%`;
    params.push(term, term, term, term);
  }
  if (category && category !== 'All') {
    sql += ` AND p.category = ?`;
    params.push(category);
  }
  if (availability && availability !== 'All') {
    sql += ` AND p.availability = ?`;
    params.push(availability);
  }
  if (farmerId) {
    sql += ` AND p.farmer_id = ?`;
    params.push(farmerId);
  }

  if (sort === 'price_asc') {
    sql += ` ORDER BY p.price ASC`;
  } else if (sort === 'price_desc') {
    sql += ` ORDER BY p.price DESC`;
  } else {
    sql += ` ORDER BY p.product_id DESC`;
  }

  const rows = db.prepare(sql).all(...params);
  res.json({ products: rows });
});

app.get('/api/farmers', (_req: Request, res: Response) => {
  const rows = db.prepare(`
    SELECT
      f.*,
      u.name as owner_name,
      u.email as owner_email,
      u.phone as owner_phone,
      (SELECT COUNT(*) FROM products p WHERE p.farmer_id = f.farmer_id AND p.review_status = 'Approved') as product_count,
      (SELECT ROUND(AVG(rating), 1) FROM feedback fb WHERE fb.farmer_id = f.farmer_id) as avg_rating,
      (SELECT COUNT(*) FROM feedback fb WHERE fb.farmer_id = f.farmer_id) as review_count
    FROM farmers f
    JOIN users u ON u.user_id = f.user_id
    WHERE u.status = 'Active'
    ORDER BY f.farmer_id ASC
  `).all();
  res.json({ farmers: rows });
});

app.get('/api/feedback', (req: Request, res: Response) => {
  const farmerId = req.query.farmer_id ? Number(req.query.farmer_id) : null;
  const productId = req.query.product_id ? Number(req.query.product_id) : null;

  let sql = `
    SELECT
      fb.*,
      u.name as customer_name,
      f.farm_name,
      p.product_name
    FROM feedback fb
    JOIN users u ON u.user_id = fb.customer_id
    JOIN farmers f ON f.farmer_id = fb.farmer_id
    LEFT JOIN products p ON p.product_id = fb.product_id
    WHERE 1=1
  `;
  const params: unknown[] = [];
  if (farmerId) {
    sql += ` AND fb.farmer_id = ?`;
    params.push(farmerId);
  }
  if (productId) {
    sql += ` AND fb.product_id = ?`;
    params.push(productId);
  }
  sql += ` ORDER BY fb.feedback_id DESC`;

  const rows = db.prepare(sql).all(...params);
  res.json({ feedback: rows });
});

// ---------------- FARMER PROFILE & PRODUCT MANAGEMENT ----------------

app.put('/api/farmer/profile', requireRole(['farmer']), (req: AuthRequest, res: Response) => {
  const { farm_name, address, location, bio, specialty, phone, name } = req.body ?? {};
  if (!farm_name || !address || !location) {
    res.status(400).json({ error: 'Farm name, address, and location are required.' });
    return;
  }

  db.transaction(() => {
    if (name || phone) {
      db.prepare('UPDATE users SET name = COALESCE(?, name), phone = COALESCE(?, phone) WHERE user_id = ?')
        .run(name ? String(name).trim() : null, phone ? String(phone).trim() : null, req.user!.user_id);
    }
    db.prepare(`
      UPDATE farmers
      SET farm_name = ?, address = ?, location = ?, bio = ?, specialty = ?
      WHERE user_id = ?
    `).run(
      String(farm_name).trim(),
      String(address).trim(),
      String(location).trim(),
      String(bio || '').trim(),
      String(specialty || '').trim(),
      req.user!.user_id
    );
  })();

  res.json({ user: getUserWithFarmer(req.user!.user_id) });
});

app.get('/api/farmer/products', requireRole(['farmer']), (req: AuthRequest, res: Response) => {
  const farmerId = req.user!.farmer?.farmer_id;
  if (!farmerId) {
    res.json({ products: [] });
    return;
  }
  const rows = db.prepare(`
    SELECT
      p.*,
      f.farm_name,
      f.address as farmer_address,
      u.name as farmer_name,
      u.phone as farmer_phone,
      (SELECT ROUND(AVG(rating), 1) FROM feedback fb WHERE fb.farmer_id = p.farmer_id) as avg_rating,
      (SELECT COUNT(*) FROM feedback fb WHERE fb.farmer_id = p.farmer_id) as review_count
    FROM products p
    JOIN farmers f ON f.farmer_id = p.farmer_id
    JOIN users u ON u.user_id = f.user_id
    WHERE p.farmer_id = ?
    ORDER BY p.product_id DESC
  `).all(farmerId);
  res.json({ products: rows });
});

app.post('/api/farmer/products', requireRole(['farmer']), (req: AuthRequest, res: Response) => {
  const farmer = req.user!.farmer;
  if (!farmer) {
    res.status(400).json({ error: 'Complete your farmer profile before adding products.' });
    return;
  }

  const { product_name, category, price, market_price, unit, quantity, location, availability, description, image_url } = req.body ?? {};
  if (!product_name || !category || price === undefined || quantity === undefined) {
    res.status(400).json({ error: 'Product name, category, price, and quantity are required.' });
    return;
  }
  const numPrice = Number(price);
  const numQty = Number(quantity);
  const hasMarketPrice = market_price !== undefined && market_price !== null && String(market_price).trim() !== '';
  const numMarketPrice = hasMarketPrice ? Number(market_price) : null;

  if (Number.isNaN(numPrice) || numPrice <= 0 || Number.isNaN(numQty) || numQty < 0) {
    res.status(400).json({ error: 'Price must be positive and quantity cannot be negative.' });
    return;
  }
  if (numMarketPrice !== null && (Number.isNaN(numMarketPrice) || numMarketPrice <= 0)) {
    res.status(400).json({ error: 'Karnataka market reference price must be positive.' });
    return;
  }

  const defaultImageByCategory: Record<string, string> = {
    Vegetables: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.48.59_PM_5baf8a28.jpeg',
    Fruits: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.46_PM__2__4b26c48f.jpeg',
    'Grains & Pulses': '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.48.57_PM_e770a4d1.jpeg',
    'Dairy & Honey': '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.45_PM_c98f0a3d.jpeg',
  };

  const resolvedImg = image_url || defaultImageByCategory[category] || '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.48.59_PM_5baf8a28.jpeg';
  const resolvedAvail = availability || (numQty === 0 ? 'Out of Stock' : 'Available');

  const result = db.prepare(`
    INSERT INTO products (
      farmer_id, product_name, category, price, market_price, unit, quantity, location,
      availability, description, image_url, review_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?)
  `).run(
    farmer.farmer_id,
    String(product_name).trim(),
    String(category).trim(),
    numPrice,
    numMarketPrice,
    String(unit || 'kg').trim(),
    numQty,
    String(location || farmer.location).trim(),
    resolvedAvail,
    String(description || '').trim(),
    resolvedImg,
    new Date().toISOString()
  );

  res.status(201).json({ product_id: Number(result.lastInsertRowid) });
});

app.put('/api/farmer/products/:id', requireRole(['farmer']), (req: AuthRequest, res: Response) => {
  const productId = Number(req.params.id);
  const farmerId = req.user!.farmer?.farmer_id;
  const existing = db.prepare('SELECT * FROM products WHERE product_id = ? AND farmer_id = ?').get(productId, farmerId);
  if (!existing) {
    res.status(404).json({ error: 'Product not found for your farm.' });
    return;
  }

  const { product_name, category, price, market_price, unit, quantity, location, availability, description, image_url } = req.body ?? {};
  const numPrice = Number(price);
  const numQty = Number(quantity);
  const hasMarketPrice = market_price !== undefined && market_price !== null && String(market_price).trim() !== '';
  const numMarketPrice = hasMarketPrice ? Number(market_price) : null;

  if (Number.isNaN(numPrice) || numPrice <= 0 || Number.isNaN(numQty) || numQty < 0) {
    res.status(400).json({ error: 'Valid positive price and non-negative quantity are required.' });
    return;
  }
  if (numMarketPrice !== null && (Number.isNaN(numMarketPrice) || numMarketPrice <= 0)) {
    res.status(400).json({ error: 'Karnataka market reference price must be positive.' });
    return;
  }

  db.prepare(`
    UPDATE products
    SET product_name = ?, category = ?, price = ?, market_price = ?, unit = ?, quantity = ?, location = ?,
        availability = ?, description = ?, image_url = COALESCE(?, image_url)
    WHERE product_id = ? AND farmer_id = ?
  `).run(
    String(product_name).trim(),
    String(category).trim(),
    numPrice,
    numMarketPrice,
    String(unit || 'kg').trim(),
    numQty,
    String(location).trim(),
    String(availability).trim(),
    String(description || '').trim(),
    image_url || null,
    productId,
    farmerId
  );

  res.json({ ok: true });
});

app.delete('/api/farmer/products/:id', requireRole(['farmer']), (req: AuthRequest, res: Response) => {
  const productId = Number(req.params.id);
  const farmerId = req.user!.farmer?.farmer_id;
  const result = db.prepare('DELETE FROM products WHERE product_id = ? AND farmer_id = ?').run(productId, farmerId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  res.json({ ok: true });
});

// ---------------- ENQUIRIES ----------------

app.get('/api/enquiries', requireAuth, (req: AuthRequest, res: Response) => {
  const user = req.user!;
  let sql = `
    SELECT
      e.*,
      cu.name as customer_name,
      cu.email as customer_email,
      cu.phone as customer_phone,
      f.farm_name,
      fu.name as farmer_name,
      p.product_name
    FROM enquiries e
    JOIN users cu ON cu.user_id = e.customer_id
    JOIN farmers f ON f.farmer_id = e.farmer_id
    JOIN users fu ON fu.user_id = f.user_id
    LEFT JOIN products p ON p.product_id = e.product_id
  `;
  const params: unknown[] = [];
  if (user.role === 'customer') {
    sql += ' WHERE e.customer_id = ?';
    params.push(user.user_id);
  } else if (user.role === 'farmer') {
    sql += ' WHERE e.farmer_id = ?';
    params.push(user.farmer?.farmer_id || -1);
  }
  sql += ' ORDER BY e.enquiry_id DESC';

  const rows = db.prepare(sql).all(...params);
  res.json({ enquiries: rows });
});

app.post('/api/enquiries', requireRole(['customer']), (req: AuthRequest, res: Response) => {
  const { farmer_id, product_id, message } = req.body ?? {};
  if (!farmer_id || !message || String(message).trim().length < 3) {
    res.status(400).json({ error: 'Farmer and an enquiry message are required.' });
    return;
  }

  const farmer = db.prepare('SELECT farmer_id FROM farmers WHERE farmer_id = ?').get(Number(farmer_id));
  if (!farmer) {
    res.status(404).json({ error: 'Farmer not found.' });
    return;
  }

  const result = db.prepare(`
    INSERT INTO enquiries (customer_id, farmer_id, product_id, message, status, created_at)
    VALUES (?, ?, ?, ?, 'Pending', ?)
  `).run(
    req.user!.user_id,
    Number(farmer_id),
    product_id ? Number(product_id) : null,
    String(message).trim(),
    new Date().toISOString()
  );

  res.status(201).json({ enquiry_id: Number(result.lastInsertRowid) });
});

app.put('/api/enquiries/:id/reply', requireRole(['farmer']), (req: AuthRequest, res: Response) => {
  const enquiryId = Number(req.params.id);
  const farmerId = req.user!.farmer?.farmer_id;
  const { reply, status } = req.body ?? {};
  if (!reply || String(reply).trim().length < 2) {
    res.status(400).json({ error: 'Reply text is required.' });
    return;
  }

  const nextStatus = status === 'Closed' ? 'Closed' : 'Replied';
  const result = db.prepare(`
    UPDATE enquiries
    SET reply = ?, status = ?
    WHERE enquiry_id = ? AND farmer_id = ?
  `).run(String(reply).trim(), nextStatus, enquiryId, farmerId);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Enquiry not found for your farm.' });
    return;
  }
  res.json({ ok: true });
});

// ---------------- ORDER REQUESTS ----------------

app.get('/api/orders', requireAuth, (req: AuthRequest, res: Response) => {
  const user = req.user!;
  let sql = `
    SELECT
      o.*,
      cu.name as customer_name,
      cu.phone as customer_phone,
      cu.email as customer_email,
      f.farm_name,
      fu.name as farmer_name,
      p.product_name,
      p.unit,
      p.price as unit_price
    FROM order_requests o
    JOIN users cu ON cu.user_id = o.customer_id
    JOIN farmers f ON f.farmer_id = o.farmer_id
    JOIN users fu ON fu.user_id = f.user_id
    JOIN products p ON p.product_id = o.product_id
  `;
  const params: unknown[] = [];
  if (user.role === 'customer') {
    sql += ' WHERE o.customer_id = ?';
    params.push(user.user_id);
  } else if (user.role === 'farmer') {
    sql += ' WHERE o.farmer_id = ?';
    params.push(user.farmer?.farmer_id || -1);
  }
  sql += ' ORDER BY o.order_id DESC';

  const rows = db.prepare(sql).all(...params);
  res.json({ orders: rows });
});

app.post('/api/orders', requireRole(['customer']), (req: AuthRequest, res: Response) => {
  const { product_id, quantity, delivery_note } = req.body ?? {};
  const qty = Number(quantity);
  if (!product_id || Number.isNaN(qty) || qty <= 0) {
    res.status(400).json({ error: 'Valid product and positive quantity are required.' });
    return;
  }

  const product = db.prepare(`
    SELECT * FROM products WHERE product_id = ? AND review_status = 'Approved'
  `).get(Number(product_id)) as {
    product_id: number;
    farmer_id: number;
    price: number;
    quantity: number;
    availability: string;
  } | undefined;

  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  if (product.availability === 'Out of Stock' || product.quantity < qty) {
    res.status(400).json({ error: `Only ${product.quantity} units are currently available.` });
    return;
  }

  const totalPrice = Number((product.price * qty).toFixed(2));
  const result = db.prepare(`
    INSERT INTO order_requests (customer_id, farmer_id, product_id, quantity, total_price, delivery_note, request_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')
  `).run(
    req.user!.user_id,
    product.farmer_id,
    product.product_id,
    qty,
    totalPrice,
    String(delivery_note || '').trim(),
    new Date().toISOString()
  );

  res.status(201).json({ order_id: Number(result.lastInsertRowid) });
});

app.post('/api/orders/batch', requireRole(['customer']), (req: AuthRequest, res: Response) => {
  const { items, delivery_note } = req.body ?? {};
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'Your cart is empty. Add at least one produce item before checking out.' });
    return;
  }

  const normalizedItems = items.map((entry: { product_id?: unknown; quantity?: unknown }) => ({
    product_id: Number(entry?.product_id),
    quantity: Number(entry?.quantity),
  }));

  for (const item of normalizedItems) {
    if (!item.product_id || Number.isNaN(item.quantity) || item.quantity <= 0) {
      res.status(400).json({ error: 'Each cart item must have a valid product and positive quantity.' });
      return;
    }
  }

  const now = new Date().toISOString();
  const noteText = String(delivery_note || '').trim();

  try {
    const orderIds = db.transaction(() => {
      const createdIds: number[] = [];
      const selectProd = db.prepare(`
        SELECT product_id, farmer_id, product_name, price, quantity, availability, unit
        FROM products
        WHERE product_id = ? AND review_status = 'Approved'
      `);
      const insertOrder = db.prepare(`
        INSERT INTO order_requests (customer_id, farmer_id, product_id, quantity, total_price, delivery_note, request_date, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')
      `);

      for (const item of normalizedItems) {
        const product = selectProd.get(item.product_id) as
          | {
              product_id: number;
              farmer_id: number;
              product_name: string;
              price: number;
              quantity: number;
              availability: string;
              unit: string;
            }
          | undefined;

        if (!product) {
          throw new Error(`Product #${item.product_id} is no longer available in the marketplace.`);
        }
        if (product.availability === 'Out of Stock' || product.quantity < item.quantity) {
          throw new Error(
            `${product.product_name}: only ${product.quantity} ${product.unit} currently available.`
          );
        }

        const totalPrice = Number((product.price * item.quantity).toFixed(2));
        const inserted = insertOrder.run(
          req.user!.user_id,
          product.farmer_id,
          product.product_id,
          item.quantity,
          totalPrice,
          noteText,
          now
        );
        createdIds.push(Number(inserted.lastInsertRowid));
      }

      return createdIds;
    })();

    res.status(201).json({ order_ids: orderIds });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to submit cart order requests.',
    });
  }
});

app.put('/api/orders/:id/status', requireAuth, (req: AuthRequest, res: Response) => {
  const orderId = Number(req.params.id);
  const { status } = req.body ?? {};
  const user = req.user!;

  const order = db.prepare('SELECT * FROM order_requests WHERE order_id = ?').get(orderId) as {
    order_id: number;
    customer_id: number;
    farmer_id: number;
    product_id: number;
    quantity: number;
    status: string;
  } | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order request not found.' });
    return;
  }

  if (user.role === 'customer') {
    if (order.customer_id !== user.user_id || status !== 'Cancelled' || order.status !== 'Pending') {
      res.status(403).json({ error: 'Customers can only cancel their own pending order requests.' });
      return;
    }
    db.prepare('UPDATE order_requests SET status = ? WHERE order_id = ?').run('Cancelled', orderId);
    res.json({ ok: true });
    return;
  }

  if (user.role === 'farmer') {
    if (order.farmer_id !== user.farmer?.farmer_id) {
      res.status(403).json({ error: 'This order request belongs to another farm.' });
      return;
    }
    if (!['Accepted', 'Fulfilled', 'Declined'].includes(status)) {
      res.status(400).json({ error: 'Invalid order status transition.' });
      return;
    }

    db.transaction(() => {
      // Deduct inventory once when moving from Pending -> Accepted or Fulfilled
      if (order.status === 'Pending' && (status === 'Accepted' || status === 'Fulfilled')) {
        const prod = db.prepare('SELECT quantity FROM products WHERE product_id = ?').get(order.product_id) as { quantity: number } | undefined;
        if (prod) {
          const nextQty = Math.max(0, Number((prod.quantity - order.quantity).toFixed(2)));
          const nextAvail = nextQty === 0 ? 'Out of Stock' : nextQty < 20 ? 'Limited Stock' : 'Available';
          db.prepare('UPDATE products SET quantity = ?, availability = ? WHERE product_id = ?')
            .run(nextQty, nextAvail, order.product_id);
        }
      }
      db.prepare('UPDATE order_requests SET status = ? WHERE order_id = ?').run(status, orderId);
    })();
    res.json({ ok: true });
    return;
  }

  res.status(403).json({ error: 'Unauthorized status update.' });
});

// ---------------- CUSTOMER FEEDBACK ----------------

app.post('/api/feedback', requireRole(['customer']), (req: AuthRequest, res: Response) => {
  const { farmer_id, product_id, rating, comment } = req.body ?? {};
  const numRating = Number(rating);
  if (!farmer_id || Number.isNaN(numRating) || numRating < 1 || numRating > 5 || !comment || String(comment).trim().length < 3) {
    res.status(400).json({ error: 'Rating (1–5) and a brief review comment are required.' });
    return;
  }

  const result = db.prepare(`
    INSERT INTO feedback (customer_id, farmer_id, product_id, rating, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    req.user!.user_id,
    Number(farmer_id),
    product_id ? Number(product_id) : null,
    numRating,
    String(comment).trim(),
    new Date().toISOString()
  );

  res.status(201).json({ feedback_id: Number(result.lastInsertRowid) });
});

// ---------------- ADMIN REVIEW ROUTES ----------------

app.get('/api/admin/overview', requireRole(['admin']), (_req: AuthRequest, res: Response) => {
  const users = db.prepare(`
    SELECT
      u.user_id, u.name, u.email, u.phone, u.role, u.status, u.created_at,
      f.farmer_id, f.farm_name, f.location
    FROM users u
    LEFT JOIN farmers f ON f.user_id = u.user_id
    ORDER BY u.user_id DESC
  `).all();

  const products = db.prepare(`
    SELECT
      p.*,
      f.farm_name,
      u.name as farmer_name
    FROM products p
    JOIN farmers f ON f.farmer_id = p.farmer_id
    JOIN users u ON u.user_id = f.user_id
    ORDER BY p.product_id DESC
  `).all();

  const enquiries = db.prepare(`
    SELECT
      e.*, cu.name as customer_name, f.farm_name, p.product_name
    FROM enquiries e
    JOIN users cu ON cu.user_id = e.customer_id
    JOIN farmers f ON f.farmer_id = e.farmer_id
    LEFT JOIN products p ON p.product_id = e.product_id
    ORDER BY e.enquiry_id DESC
  `).all();

  const orders = db.prepare(`
    SELECT
      o.*, cu.name as customer_name, f.farm_name, p.product_name, p.unit
    FROM order_requests o
    JOIN users cu ON cu.user_id = o.customer_id
    JOIN farmers f ON f.farmer_id = o.farmer_id
    JOIN products p ON p.product_id = o.product_id
    ORDER BY o.order_id DESC
  `).all();

  res.json({ users, products, enquiries, orders });
});

app.put('/api/admin/users/:id/status', requireRole(['admin']), (req: AuthRequest, res: Response) => {
  const targetId = Number(req.params.id);
  const { status } = req.body ?? {};
  if (!['Active', 'Suspended'].includes(status)) {
    res.status(400).json({ error: 'Invalid user status.' });
    return;
  }
  if (targetId === req.user!.user_id) {
    res.status(400).json({ error: 'Cannot suspend your own administrator account.' });
    return;
  }
  db.prepare('UPDATE users SET status = ? WHERE user_id = ?').run(status, targetId);
  res.json({ ok: true });
});

app.put('/api/admin/products/:id/review', requireRole(['admin']), (req: AuthRequest, res: Response) => {
  const productId = Number(req.params.id);
  const { review_status } = req.body ?? {};
  if (!['Approved', 'Under Review', 'Removed'].includes(review_status)) {
    res.status(400).json({ error: 'Invalid review status.' });
    return;
  }
  db.prepare('UPDATE products SET review_status = ? WHERE product_id = ?').run(review_status, productId);
  res.json({ ok: true });
});

app.post('/api/farmer/upload-image', requireRole(['farmer']), (req: AuthRequest, res: Response) => {
  const { filename, dataUrl } = req.body ?? {};
  if (!dataUrl || typeof dataUrl !== 'string') {
    res.status(400).json({ error: 'Image file data is required.' });
    return;
  }

  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'Unsupported image format. Please upload a JPEG, PNG, WebP, or GIF image.' });
    return;
  }

  const mime = match[1];
  const base64Data = match[2];
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.length > 8 * 1024 * 1024) {
    res.status(400).json({ error: 'Image size must be 8 MB or smaller.' });
    return;
  }

  const extMap: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
  };
  const ext = extMap[mime] || 'jpg';
  const safeBase = String(filename || 'produce')
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 32) || 'produce';
  const storedName = `${safeBase}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const targetPath = path.join(UPLOADS_DIR, storedName);

  fs.writeFileSync(targetPath, buffer);
  res.status(201).json({ image_url: `/uploads/${storedName}` });
});

// ---------------- VITE / STATIC SERVING ----------------

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use('/src/assets/images', express.static(path.resolve(process.cwd(), 'src', 'assets', 'images')));
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req: Request, res: Response, next: NextFunction) => {
      if (req.originalUrl.startsWith('/api')) {
        return next();
      }
      try {
        const htmlPath = path.resolve(process.cwd(), 'index.html');
        let template = fs.readFileSync(htmlPath, 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Farmer Direct Market server running on http://localhost:${PORT}`);
  });
}

startServer();
