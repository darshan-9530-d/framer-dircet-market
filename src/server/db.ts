import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'farmer_direct_market.db');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const keyBuffer = Buffer.from(key, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derived);
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      phone TEXT NOT NULL,
      role TEXT CHECK(role IN ('farmer', 'customer', 'admin')) NOT NULL,
      status TEXT CHECK(status IN ('Active', 'Suspended')) NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS farmers (
      farmer_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      farm_name TEXT NOT NULL,
      address TEXT NOT NULL,
      location TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      specialty TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      product_id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      market_price REAL,
      unit TEXT NOT NULL DEFAULT 'kg',
      quantity REAL NOT NULL,
      location TEXT NOT NULL,
      availability TEXT CHECK(availability IN ('Available', 'Limited Stock', 'Out of Stock')) NOT NULL DEFAULT 'Available',
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      review_status TEXT CHECK(review_status IN ('Approved', 'Under Review', 'Removed')) NOT NULL DEFAULT 'Approved',
      created_at TEXT NOT NULL,
      FOREIGN KEY (farmer_id) REFERENCES farmers(farmer_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS enquiries (
      enquiry_id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      farmer_id INTEGER NOT NULL,
      product_id INTEGER,
      message TEXT NOT NULL,
      reply TEXT,
      status TEXT CHECK(status IN ('Pending', 'Replied', 'Closed')) NOT NULL DEFAULT 'Pending',
      created_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES users(user_id) ON DELETE CASCADE,
      FOREIGN KEY (farmer_id) REFERENCES farmers(farmer_id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS order_requests (
      order_id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      farmer_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity REAL NOT NULL,
      total_price REAL NOT NULL,
      delivery_note TEXT NOT NULL DEFAULT '',
      request_date TEXT NOT NULL,
      status TEXT CHECK(status IN ('Pending', 'Accepted', 'Fulfilled', 'Declined', 'Cancelled')) NOT NULL DEFAULT 'Pending',
      FOREIGN KEY (customer_id) REFERENCES users(user_id) ON DELETE CASCADE,
      FOREIGN KEY (farmer_id) REFERENCES farmers(farmer_id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS feedback (
      feedback_id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      farmer_id INTEGER NOT NULL,
      product_id INTEGER,
      rating INTEGER CHECK(rating BETWEEN 1 AND 5) NOT NULL,
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES users(user_id) ON DELETE CASCADE,
      FOREIGN KEY (farmer_id) REFERENCES farmers(farmer_id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );
  `);

  // Ensure market_price column exists on older SQLite files
  const cols = db.prepare('PRAGMA table_info(products)').all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'market_price')) {
    db.exec('ALTER TABLE products ADD COLUMN market_price REAL');
  }

  const userCount = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  if (userCount === 0) {
    seedInitialData();
  } else {
    syncKarnatakaCatalogAndDedupe();
  }
}

const KARNATAKA_FARMS = [
  {
    farm_name: 'Kolar Nati Valley Farm',
    address: 'Survey 42, Malur-Kolar Highway, Kolar Taluk',
    location: 'Kolar, Karnataka',
    bio: 'Family-run 18-acre vegetable and fruit farm cultivating Nati tomatoes, red onions, green chillies, brinjal, and pomegranates for direct Bengaluru and Kolar buyers.',
    specialty: 'Nati Vegetables & Pomegranates',
  },
  {
    farm_name: 'Kodagu Highland Orchards',
    address: 'Madikeri Ridge Road, Somwarpet',
    location: 'Kodagu, Karnataka',
    bio: 'Cool-climate hill estate growing Coorg mandarins, blueberries, kamalam dragon fruit, Alphonso mangoes, and fresh celery.',
    specialty: 'Coorg Citrus & Highland Fruits',
  },
  {
    farm_name: 'Cauvery Basin Growers',
    address: 'Plot 19, Maddur Canal Road, Mandya District',
    location: 'Mandya, Karnataka',
    bio: 'Irrigated Cauvery delta farm growing tender French beans, red radish, cucumbers, leafy soppu greens, and star gooseberries.',
    specialty: 'Fresh Greens & Daily Vegetables',
  },
  {
    farm_name: 'Sahyadri Estate Farms',
    address: 'Survey 88, Belur Estate Lane',
    location: 'Chikkamagaluru, Karnataka',
    bio: 'Malnad estate cultivating green bananas, tree-ripened papayas, moringa drumsticks, tender jackfruit, chikoo, and rose apples.',
    specialty: 'Tropical Fruits & Estate Produce',
  },
];

// Exactly 22 unique products — one per unique uploaded photograph (zero duplicate images)
// Prices reflect direct farm-gate rates vs today's Karnataka HOPCOMS / APMC retail market prices
const KARNATAKA_PRODUCT_CATALOG = [
  {
    farmerIndex: 1,
    name: 'Nati Tomato (Tomato Hannu)',
    category: 'Vegetables',
    price: 32,
    market_price: 45,
    unit: 'kg',
    quantity: 320,
    location: 'Kolar, Karnataka',
    availability: 'Available',
    description: 'Vine-ripened Kolar Nati tomatoes picked fresh at dawn with balanced tanginess for sambar, rasam, and curries.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.48.59_PM_5baf8a28.jpeg',
  },
  {
    farmerIndex: 1,
    name: 'Red Onion (Eerulli)',
    category: 'Vegetables',
    price: 54,
    market_price: 68,
    unit: 'kg',
    quantity: 540,
    location: 'Kolar, Karnataka',
    availability: 'Available',
    description: 'Firm, pungent deep-red onions cured naturally on the farm and packed in ventilated baskets.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.48.55_PM_5c5a0f93.jpeg',
  },
  {
    farmerIndex: 3,
    name: 'Beans',
    category: 'Vegetables',
    price: 64,
    market_price: 82,
    unit: 'kg',
    quantity: 145,
    location: 'Mandya, Karnataka',
    availability: 'Available',
    description: 'Tender, stringless green French beans (Hurali Kayi) picked young in the morning across Cauvery basin plots.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.48.57_PM_e770a4d1.jpeg',
  },
  {
    farmerIndex: 4,
    name: 'Drumstick',
    category: 'Vegetables',
    price: 68,
    market_price: 90,
    unit: 'kg',
    quantity: 115,
    location: 'Chikkamagaluru, Karnataka',
    availability: 'Available',
    description: 'Long, fleshy green moringa drumsticks (Nuggekayi) harvested tender with sweet pulp.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.48.55_PM__1__ff9325ba.jpeg',
  },
  {
    farmerIndex: 1,
    name: 'Chilli',
    category: 'Vegetables',
    price: 58,
    market_price: 76,
    unit: 'kg',
    quantity: 95,
    location: 'Kolar, Karnataka',
    availability: 'Available',
    description: 'Crisp, aromatic farm-grown green chillies (Hasiru Menasinakayi) picked fresh off healthy field plants.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.48.56_PM__1__0790e77e.jpeg',
  },
  {
    farmerIndex: 4,
    name: 'Jack Fruit',
    category: 'Fruits',
    price: 48,
    market_price: 65,
    unit: 'kg',
    quantity: 160,
    location: 'Chikkamagaluru, Karnataka',
    availability: 'Available',
    description: 'Fresh farm-grown jackfruit (Halasinakayi) harvested straight from Malnad estate trees.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.46_PM__1__ff36405b.jpeg',
  },
  {
    farmerIndex: 2,
    name: 'Coriander Leaf',
    category: 'Vegetables',
    price: 22,
    market_price: 32,
    unit: 'bunch',
    quantity: 140,
    location: 'Kodagu, Karnataka',
    availability: 'Available',
    description: 'Fragrant, freshly cut green coriander leaves (Kottambari Soppu) harvested crisp at sunrise.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.48.56_PM_c1483b9f.jpeg',
  },
  {
    farmerIndex: 3,
    name: 'Palak',
    category: 'Vegetables',
    price: 24,
    market_price: 35,
    unit: 'bunch',
    quantity: 155,
    location: 'Mandya, Karnataka',
    availability: 'Available',
    description: 'Dew-fresh organic palak spinach greens harvested tender from irrigated Cauvery delta beds.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.49.00_PM_445e7303.jpeg',
  },
  {
    farmerIndex: 3,
    name: 'Radish',
    category: 'Vegetables',
    price: 42,
    market_price: 58,
    unit: 'kg',
    quantity: 90,
    location: 'Mandya, Karnataka',
    availability: 'Available',
    description: 'Crisp ruby-red farm radishes (Mullangi) pulled fresh with leafy green tops intact.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.49.01_PM__1__df7c37a2.jpeg',
  },
  {
    farmerIndex: 1,
    name: 'Brinjal',
    category: 'Vegetables',
    price: 36,
    market_price: 48,
    unit: 'kg',
    quantity: 150,
    location: 'Kolar, Karnataka',
    availability: 'Available',
    description: 'Glossy deep-purple farm brinjal (Badanekayi) harvested tender with bright green calyxes.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.49.01_PM_108fa2c3.jpeg',
  },
  {
    farmerIndex: 3,
    name: 'Green Cucumber (Southekayi)',
    category: 'Vegetables',
    price: 30,
    market_price: 42,
    unit: 'kg',
    quantity: 195,
    location: 'Mandya, Karnataka',
    availability: 'Available',
    description: 'Crunchy dark-green field cucumbers grown on clean natural mulch beds.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.49.02_PM_3bbc80f2.jpeg',
  },
  {
    farmerIndex: 1,
    name: 'Green Seedless Grapes (Drakshi)',
    category: 'Fruits',
    price: 84,
    market_price: 110,
    unit: 'kg',
    quantity: 185,
    location: 'Kolar, Karnataka',
    availability: 'Available',
    description: 'Sweet, crisp Thompson seedless grapes harvested directly from overhead vineyard trellises.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.43_PM_45d990b1.jpeg',
  },
  {
    farmerIndex: 4,
    name: 'Green Banana (Balekai / Pachabale)',
    category: 'Fruits',
    price: 44,
    market_price: 58,
    unit: 'dozen',
    quantity: 210,
    location: 'Chikkamagaluru, Karnataka',
    availability: 'Available',
    description: 'Naturally grown whole banana bunches harvested green on the stem without artificial ripening.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.44_PM_d1c5b3ce.jpeg',
  },
  {
    farmerIndex: 4,
    name: 'Tree-Ripened Papaya (Pappayi Hannu)',
    category: 'Fruits',
    price: 38,
    market_price: 52,
    unit: 'kg',
    quantity: 150,
    location: 'Chikkamagaluru, Karnataka',
    availability: 'Available',
    description: 'Sweet red-fleshed farm papayas harvested directly from healthy estate trees.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.45_PM_c98f0a3d.jpeg',
  },
  {
    farmerIndex: 2,
    name: 'Highland Blueberries (Nilaberi)',
    category: 'Fruits',
    price: 340,
    market_price: 420,
    unit: 'kg',
    quantity: 42,
    location: 'Kodagu, Karnataka',
    availability: 'Limited Stock',
    description: 'Hand-picked cool-climate berries rich in natural bloom and firm juicy texture.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.45_PM__1__1b35dd70.jpeg',
  },
  {
    farmerIndex: 4,
    name: 'Sapota / Chikoo (Sapota Hannu)',
    category: 'Fruits',
    price: 62,
    market_price: 82,
    unit: 'kg',
    quantity: 145,
    location: 'Chikkamagaluru, Karnataka',
    availability: 'Available',
    description: 'Honey-sweet brown chikoo harvested from mature orchard trees with zero carbide ripening.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.43_PM__1__51076cf8.jpeg',
  },
  {
    farmerIndex: 2,
    name: 'Orange',
    category: 'Fruits',
    price: 78,
    market_price: 105,
    unit: 'kg',
    quantity: 225,
    location: 'Kodagu, Karnataka',
    availability: 'Available',
    description: 'Juicy, loose-skinned Coorg mandarin oranges (Kittale) picked fresh with bright green orchard leaves.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.46_PM__2__4b26c48f.jpeg',
  },
  {
    farmerIndex: 4,
    name: 'Water Apple',
    category: 'Fruits',
    price: 96,
    market_price: 125,
    unit: 'kg',
    quantity: 70,
    location: 'Chikkamagaluru, Karnataka',
    availability: 'Limited Stock',
    description: 'Crisp, hydrating rosy-pink water apples (Pannerale) plucked fresh each morning in Malnad.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.46_PM_56a4d081.jpeg',
  },
  {
    farmerIndex: 2,
    name: 'Mango',
    category: 'Fruits',
    price: 125,
    market_price: 165,
    unit: 'kg',
    quantity: 205,
    location: 'Kodagu, Karnataka',
    availability: 'Available',
    description: 'Tree-matured golden-blush Karnataka Badami & Alphonso mangoes packed in ventilated farm crates.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.47_PM__1__47e61cdc.jpeg',
  },
  {
    farmerIndex: 2,
    name: 'Dragon Fruit',
    category: 'Fruits',
    price: 175,
    market_price: 230,
    unit: 'kg',
    quantity: 95,
    location: 'Kodagu, Karnataka',
    availability: 'Available',
    description: 'Vibrant magenta-fleshed dragon fruit (Kamalam) harvested at peak sweetness from pillar trellises.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.47_PM__2__86b0584e.jpeg',
  },
  {
    farmerIndex: 1,
    name: 'Pomegranate',
    category: 'Fruits',
    price: 145,
    market_price: 185,
    unit: 'kg',
    quantity: 135,
    location: 'Kolar, Karnataka',
    availability: 'Available',
    description: 'Soft-seeded Bhagwa pomegranates (Dalimbe) packed with deep-ruby sweet arils.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_6.09.47_PM_a35cc3fe.jpeg',
  },
  {
    farmerIndex: 3,
    name: 'Nallikai',
    category: 'Fruits',
    price: 58,
    market_price: 78,
    unit: 'kg',
    quantity: 110,
    location: 'Mandya, Karnataka',
    availability: 'Available',
    description: 'Tangy golden star gooseberries (Nallikai / Kirinelli) ideal for pickles, preserves, and fresh juice.',
    image: '/assets/aistudio/WhatsApp_Image_2026-11-19_at_7.48.54_PM_7d60e6cd.jpeg',
  },
  {
    farmerIndex: 1,
    name: 'Ladies Finger / Okra (Bendekayi)',
    category: 'Vegetables',
    price: 34,
    market_price: 45,
    unit: 'kg',
    quantity: 175,
    location: 'Kolar, Karnataka',
    availability: 'Available',
    description: 'Tender, crisp morning-picked Kolar bendekayi pods ideal for palya, sambar, and stir-fry dishes.',
    image: '/src/assets/images/indian_okra_bendekayi_1795186120211.jpg',
  },
  {
    farmerIndex: 3,
    name: 'Fresh Cauliflower (Hoo Kosu)',
    category: 'Vegetables',
    price: 36,
    market_price: 50,
    unit: 'kg',
    quantity: 140,
    location: 'Mandya, Karnataka',
    availability: 'Available',
    description: 'Tightly packed snowy-white cauliflower curds harvested fresh with crisp outer leaves.',
    image: '/src/assets/images/fresh_cauliflower_harvest_1795186120175.jpg',
  },
  {
    farmerIndex: 1,
    name: 'Kolar Orange Carrot (Gajjari)',
    category: 'Vegetables',
    price: 38,
    market_price: 52,
    unit: 'kg',
    quantity: 230,
    location: 'Kolar, Karnataka',
    availability: 'Available',
    description: 'Sweet, crunchy bright-orange farm carrots freshly dug from red loam beds in Kolar.',
    image: '/src/assets/images/indian_carrots_basket_1795186120258.jpg',
  },
  {
    farmerIndex: 4,
    name: 'Pink & Green Guava (Seebe Hannu)',
    category: 'Fruits',
    price: 65,
    market_price: 86,
    unit: 'kg',
    quantity: 130,
    location: 'Chikkamagaluru, Karnataka',
    availability: 'Available',
    description: 'Fragrant, orchard-ripened pink-blushed and crisp green guavas picked directly from Chikkamagaluru groves.',
    image: '/src/assets/images/fresh_guava_orchard_1795186119983.jpg',
  },
  {
    farmerIndex: 3,
    name: 'Striped Watermelon (Kallangadi Hannu)',
    category: 'Fruits',
    price: 32,
    market_price: 45,
    unit: 'kg',
    quantity: 310,
    location: 'Mandya, Karnataka',
    availability: 'Available',
    description: 'Sun-ripened, deeply sweet red-fleshed striped watermelons harvested fresh from Cauvery basin fields.',
    image: '/src/assets/images/striped_watermelon_farm_1795186122160.jpg',
  },
];

function syncKarnatakaCatalogAndDedupe(): void {
  const duplicateCount = (
    db.prepare(`
      SELECT COUNT(*) as cnt FROM (
        SELECT image_url FROM products WHERE image_url LIKE '/assets/aistudio/%' GROUP BY image_url HAVING COUNT(*) > 1
      )
    `).get() as { cnt: number }
  ).cnt;

  const missingMarketPrice = (
    db.prepare(`
      SELECT COUNT(*) as cnt FROM products WHERE image_url LIKE '/assets/aistudio/%' AND market_price IS NULL
    `).get() as { cnt: number }
  ).cnt;

  const legacyCount = (
    db.prepare("SELECT COUNT(*) as cnt FROM products WHERE image_url LIKE '/src/assets/images/produce_%'").get() as {
      cnt: number;
    }
  ).cnt;

  const existingSeededPairs = new Set(
    (
      db.prepare("SELECT product_name, image_url FROM products WHERE image_url NOT LIKE '/uploads/%'").all() as Array<{
        product_name: string;
        image_url: string;
      }>
    ).map((r) => `${r.product_name}::${r.image_url}`)
  );
  const needsCatalogSync = KARNATAKA_PRODUCT_CATALOG.some(
    (item) => !existingSeededPairs.has(`${item.name}::${item.image}`)
  );

  if (duplicateCount === 0 && missingMarketPrice === 0 && legacyCount === 0 && !needsCatalogSync) return;

  const farmerRows = db.prepare('SELECT farmer_id FROM farmers ORDER BY farmer_id ASC').all() as Array<{
    farmer_id: number;
  }>;
  if (farmerRows.length < 4) return;

  const now = new Date().toISOString();

  const updateFarmer = db.prepare(`
    UPDATE farmers SET farm_name = ?, address = ?, location = ?, bio = ?, specialty = ? WHERE farmer_id = ?
  `);
  const updateProd = db.prepare(`
    UPDATE products
    SET farmer_id = ?, product_name = ?, category = ?, price = ?, market_price = ?, unit = ?,
        quantity = ?, location = ?, availability = ?, description = ?, image_url = ?
    WHERE product_id = ?
  `);
  const insertProd = db.prepare(`
    INSERT INTO products (
      farmer_id, product_name, category, price, market_price, unit, quantity, location,
      availability, description, image_url, review_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?)
  `);

  const syncTx = db.transaction(() => {
    KARNATAKA_FARMS.forEach((f, idx) => {
      const fRow = farmerRows[idx];
      if (fRow) {
        updateFarmer.run(f.farm_name, f.address, f.location, f.bio, f.specialty, fRow.farmer_id);
      }
    });

    // Only touch seeded catalog rows (not custom user-uploaded /uploads/* products)
    const seededRows = db
      .prepare("SELECT product_id FROM products WHERE image_url NOT LIKE '/uploads/%' ORDER BY product_id ASC")
      .all() as Array<{ product_id: number }>;

    const keptIds: number[] = [];
    KARNATAKA_PRODUCT_CATALOG.forEach((item, index) => {
      const fId = farmerRows[item.farmerIndex - 1]?.farmer_id ?? farmerRows[0].farmer_id;
      const target = seededRows[index];
      if (target) {
        updateProd.run(
          fId,
          item.name,
          item.category,
          item.price,
          item.market_price,
          item.unit,
          item.quantity,
          item.location,
          item.availability,
          item.description,
          item.image,
          target.product_id
        );
        keptIds.push(target.product_id);
      } else {
        const res = insertProd.run(
          fId,
          item.name,
          item.category,
          item.price,
          item.market_price,
          item.unit,
          item.quantity,
          item.location,
          item.availability,
          item.description,
          item.image,
          now
        );
        keptIds.push(Number(res.lastInsertRowid));
      }
    });

    // Remove any extra duplicate seeded rows beyond the 22 unique images
    if (seededRows.length > KARNATAKA_PRODUCT_CATALOG.length && keptIds.length > 0) {
      const extraIds = seededRows.slice(KARNATAKA_PRODUCT_CATALOG.length).map((r) => r.product_id);
      const fallbackId = keptIds[0];
      for (const extraId of extraIds) {
        db.prepare('UPDATE order_requests SET product_id = ? WHERE product_id = ?').run(fallbackId, extraId);
        db.prepare('UPDATE enquiries SET product_id = ? WHERE product_id = ?').run(fallbackId, extraId);
        db.prepare('UPDATE feedback SET product_id = ? WHERE product_id = ?').run(fallbackId, extraId);
        db.prepare('DELETE FROM products WHERE product_id = ?').run(extraId);
      }
    }
  });

  syncTx();
}

function seedInitialData(): void {
  const now = new Date().toISOString();
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, phone, role, status, created_at)
    VALUES (?, ?, ?, ?, ?, 'Active', ?)
  `);
  const insertFarmer = db.prepare(`
    INSERT INTO farmers (user_id, farm_name, address, location, bio, specialty)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertProduct = db.prepare(`
    INSERT INTO products (
      farmer_id, product_name, category, price, market_price, unit, quantity, location,
      availability, description, image_url, review_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?)
  `);

  const demoPass = hashPassword('demo1234');
  const adminPass = hashPassword('admin1234');

  const seedTx = db.transaction(() => {
    const adminId = insertUser.run('Platform Administrator', 'admin@farmerdirect.market', adminPass, '+91 98000 10001', 'admin', now).lastInsertRowid as number;
    void adminId;

    const customer1Id = insertUser.run('Ananya Verma', 'ananya@freshbuyer.org', demoPass, '+91 98450 22190', 'customer', now).lastInsertRowid as number;
    const customer2Id = insertUser.run('Kabir Kulkarni', 'kabir@localtable.in', demoPass, '+91 97654 88310', 'customer', now).lastInsertRowid as number;

    const farmerUser1 = insertUser.run('Rajan Deshmukh', 'rajan@greenvalley.farm', demoPass, '+91 94220 55411', 'farmer', now).lastInsertRowid as number;
    const farmerUser2 = insertUser.run('Meera Nair', 'meera@suncrestorchards.farm', demoPass, '+91 98160 44320', 'farmer', now).lastInsertRowid as number;
    const farmerUser3 = insertUser.run('Harpreet Singh', 'harpreet@goldenfields.farm', demoPass, '+91 98720 66109', 'farmer', now).lastInsertRowid as number;
    const farmerUser4 = insertUser.run('Lakshmi Gowda', 'lakshmi@sahydriapiary.farm', demoPass, '+91 94480 31904', 'farmer', now).lastInsertRowid as number;

    const farmerUserIds = [farmerUser1, farmerUser2, farmerUser3, farmerUser4];
    const farmerIds = KARNATAKA_FARMS.map((f, idx) =>
      insertFarmer.run(farmerUserIds[idx], f.farm_name, f.address, f.location, f.bio, f.specialty).lastInsertRowid as number
    );

    const insertedIds: number[] = [];
    for (const item of KARNATAKA_PRODUCT_CATALOG) {
      const fId = farmerIds[item.farmerIndex - 1];
      const pid = insertProduct.run(
        fId,
        item.name,
        item.category,
        item.price,
        item.market_price,
        item.unit,
        item.quantity,
        item.location,
        item.availability,
        item.description,
        item.image,
        now
      ).lastInsertRowid as number;
      insertedIds.push(pid);
    }

    const pTomato = insertedIds[0];
    const pGrapes = insertedIds[11];
    const pMango = insertedIds[18];
    const pPomegranate = insertedIds[20];

    const insertEnquiry = db.prepare(`
      INSERT INTO enquiries (customer_id, farmer_id, product_id, message, reply, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertEnquiry.run(
      customer1Id, farmerIds[0], pTomato,
      'Hello Rajan, can you pack 25 kg of Kolar Nati tomatoes in ventilated crates for Friday morning pickup?',
      'Yes Ananya, we harvest Thursday evening and can have 25 kg crated by 7:00 AM Friday.',
      'Replied', now
    );
    insertEnquiry.run(
      customer1Id, farmerIds[0], pGrapes,
      'Are the green seedless grapes freshly cut this week and available in 10 kg boxes?',
      null,
      'Pending', now
    );
    insertEnquiry.run(
      customer2Id, farmerIds[1], pMango,
      'Are the Badami mangoes naturally tree-ripened without calcium carbide?',
      'Completely tree-ripened and untreated—hand-packed in straw-lined crates.',
      'Replied', now
    );

    const insertOrder = db.prepare(`
      INSERT INTO order_requests (customer_id, farmer_id, product_id, quantity, total_price, delivery_note, request_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertOrder.run(
      customer1Id, farmerIds[0], pTomato, 15, 480,
      'Weekend kitchen restock — prefer firm-ripe Kolar Nati tomatoes.',
      now, 'Accepted'
    );
    insertOrder.run(
      customer1Id, farmerIds[0], pPomegranate, 4, 580,
      'Four kg of Bhagwa pomegranates for home juicing.',
      now, 'Pending'
    );
    insertOrder.run(
      customer2Id, farmerIds[1], pMango, 10, 1250,
      'Two 5 kg orchard crates for family gathering.',
      now, 'Fulfilled'
    );

    const insertFeedback = db.prepare(`
      INSERT INTO feedback (customer_id, farmer_id, product_id, rating, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertFeedback.run(
      customer1Id, farmerIds[0], pTomato, 5,
      'Exceptional sweetness and zero bruised fruit. Direct farm price saved nearly 29% below Bengaluru market rates.',
      now
    );
    insertFeedback.run(
      customer2Id, farmerIds[1], pMango, 5,
      'Fragrant, naturally ripened Kodagu mangoes straight from the orchard. Meera responded within an hour.',
      now
    );
    insertFeedback.run(
      customer2Id, farmerIds[0], pGrapes, 4,
      'Crisp texture and genuinely fresh off the vine. Packing crates were sturdy.',
      now
    );
  });

  seedTx();
}

