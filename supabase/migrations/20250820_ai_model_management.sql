-- ============================================================
-- AI 模型配置与 Token 管理系统
-- ============================================================

-- 1. AI 模型配置表
CREATE TABLE IF NOT EXISTS ai_model_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- 模型标识
  model_id VARCHAR(100) NOT NULL,           -- 模型 ID（如 doubao-seed-1-8-251228）
  model_name VARCHAR(200) NOT NULL,         -- 显示名称
  provider VARCHAR(50) NOT NULL,            -- 提供商（coze, openai, deepseek 等）
  model_type VARCHAR(50) NOT NULL,          -- 模型类型（llm, image, tts, embedding）
  
  -- 配置
  api_endpoint VARCHAR(500),                -- API 端点（可选，默认使用内置）
  api_key_ref VARCHAR(200),                 -- API Key 引用名（不存储实际 Key）
  default_params JSONB DEFAULT '{}',        -- 默认参数（temperature, max_tokens 等）
  
  -- 能力标签
  capabilities JSONB DEFAULT '[]',          -- 能力列表（如 ["chat", "stream", "vision"]）
  
  -- 状态
  is_enabled BOOLEAN DEFAULT true,          -- 是否启用
  is_default BOOLEAN DEFAULT false,         -- 是否默认模型
  priority INTEGER DEFAULT 0,               -- 优先级（用于排序）
  
  -- 成本信息
  input_price_per_1k DECIMAL(10, 6),        -- 输入 token 价格（每 1k token）
  output_price_per_1k DECIMAL(10, 6),       -- 输出 token 价格（每 1k token）
  
  -- 元数据
  description TEXT,                         -- 描述
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  created_by UUID REFERENCES users(id),
  
  UNIQUE(model_id, provider)
);

CREATE INDEX IF NOT EXISTS ai_model_configs_provider_idx ON ai_model_configs(provider);
CREATE INDEX IF NOT EXISTS ai_model_configs_type_idx ON ai_model_configs(model_type);
CREATE INDEX IF NOT EXISTS ai_model_configs_enabled_idx ON ai_model_configs(is_enabled);

COMMENT ON TABLE ai_model_configs IS 'AI 模型配置表';

-- 2. 租户 Token 配额表
CREATE TABLE IF NOT EXISTS tenant_token_quotas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(50) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  
  -- 年度配额
  year INTEGER NOT NULL,                    -- 年份
  total_quota BIGINT NOT NULL DEFAULT 0,    -- 年度总配额（token 数）
  used_quota BIGINT NOT NULL DEFAULT 0,     -- 已使用配额
  
  -- 月度配额（可选限制）
  monthly_quota BIGINT,                     -- 月度配额上限（NULL 表示不限制）
  
  -- 预警设置
  alert_threshold INTEGER DEFAULT 80,       -- 预警阈值（百分比）
  alert_emails TEXT[],                      -- 预警邮箱列表
  
  -- 状态
  is_enabled BOOLEAN DEFAULT true,          -- 是否启用 AI 能力
  overage_allowed BOOLEAN DEFAULT false,    -- 是否允许超额
  
  -- 元数据
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  
  UNIQUE(tenant_id, year)
);

CREATE INDEX IF NOT EXISTS tenant_token_quotas_tenant_idx ON tenant_token_quotas(tenant_id);
CREATE INDEX IF NOT EXISTS tenant_token_quotas_year_idx ON tenant_token_quotas(year);

COMMENT ON TABLE tenant_token_quotas IS '租户 Token 配额表';

