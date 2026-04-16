# 部署架构文档

## 部署架构概览

### 架构图
```
┌─────────────────────────────────────────────────────────────┐
│                        用户层                                │
├─────────────────────────────────────────────────────────────┤
│  Web 浏览器  │  移动端  │  第三方集成  │  管理后台          │
└─────────────────────────────────────────────────────────────┘
                           │
                           ↓ HTTPS
┌─────────────────────────────────────────────────────────────┐
│                       CDN 层（可选）                         │
│  静态资源加速  │  图片加速  │  视频加速                       │
└─────────────────────────────────────────────────────────────┘
                           │
                           ↓ HTTP
┌─────────────────────────────────────────────────────────────┐
│                      负载均衡层（可选）                       │
│              Nginx / HAProxy / ALB                          │
└─────────────────────────────────────────────────────────────┘
                           │
                           ↓ HTTP
┌─────────────────────────────────────────────────────────────┐
│                      应用层                                  │
│  Node.js 1  │  Node.js 2  │  Node.js 3                     │
└─────────────────────────────────────────────────────────────┘
                           │
                           ↓
┌─────────────────────────────────────────────────────────────┐
│                      数据层                                  │
│  PostgreSQL  │  Redis  │  Qdrant  │  MinIO                  │
└─────────────────────────────────────────────────────────────┘
```

---

## 本地部署

### 环境要求
- **操作系统**: Ubuntu 20.04+ / CentOS 8+ / macOS / Windows (WSL2)
- **CPU**: 4 核心以上
- **内存**: 8GB 以上
- **磁盘**: 100GB 以上
- **网络**: 稳定网络连接

### 软件依赖
- **Node.js**: 24.x
- **PostgreSQL**: 15.x
- **Redis**: 7.x
- **MinIO**: RELEASE.2024-01-01T00-00-00Z
- **Qdrant**: 1.7.x

### 部署步骤

#### 1. 克隆代码
```bash
git clone <repository-url>
cd ai-teaching-platform
```

#### 2. 配置环境变量
```bash
cp .env.example .env
# 编辑 .env 文件，配置各项参数
```

#### 3. 启动依赖服务
```bash
# 使用 Docker Compose 启动
docker-compose -f docker-compose.dev.yml up -d
```

#### 4. 安装依赖
```bash
pnpm install
```

#### 5. 初始化数据库
```bash
# 执行数据库迁移
psql -h localhost -U postgres -d ai_teaching -f supabase/migrations/20250701_complete_local_migration.sql
```

#### 6. 初始化系统
```bash
# 访问初始化页面
http://localhost:5000/admin/init

# 或使用快速初始化脚本
bash quick-init.sh
```

#### 7. 启动应用
```bash
pnpm dev
```

#### 8. 访问系统
```
http://localhost:5000
```

---

## Docker 部署

### Docker Compose 配置

#### 开发环境 (docker-compose.dev.yml)
```yaml
version: '3.8'

services:
  postgres:
    image: postgres:15
    environment:
      POSTGRES_DB: ai_teaching
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: password
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data

  minio:
    image: minio/minio:latest
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: minioadmin
      MINIO_ROOT_PASSWORD: minioadmin123
    ports:
      - "9000:9000"
      - "9001:9001"
    volumes:
      - minio_data:/data

  qdrant:
    image: qdrant/qdrant:latest
    ports:
      - "6333:6333"
    volumes:
      - qdrant_data:/qdrant/storage

volumes:
  postgres_data:
  redis_data:
  minio_data:
  qdrant_data:
```

#### 生产环境 (docker-compose.prod.yml)
```yaml
version: '3.8'

services:
  app:
    build:
      context: .
      dockerfile: Dockerfile
    ports:
      - "5000:5000"
    environment:
      NODE_ENV: production
      DATABASE_URL: postgres://postgres:password@postgres:5432/ai_teaching
      REDIS_URL: redis://redis:6379
    depends_on:
      - postgres
      - redis
    restart: unless-stopped

  postgres:
    image: postgres:15
    environment:
      POSTGRES_DB: ai_teaching
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./backups:/backups
    restart: unless-stopped

  redis:
    image: redis:7
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
    restart: unless-stopped

  minio:
    image: minio/minio:latest
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: ${MINIO_ROOT_USER}
      MINIO_ROOT_PASSWORD: ${MINIO_ROOT_PASSWORD}
    ports:
      - "9000:9000"
      - "9001:9001"
    volumes:
      - minio_data:/data
    restart: unless-stopped

  qdrant:
    image: qdrant/qdrant:latest
    ports:
      - "6333:6333"
    volumes:
      - qdrant_data:/qdrant/storage
    restart: unless-stopped

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
      - ./ssl:/etc/nginx/ssl
    depends_on:
      - app
    restart: unless-stopped

volumes:
  postgres_data:
  redis_data:
  minio_data:
  qdrant_data:
```

