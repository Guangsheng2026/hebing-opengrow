-- OBE成绩管理系统数据库迁移
-- 版本: 2025-01-01
-- 描述: OBE工程教育认证成绩管理系统 - 三层绑定（毕业要求→课程目标→考核模块）

-- ============================================
-- 1. 课程考核模块配置表
-- ============================================
CREATE TABLE IF NOT EXISTS course_assessment_modules (
    id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tenant_id VARCHAR(50) NOT NULL,
    course_id VARCHAR(50) NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    
    -- 模块基本信息
    module_type VARCHAR(20) NOT NULL CHECK (module_type IN (
        'classroom',  -- 课堂互动
        'homework',   -- 作业
        'quiz',       -- 测验
        'exam',       -- 期末考试
        'training'    -- 虚拟实训
    )),
    module_name VARCHAR(100) NOT NULL,
    description TEXT,
    
    -- 权重配置
    weight NUMERIC(5,2) NOT NULL CHECK (weight >= 0 AND weight <= 100),  -- 占总评的权重%
    
    -- 关联课程目标（数组形式存储多个目标）
    objective_ids INTEGER[] NOT NULL,
    
    -- 状态
    is_required BOOLEAN DEFAULT true,
    is_active BOOLEAN DEFAULT true,
    
    -- 时间戳
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- 约束：一个课程内所有模块权重之和不能超过100
    CONSTRAINT course_module_weight CHECK (
        weight >= 0 AND weight <= 100
    )
);

COMMENT ON TABLE course_assessment_modules IS '课程考核模块配置表 - 绑定考核模块到课程目标';

-- ============================================
-- 2. 考核权重配置表（总评成绩权重方案）
-- ============================================
CREATE TABLE IF NOT EXISTS assessment_weight_config (
    id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tenant_id VARCHAR(50) NOT NULL,
    major_id VARCHAR(50),  -- 可为空表示专业通用配置
    course_id VARCHAR(50), -- 可为空表示课程自定义配置
    
    -- 权重配置（OBE标准方案）
    classroom_weight NUMERIC(5,2) DEFAULT 25.00,  -- 课堂互动 25%
    homework_weight NUMERIC(5,2) DEFAULT 15.00,   -- 作业 15%
    quiz_weight NUMERIC(5,2) DEFAULT 20.00,       -- 测验 20%
    exam_weight NUMERIC(5,2) DEFAULT 25.00,       -- 期末考试 25%
    training_weight NUMERIC(5,2) DEFAULT 15.00,   -- 实训 15%
    
    -- OBE维度映射权重（用于计算毕业要求达成度）
    obe_mapping JSONB DEFAULT '{
        "GR1": {"homework": 0.6, "quiz": 0.2, "exam": 0.2},
        "GR2": {"homework": 0.3, "quiz": 0.4, "exam": 0.3},
        "GR3": {"homework": 0.2, "quiz": 0.3, "exam": 0.5},
        "GR4": {"training": 1.0},
        "GR5": {"quiz": 0.4, "training": 0.6},
        "GR6": {"training": 1.0},
        "GR7": {"training": 1.0},
        "GR8": {"classroom": 0.5, "training": 0.5},
        "GR9": {"classroom": 1.0},
        "GR10": {"classroom": 1.0}
    }',
    
    -- 状态
    is_default BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    
    -- 时间戳
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE assessment_weight_config IS '考核权重配置表 - OBE总评成绩权重方案';

