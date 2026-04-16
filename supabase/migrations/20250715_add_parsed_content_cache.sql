-- 为书架表添加解析内容缓存字段
-- 用于存储 Word/PDF 等文档解析后的 HTML 内容

ALTER TABLE user_bookshelf 
ADD COLUMN IF NOT EXISTS parsed_content TEXT,
ADD COLUMN IF NOT EXISTS parsed_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS parsed_pages INTEGER;

-- 添加注释
COMMENT ON COLUMN user_bookshelf.parsed_content IS '解析后的HTML内容（Word等文档）';
COMMENT ON COLUMN user_bookshelf.parsed_at IS '最后解析时间';
COMMENT ON COLUMN user_bookshelf.parsed_pages IS '估算页数';
