-- ============================================================
-- 迁移脚本: 添加课程关联字段到 textbooks 表
-- 日期: 2025-04-07
-- 说明: 支持 OBE 工程认证系统中的课程关联功能
-- ============================================================

-- 添加 course_id 字段
ALTER TABLE textbooks ADD COLUMN IF NOT EXISTS course_id VARCHAR(50);

-- 添加外键约束 (如果 organizations 表存在)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'organizations') THEN
    ALTER TABLE textbooks
    ADD CONSTRAINT textbooks_course_id_fkey
    FOREIGN KEY (course_id) REFERENCES organizations(id)
    ON DELETE SET NULL
    ON UPDATE CASCADE;
  END IF;
END $$;

-- 创建索引
CREATE INDEX IF NOT EXISTS textbooks_course_id_idx ON textbooks(course_id);

-- 添加注释
COMMENT ON COLUMN textbooks.course_id IS '关联的课程 ID (organizations 表)';