-- 3. Token 使用日志表
CREATE TABLE IF NOT EXISTS token_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- 关联
  tenant_id VARCHAR(50) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  
  -- 模型信息
  model_id VARCHAR(100) NOT NULL,           -- 使用的模型 ID
  provider VARCHAR(50) NOT NULL,            -- 提供商
  model_type VARCHAR(50) NOT NULL,          -- 模型类型
  
  -- 使用量
  input_tokens INTEGER NOT NULL DEFAULT 0,  -- 输入 token 数
  output_tokens INTEGER NOT NULL DEFAULT 0, -- 输出 token 数
  total_tokens INTEGER NOT NULL DEFAULT 0,  -- 总 token 数
  
  -- 成本
  cost DECIMAL(10, 6) DEFAULT 0,            -- 成本（元）
  
  -- 调用上下文
  call_type VARCHAR(100),                   -- 调用类型（chat, generate, embed 等）
  call_source VARCHAR(200),                 -- 调用来源（教材生成、课堂对话等）
  request_id VARCHAR(100),                  -- 请求 ID
  
  -- 性能
  latency_ms INTEGER,                       -- 响应延迟（毫秒）
  
  -- 状态
  status VARCHAR(20) DEFAULT 'success',     -- 状态（success, failed, timeout）
  error_message TEXT,                       -- 错误信息
  
  -- 时间
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 分区索引（按月分区查询优化）
CREATE INDEX IF NOT EXISTS token_usage_logs_tenant_created_idx ON token_usage_logs(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS token_usage_logs_user_created_idx ON token_usage_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS token_usage_logs_model_idx ON token_usage_logs(model_id);
CREATE INDEX IF NOT EXISTS token_usage_logs_type_idx ON token_usage_logs(call_type);

COMMENT ON TABLE token_usage_logs IS 'Token 使用日志表';

-- 4. 全局模型配置（系统默认）
CREATE TABLE IF NOT EXISTS global_model_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- 默认模型配置
  default_llm_model VARCHAR(100),           -- 默认 LLM 模型
  default_image_model VARCHAR(100),         -- 默认图片生成模型
  default_tts_model VARCHAR(100),           -- 默认 TTS 模型
  default_embedding_model VARCHAR(100),     -- 默认 Embedding 模型
  
  -- 全局开关
  llm_enabled BOOLEAN DEFAULT true,         -- LLM 总开关
  image_enabled BOOLEAN DEFAULT true,       -- 图片生成总开关
  tts_enabled BOOLEAN DEFAULT true,         -- TTS 总开关
  
  -- 成本控制
  global_token_limit BIGINT,                -- 全局 token 上限
  per_request_token_limit INTEGER DEFAULT 100000, -- 单次请求 token 上限
  
  -- 元数据
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  updated_by UUID REFERENCES users(id)
);

COMMENT ON TABLE global_model_settings IS '全局模型设置表';

-- 5. 插入默认数据

-- 插入 Coze 内置模型配置
INSERT INTO ai_model_configs (model_id, model_name, provider, model_type, is_enabled, is_default, capabilities, description, input_price_per_1k, output_price_per_1k) VALUES
-- LLM 模型
('doubao-seed-2-0-pro-260215', 'Doubao Seed 2.0 Pro', 'coze', 'llm', true, false, '["chat", "stream", "vision", "thinking"]', '旗舰级全能通用模型，面向 Agent 时代的复杂推理与长链路任务执行场景', 0.004, 0.008),
('doubao-seed-2-0-lite-260215', 'Doubao Seed 2.0 Lite', 'coze', 'llm', true, false, '["chat", "stream", "vision"]', '均衡型模型，兼顾性能与成本', 0.002, 0.004),
('doubao-seed-1-8-251228', 'Doubao Seed 1.8', 'coze', 'llm', true, true, '["chat", "stream", "vision"]', '多模态 Agent 优化模型（默认）', 0.001, 0.002),
('doubao-seed-1-6-251015', 'Doubao Seed 1.6', 'coze', 'llm', true, false, '["chat", "stream"]', '能力多面手，应用场景丰富', 0.0008, 0.0016),
('doubao-seed-1-6-lite-251015', 'Doubao Seed 1.6 Lite', 'coze', 'llm', true, false, '["chat", "stream"]', '更高性价比，常见任务的最佳选择', 0.0004, 0.0008),
('deepseek-v3-2-251201', 'DeepSeek V3.2', 'coze', 'llm', true, false, '["chat", "stream"]', '平衡推理能力与输出长度', 0.001, 0.002),
('deepseek-r1-250528', 'DeepSeek R1', 'coze', 'llm', true, false, '["chat", "stream", "thinking"]', '671B 满血版 R1，深度推理', 0.002, 0.004),
('kimi-k2-5-260127', 'Kimi K2.5', 'coze', 'llm', true, false, '["chat", "stream", "vision", "code"]', 'Kimi 最智能模型，Agent、代码、视觉理解', 0.002, 0.004),
('glm-4-7-251222', 'GLM-4.7', 'coze', 'llm', true, false, '["chat", "stream", "code"]', '智谱最新旗舰模型，更强的编程能力', 0.001, 0.002),
('glm-5-0-260211', 'GLM-5', 'coze', 'llm', true, false, '["chat", "stream", "agent"]', '智谱新一代旗舰基座模型，面向 Agentic Engineering', 0.002, 0.004)
ON CONFLICT (model_id, provider) DO NOTHING;