### Dockerfile
```dockerfile
FROM node:24-alpine

WORKDIR /app

# 安装依赖
COPY package.json pnpm-lock.yaml ./
RUN npm install -g pnpm
RUN pnpm install --frozen-lockfile

# 复制代码
COPY . .

# 构建应用
RUN pnpm build

# 暴露端口
EXPOSE 5000

# 启动应用
CMD ["pnpm", "start"]
```

---

## 生产环境部署

### 服务器配置

#### 基础配置
```bash
# 更新系统
sudo apt update && sudo apt upgrade -y

# 安装必要软件
sudo apt install -y curl git nginx

# 安装 Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# 安装 Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/download/v2.20.0/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose
```

#### Nginx 配置
```nginx
upstream backend {
    server 127.0.0.1:5000;
}

server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate /etc/nginx/ssl/fullchain.pem;
    ssl_certificate_key /etc/nginx/ssl/privkey.pem;

    location / {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /api/ {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### SSL 证书配置

#### 使用 Let's Encrypt
```bash
# 安装 Certbot
sudo apt install -y certbot python3-certbot-nginx

# 获取证书
sudo certbot --nginx -d your-domain.com

# 自动续期
sudo certbot renew --dry-run
```

### 防火墙配置
```bash
# 允许 SSH
sudo ufw allow 22/tcp

# 允许 HTTP/HTTPS
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# 启用防火墙
sudo ufw enable
```

---

## 云服务部署

### 阿里云部署

#### ECS 配置
```yaml
实例规格: ecs.g6.xlarge (4 vCPU, 16 GB)
系统盘: 100 GB SSD
数据盘: 500 GB SSD
带宽: 10 Mbps
```

#### RDS 配置
```yaml
引擎: PostgreSQL 15
实例规格: rds.pg.s3.large (2 vCPU, 8 GB)
存储: 500 GB SSD
```

#### OSS 配置
```yaml
存储类型: 标准存储
地域: 华东1 (杭州)
```

#### SLB 配置
```yaml
实例规格: slb.s3.medium
协议: HTTPS
监听端口: 443
```

### 腾讯云部署

#### CVM 配置
```yaml
实例规格: S5.MEDIUM8 (4 vCPU, 16 GB)
系统盘: 100 GB SSD
数据盘: 500 GB SSD
带宽: 10 Mbps
```

#### PostgreSQL 配置
```yaml
引擎: PostgreSQL 15
实例规格: 4C8G
存储: 500 GB SSD
```

#### COS 配置
```yaml
存储类型: 标准存储
地域: 华南地区 (广州)
```

#### CLB 配置
```yaml
实例规格: 标准 II 型
协议: HTTPS
监听端口: 443
```

---

## 集群部署

### Kubernetes 部署

#### Namespace
```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: ai-teaching
```

#### Deployment
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ai-teaching
  namespace: ai-teaching
spec:
  replicas: 3
  selector:
    matchLabels:
      app: ai-teaching
  template:
    metadata:
      labels:
        app: ai-teaching
    spec:
      containers:
      - name: app
        image: ai-teaching:latest
        ports:
        - containerPort: 5000
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: ai-teaching-secret
              key: database-url
        resources:
          requests:
            memory: "512Mi"
            cpu: "250m"
          limits:
            memory: "2Gi"
            cpu: "1000m"
        livenessProbe:
          httpGet:
            path: /health
            port: 5000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 5000
          initialDelaySeconds: 5
          periodSeconds: 5
```

#### Service
```yaml
apiVersion: v1
kind: Service
metadata:
  name: ai-teaching-service
  namespace: ai-teaching
spec:
  selector:
    app: ai-teaching
  ports:
  - protocol: TCP
    port: 80
    targetPort: 5000
  type: ClusterIP
```

#### Ingress
```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: ai-teaching-ingress
  namespace: ai-teaching
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
spec:
  tls:
  - hosts:
    - your-domain.com
    secretName: ai-teaching-tls
  rules:
  - host: your-domain.com
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: ai-teaching-service
            port:
              number: 80
```

#### HorizontalPodAutoscaler
```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: ai-teaching-hpa
  namespace: ai-teaching
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: ai-teaching
  minReplicas: 3
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
```

---

## 数据备份

### 备份策略

#### 数据库备份
```bash
# 每日自动备份
0 2 * * * pg_dump -h localhost -U postgres ai_teaching | gzip > /backups/database_$(date +\%Y\%m\%d).sql.gz

# 保留最近 7 天
0 3 * * * find /backups -name "database_*.sql.gz" -mtime +7 -delete
```

