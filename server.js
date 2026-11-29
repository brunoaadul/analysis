const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const multer = require('multer');
const path = require('path');
const { randomBytes } = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const ExcelJS = require('exceljs');

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const isProduction = process.env.NODE_ENV === 'production';
const JWT_SECRET = process.env.JWT_SECRET;

if (isProduction && (!JWT_SECRET || JWT_SECRET.length < 32)) {
  throw new Error('A strong JWT_SECRET is required in production');
}

const sessionSecret = JWT_SECRET || 'development-only-secret-change-me';

// Middleware
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:8081',
  'http://localhost:8080'
];

if (process.env.ALLOWED_ORIGINS) {
  allowedOrigins.push(...process.env.ALLOWED_ORIGINS.split(',').map(origin => origin.trim()).filter(Boolean));
}

app.disable('x-powered-by');
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'same-origin' }
}));
app.use(cookieParser());
app.set('trust proxy', isProduction ? 1 : false);

const corsMiddleware = cors({
  origin: function(origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
});

app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && origin === `${req.protocol}://${req.get('host')}`) {
    return next();
  }
  corsMiddleware(req, res, next);
});
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (
      file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' &&
      /\.xlsx$/i.test(file.originalname)
    ) {
      cb(null, true);
    } else {
      cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', 'file'));
    }
  }
});

