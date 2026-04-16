-- ============================================================
-- 沉浸式实训系统数据库迁移
-- 为沉浸式实训功能创建独立的表结构
-- 使用方法: psql -h localhost -U postgres -d ai_teaching -f 20250710_immersive_training.sql
-- ============================================================

-- 启用必要的扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 沉浸式场景表
-- ============================================================

CREATE TABLE IF NOT EXISTS immersive_scenes (
  id VARCHAR(100) PRIMARY KEY,
  tenant_id VARCHAR(50),
  title VARCHAR(200) NOT NULL,
  description TEXT,
  
  -- 场景设置 (JSONB)
  setting JSONB NOT NULL DEFAULT '{}',
  
  -- 场景角色 (JSONB)
  characters JSONB NOT NULL DEFAULT '[]',
  
  -- 场景挑战 (JSONB)
  challenges JSONB NOT NULL DEFAULT '[]',
  
  -- 道具 (JSONB)
  props JSONB NOT NULL DEFAULT '[]',
  
  -- 元数据 (JSONB)
  meta JSONB NOT NULL DEFAULT '{}',
  
  -- 状态
  status VARCHAR(20) DEFAULT 'draft',  -- draft, published, archived
  
  -- 访问码
  access_code VARCHAR(10) UNIQUE,
  
  -- 创建者
  created_by VARCHAR(36) REFERENCES users(id),
  
  -- 关联
  textbook_id VARCHAR(100),
  class_id VARCHAR(100),
  
  -- 时间戳
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  published_at TIMESTAMPTZ
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_immersive_scenes_tenant ON immersive_scenes(tenant_id);
CREATE INDEX IF NOT EXISTS idx_immersive_scenes_status ON immersive_scenes(status);
CREATE INDEX IF NOT EXISTS idx_immersive_scenes_created_by ON immersive_scenes(created_by);
CREATE INDEX IF NOT EXISTS idx_immersive_scenes_access_code ON immersive_scenes(access_code);
CREATE INDEX IF NOT EXISTS idx_immersive_scenes_class ON immersive_scenes(class_id);

-- ============================================================
-- 沉浸式实训会话表
-- ============================================================

CREATE TABLE IF NOT EXISTS immersive_sessions (
  id VARCHAR(100) PRIMARY KEY,
  
  -- 关联场景
  scene_id VARCHAR(100) NOT NULL REFERENCES immersive_scenes(id) ON DELETE CASCADE,
  
  -- 场景快照 (完整场景数据)
  scene_snapshot JSONB NOT NULL,
  
  -- 学生信息
  student_id VARCHAR(36) NOT NULL REFERENCES users(id),
  student_name VARCHAR(100) NOT NULL,
  
  -- 租户
  tenant_id VARCHAR(50),
  
  -- 会话状态
  status VARCHAR(20) DEFAULT 'not_started',  -- not_started, in_progress, paused, completed, abandoned
  
  -- 当前挑战
  current_challenge_id VARCHAR(100),
  completed_challenge_ids TEXT[] DEFAULT '{}',
  
  -- 对话历史
  dialogues JSONB DEFAULT '[]',
  
  -- 角色状态快照
  character_states JSONB DEFAULT '[]',
  
  -- 道具使用记录
  prop_usage JSONB DEFAULT '[]',
  
  -- 评估报告
  evaluation_report JSONB,
  
  -- 时间记录
  started_at TIMESTAMPTZ,
  paused_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  total_duration INTEGER,  -- 分钟
  
  -- 班级关联
  class_id VARCHAR(100),
  learning_record_id VARCHAR(100),
  
  -- 时间戳
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_immersive_sessions_scene ON immersive_sessions(scene_id);
CREATE INDEX IF NOT EXISTS idx_immersive_sessions_student ON immersive_sessions(student_id);
CREATE INDEX IF NOT EXISTS idx_immersive_sessions_tenant ON immersive_sessions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_immersive_sessions_status ON immersive_sessions(status);
CREATE INDEX IF NOT EXISTS idx_immersive_sessions_class ON immersive_sessions(class_id);

-- ============================================================
-- 沉浸式实训访问码表
-- ============================================================

CREATE TABLE IF NOT EXISTS immersive_access_codes (
  id VARCHAR(100) PRIMARY KEY DEFAULT gen_random_uuid()::VARCHAR,
  scene_id VARCHAR(100) NOT NULL REFERENCES immersive_scenes(id) ON DELETE CASCADE,
  access_code VARCHAR(20) NOT NULL UNIQUE,
  created_by VARCHAR(36) NOT NULL REFERENCES users(id),
  
  -- 限制
  expires_at TIMESTAMPTZ,
  max_uses INTEGER,
  used_count INTEGER DEFAULT 0,
  
  -- 状态
  is_active BOOLEAN DEFAULT TRUE,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_immersive_access_codes_scene ON immersive_access_codes(scene_id);
CREATE INDEX IF NOT EXISTS idx_immersive_access_codes_code ON immersive_access_codes(access_code);
CREATE INDEX IF NOT EXISTS idx_immersive_access_codes_active ON immersive_access_codes(is_active);

-- ============================================================
-- 沉浸式班级关联表
-- ============================================================

CREATE TABLE IF NOT EXISTS immersive_class_relations (
  id VARCHAR(100) PRIMARY KEY DEFAULT gen_random_uuid()::VARCHAR,
  scene_id VARCHAR(100) NOT NULL REFERENCES immersive_scenes(id) ON DELETE CASCADE,
  class_id VARCHAR(100) NOT NULL REFERENCES teaching_classes(id) ON DELETE CASCADE,
  assigned_by VARCHAR(36) NOT NULL REFERENCES users(id),
  
  -- 设置
  deadline TIMESTAMPTZ,
  allow_retake BOOLEAN DEFAULT TRUE,
  visible_to_students BOOLEAN DEFAULT TRUE,
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- 唯一约束：同一个班级不能重复关联同一个场景
  UNIQUE(scene_id, class_id)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_immersive_class_relations_scene ON immersive_class_relations(scene_id);
CREATE INDEX IF NOT EXISTS idx_immersive_class_relations_class ON immersive_class_relations(class_id);

-- ============================================================
-- 触发器：自动更新 updated_at
-- ============================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- 为表添加触发器
DROP TRIGGER IF EXISTS update_immersive_scenes_updated_at ON immersive_scenes;
CREATE TRIGGER update_immersive_scenes_updated_at
  BEFORE UPDATE ON immersive_scenes
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_immersive_sessions_updated_at ON immersive_sessions;
CREATE TRIGGER update_immersive_sessions_updated_at
  BEFORE UPDATE ON immersive_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- 注释
-- ============================================================

COMMENT ON TABLE immersive_scenes IS '沉浸式实训场景表';
COMMENT ON TABLE immersive_sessions IS '沉浸式实训会话表';
COMMENT ON TABLE immersive_access_codes IS '沉浸式实训访问码表';
COMMENT ON TABLE immersive_class_relations IS '沉浸式班级关联表';

COMMENT ON COLUMN immersive_scenes.setting IS '场景设置，包含背景、时间、地点、氛围等';
COMMENT ON COLUMN immersive_scenes.characters IS '场景角色列表，包含角色详细信息和满意度追踪';
COMMENT ON COLUMN immersive_scenes.challenges IS '场景挑战列表，包含目标、约束、成功条件等';
COMMENT ON COLUMN immersive_scenes.props IS '场景道具列表';
COMMENT ON COLUMN immersive_sessions.scene_snapshot IS '场景数据快照，保存会话创建时的完整场景数据';
COMMENT ON COLUMN immersive_sessions.character_states IS '角色状态快照列表';
COMMENT ON COLUMN immersive_sessions.evaluation_report IS '评估报告JSON';