-- 插入全局默认设置
INSERT INTO global_model_settings (default_llm_model, llm_enabled, image_enabled, tts_enabled, per_request_token_limit) 
VALUES ('doubao-seed-1-8-251228', true, true, true, 100000)
ON CONFLICT DO NOTHING;

-- 6. RLS 策略
ALTER TABLE ai_model_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_token_quotas ENABLE ROW LEVEL SECURITY;
ALTER TABLE token_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE global_model_settings ENABLE ROW LEVEL SECURITY;

-- 模型配置：平台管理员可管理，其他用户只读
CREATE POLICY "模型配置公开读" ON ai_model_configs
  FOR SELECT USING (true);

CREATE POLICY "平台管理员管理模型配置" ON ai_model_configs
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users WHERE id = auth.uid() 
      AND user_type = 'platform_admin'
    )
  );

-- 租户配额：平台管理员可管理，租户管理员可查看
CREATE POLICY "租户配额平台管理" ON tenant_token_quotas
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users WHERE id = auth.uid() 
      AND user_type = 'platform_admin'
    )
  );

CREATE POLICY "租户配额租户查看" ON tenant_token_quotas
  FOR SELECT USING (
    tenant_id IN (
      SELECT tenant_id FROM users WHERE id = auth.uid()
    )
  );

-- Token 日志：平台管理员全量查看，租户管理员查看本租户
CREATE POLICY "Token日志平台查看" ON token_usage_logs
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM users WHERE id = auth.uid() 
      AND user_type = 'platform_admin'
    )
  );

CREATE POLICY "Token日志租户查看" ON token_usage_logs
  FOR SELECT USING (
    tenant_id IN (
      SELECT tenant_id FROM users WHERE id = auth.uid()
    )
  );

-- 全局设置：平台管理员管理，其他用户只读
CREATE POLICY "全局设置公开读" ON global_model_settings
  FOR SELECT USING (true);

CREATE POLICY "平台管理员管理全局设置" ON global_model_settings
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users WHERE id = auth.uid() 
      AND user_type = 'platform_admin'
    )
  );

-- 7. 视图：租户 Token 使用统计
CREATE OR REPLACE VIEW tenant_token_stats AS
SELECT 
  t.id as tenant_id,
  t.name as tenant_name,
  COALESCE(q.year, EXTRACT(YEAR FROM NOW())::INTEGER) as year,
  COALESCE(q.total_quota, 0) as total_quota,
  COALESCE(q.used_quota, 0) as used_quota,
  COALESCE(q.total_quota, 0) - COALESCE(q.used_quota, 0) as remaining_quota,
  CASE 
    WHEN q.total_quota > 0 THEN ROUND((q.used_quota::DECIMAL / q.total_quota) * 100, 2)
    ELSE 0 
  END as usage_percentage,
  q.is_enabled,
  q.alert_threshold
FROM tenants t
LEFT JOIN tenant_token_quotas q ON t.id = q.tenant_id AND q.year = EXTRACT(YEAR FROM NOW())::INTEGER;

COMMENT ON VIEW tenant_token_stats IS '租户 Token 使用统计视图';