// Database connection
let pool;
try {
  const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'excel_flow_analyzer',
    waitForConnections: true,
    connectionLimit: process.env.VERCEL ? 3 : 10,
    queueLimit: 0,
    ssl: process.env.DB_SSL === 'true' ? {} : undefined
  };
  
  console.log('Attempting to connect to MySQL with config:', {
    host: dbConfig.host,
    user: dbConfig.user,
    database: dbConfig.database
  });
  
  pool = mysql.createPool(dbConfig);
  console.log('MySQL connection pool created');
} catch (error) {
  console.error('Error creating MySQL connection pool:', error);
}

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`);
  next();
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Try again later.' }
});

app.use('/api', generalLimiter);

const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax',
  maxAge: 60 * 60 * 1000,
  path: '/'
};

const publicUser = user => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  avatarUrl: user.avatar_url || null
});

const requireAuth = async (req, res, next) => {
  const token = req.cookies?.session;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const payload = jwt.verify(token, sessionSecret, {
      algorithms: ['HS256'],
      issuer: 'excel-flow-analyzer'
    });
    const [users] = await pool.query(
      'SELECT id, email, name, role, avatar_url FROM users WHERE id = ?',
      [payload.sub]
    );
    if (users.length !== 1) return res.status(401).json({ error: 'Not authenticated' });
    req.user = users[0];
    next();
  } catch (error) {
    res.clearCookie('session', { path: '/' });
    return res.status(401).json({ error: 'Not authenticated' });
  }
};

const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user || !allowedRoles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
};

// Create auth router
const authRouter = express.Router();

// Auth routes
authRouter.post('/login', loginLimiter, async (req, res) => {
    const { email, password } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' ||
        email.length > 254 || password.length > 128) {
      return res.status(400).json({ error: 'Invalid request' });
    }

    try {
        const [users] = await pool.query('SELECT id, email, name, role, password_hash FROM users WHERE email = ?', [email]);
        
        if (users.length === 0) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        const user = users[0];
        const passwordMatch = await bcrypt.compare(password, user.password_hash);
        if (!passwordMatch) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        const token = jwt.sign(
          { role: user.role },
          sessionSecret,
          { algorithm: 'HS256', issuer: 'excel-flow-analyzer', subject: String(user.id), expiresIn: '1h' }
        );
        res.cookie('session', token, cookieOptions);
        delete user.password_hash;
        res.json(publicUser(user));
    } catch (error) {
        console.error('Error logging in user:', error);
        res.status(500).json({ error: 'Failed to login' });
    }
});

authRouter.post('/register', async (req, res) => {
    const { email, password, name } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || typeof name !== 'string' ||
        email.length > 254 || password.length < 12 || password.length > 128 ||
        name.trim().length < 2 || name.length > 100) {
      return res.status(400).json({ error: 'Email, name, and a 12-character minimum password are required' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }

    try {
        // Check if the user already exists
        const [existingUser] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
        if (existingUser.length > 0) {
            return res.status(400).json({ error: 'User already exists' });
        }

        // Hash the password before inserting
        const hashedPassword = await bcrypt.hash(password, 10);

        // Insert the new user into the database with default role 'user'
        const [result] = await pool.query(
            'INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)',
            [email, hashedPassword, name, 'user']
        );

        // Respond with the created user data (excluding password)
        const newUser = { id: result.insertId, email, name, role: 'user' };
        const token = jwt.sign(
            { role: newUser.role },
            sessionSecret,
            { algorithm: 'HS256', issuer: 'excel-flow-analyzer', subject: String(newUser.id), expiresIn: '1h' }
        );
        res.cookie('session', token, cookieOptions);
        res.status(201).json(newUser);
    } catch (error) {
        console.error('Error registering user:', error);
        res.status(500).json({ error: 'Failed to register user' });
    }
});

// Add verify-session endpoint
authRouter.get('/verify-session', requireAuth, (req, res) => {
    res.json(publicUser(req.user));
});

// Add logout endpoint - client-side only since we're not using server-side sessions
authRouter.post('/logout', (req, res) => {
    res.clearCookie('session', { path: '/' });
    res.json({ success: true });
});

// Log all incoming requests before routing
app.use((req, res, next) => {
  console.log(`Incoming request: ${req.method} ${req.originalUrl}`);
  next();
});

// Mount auth router with explicit logging
app.use('/api/auth', (req, res, next) => {
  console.log(`Auth router handling: ${req.method} ${req.originalUrl}`);
  next();
}, authRouter);

// Add a test endpoint
if (!isProduction) {
  app.get('/api/test', requireAuth, (req, res) => {
    res.json({ message: 'Server is running correctly', time: new Date().toISOString() });
  });
}

// Detailed path logging middleware
app.use((req, res, next) => {
  console.log('Request received:', {
    method: req.method,
    originalUrl: req.originalUrl,
    path: req.path,
    baseUrl: req.baseUrl,
    url: req.url
  });
  next();
});

// Catch-all route for logging
app.use((req, res, next) => {
  console.log(`Catch-all route hit for: ${req.url}`);
  next();
});

const toProductResponse = product => ({
  id: String(product.id),
  name: product.name,
  sellingPrice: Number(product.selling_price),
  buyingPrice: Number(product.buying_price),
  unit: product.unit,
  stockQuantity: Number(product.stock_quantity)
});

const hasTwoDecimalPlaces = value => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8;
const MAX_INVENTORY_QUANTITY = 999999999.999;
const INVENTORY_UNITS = new Set(['pcs', 'kg', 'g', 'L', 'mL']);
const hasThreeDecimalPlaces = value => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-7;
const isValidInventoryQuantity = (quantity, unit, allowZero = false) => (
  typeof quantity === 'number' &&
  Number.isFinite(quantity) &&
  (allowZero ? quantity >= 0 : quantity > 0) &&
  quantity <= MAX_INVENTORY_QUANTITY &&
  hasThreeDecimalPlaces(quantity) &&
  (unit !== 'pcs' || Number.isSafeInteger(quantity))
);

app.get('/api/products', requireAuth, async (req, res) => {
  try {
    const [products] = await pool.query(
      'SELECT id, name, selling_price, buying_price, unit, stock_quantity FROM products WHERE is_active = 1 ORDER BY name'
    );
    res.json(products.map(toProductResponse));
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

app.post('/api/products', requireAuth, requireRole('admin', 'manager'), async (req, res) => {
  const { name, sellingPrice, buyingPrice, unit, stockQuantity } = req.body;
  if (
    typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 255 ||
    !Number.isFinite(sellingPrice) || sellingPrice <= 0 || sellingPrice > 99999999.99 ||
    !hasTwoDecimalPlaces(sellingPrice) ||
    !Number.isFinite(buyingPrice) || buyingPrice < 0 || buyingPrice > 99999999.99 ||
    !hasTwoDecimalPlaces(buyingPrice) ||
    !INVENTORY_UNITS.has(unit) ||
    !isValidInventoryQuantity(stockQuantity, unit, true)
  ) {
    return res.status(400).json({ error: 'Invalid product details' });
  }

  let connection;
  try {
    const cleanName = name.trim();
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [result] = await connection.query(
      'INSERT INTO products (name, selling_price, buying_price, unit, stock_quantity) VALUES (?, ?, ?, ?, ?)',
      [cleanName, sellingPrice, buyingPrice, unit, stockQuantity]
    );
    await connection.query(
      `INSERT INTO inventory_movements
       (product_id, movement_type, quantity, stock_before, stock_after, reference_number, actor_user_id)
       VALUES (?, 'opening', ?, 0, ?, 'OPENING-BALANCE', ?)`,
      [result.insertId, stockQuantity, stockQuantity, req.user.id]
    );
    await connection.commit();
    res.status(201).json({
      id: String(result.insertId),
      name: cleanName,
      sellingPrice,
      buyingPrice,
      unit,
      stockQuantity
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('Error rolling back product creation:', rollbackError);
      }
    }
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'A product with that name already exists' });
    }
    console.error('Error creating product:', error);
    res.status(500).json({ error: 'Failed to create product' });
  } finally {
    if (connection) connection.release();
  }
});

app.get('/api/inventory/movements', requireAuth, async (req, res) => {
  try {
    const [movements] = await pool.query(
      `SELECT m.id, m.product_id, p.name AS product_name, p.unit, m.movement_type,
              m.quantity, m.stock_before, m.stock_after, m.reference_number,
              m.created_at, u.name AS actor_name
       FROM inventory_movements m
       JOIN products p ON p.id = m.product_id
       LEFT JOIN users u ON u.id = m.actor_user_id
       ORDER BY m.id DESC
       LIMIT 300`
    );
    res.json(movements.map(movement => ({
      id: String(movement.id),
      productId: String(movement.product_id),
      productName: movement.product_name,
      unit: movement.unit,
      movementType: movement.movement_type,
      quantity: Number(movement.quantity),
      stockBefore: Number(movement.stock_before),
      stockAfter: Number(movement.stock_after),
      referenceNumber: movement.reference_number,
      actorName: movement.actor_name,
      createdAt: movement.created_at
    })));
  } catch (error) {
    console.error('Error fetching inventory movements:', error);
    res.status(500).json({ error: 'Failed to fetch inventory movements' });
  }
});

app.post('/api/products/:id/stock', requireAuth, requireRole('admin', 'manager'), async (req, res) => {
  const productId = Number(req.params.id);
  const { quantity } = req.body;
  if (
    !Number.isSafeInteger(productId) || productId <= 0 ||
    !isValidInventoryQuantity(quantity, 'kg')
  ) {
    return res.status(400).json({ error: 'Invalid stock adjustment' });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [products] = await connection.query(
      'SELECT id, name, selling_price, buying_price, unit, stock_quantity FROM products WHERE id = ? AND is_active = 1 FOR UPDATE',
      [productId]
    );
    if (products.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Product not found' });
    }

    const product = products[0];
    if (!isValidInventoryQuantity(quantity, product.unit)) {
      await connection.rollback();
      return res.status(400).json({ error: `Enter a valid quantity for ${product.unit}` });
    }
    const stockBefore = Number(product.stock_quantity);
    const stockAfter = Math.round((stockBefore + quantity) * 1000) / 1000;
    if (stockAfter > MAX_INVENTORY_QUANTITY) {
      await connection.rollback();
      return res.status(400).json({ error: 'Stock quantity exceeds the supported limit' });
    }

    await connection.query(
      'UPDATE products SET stock_quantity = ? WHERE id = ?',
      [stockAfter, productId]
    );
    const referenceNumber = `RESTOCK-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;
    await connection.query(
      `INSERT INTO inventory_movements
       (product_id, movement_type, quantity, stock_before, stock_after, reference_number, actor_user_id)
       VALUES (?, 'restock', ?, ?, ?, ?, ?)`,
      [productId, quantity, stockBefore, stockAfter, referenceNumber, req.user.id]
    );
    const [updatedProducts] = await connection.query(
      'SELECT id, name, selling_price, buying_price, unit, stock_quantity FROM products WHERE id = ?',
      [productId]
    );
    await connection.commit();
    res.json(toProductResponse(updatedProducts[0]));
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('Error rolling back stock adjustment:', rollbackError);
      }
    }
    console.error('Error updating product stock:', error);
    res.status(500).json({ error: 'Failed to update product stock' });
  } finally {
    if (connection) connection.release();
  }
});

