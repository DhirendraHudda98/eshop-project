const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

// Configure MySQL connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'payment_db',
  port: Number(process.env.DB_PORT) || 3306,
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10,
  queueLimit: 0,
});

/**
 * Initializes the database schema automatically from schema.sql
 */
const initDB = async () => {
  let connection;
  try {
    connection = await pool.getConnection();
    console.log('[Database] Connected to MySQL. Checking/initializing payment schema...');
    
    const schemaPath = path.join(__dirname, '../models/schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    
    // Simple parser to separate multiple SQL statements
    const queries = schemaSql
      .split(/;\r?\n/)
      .map((q) => q.trim())
      .filter((q) => q.length > 0 && !q.startsWith('--'));

    for (const query of queries) {
      await connection.query(query);
    }
    
    console.log('[Database] Payment tables verified successfully!');
  } catch (err) {
    console.error(`[Database] Payment DB initialization warning/error: ${err.message}`);
    console.log('[Database] Verify that your database exists and MySQL credentials are correct.');
  } finally {
    if (connection) connection.release();
  }
};

module.exports = {
  pool,
  initDB,
};
