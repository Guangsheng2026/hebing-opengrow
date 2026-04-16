# 监控告警系统架构

## 系统监控

### 职责
- 系统性能监控
- 资源使用监控
- 服务健康检查
- 错误日志收集

### 目录结构
```
lib/monitoring/
├── types.ts                     # 类型定义
├── metrics-collector.ts        # 指标收集
├── health-checker.ts           # 健康检查
├── logger.ts                   # 日志服务
└── index.ts                     # 导出

app/api/monitoring/
├── metrics/route.ts            # 系统指标
├── health/route.ts             # 健康检查
└── logs/route.ts               # 日志查询
```

### 核心接口
```typescript
interface MetricsCollector {
  collect(): Promise<SystemMetrics>;
  getMetricsHistory(duration: Duration): Promise<MetricsHistory[]>;
}

interface HealthChecker {
  check(): Promise<HealthStatus>;
  checkService(serviceName: string): Promise<ServiceHealth>;
}

interface Logger {
  info(message: string, context?: any): void;
  warn(message: string, context?: any): void;
  error(message: string, context?: any): void;
  query(filters: LogFilters): Promise<LogEntry[]>;
}
```

### 监控指标

#### 系统指标
```typescript
interface SystemMetrics {
  cpu: {
    usage: number;        // CPU 使用率
    load: number[];       // 负载平均值
  };
  memory: {
    total: number;        // 总内存
    used: number;         // 已使用
    free: number;         // 空闲
    usage: number;        // 使用率
  };
  disk: {
    total: number;        // 总磁盘空间
    used: number;         // 已使用
    free: number;         // 空闲
    usage: number;        // 使用率
  };
  network: {
    in: number;           // 入站流量
    out: number;          // 出站流量
  };
  uptime: number;         // 运行时间
  timestamp: number;      // 时间戳
}
```

#### 应用指标
```typescript
interface ApplicationMetrics {
  requests: {
    total: number;        // 总请求数
    success: number;      // 成功请求数
    error: number;        // 错误请求数
    avgTime: number;      // 平均响应时间
    p50: number;          // P50 响应时间
    p95: number;          // P95 响应时间
    p99: number;          // P99 响应时间
  };
  database: {
    connections: number;  // 连接数
    queryTime: number;    // 平均查询时间
    slowQueries: number;  // 慢查询数
  };
  cache: {
    hitRate: number;      // 命中率
    size: number;         // 缓存大小
  };
  queue: {
    pending: number;      // 待处理任务
    processing: number;   // 处理中任务
    completed: number;    // 已完成任务
    failed: number;       // 失败任务
  };
  timestamp: number;      // 时间戳
}
```

---

## 业务监控

### 职责
- 业务指标监控
- 用户行为分析
- 数据质量监控
- 异常检测

### 目录结构
```
lib/monitoring/business/
├── types.ts                     # 类型定义
├── business-metrics.ts         # 业务指标
├── user-analytics.ts           # 用户分析
├── data-quality.ts             # 数据质量
└── index.ts                     # 导出

app/api/monitoring/business/
├── metrics/route.ts            # 业务指标
├── analytics/route.ts          # 用户分析
└── data-quality/route.ts       # 数据质量
```

### 核心接口
```typescript
interface BusinessMetrics {
  collect(): Promise<BusinessMetricsData>;
  getTrends(period: Period): Promise<TrendData[]>;
}

interface UserAnalytics {
  trackEvent(event: UserEvent): Promise<void>;
  getEvents(userId: string, filters?: EventFilters): Promise<UserEvent[]>;
  getFunnel(funnelId: string): Promise<FunnelData>;
}

interface DataQuality {
  checkTable(tableName: string): Promise<QualityReport>;
  checkDataset(datasetId: string): Promise<QualityReport>;
}
```

### 业务指标

#### 用户指标
```typescript
interface UserMetrics {
  total: number;              // 总用户数
  active: number;             // 活跃用户数
  new: number;                // 新增用户数
  churnRate: number;          // 流失率
  retentionRate: number;      // 留存率
  avgSessionDuration: number; // 平均会话时长
  timestamp: number;          // 时间戳
}
```

#### 内容指标
```typescript
interface ContentMetrics {
  textbooks: {
    total: number;            // 总教材数
    published: number;        // 已发布教材数
    inProgress: number;       // 进行中教材数
  };
  assignments: {
    total: number;            // 总作业数
    submitted: number;        // 已提交数
    avgScore: number;         // 平均分
  };
  trainings: {
    total: number;            // 总实训数
    completed: number;        // 已完成数
    avgCompletionRate: number; // 平均完成率
  };
  timestamp: number;          // 时间戳
}
```

