-- 为 OBE 表添加多租户支持
-- 执行日期: 2025-04-07

-- 为 graduate_requirements 表添加 major_id 和 tenant_id 字段
ALTER TABLE graduate_requirements ADD COLUMN IF NOT EXISTS major_id BIGINT;
ALTER TABLE graduate_requirements ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50);

-- 添加索引
CREATE INDEX IF NOT EXISTS idx_graduate_requirements_major_id ON graduate_requirements(major_id);
CREATE INDEX IF NOT EXISTS idx_graduate_requirements_tenant_id ON graduate_requirements(tenant_id);

-- 为 indicators 表添加 tenant_id 字段
ALTER TABLE indicators ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50);

-- 添加索引
CREATE INDEX IF NOT EXISTS idx_indicators_tenant_id ON indicators(tenant_id);