#### 文件备份
```bash
# 每日备份 MinIO 数据
0 2 * * * mc mirror minio/data /backups/minio_$(date +\%Y\%m\%d)

# 保留最近 7 天
0 3 * * * find /backups -type d -name "minio_*" -mtime +7 -exec rm -rf {} \;
```

#### 恢复数据
```bash
# 恢复数据库
gunzip < /backups/database_20250101.sql.gz | psql -h localhost -U postgres ai_teaching

# 恢复文件
mc mirror /backups/minio_20250101 minio/data
```

---

## 监控与日志

### 应用监控
```bash
# 安装 PM2
npm install -g pm2

# 启动应用
pm2 start npm --name "ai-teaching" -- run start

# 监控
pm2 monit

# 日志
pm2 logs ai-teaching
```

### 系统监控
```bash
# 安装 htop
sudo apt install -y htop

# 监控系统资源
htop
```

### 日志收集
```bash
# 应用日志
tail -f /app/work/logs/bypass/app.log

# 错误日志
tail -f /app/work/logs/bypass/app.log | grep ERROR
```

---

## 安全配置

### 环境变量安全
```bash
# .env 文件权限
chmod 600 .env

# 不要将 .env 提交到 Git
echo ".env" >> .gitignore
```

### 数据库安全
```bash
# 修改默认密码
ALTER USER postgres WITH PASSWORD 'your-secure-password';

# 创建只读用户
CREATE USER readonly WITH PASSWORD 'readonly-password';
GRANT CONNECT ON DATABASE ai_teaching TO readonly;
GRANT USAGE ON SCHEMA public TO readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO readonly;
```

### API 安全
```typescript
// 限制 API 调用频率
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 分钟
  max: 1000, // 每个客户端最多 1000 次请求
});

app.use('/api/', limiter);
```

---

## 性能优化

### 应用优化
```typescript
// 启用压缩
import compression from 'compression';
app.use(compression());

// 启用缓存
import { cache } from './lib/cache';
app.use(cache());

// 启用 CDN
const CDN_URL = process.env.CDN_URL || '';
app.use(express.static('public', {
  maxAge: '1y',
  setHeaders: (res, path) => {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
}));
```

### 数据库优化
```sql
-- 创建索引
CREATE INDEX idx_textbooks_tenant_id ON textbooks(tenant_id);
CREATE INDEX idx_chapters_textbook_id ON chapters(textbook_id);
CREATE INDEX idx_users_tenant_id ON users(tenant_id);

-- 优化查询
EXPLAIN ANALYZE SELECT * FROM textbooks WHERE tenant_id = 'xxx';
```

### 缓存优化
```typescript
// Redis 缓存
import Redis from 'ioredis';

const redis = new Redis({
  host: process.env.REDIS_HOST,
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
  ttl: 3600, // 1 小时
});
```

---

## 故障排查

### 常见问题

#### 应用无法启动
```bash
# 检查端口占用
lsof -i :5000

# 检查日志
tail -f /app/work/logs/bypass/app.log

# 检查数据库连接
psql -h localhost -U postgres -d ai_teaching -c "SELECT 1;"
```

#### 数据库连接失败
```bash
# 检查 PostgreSQL 状态
sudo systemctl status postgresql

# 检查连接数
psql -h localhost -U postgres -d ai_teaching -c "SELECT count(*) FROM pg_stat_activity;"

# 检查慢查询
psql -h localhost -U postgres -d ai_teaching -c "SELECT * FROM pg_stat_statements ORDER BY mean_exec_time DESC LIMIT 10;"
```

#### 存储空间不足
```bash
# 检查磁盘使用
df -h

# 清理 Docker 镜像
docker system prune -a

# 清理日志
find /app/work/logs -name "*.log" -mtime +7 -delete
```

---

## 扩展性

### 水平扩展
```bash
# 启动多个实例
pm2 start npm --name "ai-teaching-1" -- run start
pm2 start npm --name "ai-teaching-2" -- run start
pm2 start npm --name "ai-teaching-3" -- run start

# 负载均衡
nginx -c /etc/nginx/nginx.conf
```

### 垂直扩展
```yaml
# 增加服务器资源
CPU: 4 → 8 核心
内存: 16 → 32 GB
磁盘: 500 → 1000 GB
```

---

## 总结

部署架构文档提供了从本地部署到生产环境部署的完整指南。通过使用 Docker、Kubernetes 等现代化部署工具，实现了应用的快速部署和弹性扩展。完善的备份、监控、安全和性能优化策略，保障了系统的高可用性和可靠性。
