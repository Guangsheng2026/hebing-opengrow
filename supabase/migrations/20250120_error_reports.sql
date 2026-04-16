-- 错误上报系统表
-- 用于存储前端和后端错误报告

-- 创建错误报告表
CREATE TABLE IF NOT EXISTS error_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- 错误基本信息
  message TEXT NOT NULL,                    -- 错误消息
  name VARCHAR(255),                          -- 错误名称
  stack TEXT,                                -- 堆栈信息
  category VARCHAR(50) NOT NULL,             -- 错误类型: frontend, backend, network, auth, data, ui, unknown
  severity VARCHAR(20) NOT NULL,             -- 严重程度: low, medium, high, critical
  
  -- 用户上下文
  user_id UUID,                              -- 发生错误的用户 ID
  user_role VARCHAR(50),                      -- 用户角色
  tenant_id UUID,                            -- 租户 ID
  
  -- 环境信息
  page_url TEXT,                             -- 发生错误的页面 URL
  user_agent TEXT,                           -- 用户代理
  metadata JSONB,                            -- 额外元数据
  
  -- AI 分析结果
  ai_analysis JSONB,                        -- AI 分析结果 { category, rootCause, suggestion, confidence }
  
  -- 状态管理
  status VARCHAR(20) DEFAULT 'new',           -- 状态: new, analyzing, resolved, ignored
  
  -- 时间戳
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_error_reports_tenant ON error_reports(tenant_id);
CREATE INDEX IF NOT EXISTS idx_error_reports_category ON error_reports(category);
CREATE INDEX IF NOT EXISTS idx_error_reports_severity ON error_reports(severity);
CREATE INDEX IF NOT EXISTS idx_error_reports_status ON error_reports(status);
CREATE INDEX IF NOT EXISTS idx_error_reports_created ON error_reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_error_reports_user ON error_reports(user_id);

-- 创建更新时间戳的触发器函数
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 创建触发器
DROP TRIGGER IF EXISTS update_error_reports_updated ON error_reports;
CREATE TRIGGER update_error_reports_updated
  BEFORE UPDATE ON error_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- 添加 RLS 策略
ALTER TABLE error_reports ENABLE ROW LEVEL SECURITY;

-- 平台管理员可以查看所有错误
CREATE POLICY "Platform admins can view all errors"
  ON error_reports FOR SELECT
  USING (true);

-- 租户管理员只能查看本租户的错误
CREATE POLICY "Tenant admins can view tenant errors"
  ON error_reports FOR SELECT
  USING (
    auth.jwt() ->> 'user_type' = 'platform_admin'
    OR tenant_id::text = auth.jwt() ->> 'tenant_id'
  );

-- 所有人可以插入错误报告
CREATE POLICY "Anyone can insert error reports"
  ON error_reports FOR INSERT
  WITH CHECK (true);

-- 管理员可以更新错误状态
CREATE POLICY "Admins can update error reports"
  ON error_reports FOR UPDATE
  USING (
    auth.jwt() ->> 'user_type' = 'platform_admin'
    OR auth.jwt() ->> 'user_type' = 'tenant_admin'
  );

-- 管理员可以删除错误报告
CREATE POLICY "Admins can delete error reports"
  ON error_reports FOR DELETE
  USING (
    auth.jwt() ->> 'user_type' = 'platform_admin'
  );

-- 插入测试数据（可选，用于验证表结构）
-- INSERT INTO error_reports (message, name, category, severity, page_url, status)
-- VALUES 
--   ('Failed to fetch user data', 'FetchError', 'network', 'high', '/api/users', 'new'),
--   ('Authentication required', 'AuthError', 'auth', 'critical', '/student', 'new'),
--   ('Cannot read property id of undefined', 'TypeError', 'frontend', 'medium', '/teacher', 'resolved');
