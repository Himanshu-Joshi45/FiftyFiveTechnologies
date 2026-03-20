# Docker-Based 3-Tier Application

**DevOps Intern Assessment - FiftyFive Technologies**

A fully containerized 3-tier web application demonstrating Docker best practices, featuring Nginx frontend, Node.js backend, and MySQL database.

## Stack

- **Frontend**: Nginx (Alpine) - Static HTML + Reverse Proxy
- **Backend**: Node.js with Express (Alpine) - REST API
- **Database**: MySQL 8.0 - Persistent storage

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         Browser                                  │
└────────────────────────┬────────────────────────────────────────┘
                         │ HTTP :80
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Frontend (Nginx)                              │
│  • Serves static HTML                                            │
│  • Reverse proxy: /api/* → backend                               │
│  • Config injected via envsubst                                  │
└────────────────────────┬────────────────────────────────────────┘
                         │ /api → http://backend:3000
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Backend (Node.js)                             │
│  • GET /       → Basic OK response                               │
│  • GET /health → Database health check                           │
│  • Retry logic for MySQL connection                              │
└────────────────────────┬────────────────────────────────────────┘
                         │ mysql://database:3306
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Database (MySQL 8.0)                           │
│  • Named volume for persistence                                  │
│  • Health check via mysqladmin ping                              │
└─────────────────────────────────────────────────────────────────┘

All services communicate over: docker-3tier-network (bridge)
```

---

## Setup Instructions

### Prerequisites

- Docker Engine 20.10+
- Docker Compose V2

### Quick Start

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd <repository-name>
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and set your database credentials:
   ```env
   DB_ROOT_PASSWORD=root_password
   DB_NAME=appdb
   DB_USER=appuser
   DB_PASSWORD=secure_password
   BACKEND_PORT=3000
   ```

3. **Build and start all services**
   ```bash
   docker compose up --build
   ```

4. **Access the application**
   - Frontend: http://localhost
   - Backend API: http://localhost/api/
   - Health Check: http://localhost/api/health

---

## Explanation

### How Backend Waits for MySQL

The backend implements a **retry mechanism** with the following behavior:

1. **Connection Retry Loop**: On startup, the backend attempts to connect to MySQL up to 30 times with a 2-second delay between attempts.
2. **Graceful Degradation**: If MySQL is unavailable, the backend still starts and serves requests. The `/health` endpoint returns `503 Service Unavailable` until the database connection is established.
3. **Docker Compose Dependencies**: `depends_on` with `service_healthy` condition ensures the backend only starts after MySQL passes its health check (`mysqladmin ping`).

**Code snippet** (`backend/server.js:15-40`):
```javascript
async function initializeDatabase() {
  const maxRetries = 30;
  const retryDelay = 2000;

  for (let i = 0; i < maxRetries; i++) {
    try {
      dbPool = mysql.createPool(dbConfig);
      const connection = await dbPool.getConnection();
      connection.release();
      return true;
    } catch (error) {
      if (i < maxRetries - 1) {
        await new Promise(resolve => setTimeout(resolve, retryDelay));
      }
    }
  }
  return false;
}
```

### How Nginx Gets Backend URL

The Nginx configuration uses **dynamic environment variable injection** at runtime:

1. **Template File**: `nginx.conf.template` contains `${BACKEND_URL}` placeholder.
2. **envsubst Command**: On container startup, the CMD runs:
   ```bash
   envsubst '${BACKEND_URL}' < nginx.conf.template > nginx.conf
   ```
3. **Docker Compose**: Sets `BACKEND_URL=http://backend:3000` via environment variable.

**Dockerfile** (`frontend/Dockerfile:18`):
```dockerfile
CMD ["/bin/sh", "-c", "envsubst '${BACKEND_URL}' < /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf && exec nginx -g 'daemon off;'"]
```

**Template snippet** (`frontend/nginx.conf.template:26-27`):
```nginx
location /api/ {
    proxy_pass ${BACKEND_URL}/;
}
```

### How Services Communicate

1. **Custom Bridge Network**: All services are on `docker-3tier-network`.
2. **Service Discovery**: Docker's built-in DNS resolves service names:
   - `frontend` → `backend` via service name
   - `backend` → `database` via service name
3. **No Hardcoded IPs**: All connections use service names, making the setup portable.

---

## Testing Steps

### 1. Access Frontend
```bash
curl http://localhost
```
Expected: HTML page loads successfully.

### 2. Test API via Nginx Proxy
```bash
# Basic health check
curl http://localhost/api/

# Database health check
curl http://localhost/api/health
```

**Expected responses**:

**GET /api/**:
```json
{
  "status": "ok",
  "message": "Backend API is running",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

**GET /api/health** (healthy):
```json
{
  "status": "healthy",
  "database": "connected",
  "message": "All systems operational",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

### 3. Direct Backend Access (Optional)
```bash
curl http://localhost:3000/
curl http://localhost:3000/health
```

### 4. View Logs
```bash
# All services
docker compose logs -f

# Specific service
docker compose logs -f backend
```

---

## Failure Scenario

### Test: MySQL Container Restart

**Command**:
```bash
docker restart mysql-db
```

### What Happens

1. **MySQL Goes Down** (t=0s)
   - MySQL container stops, closing all connections
   - Backend loses database connection

2. **Backend Response** (t=0-5s)
   - Existing requests may fail with connection errors
   - New `/health` requests return `503 Service Unavailable`:
     ```json
     {
       "status": "unhealthy",
       "database": "error",
       "message": "Connection lost to MySQL server during query",
       "timestamp": "..."
     }
     ```
   - Basic `/` endpoint continues to work (no DB dependency)

3. **MySQL Restarts** (t=5-15s)
   - Container starts up
   - MySQL initialization takes ~10 seconds
   - Health check (`mysqladmin ping`) begins passing

4. **Backend Reconnects** (t=15-20s)
   - Backend's connection pool automatically reconnects
   - MySQL connection pool handles reconnection transparently
   - `/health` endpoint starts returning `200 OK`

5. **Full Recovery** (t=20s)
   - All services operational
   - No manual intervention required

### Recovery Time

**Total: ~15-20 seconds**

Breakdown:
- MySQL restart: ~10s (container + MySQL init)
- Connection pool reconnect: ~5s (automatic)
- Health check propagation: ~5s (10s interval)

### How This is Handled

1. **Connection Pooling**: The `mysql2` library maintains a connection pool that automatically reconnects when connections are lost.

2. **Graceful Error Handling**: The backend doesn't crash; it returns appropriate HTTP 503 errors during downtime.

3. **Health Checks**: Docker Compose health checks ensure dependent services are aware of MySQL's state.

4. **Logging**: All connection attempts and errors are logged to stdout:
   ```
   [2024-01-15T10:30:15.000Z] MySQL connection failed: Connection lost to MySQL server
   [2024-01-15T10:30:17.000Z] Successfully reconnected to MySQL database
   ```

---

## Technical Features Implemented

### Mandatory Requirements

- ✅ **Startup Dependency**: Backend uses retry logic + `depends_on` with `service_healthy`
- ✅ **Dynamic Frontend Config**: Nginx uses `envsubst` to inject `BACKEND_URL` from environment
- ✅ **Health Checks**: All 3 services have Docker health checks
- ✅ **Logging**: All services log to stdout/stderr, viewable via `docker compose logs`
- ✅ **Failure Handling**: Documented MySQL restart scenario with recovery behavior

### Bonus Features

- ✅ **Multi-stage Builds**: Backend uses builder stage for dependencies
- ✅ **Non-root Users**:
  - Backend runs as user `nodejs` (UID 1001)
  - Frontend runs as user `nginxuser` (UID 1001)

### Containerization Best Practices

- ✅ Alpine-based images (minimal size)
- ✅ `.dockerignore` for each service
- ✅ Minimal layers with combined RUN commands
- ✅ Named Docker volume for MySQL persistence
- ✅ Custom bridge network with service discovery
- ✅ Environment-based configuration (no hardcoded values)
- ✅ `.env.example` committed, `.env` gitignored

---

## Project Structure

```
.
├── frontend/
│   ├── Dockerfile              # Multi-stage, non-root user
│   ├── .dockerignore
│   ├── nginx.conf.template     # envsubst template
│   └── index.html              # Static HTML
├── backend/
│   ├── Dockerfile              # Multi-stage, non-root user
│   ├── .dockerignore
│   ├── package.json
│   └── server.js               # Express API with retry logic
├── docker-compose.yml          # Orchestration with health checks
├── .env.example                # Template for environment variables
├── .gitignore
└── README.md
```

---

## Troubleshooting

### Backend can't connect to MySQL
- Check `.env` credentials match
- Verify MySQL health: `docker compose ps`
- View logs: `docker compose logs database`

### Nginx 502 Bad Gateway
- Check backend health: `curl http://localhost:3000/health`
- Verify network: `docker network inspect docker-3tier-network`
- Check backend logs: `docker compose logs backend`

### Ports already in use
- Stop conflicting services using ports 80, 3000, or 3306
- Or modify ports in `docker-compose.yml`

---

## Cleanup

```bash
# Stop and remove containers
docker compose down

# Remove containers and volumes (deletes database data)
docker compose down -v

# Remove images
docker compose down --rmi all
```

---

## Author

Created for FiftyFive Technologies DevOps Intern Assessment