---

## 告警系统

### 职责
- 告警规则管理
- 告警触发
- 告警通知
- 告警历史

### 目录结构
```
lib/monitoring/alert/
├── types.ts                     # 类型定义
├── alert-manager.ts            # 告警管理
├── notifier.ts                 # 通知器
├── rules/                      # 告警规则
│   ├── system-rules.ts         # 系统规则
│   ├── business-rules.ts       # 业务规则
│   └── index.ts                # 导出
└── index.ts                     # 导出

app/api/monitoring/alert/
├── rules/route.ts              # 告警规则
├── history/route.ts            # 告警历史
└── notify/route.ts             # 通知测试
```

### 核心接口
```typescript
interface AlertManager {
  addRule(rule: AlertRule): Promise<void>;
  removeRule(ruleId: string): Promise<void>;
  checkRules(): Promise<Alert[]>;
  getHistory(filters: AlertFilters): Promise<Alert[]>;
}

interface Notifier {
  send(alert: Alert, channel: NotificationChannel): Promise<void>;
  test(channel: NotificationChannel): Promise<void>;
}
```

### 告警规则

#### 系统告警规则
```typescript
interface SystemAlertRules {
  cpu: {
    warning: number;           // 警告阈值
    critical: number;          // 严重阈值
  };
  memory: {
    warning: number;           // 警告阈值
    critical: number;          // 严重阈值
  };
  disk: {
    warning: number;           // 警告阈值
    critical: number;          // 严重阈值
  };
  responseTime: {
    warning: number;           // 警告阈值 (ms)
    critical: number;          // 严重阈值 (ms)
  };
  errorRate: {
    warning: number;           // 警告阈值 (%)
    critical: number;          // 严重阈值 (%)
  };
}
```

#### 业务告警规则
```typescript
interface BusinessAlertRules {
  userChurn: {
    threshold: number;         // 阈值
  };
  lowEngagement: {
    threshold: number;         // 阈值
  };
  generationFailure: {
    threshold: number;         // 阈值
  };
  slowResponse: {
    threshold: number;         // 阈值
  };
}
```

### 通知渠道

#### 邮件通知
```typescript
interface EmailNotifier {
  send(to: string[], subject: string, content: string): Promise<void>;
}
```

#### 短信通知
```typescript
interface SMSNotifier {
  send(to: string[], message: string): Promise<void>;
}
```

#### Webhook 通知
```typescript
interface WebhookNotifier {
  send(url: string, payload: any): Promise<void>;
}
```

#### 企业微信/钉钉
```typescript
interface EnterpriseNotifier {
  send(message: string): Promise<void>;
}
```

---

## 依赖关系

```
系统监控
    ↓
    ├──→ 日志服务（日志收集）
    └──→ 告警系统（告警触发）

业务监控
    ↓
    ├──→ 用户分析（行为分析）
    ├──→ 数据质量（质量检查）
    └──→ 告警系统（告警触发）

告警系统
    ↓
    ├──→ 系统监控（监听指标）
    ├──→ 业务监控（监听指标）
    └──→ 通知服务（发送通知）
```

## 核心服务实现

### 指标收集服务
```typescript
// lib/monitoring/metrics-collector.ts
export class MetricsCollector {
  async collect(): Promise<SystemMetrics> {
    // 1. 收集系统指标
    const cpu = await this.collectCPU();
    const memory = await this.collectMemory();
    const disk = await this.collectDisk();
    const network = await this.collectNetwork();
    const uptime = await this.getUptime();

    return {
      cpu,
      memory,
      disk,
      network,
      uptime,
      timestamp: Date.now(),
    };
  }

  async getMetricsHistory(duration: Duration): Promise<MetricsHistory[]> {
    // 1. 查询历史数据
    // 2. 返回历史数据
  }
}
```

### 健康检查服务
```typescript
// lib/monitoring/health-checker.ts
export class HealthChecker {
  async check(): Promise<HealthStatus> {
    // 1. 检查数据库
    const dbHealth = await this.checkDatabase();
    // 2. 检查缓存
    const cacheHealth = await this.checkCache();
    // 3. 检查存储
    const storageHealth = await this.checkStorage();
    // 4. 检查外部服务
    const externalHealth = await this.checkExternalServices();

    return {
      overall: this.calculateOverallHealth([dbHealth, cacheHealth, storageHealth, externalHealth]),
      services: {
        database: dbHealth,
        cache: cacheHealth,
        storage: storageHealth,
        external: externalHealth,
      },
      timestamp: Date.now(),
    };
  }
}
```