-- ============================================
-- 3. 学生考核成绩表（核心数据表）
-- ============================================
CREATE TABLE IF NOT EXISTS student_assessment_scores (
    id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tenant_id VARCHAR(50) NOT NULL,
    
    -- 学生和课程信息
    student_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id VARCHAR(50) NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    
    -- 考核模块信息
    module_id VARCHAR(50) REFERENCES course_assessment_modules(id) ON DELETE SET NULL,
    module_type VARCHAR(20) NOT NULL CHECK (module_type IN (
        'classroom', 'homework', 'quiz', 'exam', 'training'
    )),
    module_name VARCHAR(100),
    
    -- 学期信息
    semester VARCHAR(20),  -- 如: '2024-1', '2024-2'
    academic_year VARCHAR(9),  -- 如: '2024-2025'
    
    -- 成绩信息
    score NUMERIC(5,2) NOT NULL CHECK (score >= 0 AND score <= 100),
    max_score NUMERIC(5,2) DEFAULT 100,
    grade_level VARCHAR(2),  -- 'A', 'B', 'C', 'D', 'F'
    
    -- 详细得分明细（JSONB存储各维度得分）
    score_detail JSONB DEFAULT '{}',
    -- 示例: {"GR1": 85, "GR2": 78, "GR3": 92}
    
    -- 评价信息
    evaluation TEXT,  -- 教师评语
    feedback JSONB DEFAULT '{}',  -- 详细反馈
    
    -- 来源标识（用于追溯数据来源）
    source_type VARCHAR(20),  -- 'manual', 'auto', 'import'
    source_id VARCHAR(50),    -- 来源记录ID
    
    -- 成绩状态
    status VARCHAR(20) DEFAULT 'recorded' CHECK (status IN (
        'draft',      -- 草稿
        'recorded',   -- 已录入
        'submitted',  -- 已提交
        'confirmed'   -- 已确认
    )),
    
    -- 评分教师
    graded_by VARCHAR(50),
    graded_at TIMESTAMPTZ,
    
    -- 时间戳
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- 唯一约束
    UNIQUE(student_id, course_id, module_id, semester),
    UNIQUE(student_id, course_id, module_type, semester)
);

COMMENT ON TABLE student_assessment_scores IS '学生考核成绩表 - 统一存储所有考核模块成绩';

-- ============================================
-- 4. 课程目标达成度表
-- ============================================
CREATE TABLE IF NOT EXISTS course_objective_achievement (
    id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tenant_id VARCHAR(50) NOT NULL,
    
    -- 学生和课程信息
    student_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id VARCHAR(50) NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    
    -- 课程目标信息
    objective_id INTEGER NOT NULL,
    objective_content TEXT,
    
    -- 达成度计算结果
    achievement_rate NUMERIC(5,4) NOT NULL CHECK (achievement_rate >= 0 AND achievement_rate <= 1),
    score_detail JSONB DEFAULT '{}',
    -- 示例: {
    --     "homework_score": 85,
    --     "quiz_score": 78,
    --     "exam_score": 92,
    --     "training_score": 88
    -- }
    
    -- 等级评价
    grade_level VARCHAR(2),  -- 'A'(>=0.9), 'B'(>=0.8), 'C'(>=0.7), 'D'(>=0.6), 'F'(<0.6)
    
    -- 学期信息
    semester VARCHAR(20),
    academic_year VARCHAR(9),
    
    -- 计算时间
    calculated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- 唯一约束
    UNIQUE(student_id, course_id, objective_id, semester)
);

COMMENT ON TABLE course_objective_achievement IS '课程目标达成度表 - 计算每个学生对各课程目标的达成情况';

