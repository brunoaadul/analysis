const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config();

async function initializeDatabase() {
  // Database connection configuration
  const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'excel_flow_analyzer',
    multipleStatements: true // Allow multiple SQL statements
  };

  console.log('Database configuration:', {
    host: dbConfig.host,
    user: dbConfig.user,
    database: dbConfig.database
  });

  try {
    // Create connection
    const connection = await mysql.createConnection(dbConfig);
    console.log('Connected to MySQL database');

    // Read SQL file
    const sqlFilePath = path.join(__dirname, 'create-sales-table.sql');
    const sqlScript = fs.readFileSync(sqlFilePath, 'utf8');

    // Execute SQL script
    console.log('Executing SQL script...');
    await connection.query(sqlScript);
    const [productIdColumn] = await connection.query(
      "SHOW COLUMNS FROM sales_items LIKE 'product_id'"
    );
    if (productIdColumn.length === 0) {
      await connection.query('ALTER TABLE sales_items ADD COLUMN product_id INT NULL');
    }

    const [unitColumn] = await connection.query("SHOW COLUMNS FROM products LIKE 'unit'");
    if (unitColumn.length === 0) {
      await connection.query(
        "ALTER TABLE products ADD COLUMN unit VARCHAR(10) NOT NULL DEFAULT 'pcs' AFTER buying_price"
      );
    }

    await connection.query(
      'ALTER TABLE products MODIFY stock_quantity DECIMAL(12, 3) NOT NULL DEFAULT 0'
    );
    await connection.query(
      'ALTER TABLE sales_items MODIFY quantity DECIMAL(12, 3) NOT NULL'
    );

    const [salesUnitColumn] = await connection.query("SHOW COLUMNS FROM sales_items LIKE 'unit'");
    if (salesUnitColumn.length === 0) {
      await connection.query(
        "ALTER TABLE sales_items ADD COLUMN unit VARCHAR(10) NOT NULL DEFAULT 'pcs' AFTER selling_price"
      );
    }

    const [productIdIndex] = await connection.query(
      "SHOW INDEX FROM sales_items WHERE Key_name = 'idx_sales_items_product_id'"
    );
    if (productIdIndex.length === 0) {
      await connection.query(
        'CREATE INDEX idx_sales_items_product_id ON sales_items(product_id)'
      );
    }

    await connection.query(`
      INSERT INTO inventory_movements
        (product_id, movement_type, quantity, stock_before, stock_after, reference_number)
      SELECT p.id, 'opening', p.stock_quantity, 0, p.stock_quantity, 'MIGRATION-OPENING-BALANCE'
      FROM products p
      WHERE NOT EXISTS (
        SELECT 1 FROM inventory_movements m WHERE m.product_id = p.id
      )
    `);
    console.log('SQL script executed successfully');

    // Close connection
    await connection.end();
    console.log('Database connection closed');
    console.log('Database initialization completed successfully');
  } catch (error) {
    console.error('Error initializing database:', error);
    process.exit(1);
  }
}

// Run the initialization
initializeDatabase();