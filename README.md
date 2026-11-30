# Excel Flow Analyzer

## Demo

![Demo](demo.gif)

A comprehensive web application for analyzing Excel data with a focus on sales analytics. This tool helps businesses track sales performance, visualize data trends, and generate insightful reports from Excel spreadsheets.

## What It Does

Excel Flow Analyzer transforms your raw sales data from Excel files into actionable insights:

- **Automated Data Processing**: Upload Excel files and automatically extract sales information
- **Visual Analytics**: View your sales data through charts, graphs, and summary statistics
- **Performance Tracking**: Monitor revenue, profit margins, and product performance over time
- **Decision Support**: Identify trends and patterns to inform business decisions

## Features

- **Data Import**: Upload Excel files with sales data
- **Interactive Dashboard**: Visualize key metrics and performance indicators
- **Sales Analysis**: Track revenue, profit margins, and product performance
- **User Management**: Role-based access control (Admin, Manager, User)
- **Data Export**: Generate and download reports

## Setup Instructions

### Prerequisites

- Node.js (v14 or higher)
- MySQL (v8.0 or higher)
- Web browser (Chrome, Firefox, Edge recommended)

### Step 1: Clone the Repository

```bash
git clone https://github.com/BrunoAdul/analysis.git
cd analysis
```

### Step 2: Install Dependencies

```bash
npm install
```

### Step 3: Configure Database

1. Create a MySQL database:
   ```sql
   CREATE DATABASE excel_flow_analyzer;
   ```

2. Create a database user (or use an existing one):
   ```sql
   CREATE USER 'dbuser'@'localhost' IDENTIFIED BY 'your_password';
   GRANT ALL PRIVILEGES ON excel_flow_analyzer.* TO 'dbuser'@'localhost';
   FLUSH PRIVILEGES;
   ```

3. Copy the example environment file and update it with your database details:
   ```bash
   cp .env.example .env
   ```
   
4. Edit the `.env` file with your database credentials:
   ```
   DB_HOST=localhost
   DB_USER=dbuser
   DB_PASSWORD=your_password
   DB_NAME=excel_flow_analyzer
   ```

### Step 4: Initialize the Database

Run the database initialization script:
```bash
node init-db.js
```

### Step 5: Run the Application

For Windows users:
```bash
run-app.bat
```

For Mac/Linux users:
```bash
# Start backend server
node server.js
# In a separate terminal, start frontend
npm run dev
```

The application will be available at:
- **Frontend**: http://localhost:8080
- **Backend API**: http://localhost:3001/api

## Deploying to Vercel

The Vite frontend is built into `dist`, and requests under `/api/` are handled by the Express app as a Vercel Function. For a free MySQL-compatible database, TiDB Cloud offers a free tier; its limits and availability are set by TiDB, not Vercel.

1. Create a TiDB Cloud Starter cluster (or another hosted MySQL-compatible database). Vercel Functions cannot connect to a MySQL server running only on your computer.
2. Connect to the database using TiDB Cloud's SQL Editor and run `db-init.sql` to create the tables. The existing schema uses MySQL-compatible SQL.
3. Import the repository into Vercel. The included `vercel.json` sets the build command to `npm run build`, the output directory to `dist`, and routes SPA page requests to `index.html`.
4. Add these environment variables in the Vercel project settings for Production (and Preview if needed):
   - `DB_HOST`
   - `DB_USER`
   - `DB_PASSWORD`
   - `DB_NAME`
   - `DB_SSL=true` for TiDB Cloud (TLS); otherwise set it to `false` if your provider does not require TLS
   - `JWT_SECRET` set to a random secret of at least 32 characters
5. Deploy the project. Vercel serves the frontend and runs the API from the same origin, so the existing `/api` URLs and session cookies work without a separate API domain.

Vercel Functions have request-size limits. The Excel upload endpoint currently allows files up to 5 MB, so uploads near that limit may exceed Vercel's request limit.

## Deploying the Database-Free Demo to GitHub Pages

The `Deploy demo to GitHub Pages` workflow builds the static app and publishes it
automatically whenever code is pushed to `master`. It does not require MySQL or
application secrets. The interactive demo runs in the visitor's browser and stores
changes in that browser's local storage.

To enable deployment once:

1. Open the repository's **Settings → Pages**.
2. Set **Build and deployment → Source** to **GitHub Actions**.
3. Push to `master` or run the workflow manually from the **Actions** tab.

For this repository, the demo will be available at
`https://brunoaadul.github.io/analysis/demo`. The Pages build configures the repository
subpath and a static SPA fallback so direct links and refreshes work.

## Default Login Credentials

| Role    | Email               | Password  |
|---------|---------------------|-----------|
| Admin   | admin@example.com   | admin123  |
| Manager | manager@example.com | manager123|
| User    | user@example.com    | user123   |

## Usage Guide

1. **Login**: Use the provided credentials to access the system
2. **Upload Data**: Navigate to the Data Import section and upload your Excel files
3. **View Dashboard**: Explore the automatically generated analytics
4. **Generate Reports**: Export insights as PDF or Excel files

## Troubleshooting

If you encounter issues:

1. Verify MySQL is running and accessible
2. Confirm database user credentials are correct
3. Check that ports 3001 and 8080 are available
4. Review server logs for specific error messages

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Acknowledgments

- Built with React, Express, and MySQL
- Uses Tailwind CSS for styling
- Chart.js for data visualization

## Demo

![Demo](demo.gif)
