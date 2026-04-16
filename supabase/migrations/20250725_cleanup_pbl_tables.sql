-- ============================================================
-- PBL 表清理迁移
-- 删除由 PBL 子项目迁移创建的所有表
-- 执行前请确认已备份数据
-- ============================================================

-- ============================================================
-- 第一批：从 pbl_schema_adapter 迁移创建的表
-- ============================================================

-- 删除 NPC 角色表
DROP TABLE IF EXISTS pbl_npc_characters CASCADE;

-- 删除章节表
DROP TABLE IF EXISTS pbl_chapters CASCADE;

-- 删除训练消息表
DROP TABLE IF EXISTS pbl_training_messages CASCADE;

-- 删除班级剧本关联表
DROP TABLE IF EXISTS pbl_scenario_classes CASCADE;

-- ============================================================
-- 第二批：从 pbl_training 迁移创建的表
-- ============================================================

-- 删除 PBL 剧本表（注意外键依赖顺序）
DROP TABLE IF EXISTS pbl_evaluation_criteria CASCADE;
DROP TABLE IF EXISTS pbl_learning_records CASCADE;
DROP TABLE IF EXISTS pbl_favorites CASCADE;
DROP TABLE IF EXISTS pbl_sessions CASCADE;
DROP TABLE IF EXISTS pbl_scene_tags CASCADE;
DROP TABLE IF EXISTS pbl_scene_templates CASCADE;
DROP TABLE IF EXISTS pbl_scenes CASCADE;

-- ============================================================
-- 第三批：从 pbl_complete_migration 创建的表
-- ============================================================

-- 删除评分表（依赖 pbl_scenarios）
DROP TABLE IF EXISTS pbl_scenario_ratings CASCADE;

-- 删除学生能力表
DROP TABLE IF EXISTS pbl_student_abilities CASCADE;

-- 删除知识文档表（依赖 pbl_knowledge_bases）
DROP TABLE IF EXISTS pbl_knowledge_documents CASCADE;

-- 删除知识库表
DROP TABLE IF EXISTS pbl_knowledge_bases CASCADE;

-- 删除 API 端点表（依赖 pbl_api_providers）
DROP TABLE IF EXISTS pbl_api_endpoints CASCADE;

-- 删除 API 提供商表
DROP TABLE IF EXISTS pbl_api_providers CASCADE;

-- 删除成就表
DROP TABLE IF EXISTS pbl_achievements CASCADE;

-- 删除功能开关表
DROP TABLE IF EXISTS pbl_feature_toggles CASCADE;

-- 删除提示词模板表（依赖 pbl_agent_types）
DROP TABLE IF EXISTS pbl_prompt_templates CASCADE;

-- 删除标签表
DROP TABLE IF EXISTS pbl_tags CASCADE;

-- 删除智能体类型表
DROP TABLE IF EXISTS pbl_agent_types CASCADE;

-- 删除实训会话表（依赖 pbl_scenarios）
DROP TABLE IF EXISTS pbl_training_sessions CASCADE;

-- 最后删除 PBL 剧本表（核心表）
DROP TABLE IF EXISTS pbl_scenarios CASCADE;

-- ============================================================
-- 清理可能残留的索引
-- ============================================================

-- 删除可能残留的索引（如果表已删除，这些命令会安全失败）
DO $$
BEGIN
  -- pbl_scenes 相关索引
  DROP INDEX IF EXISTS idx_pbl_scenes_tenant;
  DROP INDEX IF EXISTS idx_pbl_scenes_status;
  DROP INDEX IF EXISTS idx_pbl_scenes_created_by;
  DROP INDEX IF EXISTS idx_pbl_scenes_access_code;
  DROP INDEX IF EXISTS idx_pbl_scenes_subject_tags;
  DROP INDEX IF EXISTS idx_pbl_scenes_difficulty;
  
  -- pbl_sessions 相关索引
  DROP INDEX IF EXISTS idx_pbl_sessions_scene;
  DROP INDEX IF EXISTS idx_pbl_sessions_student;
  DROP INDEX IF EXISTS idx_pbl_sessions_tenant;
  DROP INDEX IF EXISTS idx_pbl_sessions_status;
  DROP INDEX IF EXISTS idx_pbl_sessions_created_at;
  
  -- pbl_scenarios 相关索引
  DROP INDEX IF EXISTS idx_pbl_scenarios_creator;
  DROP INDEX IF EXISTS idx_pbl_scenarios_status;
  DROP INDEX IF EXISTS idx_pbl_scenarios_access_code;
  DROP INDEX IF EXISTS idx_pbl_scenarios_category;
  
  -- pbl_training_sessions 相关索引
  DROP INDEX IF EXISTS idx_pbl_training_sessions_user;
  DROP INDEX IF EXISTS idx_pbl_training_sessions_scenario;
  DROP INDEX IF EXISTS idx_pbl_training_sessions_class;
  
  -- 其他索引
  DROP INDEX IF EXISTS idx_pbl_scene_tags_scene;
  DROP INDEX IF EXISTS idx_pbl_scene_tags_tag;
  DROP INDEX IF EXISTS idx_pbl_favorites_user;
  DROP INDEX IF EXISTS idx_pbl_favorites_scene;
  DROP INDEX IF EXISTS idx_pbl_learning_records_user;
  DROP INDEX IF EXISTS idx_pbl_learning_records_scene;
  DROP INDEX IF EXISTS idx_pbl_learning_records_session;
  DROP INDEX IF EXISTS idx_pbl_scene_templates_type;
  DROP INDEX IF EXISTS idx_pbl_scene_templates_status;
  DROP INDEX IF EXISTS idx_pbl_evaluation_criteria_scene;
  DROP INDEX IF EXISTS idx_pbl_knowledge_documents_kb;
  DROP INDEX IF EXISTS idx_pbl_scenario_ratings_scenario;
  DROP INDEX IF EXISTS idx_pbl_student_abilities_user;
  
