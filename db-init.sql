-- Create database if it doesn't exist
CREATE DATABASE IF NOT EXISTS excel_flow_analyzer;

-- Use the database
USE excel_flow_analyzer;

-- Create the product catalog used by point of sale
CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE,
  selling_price DECIMAL(10, 2) NOT NULL,
  buying_price DECIMAL(10, 2) NOT NULL,
  unit VARCHAR(10) NOT NULL DEFAULT 'pcs',
  stock_quantity DECIMAL(12, 3) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Create sales_items table
CREATE TABLE IF NOT EXISTS sales_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  date DATE NOT NULL,
  order_number VARCHAR(50) NOT NULL,
  product_id INT NULL,
  item_name VARCHAR(255) NOT NULL,
  selling_price DECIMAL(10, 2) NOT NULL,
  unit VARCHAR(10) NOT NULL DEFAULT 'pcs',
  quantity DECIMAL(12, 3) NOT NULL,
  buying_price DECIMAL(10, 2) NOT NULL,
  payment_mode VARCHAR(50) NOT NULL,
  profit DECIMAL(10, 2) NOT NULL,
  revenue DECIMAL(10, 2) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  movement_type ENUM('opening', 'restock', 'sale') NOT NULL,
  quantity DECIMAL(12, 3) NOT NULL,
  stock_before DECIMAL(12, 3) NOT NULL,
  stock_after DECIMAL(12, 3) NOT NULL,
  reference_number VARCHAR(50) NULL,
  actor_user_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_inventory_movements_product_id (product_id),
  INDEX idx_inventory_movements_created_at (created_at)
);

-- Create users table for future authentication
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'manager', 'user') NOT NULL DEFAULT 'user',
  avatar_url VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Create an index on date for faster filtering
CREATE INDEX idx_sales_items_date ON sales_items(date);

-- Create an index on item_name for faster grouping in reports
CREATE INDEX idx_sales_items_item_name ON sales_items(item_name);
