const express = require('express');
const mysql = require('mysql2/promise');

const app = express();
const PORT = process.env.PORT || 3000;

let dbPool = null;

const dbConfig = {
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
};

async function initializeDatabase() {
  const maxRetries = 30;
  const retryDelay = 2000;

  for (let i = 0; i < maxRetries; i++) {
    try {
      console.log(`[${new Date().toISOString()}] Attempting to connect to MySQL (attempt ${i + 1}/${maxRetries})...`);
      dbPool = mysql.createPool(dbConfig);

      const connection = await dbPool.getConnection();
      console.log(`[${new Date().toISOString()}] Successfully connected to MySQL database`);
      connection.release();
      return true;
    } catch (error) {
      console.error(`[${new Date().toISOString()}] MySQL connection failed:`, error.message);

      if (i < maxRetries - 1) {
        console.log(`[${new Date().toISOString()}] Retrying in ${retryDelay / 1000} seconds...`);
        await new Promise(resolve => setTimeout(resolve, retryDelay));
      }
    }
  }

  console.error(`[${new Date().toISOString()}] Failed to connect to MySQL after ${maxRetries} attempts`);
  return false;
}

app.get('/', (req, res) => {
  console.log(`[${new Date().toISOString()}] GET / - Request received`);
  res.status(200).json({
    status: 'ok',
    message: 'Backend API is running',
    timestamp: new Date().toISOString()
  });
});

app.get('/health', async (req, res) => {
  console.log(`[${new Date().toISOString()}] GET /health - Health check requested`);

  if (!dbPool) {
    console.error(`[${new Date().toISOString()}] Health check failed: Database pool not initialized`);
    return res.status(503).json({
      status: 'unhealthy',
      database: 'disconnected',
      message: 'Database pool not initialized',
      timestamp: new Date().toISOString()
    });
  }

  try {
    const connection = await dbPool.getConnection();
    await connection.ping();
    connection.release();

    console.log(`[${new Date().toISOString()}] Health check passed: Database is healthy`);
    res.status(200).json({
      status: 'healthy',
      database: 'connected',
      message: 'All systems operational',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error(`[${new Date().toISOString()}] Health check failed:`, error.message);
    res.status(503).json({
      status: 'unhealthy',
      database: 'error',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

async function startServer() {
  console.log(`[${new Date().toISOString()}] Starting backend server...`);
  console.log(`[${new Date().toISOString()}] Environment: DB_HOST=${dbConfig.host}, DB_PORT=${dbConfig.port}, DB_USER=${dbConfig.user}, DB_NAME=${dbConfig.database}`);

  const dbConnected = await initializeDatabase();

  if (!dbConnected) {
    console.error(`[${new Date().toISOString()}] WARNING: Starting server without database connection. Health checks will fail until database is available.`);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[${new Date().toISOString()}] Backend server listening on port ${PORT}`);
    console.log(`[${new Date().toISOString()}] Available endpoints:`);
    console.log(`[${new Date().toISOString()}]   GET /       - Basic health check`);
    console.log(`[${new Date().toISOString()}]   GET /health - Database health status`);
  });
}

process.on('SIGTERM', async () => {
  console.log(`[${new Date().toISOString()}] SIGTERM received, closing database pool...`);
  if (dbPool) {
    await dbPool.end();
  }
  process.exit(0);
});

startServer();
