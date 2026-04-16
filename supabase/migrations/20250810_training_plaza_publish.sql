-- 实训广场发布功能迁移脚本
-- 添加实训发布范围字段和创建广场发布表

-- 1. 为 training_scenarios 表添加发布范围字段
ALTER TABLE training_scenarios 
ADD COLUMN IF NOT EXISTS plaza_type VARCHAR(20) DEFAULT 'personal',
ADD COLUMN IF NOT EXISTS publish_target_ids TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS is_public BOOLEAN DEFAULT FALSE;

COMMENT ON COLUMN training_scenarios.plaza_type IS '发布广场类型: platform(平台), campus(校园), college(学院), class(班级), personal(个人)';
COMMENT ON COLUMN training_scenarios.publish_target_ids IS '发布目标ID列表，班级广场时为班级ID';
COMMENT ON COLUMN training_scenarios.is_public IS '是否公开可见';

-- 2. 创建实训广场发布记录表
CREATE TABLE IF NOT EXISTS training_plaza_publish (
  id SERIAL PRIMARY KEY,
  training_id VARCHAR(100) NOT NULL REFERENCES training_scenarios(id) ON DELETE CASCADE,
  plaza_type VARCHAR(20) NOT NULL DEFAULT 'personal',
  target_ids TEXT[] DEFAULT '{}',
  publisher_id VARCHAR(36) NOT NULL,
  status VARCHAR(20) DEFAULT 'active',
  published_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  view_count INTEGER DEFAULT 0,
  join_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS training_plaza_publish_training_id_idx ON training_plaza_publish(training_id);
CREATE INDEX IF NOT EXISTS training_plaza_publish_plaza_type_idx ON training_plaza_publish(plaza_type);
CREATE INDEX IF NOT EXISTS training_plaza_publish_publisher_id_idx ON training_plaza_publish(publisher_id);
CREATE INDEX IF NOT EXISTS training_plaza_publish_status_idx ON training_plaza_publish(status);

COMMENT ON TABLE training_plaza_publish IS '实训广场发布记录表';

-- 3. 更新 class_contents 表支持 training 类型
-- 注意: content_type 是 VARCHAR 类型，无需修改表结构，只需更新应用层逻辑

-- 4. 授权
GRANT ALL ON training_plaza_publish TO anon, authenticated, service_role;
ALTER TABLE training_plaza_publish DISABLE ROW LEVEL SECURITY;

-- 5. 为 textbooks 表添加发布到班级的支持字段（如果不存在）
ALTER TABLE textbooks 
ADD COLUMN IF NOT EXISTS published_to_classes TEXT[] DEFAULT '{}';

COMMENT ON COLUMN textbooks.published_to_classes IS '已发布的班级ID列表';

-- 6. 创建教学资源发布记录表
CREATE TABLE IF NOT EXISTS textbook_class_publish (
  id SERIAL PRIMARY KEY,
  textbook_id VARCHAR(100) NOT NULL REFERENCES textbooks(id) ON DELETE CASCADE,
  class_id VARCHAR(100) NOT NULL,
  publisher_id VARCHAR(36) NOT NULL,
  published_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  deadline TIMESTAMP WITH TIME ZONE,
  is_required BOOLEAN DEFAULT FALSE,
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS textbook_class_publish_textbook_id_idx ON textbook_class_publish(textbook_id);
CREATE INDEX IF NOT EXISTS textbook_class_publish_class_id_idx ON textbook_class_publish(class_id);
CREATE INDEX IF NOT EXISTS textbook_class_publish_publisher_id_idx ON textbook_class_publish(publisher_id);

COMMENT ON TABLE textbook_class_publish IS '教学资源发布到班级记录表';

-- 7. 授权
GRANT ALL ON textbook_class_publish TO anon, authenticated, service_role;
ALTER TABLE textbook_class_publish DISABLE ROW LEVEL SECURITY;
