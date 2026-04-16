-- ============================================================
-- 实训专业标签系统
-- 支持全口径的专业标签，包括学科门类、专业类、具体专业、行业标签等
-- ============================================================

-- 1. 专业标签表（标准学科专业目录）
CREATE TABLE IF NOT EXISTS major_tags (
  id VARCHAR(50) PRIMARY KEY,
  code VARCHAR(50) NOT NULL,           -- 专业代码（如：0809）
  name VARCHAR(200) NOT NULL,          -- 专业名称（如：计算机类）
  level INTEGER NOT NULL,              -- 层级：1=学科门类，2=专业类，3=具体专业
  parent_id VARCHAR(50) REFERENCES major_tags(id),  -- 父级标签
  category VARCHAR(50) DEFAULT 'academic', -- 类别：academic=学术专业，industry=行业，skill=技能
  description TEXT,
  keywords TEXT[],                     -- 关键词数组，用于智能匹配
  is_active BOOLEAN DEFAULT true,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS major_tags_code_idx ON major_tags(code);
CREATE INDEX IF NOT EXISTS major_tags_level_idx ON major_tags(level);
CREATE INDEX IF NOT EXISTS major_tags_parent_id_idx ON major_tags(parent_id);
CREATE INDEX IF NOT EXISTS major_tags_category_idx ON major_tags(category);

-- 2. 为实训场景表添加专业标签字段
ALTER TABLE training_scenarios 
ADD COLUMN IF NOT EXISTS major_tag_id VARCHAR(50) REFERENCES major_tags(id),
ADD COLUMN IF NOT EXISTS major_tag_name VARCHAR(200),  -- 冗余存储，方便查询
ADD COLUMN IF NOT EXISTS major_tag_path TEXT;          -- 标签路径，如：工学/计算机类/软件工程

CREATE INDEX IF NOT EXISTS training_scenarios_major_tag_id_idx ON training_scenarios(major_tag_id);

-- 3. 添加注释
COMMENT ON TABLE major_tags IS '专业标签表，基于教育部学科专业目录';
COMMENT ON COLUMN major_tags.level IS '层级：1=学科门类（如工学），2=专业类（如计算机类），3=具体专业（如软件工程）';
COMMENT ON COLUMN major_tags.category IS '类别：academic=学术专业，industry=行业标签，skill=技能标签';
COMMENT ON COLUMN training_scenarios.major_tag_id IS '关联的专业标签ID';
COMMENT ON COLUMN training_scenarios.major_tag_name IS '专业标签名称（冗余存储）';
COMMENT ON COLUMN training_scenarios.major_tag_path IS '标签完整路径，如：工学/计算机类/软件工程';

-- 4. 插入标准学科门类（Level 1）
INSERT INTO major_tags (id, code, name, level, category, sort_order) VALUES
('mt_01', '01', '哲学', 1, 'academic', 1),
('mt_02', '02', '经济学', 1, 'academic', 2),
('mt_03', '03', '法学', 1, 'academic', 3),
('mt_04', '04', '教育学', 1, 'academic', 4),
('mt_05', '05', '文学', 1, 'academic', 5),
('mt_06', '06', '历史学', 1, 'academic', 6),
('mt_07', '07', '理学', 1, 'academic', 7),
('mt_08', '08', '工学', 1, 'academic', 8),
('mt_09', '09', '农学', 1, 'academic', 9),
('mt_10', '10', '医学', 1, 'academic', 10),
('mt_11', '11', '管理学', 1, 'academic', 11),
('mt_12', '12', '艺术学', 1, 'academic', 12)
ON CONFLICT (id) DO NOTHING;

-- 5. 插入热门专业类（Level 2）- 计算机类
INSERT INTO major_tags (id, code, name, level, parent_id, category, sort_order, keywords) VALUES
('mt_0809', '0809', '计算机类', 2, 'mt_08', 'academic', 1, ARRAY['计算机', '软件', '网络', '信息安全', '数据科学']),
('mt_0807', '0807', '电子信息类', 2, 'mt_08', 'academic', 2, ARRAY['电子', '通信', '微电子', '光电']),
('mt_0802', '0802', '机械类', 2, 'mt_08', 'academic', 3, ARRAY['机械', '自动化', '机器人']),
('mt_0810', '0810', '土木类', 2, 'mt_08', 'academic', 4, ARRAY['土木', '建筑', '工程']),
('mt_1202', '1202', '工商管理类', 2, 'mt_11', 'academic', 5, ARRAY['管理', '营销', '会计', '人力资源']),
('mt_1201', '1201', '管理科学与工程类', 2, 'mt_11', 'academic', 6, ARRAY['管理科学', '工程管理', '信息管理']),
('mt_0301', '0301', '法学类', 2, 'mt_03', 'academic', 7, ARRAY['法律', '法学']),
('mt_0401', '0401', '教育学类', 2, 'mt_04', 'academic', 8, ARRAY['教育', '教师', '师范']),
('mt_0502', '0502', '外国语言文学类', 2, 'mt_05', 'academic', 9, ARRAY['英语', '日语', '翻译', '语言']),
('mt_0701', '0701', '数学类', 2, 'mt_07', 'academic', 10, ARRAY['数学', '统计', '数据'])
ON CONFLICT (id) DO NOTHING;

-- 6. 插入热门具体专业（Level 3）- 计算机类下
INSERT INTO major_tags (id, code, name, level, parent_id, category, sort_order, keywords) VALUES
('mt_080901', '080901', '计算机科学与技术', 3, 'mt_0809', 'academic', 1, ARRAY['计算机', '编程', '算法', '系统架构']),
('mt_080902', '080902', '软件工程', 3, 'mt_0809', 'academic', 2, ARRAY['软件', '开发', '工程', '项目管理']),
('mt_080903', '080903', '网络工程', 3, 'mt_0809', 'academic', 3, ARRAY['网络', '服务器', '网络安全']),
('mt_080904', '080904K', '信息安全', 3, 'mt_0809', 'academic', 4, ARRAY['安全', '密码', '渗透测试']),
('mt_080905', '080905', '物联网工程', 3, 'mt_0809', 'academic', 5, ARRAY['物联网', '嵌入式', '智能硬件']),
('mt_080906', '080906', '数字媒体技术', 3, 'mt_0809', 'academic', 6, ARRAY['数字媒体', '游戏', '多媒体']),
('mt_080910', '080910', '数据科学与大数据技术', 3, 'mt_0809', 'academic', 7, ARRAY['大数据', '数据分析', '机器学习']),
('mt_080911', '080911', '网络空间安全', 3, 'mt_0809', 'academic', 8, ARRAY['网络安全', '信息对抗'])
ON CONFLICT (id) DO NOTHING;

-- 7. 插入行业标签（用于跨专业实训）
INSERT INTO major_tags (id, code, name, level, category, sort_order, keywords) VALUES
('mt_ind_001', 'IND001', '互联网/IT', 1, 'industry', 1, ARRAY['互联网', 'IT', '科技', '软件开发']),
('mt_ind_002', 'IND002', '金融/银行', 1, 'industry', 2, ARRAY['金融', '银行', '投资', '证券']),
('mt_ind_003', 'IND003', '医疗/健康', 1, 'industry', 3, ARRAY['医疗', '医院', '医药', '健康']),
('mt_ind_004', 'IND004', '教育/培训', 1, 'industry', 4, ARRAY['教育', '培训', '学校', '在线教育']),
('mt_ind_005', 'IND005', '制造业', 1, 'industry', 5, ARRAY['制造', '工厂', '生产', '工业']),
('mt_ind_006', 'IND006', '零售/电商', 1, 'industry', 6, ARRAY['零售', '电商', '购物', '消费']),
('mt_ind_007', 'IND007', '房地产/建筑', 1, 'industry', 7, ARRAY['房地产', '建筑', '工程']),
('mt_ind_008', 'IND008', '法律/司法', 1, 'industry', 8, ARRAY['法律', '律师', '法院', '司法']),
('mt_ind_009', 'IND009', '媒体/娱乐', 1, 'industry', 9, ARRAY['媒体', '娱乐', '新闻', '影视']),
('mt_ind_010', 'IND010', '公共服务', 1, 'industry', 10, ARRAY['政府', '公共服务', '社区', '公益'])
ON CONFLICT (id) DO NOTHING;

-- 8. 启用 RLS 并添加公开读取策略
ALTER TABLE major_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access on major_tags" 
ON major_tags 
FOR SELECT 
TO public 
USING (true);
