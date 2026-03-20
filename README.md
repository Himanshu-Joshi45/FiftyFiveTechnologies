# Docker-Based 3-Tier Application

**DevOps Intern Assessment - FiftyFive Technologies**

A fully containerized 3-tier web application demonstrating Docker best practices, featuring Nginx frontend, Node.js backend, and MySQL database.

## Stack

- **Frontend**: Nginx (Alpine) - Static HTML + Reverse Proxy
- **Backend**: Node.js with Express 
- **Database**: MySQL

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
   git clone https://github.com/Himanshu-Joshi45/FiftyFiveTechnologies.git
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and set your database credentials:
   ```env
   MYSQL_ROOT_PASSWORD=root_password
   MYSQL_DATABASE=appdb
   MYSQL_USER=appuser
   MYSQL_PASSWORD=secure_password
   BACKEND_PORT=3000
   BACKEND_URL=http://backend:3000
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
│   ├── Dockerfile             
│   ├── .dockerignore
│   ├── nginx.conf.template     
│   └── index.html              
├── backend/
│   ├── Dockerfile             
│   ├── .dockerignore
│   ├── package.json
│   └── server.js              
├── docker-compose.yml         
├── .env.example                
├── .gitignore
└── README.md
```

---

## 👨‍💻 Developer

Himanshu Joshi
- [GitHub](https://github.com/Himanshu-Joshi45)
- ---