app.post('/api/sales/checkout', requireAuth, async (req, res) => {
  const { date, paymentMode, items } = req.body;
  const parsedDate = typeof date === 'string' ? new Date(`${date}T00:00:00.000Z`) : null;
  if (
    typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    date.slice(0, 4) < '1000' || !parsedDate ||
    !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date ||
    !['Cash', 'M-Pesa', 'Card'].includes(paymentMode) ||
    !Array.isArray(items) || items.length === 0 || items.length > 100 ||
    items.some(item =>
      !item || !Number.isSafeInteger(item.productId) || item.productId <= 0 ||
      !isValidInventoryQuantity(item.quantity, 'kg')
    ) ||
    new Set(items.map(item => item.productId)).size !== items.length
  ) {
    return res.status(400).json({ error: 'Invalid checkout request' });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const productIds = items.map(item => item.productId).sort((a, b) => a - b);
    const placeholders = productIds.map(() => '?').join(', ');
    const [products] = await connection.query(
      `SELECT id, name, selling_price, buying_price, unit, stock_quantity
       FROM products WHERE is_active = 1 AND id IN (${placeholders}) ORDER BY id FOR UPDATE`,
      productIds
    );
    if (products.length !== items.length) {
      const error = new Error('One or more products are no longer available');
      error.statusCode = 409;
      throw error;
    }

    const productsById = new Map(products.map(product => [Number(product.id), product]));
    for (const item of items) {
      const product = productsById.get(item.productId);
      if (!isValidInventoryQuantity(item.quantity, product.unit)) {
        const error = new Error(`Enter a valid quantity for ${product.name} (${product.unit})`);
        error.statusCode = 400;
        throw error;
      }
      if (Number(product.stock_quantity) < item.quantity) {
        const error = new Error(`Not enough stock for ${product.name}`);
        error.statusCode = 409;
        throw error;
      }
    }

    const orderNumber = `POS-${Date.now()}-${randomBytes(6).toString('hex').toUpperCase()}`;
    const salesItems = [];
    for (const item of items) {
      const product = productsById.get(item.productId);
      const sellingPrice = Number(product.selling_price);
      const buyingPrice = Number(product.buying_price);
      const stockBefore = Number(product.stock_quantity);
      const stockAfter = Math.round((stockBefore - item.quantity) * 1000) / 1000;
      const revenue = Math.round(sellingPrice * item.quantity * 100) / 100;
      const profit = Math.round((sellingPrice - buyingPrice) * item.quantity * 100) / 100;
      if (revenue > 99999999.99 || Math.abs(profit) > 99999999.99) {
        const error = new Error(`The checkout amount for ${product.name} exceeds the supported limit`);
        error.statusCode = 400;
        throw error;
      }

      const [result] = await connection.query(
        `INSERT INTO sales_items
         (date, order_number, product_id, item_name, selling_price, unit, quantity, buying_price, payment_mode, profit, revenue)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          date, orderNumber, product.id, product.name, sellingPrice, product.unit,
          item.quantity, buyingPrice, paymentMode, profit, revenue
        ]
      );
      await connection.query(
        'UPDATE products SET stock_quantity = ? WHERE id = ?',
        [stockAfter, product.id]
      );
      await connection.query(
        `INSERT INTO inventory_movements
         (product_id, movement_type, quantity, stock_before, stock_after, reference_number, actor_user_id)
         VALUES (?, 'sale', ?, ?, ?, ?, ?)`,
        [product.id, -item.quantity, stockBefore, stockAfter, orderNumber, req.user.id]
      );
      salesItems.push({
        id: String(result.insertId),
        date,
        order_number: orderNumber,
        product_id: String(product.id),
        item_name: product.name,
        selling_price: sellingPrice,
        unit: product.unit,
        quantity: item.quantity,
        buying_price: buyingPrice,
        payment_mode: paymentMode,
        profit,
        revenue
      });
    }

    const [updatedProducts] = await connection.query(
      `SELECT id, name, selling_price, buying_price, unit, stock_quantity
       FROM products WHERE id IN (${placeholders})`,
      productIds
    );
    await connection.commit();
    res.status(201).json({
      orderNumber,
      items: salesItems,
      products: updatedProducts.map(toProductResponse)
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('Error rolling back sale:', rollbackError);
      }
    }
    if (error.statusCode === 400 || error.statusCode === 409) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    console.error('Error completing sale:', error);
    res.status(500).json({ error: 'Failed to complete sale' });
  } finally {
    if (connection) connection.release();
  }
});

app.get('/api/sales', requireAuth, async (req, res) => {
  try {
    console.log('Fetching all sales items');
    const [rows] = await pool.query('SELECT * FROM sales_items');
    console.log(`Retrieved ${rows.length} sales items`);
    res.json(rows);
  } catch (error) {
    console.error('Error fetching sales items:', error);
    res.status(500).json({ error: 'Failed to fetch sales items' });
  }
});

// POST /api/sales - Add a new sales item
app.post('/api/sales', requireAuth, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const { 
      date, 
      order_number, 
      item_name, 
      selling_price, 
      quantity, 
      buying_price, 
      payment_mode, 
      profit, 
      revenue 
    } = req.body;

    if (
      typeof date !== 'string' || typeof order_number !== 'string' ||
      typeof item_name !== 'string' || typeof payment_mode !== 'string' ||
      !Number.isFinite(Number(selling_price)) || !Number.isFinite(Number(quantity)) ||
      !Number.isFinite(Number(buying_price)) ||
      date.length > 10 || order_number.length > 50 || item_name.length > 255 ||
      payment_mode.length > 50 || Number(quantity) < 0
    ) {
      return res.status(400).json({ error: 'Invalid sales item' });
    }
    
    const [result] = await pool.query(
      `INSERT INTO sales_items 
       (date, order_number, item_name, selling_price, quantity, buying_price, payment_mode, profit, revenue) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [date, order_number, item_name, selling_price, quantity, buying_price, payment_mode, profit, revenue]
    );
    
    const newItem = {
      id: result.insertId,
      date,
      order_number,
      item_name,
      selling_price,
      quantity,
      buying_price,
      payment_mode,
      profit,
      revenue
    };
    
    console.log('Added new sales item with ID:', result.insertId);
    res.status(201).json(newItem);
  } catch (error) {
    console.error('Error adding sales item:', error);
    res.status(500).json({ error: 'Failed to add sales item' });
  }
});

// DELETE /api/sales/:id - Delete a sales item
// Removed duplicate route definition

app.use('/sales', express.static(path.join(__dirname, 'dist')));

// Serve index.html for all routes under '/sales' to support client-side routing
app.get('/sales/*', (req, res, next) => {
  // Log the requested path for debugging
  console.log(`Fallback route hit for: ${req.path}`);

  // List of static file extensions to exclude from fallback
  const staticFileExtensions = [
    '.js', '.css', '.map', '.json', '.ico', '.png', '.jpg', '.jpeg', '.svg', '.woff', '.woff2', '.ttf', '.eot', '.otf'
  ];

  // Check if the request path ends with any static file extension
  const isStaticFile = staticFileExtensions.some(ext => req.path.endsWith(ext));

  if (isStaticFile) {
    // If it's a static file, skip to next middleware (likely 404)
    return next();
  }

  // Otherwise, send index.html for client-side routing
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

// DELETE /api/sales/:id - Delete a sales item
app.delete('/api/sales/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    console.log('Deleting sales item with ID:', id);
    
    const [result] = await pool.query('DELETE FROM sales_items WHERE id = ?', [id]);
    
    if (result.affectedRows === 0) {
      console.log('No item found with ID:', id);
      return res.status(404).json({ error: 'Sales item not found' });
    }
    
    console.log('Deleted sales item with ID:', id);
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting sales item:', error);
    res.status(500).json({ error: 'Failed to delete sales item' });
  }
});

// POST /api/sales/upload - Upload Excel file
app.post('/api/sales/upload', requireAuth, requireRole('admin', 'manager'), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(req.file.buffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) return res.status(400).json({ error: 'Excel file is empty or invalid' });

    const headerRow = worksheet.getRow(1);
    const headers = {};
    headerRow.eachCell((cell, columnNumber) => {
      headers[String(cell.value).trim().toLowerCase()] = columnNumber;
    });

    const requiredColumns = ['date', 'no', 'item', 'price', 'quantity', 'buying price', 'payment mode'];
    for (const column of requiredColumns) {
      if (!headers[column]) return res.status(400).json({ error: `Missing required column: ${column}` });
    }

    const jsonData = [];
    for (let rowNumber = 2; rowNumber <= worksheet.rowCount && jsonData.length < 1000; rowNumber++) {
      const row = worksheet.getRow(rowNumber);
      if (row.hasValues) {
        jsonData.push({
          date: row.getCell(headers.date).value,
          no: row.getCell(headers.no).value,
          item: row.getCell(headers.item).value,
          price: row.getCell(headers.price).value,
          quantity: row.getCell(headers.quantity).value,
          'buying price': row.getCell(headers['buying price']).value,
          'payment mode': row.getCell(headers['payment mode']).value
        });
      }
    }

    if (!jsonData || jsonData.length === 0) {
      return res.status(400).json({ error: 'Excel file is empty or invalid' });
    }

    // Validate that no rows have null or undefined 'no' (order_number)
    for (let i = 0; i < jsonData.length; i++) {
      const row = jsonData[i];
      if (row['no'] === null || row['no'] === undefined) {
        console.log(`Missing order number (no) in row ${i + 2}`);
        return res.status(400).json({ error: `Missing order number (no) in row ${i + 2}` }); // +2 for header + 1-based index
      }
    }

    // Helper function to convert Excel serial date to ISO string
    function excelDateToJSDate(serial) {
      if (typeof serial === 'number') {
        const utc_days = Math.floor(serial - 25569);
        const utc_value = utc_days * 86400;                                        
        const date_info = new Date(utc_value * 1000);
        const fractional_day = serial - Math.floor(serial) + 0.0000001;
        let total_seconds = Math.floor(86400 * fractional_day);
        const seconds = total_seconds % 60;
        total_seconds -= seconds;
        const hours = Math.floor(total_seconds / (60 * 60));
        const minutes = Math.floor(total_seconds / 60) % 60;
        date_info.setHours(hours);
        date_info.setMinutes(minutes);
        date_info.setSeconds(seconds);
        return date_info.toISOString().split('T')[0]; // Return date part only
      } else if (typeof serial === 'string') {
        // If already a string, try to parse and return ISO date string
        const d = new Date(serial);
        if (!isNaN(d)) {
          return d.toISOString().split('T')[0];
        }
        return null;
      } else {
        return null;
      }
    }
    
    // Map Excel columns to database fields and prepare insert data
    const salesItems = jsonData.map(row => {
      let orderNumberRaw = row['no'];
      let orderNumberStr = '';
      if (orderNumberRaw === null || orderNumberRaw === undefined) {
        orderNumberStr = '';
      } else if (typeof orderNumberRaw === 'number') {
        orderNumberStr = 'ORD-' + orderNumberRaw.toString();
      } else {
        orderNumberStr = orderNumberRaw.toString();
      }
      return {
        date: excelDateToJSDate(row['date']),
        order_number: orderNumberStr,
        item_name: row['item'],
        selling_price: parseFloat(row['price']) || 0,
        quantity: parseFloat(row['quantity']) || 0,
        buying_price: parseFloat(row['buying price']) || 0,
        payment_mode: row['payment mode'],
        profit: 0,  // will calculate below
        revenue: 0  // will calculate below
      };
    });

    // Calculate profit and revenue for each item
    salesItems.forEach(item => {
      item.revenue = item.selling_price;
      item.profit = item.selling_price - item.buying_price;
    });

    console.log('Prepared sales items for insertion:', salesItems);

    // Insert sales items into database
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const insertedItems = [];
      for (const item of salesItems) {
        const [result] = await connection.query(
          `INSERT INTO sales_items 
           (date, order_number, item_name, selling_price, quantity, buying_price, payment_mode, profit, revenue) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            item.date,
            item.order_number,
            item.item_name,
            item.selling_price,
            item.quantity,
            item.buying_price,
            item.payment_mode,
            item.profit,
            item.revenue
          ]
        );
        insertedItems.push({ id: result.insertId, ...item });
      }

      await connection.commit();

      // Return inserted records
      res.json(insertedItems);
    } catch (dbError) {
      await connection.rollback();
      console.error('Database error inserting sales items:', dbError);
      res.status(500).json({ error: 'Failed to insert sales items into database' });
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Error uploading file:', error);
    res.status(500).json({ error: 'Failed to process uploaded file' });
  }
});

// GET /api/sales/summary - Get sales summary
app.get('/api/sales/summary', requireAuth, async (req, res) => {
  try {
    console.log('Fetching sales summary');
    
    // Query to get sales summary data
    const [summaryResult] = await pool.query(`
      SELECT 
        SUM(revenue) AS totalRevenue,
        SUM(profit) AS totalProfit,
        SUM(quantity) AS totalSales,
        AVG(revenue) AS averageOrderValue
      FROM sales_items
    `);
    
    // Query to get top selling items
    const [topItemsResult] = await pool.query(`
      SELECT item_name AS name, SUM(quantity) AS quantity
      FROM sales_items
      GROUP BY item_name
      ORDER BY quantity DESC
      LIMIT 5
    `);
    
    // Query to get payment methods
    const [paymentMethodsResult] = await pool.query(`
      SELECT payment_mode AS method, COUNT(*) AS count
      FROM sales_items
      GROUP BY payment_mode
    `);
    
    // Return the summary data
    const summary = {
      totalRevenue: summaryResult[0].totalRevenue || 0,
      totalProfit: summaryResult[0].totalProfit || 0,
      totalSales: summaryResult[0].totalSales || 0,
      averageOrderValue: summaryResult[0].averageOrderValue || 0,
      topSellingItems: topItemsResult,
      paymentMethods: paymentMethodsResult
    };
    
    console.log('Sales summary:', summary);
    res.json(summary);
  } catch (error) {
    console.error('Error fetching sales summary:', error);
    res.status(500).json({ error: 'Failed to fetch sales summary' });
  }
});

// GET /api/users - Get all users
app.get('/api/users', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const [users] = await pool.query('SELECT id, email, name, role FROM users');
    res.json(users);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// PUT /api/users/:id/role - Update user role
app.put('/api/users/:id/role', requireAuth, requireRole('admin'), async (req, res) => {
  const userId = req.params.id;
  const { role } = req.body;

  if (!['admin', 'manager', 'user'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }

  try {
    const [result] = await pool.query('UPDATE users SET role = ? WHERE id = ?', [role, userId]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error updating user role:', error);
    res.status(500).json({ error: 'Failed to update user role' });
  }
});

// DELETE /api/users/:id - Delete a user
app.delete('/api/users/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const userId = req.params.id;

  if (Number(userId) === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own account' });
  }

  try {
    const [result] = await pool.query('DELETE FROM users WHERE id = ?', [userId]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

  
// Centralized error-handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'File exceeds 5 MB limit' });
    return res.status(400).json({ error: 'Invalid file upload' });
  }
  res.status(err.status && err.status < 500 ? err.status : 500).json({
    error: err.status && err.status < 500 ? 'Invalid request' : 'Internal Server Error'
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`API available at http://localhost:${PORT}/api`);
  });
}

module.exports = app;
