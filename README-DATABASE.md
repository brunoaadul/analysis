# Excel Flow Analyzer - Database Setup

This document explains how to set up and run the application with the MySQL database.

## Prerequisites

1. MySQL server installed and running
2. Node.js and npm installed

## Database Setup

1. Create a MySQL database named `excel_flow_analyzer`
2. Create a MySQL user with access to this database
3. Update the `.env` file with your database credentials:

```
DB_HOST=localhost
DB_USER=your_username
DB_PASSWORD=your_password
DB_NAME=excel_flow_analyzer
```

## Initialize the Database

Run the following command to create the necessary tables and insert sample data. Run it
again when upgrading an existing database; it creates the product catalog and adds the
unit-aware inventory and stock movement tables, and adds the columns used by new
point-of-sale transactions without removing existing sales:

```
node init-sales-table.js
```

## Running the Application

You can run both the backend server and frontend application with a single command:

```
start-app.bat
```

Or run them separately:

1. Start the backend server:
   ```
   node server.js
   ```

2. Start the frontend application:
   ```
   npm run dev
   ```

## Database-Free Demo

Start only the frontend with `npm run dev`, then open `http://localhost:8080/demo`.
The demo signs in automatically and uses generated sales data without calling the API
or connecting to MySQL. It represents 100 synthetic sales across 22 days with
varying daily volume; the sales list is paginated, while dashboards and reports
use aggregated data.

Sales Analysis includes average revenue by weekday, ISO-week totals, and a complete
product revenue ranking from best to worst; these views also use the same live sales
data in the database-backed application.

Point-of-sale checkouts, products, restocks, stock history, manual sales, imported
workbooks, demo users, and settings are stored in that browser's local storage. They
are not written to the configured database. Use **Reset demo data** in the app banner
to restore the sample workspace. Browser storage is local to the current browser and
device.

## API Endpoints

The application uses the following API endpoints:

- `GET /api/sales` - Get all sales items
- `POST /api/sales` - Add a new sales item
- `POST /api/sales/checkout` - Record a multi-item sale and deduct stock atomically
- `DELETE /api/sales/:id` - Delete a sales item
- `POST /api/sales/upload` - Upload Excel file
- `GET /api/sales/summary` - Get sales summary
- `GET /api/products` - Get active products and available stock
- `POST /api/products` - Add a product (manager or admin)
- `POST /api/products/:id/stock` - Restock a product (manager or admin)
- `GET /api/inventory/movements` - View opening balances, restocks, and POS sales
- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration

Inventory supports per-product base units of `pcs`, `kg`, `g`, `L`, and `mL`.
Pieces are whole-number quantities; measured units support up to three decimal places.
Existing products and sales are migrated with the `pcs` unit. Movement history begins
with an opening-balance snapshot when the migration runs; older unlinked sales are not
reconstructed as stock movements.

## Troubleshooting

If you encounter any issues:

1. Check that MySQL is running
2. Verify your database credentials in the `.env` file
3. Check the server logs for any errors
4. Make sure the database tables are created correctly