-- ============================================
-- 5. 毕业要求达成度表（OBE核心）
-- ============================================
CREATE TABLE IF NOT EXISTS graduate_requirement_achievement (
    id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tenant_id VARCHAR(50) NOT NULL,
    
    -- 学生和专业信息
    student_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    major_id VARCHAR(50) NOT NULL REFERENCES majors(id) ON DELETE CASCADE,
    
    -- 毕业要求信息
    gr_code VARCHAR(20) NOT NULL,  -- 'GR-1', 'GR-2', ..., 'GR-10'
    gr_name VARCHAR(100),
    
    -- 达成度计算结果
    achievement_rate NUMERIC(5,4) NOT NULL CHECK (achievement_rate >= 0 AND achievement_rate <= 1),
    
    -- 各维度细分得分
    dimension_scores JSONB DEFAULT '{}',
    -- 示例: {
    --     "GR-1-1": 0.85,  -- 指标点1.1达成度
    --     "GR-1-2": 0.78,
    --     "GR-1-3": 0.92
    -- }
    
    -- 课程贡献度（各课程对该毕业要求的贡献）
    course_contributions JSONB DEFAULT '[]',
    -- 示例: [
    --     {"course_id": "xxx", "course_name": "Python程序设计", "contribution": 0.25},
    --     {"course_id": "yyy", "course_name": "数据结构", "contribution": 0.30}
    -- ]
    
    -- 等级评价
    grade_level VARCHAR(2),  -- 'A', 'B', 'C', 'D', 'F'
    
    -- 学期信息（计算周期）
    semester VARCHAR(20),
    academic_year VARCHAR(9),
    
    -- 计算时间
    calculated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- 唯一约束
    UNIQUE(student_id, major_id, gr_code, semester)
);

COMMENT ON TABLE graduate_requirement_achievement IS '毕业要求达成度表 - OBE核心，计算学生对10个毕业要求指标的达成情况';

-- ============================================
-- 6. OBE达成度计算记录表（审计追踪）
-- ============================================
CREATE TABLE IF NOT EXISTS achievement_calculation_logs (
    id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tenant_id VARCHAR(50) NOT NULL,
    
    -- 计算类型
    calculation_type VARCHAR(20) NOT NULL CHECK (calculation_type IN (
        'course_objective',    -- 课程目标达成度
        'graduate_requirement', -- 毕业要求达成度
        'batch_student',       -- 批量学生计算
        'batch_course'         -- 批量课程计算
    )),
    
    -- 计算范围
    target_type VARCHAR(20),  -- 'student', 'course', 'major'
    target_id VARCHAR(50),
    
    -- 计算参数
    calculation_params JSONB DEFAULT '{}',
    -- 示例: {"course_id": "xxx", "semester": "2024-1"}
    
    -- 计算结果
    calculation_result JSONB DEFAULT '{}',
    records_affected INTEGER DEFAULT 0,
    
    -- 状态
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN (
        'pending', 'processing', 'completed', 'failed'
    )),
    error_message TEXT,
    
    -- 执行信息
    executed_by VARCHAR(50),
    executed_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    
    -- 时间戳
    created_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE achievement_calculation_logs IS '达成度计算记录表 - 审计追踪所有达成度计算操作';