EXCEPTION WHEN OTHERS THEN
  -- 忽略错误，继续执行
  NULL;
END $$;

-- ============================================================
-- 清理 training_scenarios 表中的 PBL 扩展字段
-- ============================================================

-- 检查并删除 PBL 迁移添加的字段
DO $$
BEGIN
  -- category 字段
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_scenarios' AND column_name = 'category'
  ) THEN
    ALTER TABLE training_scenarios DROP COLUMN category;
  END IF;
  
  -- cover_image 字段
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_scenarios' AND column_name = 'cover_image'
  ) THEN
    ALTER TABLE training_scenarios DROP COLUMN cover_image;
  END IF;
  
  -- tags 字段（如果是由 PBL 迁移添加的 JSONB 类型）
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_scenarios' AND column_name = 'tags'
  ) THEN
    ALTER TABLE training_scenarios DROP COLUMN tags;
  END IF;
  
  -- world_rules 字段
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_scenarios' AND column_name = 'world_rules'
  ) THEN
    ALTER TABLE training_scenarios DROP COLUMN world_rules;
  END IF;
  
  -- student_role 字段
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_scenarios' AND column_name = 'student_role'
  ) THEN
    ALTER TABLE training_scenarios DROP COLUMN student_role;
  END IF;
  
  -- evaluation_criteria 字段
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_scenarios' AND column_name = 'evaluation_criteria'
  ) THEN
    ALTER TABLE training_scenarios DROP COLUMN evaluation_criteria;
  END IF;
  
  -- publish_type 字段
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_scenarios' AND column_name = 'publish_type'
  ) THEN
    ALTER TABLE training_scenarios DROP COLUMN publish_type;
  END IF;
  
  -- subject_tags 字段
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_scenarios' AND column_name = 'subject_tags'
  ) THEN
    ALTER TABLE training_scenarios DROP COLUMN subject_tags;
  END IF;
  
  -- difficulty 字段
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_scenarios' AND column_name = 'difficulty'
  ) THEN
    -- 检查是否是 VARCHAR 类型（PBL 添加的）
    IF EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'training_scenarios' 
      AND column_name = 'difficulty'
      AND data_type = 'character varying'
    ) THEN
      ALTER TABLE training_scenarios DROP COLUMN difficulty;
    END IF;
  END IF;
  
  -- creator_id 字段（如果存在且不同于 author_id）
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_scenarios' AND column_name = 'creator_id'
  ) THEN
    ALTER TABLE training_scenarios DROP COLUMN creator_id;
  END IF;
  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE '清理 training_scenarios 字段时出错: %', SQLERRM;
END $$;

-- ============================================================
-- 清理 training_sessions 表中的 PBL 扩展字段
-- ============================================================

DO $$
BEGIN
  -- user_id 字段（如果是由 PBL 迁移添加的）
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'training_sessions' AND column_name = 'user_id'
  ) THEN
    -- 检查是否与 student_id 重复
    IF EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'training_sessions' AND column_name = 'student_id'
    ) THEN
      ALTER TABLE training_sessions DROP COLUMN user_id;
    END IF;
  END IF;
  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE '清理 training_sessions 字段时出错: %', SQLERRM;
END $$;

-- ============================================================
-- 完成提示
-- ============================================================

DO $$
BEGIN
  RAISE NOTICE '✅ PBL 表清理完成！';
  RAISE NOTICE '已删除的表：';
  RAISE NOTICE '  - pbl_npc_characters';
  RAISE NOTICE '  - pbl_chapters';
  RAISE NOTICE '  - pbl_training_messages';
  RAISE NOTICE '  - pbl_scenario_classes';
  RAISE NOTICE '  - pbl_scenes';
  RAISE NOTICE '  - pbl_scene_tags';
  RAISE NOTICE '  - pbl_sessions';
  RAISE NOTICE '  - pbl_favorites';
  RAISE NOTICE '  - pbl_learning_records';
  RAISE NOTICE '  - pbl_scene_templates';
  RAISE NOTICE '  - pbl_evaluation_criteria';
  RAISE NOTICE '  - pbl_scenarios';
  RAISE NOTICE '  - pbl_training_sessions';
  RAISE NOTICE '  - pbl_agent_types';
  RAISE NOTICE '  - pbl_tags';
  RAISE NOTICE '  - pbl_prompt_templates';
  RAISE NOTICE '  - pbl_feature_toggles';
  RAISE NOTICE '  - pbl_achievements';
  RAISE NOTICE '  - pbl_api_providers';
  RAISE NOTICE '  - pbl_api_endpoints';
  RAISE NOTICE '  - pbl_knowledge_bases';
  RAISE NOTICE '  - pbl_knowledge_documents';
  RAISE NOTICE '  - pbl_scenario_ratings';
  RAISE NOTICE '  - pbl_student_abilities';
  RAISE NOTICE '';
  RAISE NOTICE '已清理 training_scenarios 表中的 PBL 扩展字段';
END $$;