### 告警管理服务
```typescript
// lib/monitoring/alert/alert-manager.ts
export class AlertManager {
  async checkRules(): Promise<Alert[]> {
    const alerts: Alert[] = [];
    const metrics = await this.metricsCollector.collect();

    // 1. 检查系统规则
    const systemAlerts = await this.checkSystemRules(metrics);
    alerts.push(...systemAlerts);

    // 2. 检查业务规则
    const businessAlerts = await this.checkBusinessRules();
    alerts.push(...businessAlerts);

    // 3. 发送告警
    for (const alert of alerts) {
      await this.sendAlert(alert);
    }

    return alerts;
  }

  private async sendAlert(alert: Alert): Promise<void> {
    // 1. 保存告警历史
    await this.saveAlertHistory(alert);
    // 2. 发送通知
    await this.notifier.send(alert, alert.channel);
  }
}
```

## 事件流

### 告警触发事件
```
指标收集
    ↓
检查告警规则
    ↓
触发告警
    ↓
发送通知
    ↓
触发事件: alert.triggered
    ↓
通知系统监听 → 发送通知
监控系统监听 → 记录历史
```

## 数据流

### 监控数据流
```
系统运行
    ↓
收集指标
    ↓
存储指标
    ↓
检查规则
    ↓
触发告警（如有）
    ↓
发送通知
```

### 告警通知流
```
告警触发
    ↓
确定通知渠道
    ↓
构建通知内容
    ↓
发送通知
    ↓
记录发送结果
```

## 监控仪表盘

### 系统监控仪表盘
```
┌─────────────────────────────────────────────┐
│  系统监控                                  │
├─────────────────────────────────────────────┤
│  CPU 使用率    ████████░░ 80%               │
│  内存使用率    ██████████ 100% ⚠️           │
│  磁盘使用率    ████░░░░░░░ 40%               │
│  网络入站      1.2 GB/s                      │
│  网络出站      0.8 GB/s                      │
├─────────────────────────────────────────────┤
│  请求总数     100,000                        │
│  成功请求     99,800                         │
│  失败请求     200                            │
│  平均响应时间  200ms                          │
└─────────────────────────────────────────────┘
```

### 业务监控仪表盘
```
┌─────────────────────────────────────────────┐
│  业务监控                                  │
├─────────────────────────────────────────────┤
│  总用户数     50,000                         │
│  活跃用户     45,000                         │
│  新增用户     500                            │
│  流失率       2%                             │
├─────────────────────────────────────────────┤
│  总教材数     5,000                          │
│  已发布       4,500                          │
│  进行中       500                            │
├─────────────────────────────────────────────┤
│  总作业数     20,000                         │
│  已提交       18,000                         │
│  平均分       85                             │
└─────────────────────────────────────────────┘
```

## 扩展点

### 1. 自定义指标收集器
```typescript
interface MetricsCollector {
  name: string;
  collect(): Promise<any>;
}

// 注册自定义收集器
metricsCollectors.register(new CustomMetricsCollector());
```

### 2. 自定义告警规则
```typescript
interface AlertRule {
  id: string;
  name: string;
  condition: (metrics: any) => boolean;
  severity: 'warning' | 'critical';
  message: string;
}

// 注册自定义规则
alertRules.register(new CustomAlertRule());
```

### 3. 自定义通知渠道
```typescript
interface NotificationChannel {
  name: string;
  send(alert: Alert): Promise<void>;
}

// 注册自定义渠道
notificationChannels.register(new SlackNotifier());
notificationChannels.register(new DiscordNotifier());
```

## 最佳实践

### 1. 告警阈值设置
```typescript
// 渐进式告警
const thresholds = {
  cpu: {
    warning: 70,    // 70% 警告
    critical: 90,   // 90% 严重
  },
  memory: {
    warning: 80,    // 80% 警告
    critical: 95,   // 95% 严重
  },
};
```

### 2. 告警聚合
```typescript
// 避免告警风暴
const alertAggregation = {
  window: 300,      // 5 分钟窗口
  maxAlerts: 10,    // 最多 10 条告警
  cooldown: 600,    // 10 分钟冷却
};
```

### 3. 告警分级
```typescript
// 不同级别不同处理
const alertLevels = {
  info: {
    notify: false,  // 仅记录
  },
  warning: {
    notify: true,   // 发送通知
    channels: ['email'],
  },
  critical: {
    notify: true,   // 发送通知
    channels: ['email', 'sms', 'webhook'],
  },
};
```

## 总结

监控告警系统（系统监控、业务监控、告警系统）为整个平台提供了全面的监控和告警能力。通过实时收集系统指标和业务指标，及时发现和预警问题，保障了系统的稳定运行。