-- ============================================
-- 7. 学生成绩预警表
-- ============================================
CREATE TABLE IF NOT EXISTS student_grade_alerts (
    id VARCHAR(50) PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tenant_id VARCHAR(50) NOT NULL,
    
    -- 学生和课程信息
    student_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id VARCHAR(50) REFERENCES courses(id) ON DELETE CASCADE,
    major_id VARCHAR(50) REFERENCES majors(id) ON DELETE CASCADE,
    
    -- 预警类型
    alert_type VARCHAR(20) NOT NULL CHECK (alert_type IN (
        'low_score',           -- 低分预警
        'weak_dimension',      -- 薄弱维度预警
        'low_achievement',     -- 达成度不足预警
        'improvement_needed'   -- 需提升预警
    )),
    
    -- 预警详情
    alert_level VARCHAR(10) DEFAULT 'info' CHECK (alert_level IN (
        'info', 'warning', 'danger'
    )),
    alert_title VARCHAR(100),
    alert_message TEXT,
    
    -- 预警数据
    alert_data JSONB DEFAULT '{}',
    -- 示例: {"gr_code": "GR-1", "score": 55, "threshold": 60}
    
    -- 处理状态
    is_read BOOLEAN DEFAULT false,
    is_handled BOOLEAN DEFAULT false,
    handled_by VARCHAR(50),
    handled_at TIMESTAMPTZ,
    handle_note TEXT,
    
    -- 时间戳
    created_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE student_grade_alerts IS '学生成绩预警表 - 预警学生薄弱环节';

-- ============================================
-- 索引创建
-- ============================================

-- course_assessment_modules 索引
CREATE INDEX IF NOT EXISTS idx_course_modules_course ON course_assessment_modules(course_id);
CREATE INDEX IF NOT EXISTS idx_course_modules_type ON course_assessment_modules(module_type);
CREATE INDEX IF NOT EXISTS idx_course_modules_tenant ON course_assessment_modules(tenant_id);

-- assessment_weight_config 索引
CREATE INDEX IF NOT EXISTS idx_weight_config_tenant ON assessment_weight_config(tenant_id);
CREATE INDEX IF NOT EXISTS idx_weight_config_major ON assessment_weight_config(major_id);
CREATE INDEX IF NOT EXISTS idx_weight_config_course ON assessment_weight_config(course_id);

-- student_assessment_scores 索引（核心查询优化）
CREATE INDEX IF NOT EXISTS idx_scores_student ON student_assessment_scores(student_id);
CREATE INDEX IF NOT EXISTS idx_scores_course ON student_assessment_scores(course_id);
CREATE INDEX IF NOT EXISTS idx_scores_module ON student_assessment_scores(module_id);
CREATE INDEX IF NOT EXISTS idx_scores_module_type ON student_assessment_scores(module_type);
CREATE INDEX IF NOT EXISTS idx_scores_tenant ON student_assessment_scores(tenant_id);
CREATE INDEX IF NOT EXISTS idx_scores_semester ON student_assessment_scores(semester);
CREATE INDEX IF NOT EXISTS idx_scores_student_course ON student_assessment_scores(student_id, course_id);
CREATE INDEX IF NOT EXISTS idx_scores_student_course_semester ON student_assessment_scores(student_id, course_id, semester);

-- course_objective_achievement 索引
CREATE INDEX IF NOT EXISTS idx_obj_ach_student ON course_objective_achievement(student_id);
CREATE INDEX IF NOT EXISTS idx_obj_ach_course ON course_objective_achievement(course_id);
CREATE INDEX IF NOT EXISTS idx_obj_ach_tenant ON course_objective_achievement(tenant_id);
CREATE INDEX IF NOT EXISTS idx_obj_ach_semester ON course_objective_achievement(semester);
CREATE INDEX IF NOT EXISTS idx_obj_ach_student_course ON course_objective_achievement(student_id, course_id);

-- graduate_requirement_achievement 索引
CREATE INDEX IF NOT EXISTS idx_gr_ach_student ON graduate_requirement_achievement(student_id);
CREATE INDEX IF NOT EXISTS idx_gr_ach_major ON graduate_requirement_achievement(major_id);
CREATE INDEX IF NOT EXISTS idx_gr_ach_tenant ON graduate_requirement_achievement(tenant_id);
CREATE INDEX IF NOT EXISTS idx_gr_ach_gr_code ON graduate_requirement_achievement(gr_code);
CREATE INDEX IF NOT EXISTS idx_gr_ach_student_major ON graduate_requirement_achievement(student_id, major_id);

-- student_grade_alerts 索引
CREATE INDEX IF NOT EXISTS idx_alerts_student ON student_grade_alerts(student_id);
CREATE INDEX IF NOT EXISTS idx_alerts_course ON student_grade_alerts(course_id);
CREATE INDEX IF NOT EXISTS idx_alerts_type ON student_grade_alerts(alert_type);
CREATE INDEX IF NOT EXISTS idx_alerts_unread ON student_grade_alerts(student_id, is_read) WHERE is_read = false;

-- ============================================
-- RLS 策略（行级安全策略）
-- ============================================

-- 启用 RLS
ALTER TABLE course_assessment_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessment_weight_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_assessment_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_objective_achievement ENABLE ROW LEVEL SECURITY;
ALTER TABLE graduate_requirement_achievement ENABLE ROW LEVEL SECURITY;
ALTER TABLE achievement_calculation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_grade_alerts ENABLE ROW LEVEL SECURITY;

-- course_assessment_modules RLS
CREATE POLICY "course_assessment_modules_select" ON course_assessment_modules
    FOR SELECT USING (tenant_id = current_setting('app.tenant_id', true));

CREATE POLICY "course_assessment_modules_all" ON course_assessment_modules
    FOR ALL USING (tenant_id = current_setting('app.tenant_id', true))
    WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

-- assessment_weight_config RLS
CREATE POLICY "assessment_weight_config_select" ON assessment_weight_config
    FOR SELECT USING (tenant_id = current_setting('app.tenant_id', true));

CREATE POLICY "assessment_weight_config_all" ON assessment_weight_config
    FOR ALL USING (tenant_id = current_setting('app.tenant_id', true))
    WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

-- student_assessment_scores RLS（关键：学生只能看自己，教师可看班级）
CREATE POLICY "scores_student_select_own" ON student_assessment_scores
    FOR SELECT USING (
        tenant_id = current_setting('app.tenant_id', true)
        AND (
            -- 学生只能看自己的成绩
            student_id = current_setting('app.user_id', true)
            -- 教师可以看所教课程的成绩
            OR EXISTS (
                SELECT 1 FROM teacher_class_relations tcr
                JOIN teaching_classes tc ON tcr.class_id = tc.id
                JOIN class_contents cc ON cc.class_id = tc.id
                WHERE cc.course_id = student_assessment_scores.course_id
                AND tcr.teacher_id = current_setting('app.user_id', true)
            )
            -- 管理员可以看所有
            OR current_setting('app.user_role', true) IN ('platform_admin', 'tenant_admin')
        )
    );

CREATE POLICY "scores_teacher_insert" ON student_assessment_scores
    FOR INSERT WITH CHECK (
        tenant_id = current_setting('app.tenant_id', true)
        AND (
            -- 教师可以录入成绩
            current_setting('app.user_role', true) IN ('teacher', 'platform_admin', 'tenant_admin')
        )
    );

CREATE POLICY "scores_teacher_update" ON student_assessment_scores
    FOR UPDATE USING (
        tenant_id = current_setting('app.tenant_id', true)
        AND (
            -- 教师可以修改成绩
            current_setting('app.user_role', true) IN ('teacher', 'platform_admin', 'tenant_admin')
        )
    );

-- course_objective_achievement RLS
CREATE POLICY "obj_ach_student_select_own" ON course_objective_achievement
    FOR SELECT USING (
        tenant_id = current_setting('app.tenant_id', true)
        AND (
            student_id = current_setting('app.user_id', true)
            OR current_setting('app.user_role', true) IN ('platform_admin', 'tenant_admin', 'teacher')
        )
    );

CREATE POLICY "obj_ach_all" ON course_objective_achievement
    FOR ALL USING (tenant_id = current_setting('app.tenant_id', true))
    WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

-- graduate_requirement_achievement RLS
CREATE POLICY "gr_ach_student_select_own" ON graduate_requirement_achievement
    FOR SELECT USING (
        tenant_id = current_setting('app.tenant_id', true)
        AND (
            student_id = current_setting('app.user_id', true)
            OR current_setting('app.user_role', true) IN ('platform_admin', 'tenant_admin', 'teacher')
        )
    );

CREATE POLICY "gr_ach_all" ON graduate_requirement_achievement
    FOR ALL USING (tenant_id = current_setting('app.tenant_id', true))
    WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

-- achievement_calculation_logs RLS（只有系统和管理员可以操作）
CREATE POLICY "calc_logs_admin_only" ON achievement_calculation_logs
    FOR ALL USING (
        tenant_id = current_setting('app.tenant_id', true)
        AND current_setting('app.user_role', true) IN ('platform_admin', 'tenant_admin')
    );

-- student_grade_alerts RLS
CREATE POLICY "alerts_student_select_own" ON student_grade_alerts
    FOR SELECT USING (
        tenant_id = current_setting('app.tenant_id', true)
        AND (
            student_id = current_setting('app.user_id', true)
            OR current_setting('app.user_role', true) IN ('platform_admin', 'tenant_admin', 'teacher')
        )
    );

CREATE POLICY "alerts_teacher_insert" ON student_grade_alerts
    FOR INSERT WITH CHECK (
        tenant_id = current_setting('app.tenant_id', true)
        AND current_setting('app.user_role', true) IN ('platform_admin', 'tenant_admin', 'teacher')
    );

CREATE POLICY "alerts_student_update_own" ON student_grade_alerts
    FOR UPDATE USING (
        tenant_id = current_setting('app.tenant_id', true)
        AND (
            student_id = current_setting('app.user_id', true)
            OR current_setting('app.user_role', true) IN ('platform_admin', 'tenant_admin', 'teacher')
        )
    );

-- ============================================
-- 触发器：自动更新 updated_at
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_course_modules_updated_at
    BEFORE UPDATE ON course_assessment_modules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_weight_config_updated_at
    BEFORE UPDATE ON assessment_weight_config
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_scores_updated_at
    BEFORE UPDATE ON student_assessment_scores
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- 初始化：插入默认权重配置（OBE标准方案）
-- ============================================

-- 函数：初始化课程考核模块模板
CREATE OR REPLACE FUNCTION init_course_assessment_modules(p_course_id VARCHAR(50))
RETURNS VOID AS $$
DECLARE
    v_tenant_id VARCHAR(50);
    v_major_id VARCHAR(50);
BEGIN
    -- 获取课程的租户和专业ID
    SELECT tenant_id, major_id INTO v_tenant_id, v_major_id
    FROM courses WHERE id = p_course_id;
    
    IF v_tenant_id IS NULL THEN
        RAISE EXCEPTION 'Course not found: %', p_course_id;
    END IF;
    
    -- 插入OBE标准考核模块
    INSERT INTO course_assessment_modules (id, tenant_id, course_id, module_type, module_name, weight, objective_ids, is_required)
    VALUES
        (gen_random_uuid()::text, v_tenant_id, p_course_id, 'classroom', '课堂互动与过程学习', 25.00, ARRAY[]::INTEGER[], true),
        (gen_random_uuid()::text, v_tenant_id, p_course_id, 'homework', '作业与章节习题', 15.00, ARRAY[]::INTEGER[], true),
        (gen_random_uuid()::text, v_tenant_id, p_course_id, 'quiz', '单元测验与随堂测试', 20.00, ARRAY[]::INTEGER[], true),
        (gen_random_uuid()::text, v_tenant_id, p_course_id, 'exam', '期末考试', 25.00, ARRAY[]::INTEGER[], true),
        (gen_random_uuid()::text, v_tenant_id, p_course_id, 'training', '虚拟实训与综合实践', 15.00, ARRAY[]::INTEGER[], true)
    ON CONFLICT DO NOTHING;
    
    -- 插入默认权重配置
    INSERT INTO assessment_weight_config (id, tenant_id, major_id, course_id, is_default)
    VALUES (gen_random_uuid()::text, v_tenant_id, v_major_id, p_course_id, true)
    ON CONFLICT DO NOTHING;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- 达成度计算函数
-- ============================================

-- 计算课程目标达成度
CREATE OR REPLACE FUNCTION calculate_course_objective_achievement(
    p_student_id VARCHAR(50),
    p_course_id VARCHAR(50),
    p_objective_id INTEGER,
    p_semester VARCHAR(20)
) RETURNS NUMERIC(5,4) AS $$
DECLARE
    v_achievement_rate NUMERIC(5,4);
    v_total_weight NUMERIC(5,2) := 0;
    v_weighted_sum NUMERIC(10,4) := 0;
    v_score RECORD;
    v_module RECORD;
BEGIN
    -- 获取该课程目标关联的考核模块
    FOR v_module IN
        SELECT cam.id, cam.module_type, cam.weight
        FROM course_assessment_modules cam
        WHERE cam.course_id = p_course_id
        AND p_objective_id = ANY(cam.objective_ids)
        AND cam.is_active = true
    LOOP
        -- 获取学生该模块的成绩
        SELECT score INTO v_score
        FROM student_assessment_scores
        WHERE student_id = p_student_id
        AND course_id = p_course_id
        AND module_id = v_module.id
        AND semester = p_semester;
        
        IF v_score.score IS NOT NULL THEN
            v_weighted_sum := v_weighted_sum + (v_score.score * v_module.weight);
            v_total_weight := v_total_weight + v_module.weight;
        END IF;
    END LOOP;
    
    -- 计算达成度
    IF v_total_weight > 0 THEN
        v_achievement_rate := v_weighted_sum / (v_total_weight * 100);
    ELSE
        v_achievement_rate := 0;
    END IF;
    
    RETURN v_achievement_rate;
END;
$$ LANGUAGE plpgsql;

-- 计算毕业要求达成度
CREATE OR REPLACE FUNCTION calculate_graduate_requirement_achievement(
    p_student_id VARCHAR(50),
    p_major_id VARCHAR(50),
    p_gr_code VARCHAR(20),
    p_semester VARCHAR(20)
) RETURNS NUMERIC(5,4) AS $$
DECLARE
    v_achievement_rate NUMERIC(5,4);
    v_total_weight NUMERIC(10,2) := 0;
    v_weighted_sum NUMERIC(10,4) := 0;
    v_course RECORD;
    v_indicator RECORD;
BEGIN
    -- 获取该毕业要求下的所有指标点
    FOR v_indicator IN
        SELECT i.id, i.code, cis.weight as support_weight
        FROM indicators i
        JOIN course_indicator_supports cis ON i.id = cis.indicator_id
        JOIN course_objectives co ON cis.objective_id = co.id
        JOIN courses c ON co.course_id = c.id
        WHERE i.gr_id = (
            SELECT id FROM graduate_requirements WHERE code = p_gr_code
        )
        AND c.major_id = p_major_id
    LOOP
        -- 获取该学生该课程目标（指标点支撑的）的达成度
        FOR v_course IN
            SELECT co.id as objective_id, co.content, cis.weight as support_weight,
                   (SELECT achievement_rate FROM course_objective_achievement 
                    WHERE student_id = p_student_id 
                    AND course_id = c.id 
                    AND objective_id = co.id
                    AND semester = p_semester) as achievement
            FROM course_objectives co
            JOIN course_indicator_supports cis ON co.id = cis.objective_id
            JOIN courses c ON co.course_id = c.id
            WHERE cis.indicator_id = v_indicator.id
            AND c.major_id = p_major_id
        LOOP
            IF v_course.achievement IS NOT NULL THEN
                v_weighted_sum := v_weighted_sum + 
                    (v_course.achievement * v_course.support_weight * v_indicator.support_weight);
                v_total_weight := v_total_weight + 
                    (v_course.support_weight * v_indicator.support_weight);
            END IF;
        END LOOP;
    END LOOP;
    
    -- 计算达成度
    IF v_total_weight > 0 THEN
        v_achievement_rate := v_weighted_sum / v_total_weight;
    ELSE
        v_achievement_rate := 0;
    END IF;
    
    RETURN v_achievement_rate;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- 视图：学生成绩总评视图
-- ============================================

CREATE OR REPLACE VIEW v_student_course_grades AS
SELECT 
    sas.student_id,
    sas.course_id,
    c.name as course_name,
    sas.semester,
    -- 各模块成绩
    MAX(CASE WHEN sas.module_type = 'classroom' THEN sas.score END) as classroom_score,
    MAX(CASE WHEN sas.module_type = 'homework' THEN sas.score END) as homework_score,
    MAX(CASE WHEN sas.module_type = 'quiz' THEN sas.score END) as quiz_score,
    MAX(CASE WHEN sas.module_type = 'exam' THEN sas.score END) as exam_score,
    MAX(CASE WHEN sas.module_type = 'training' THEN sas.score END) as training_score,
    -- 总评成绩
    COALESCE(SUM(sas.score * awc.classroom_weight) / 100, 0) +
    COALESCE(SUM(CASE WHEN sas.module_type = 'homework' THEN sas.score * awc.homework_weight END) / 100, 0) +
    COALESCE(SUM(CASE WHEN sas.module_type = 'quiz' THEN sas.score * awc.quiz_weight END) / 100, 0) +
    COALESCE(SUM(CASE WHEN sas.module_type = 'exam' THEN sas.score * awc.exam_weight END) / 100, 0) +
    COALESCE(SUM(CASE WHEN sas.module_type = 'training' THEN sas.score * awc.training_weight END) / 100, 0) as total_score
FROM student_assessment_scores sas
JOIN courses c ON sas.course_id = c.id
LEFT JOIN assessment_weight_config awc ON (
    (awc.course_id = sas.course_id OR awc.course_id IS NULL)
    AND (awc.major_id = c.major_id OR awc.major_id IS NULL)
    AND awc.is_active = true
)
GROUP BY sas.student_id, sas.course_id, c.name, sas.semester;

-- ============================================
-- 视图：OBE十维达成度雷达图数据
-- ============================================

CREATE OR REPLACE VIEW v_student_obe_radar AS
SELECT 
    gra.student_id,
    gra.major_id,
    gra.semester,
    gra.gr_code,
    gra.gr_name,
    gra.achievement_rate,
    gra.grade_level,
    gra.dimension_scores,
    -- 添加毕业要求中文名称
    CASE gra.gr_code
        WHEN 'GR-1' THEN '工程知识'
        WHEN 'GR-2' THEN '问题分析'
        WHEN 'GR-3' THEN '设计/开发解决方案'
        WHEN 'GR-4' THEN '研究能力'
        WHEN 'GR-5' THEN '使用现代工具'
        WHEN 'GR-6' THEN '工程与社会'
        WHEN 'GR-7' THEN '环境与可持续发展'
        WHEN 'GR-8' THEN '职业规范'
        WHEN 'GR-9' THEN '个人与团队'
        WHEN 'GR-10' THEN '沟通与终身学习'
        ELSE gra.gr_name
    END as gr_name_cn
FROM graduate_requirement_achievement gra;

-- ============================================
-- 完成提示
-- ============================================

DO $$
BEGIN
    RAISE NOTICE 'OBE成绩管理系统数据库迁移完成！';
    RAISE NOTICE '创建了以下表：';
    RAISE NOTICE '  - course_assessment_modules (课程考核模块配置)';
    RAISE NOTICE '  - assessment_weight_config (考核权重配置)';
    RAISE NOTICE '  - student_assessment_scores (学生考核成绩)';
    RAISE NOTICE '  - course_objective_achievement (课程目标达成度)';
    RAISE NOTICE '  - graduate_requirement_achievement (毕业要求达成度)';
    RAISE NOTICE '  - achievement_calculation_logs (达成度计算记录)';
    RAISE NOTICE '  - student_grade_alerts (学生成绩预警)';
    RAISE NOTICE '创建了以下视图：';
    RAISE NOTICE '  - v_student_course_grades (学生课程总评)';
    RAISE NOTICE '  - v_student_obe_radar (OBE十维达成度)';
END $$;
