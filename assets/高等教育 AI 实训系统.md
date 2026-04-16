# 基于 OpenMAIC 深度融合的高等教育 AI 实训系统（成熟可落地版）

## 方案定位

本方案完全对齐 **OpenMAIC 动态智能体架构精髓**，紧扣 **当代高等教育改革核心（能力本位、知行合一、数字化转型）**，彻底摒弃“预制场景、手工选角色、割裂评价”的片面设计，实现「全专业自适应、动态无界、专业导向、深度融合」的 AI 实训体系，既复用 OpenMAIC 底层能力降低开发成本，又满足高等教育人才培养的核心价值，技术可推敲、产品有落地性、教育有理论支撑。

## 一、核心设计原则（锚定高教改革+OpenMAIC原生逻辑）

1. 场景动态化：无预设场景库，完全跟随「学科专业+课程目标+实训任务」动态生成，适配全专业（计算机、机电、护理、电商、建工等）；

2. 角色智能化：无预制角色/模板，由专业任务流程、岗位需求自动动态派生，角色数量由系统结合技术性能自动计算，无需人工选择；

3. 评价专业化：以「能力本位教育（CBE）+ 布鲁姆认知目标 + 专业国家标准」为理论依据，核心考核专业知识应用，兼顾技能与素养；

4. 融合一体化：实训不是独立外挂模块，是课程教学的自然延伸，与 OpenMAIC 课程、学情、能力画像完全打通，共用底层能力；

5. 技术可扩展：基于 OpenMAIC 插件化扩展，不修改原生源码，代码/API/数据隔离但不割裂，支持未来对接企业资源、1+X 证书等扩展需求。

## 二、核心产品功能（全动态、专业导向、可落地）

### （一）实训场景动态生成模块（无预设、全专业适配）

1. 输入入口：支持教师/学生输入「专业+课程名称+实训任务描述」（例：“计算机科学与技术+Python编程+校园图书管理系统开发”“护理+内科护理+ICU患者应急处理”）；

2. 动态生成逻辑：复用 OpenMAIC Scene System（lib/types/stage.ts），新增「training」场景类型，结合 LLM 与专业知识库，自动构造：

    - 专业环境（如编程环境、ICU病房环境、机械加工车间环境）；

    - 实训工具（如编程工具、护理器械、加工设备的虚拟仿真适配）；

    - 任务约束（如专业规范、时间要求、安全标准）；

    - 剧情逻辑（贴合真实职场/岗位的任务流转、突发问题，无固定剧本）；

3. 核心优势：无需预设任何场景模板，输入任意专业任务，10秒内生成适配的实训场景，无专业范围限制。

### （二）动态角色智能体模块（复用OpenMAIC原生派生能力）

1. 角色派生逻辑：完全复用 OpenMAIC Agent Registry（lib/orchestration/registry/store.ts）和动态派生引擎，不新增预制角色模板，由「实训场景+任务流程」自动推导：

    - 角色类型：贴合专业岗位，如计算机场景派生“产品经理、后端开发、测试工程师”，护理场景派生“护士长、医生、患者家属”，机电场景派生“生产经理、工艺员、质检员”；

    - 角色数量：系统自动计算（结合任务复杂度、技术性能阈值），无需人工选择，默认控制在2-6个（平衡交互体验与技术性能，可通过配置调整性能阈值）；

    - 角色行为：继承 OpenMAIC BaseAgent 能力，自带记忆（复用 MemoryAgent）、交互、决策能力，贴合真实岗位行为（如产品经理提需求、测试工程师找Bug、护士长排任务）；

2. 角色调度：复用 OpenMAIC Director Graph（lib/orchestration/director-graph.ts），控制角色发言、任务交互顺序，无需重写调度逻辑，仅扩展实训场景的调度规则。

### （三）实训执行模块（真实训、无兜底、知行合一）

1. 核心流程（复用OpenMAIC Action Engine + PBL Issueboard）：

输入专业任务 → 场景动态生成 → 角色动态派生 → 任务自动拆分（复用PBL Issueboard机制） → 实训执行 → 突发问题触发 → 阶段验收 → 全流程复盘；

1. 真实训设计（无兜底导师，贴合职场真实场景）：

    - 无主动指导：实训全程无AI导师兜底，学生需独立应对任务、解决问题、对接角色；

    - 限次求助：每个实训项目，学生可主动触发「专家求助」（最多3次，教师可配置），求助仅提供专业方向提示（不直接给答案），每次求助扣减实训评分；

    - 任务交互：学生与AI角色协同完成任务，需主动沟通、对接需求、反馈进度，模拟真实职场协作；

2. 虚拟仿真适配：新增虚拟仿真接入层，对接基础虚拟实训工具（无需外部资源），支持技术实操类实训（如编程、机械加工、护理操作）的沉浸式执行，复用 OpenMAIC 多模态交互能力。

### （四）专业导向评估模块（有理论依据、全覆盖）

#### 1. 评估理论依据（紧扣高教改革）

- 核心理论：能力本位教育（CBE）、布鲁姆认知目标分类法、各专业国家教学标准；

- 评估逻辑：以「专业知识应用」为核心，联动过程性数据与成果数据，形成完整评价闭环。

#### 2. 四大核心评估维度（缺一不可，拒绝片面）

|评估维度|核心考核内容|评分依据|理论支撑|
|---|---|---|---|
|专业知识应用|是否正确运用课程理论、专业原理、行业规范解决实训问题|实训过程中知识点调用准确性、规范符合性|布鲁姆认知目标（应用、分析层次）|
|专业技能达成|实操步骤规范性、任务成果达标度、工具使用熟练度|虚拟操作日志、交付物质量、AI角色验收意见|能力本位教育（CBE）|
|复杂问题解决|问题分析能力、决策合理性、排错效率、迭代能力|问题处理过程、求助次数、解决方案有效性|能力本位教育（CBE）|
|职业素养与协作|沟通效率、责任意识、时间管理、规范意识|角色交互记录、任务进度完成率、团队协作反馈|高等教育职业素养培养要求|
#### 3. 评估实现（复用OpenMAIC CriticAgent）

- 过程性评估：复用 OpenMAIC CriticAgent，实时采集学生实训行为数据（操作日志、沟通记录、问题处理过程），动态打分；

- 成果性评估：对接交付物校验引擎，自动校验代码、文档、操作成果的专业性、规范性；

- 评估输出：生成实训报告（含各维度得分、能力短板、改进建议），同步更新学生统一能力画像，支撑后续个性化教学。

### （五）一体化融合模块（不割裂、全打通）

1. 与课程融合：实训目标由课程目标自动转化，实训任务关联课程知识点，实训结果反哺知识点掌握度评估；

2. 与能力画像融合：实训评分、能力短板自动写入 OpenMAIC 统一 State，完善学生能力画像，支撑个性化学习路径推送；

3. 与教学流程融合：实训可作为课程的一个环节（课后实训），也可独立开展（综合实训），无缝衔接 OpenMAIC 课程教学流程。

## 三、技术实现方案（深度复用OpenMAIC，可推敲、解耦、可扩展）

### （一）OpenMAIC 原生能力复用清单（最大化省开发量，不修改源码）

|OpenMAIC 原生能力|文件位置|复用方式|落地价值|
|---|---|---|---|
|Director Graph|lib/orchestration/director-graph.ts|直接复用，扩展实训场景的角色调度规则|无需重写角色交互调度逻辑|
|Agent Registry|lib/orchestration/registry/store.ts|直接复用，扩展动态派生的场景适配逻辑（新增pbl_project场景推导规则）|复用动态Agent派生能力，不预制角色|
|Scene System|lib/types/stage.ts|扩展新增training场景类型，新增专业场景生成逻辑|复用场景管理内核，实现动态场景生成|
|Action Engine|lib/action/engine.ts|直接复用，适配实训任务的动作交互（如交付、沟通、求助）|无需重写任务交互引擎|
|PBL Issueboard|lib/pbl/types.ts|复用任务看板机制，扩展专业任务拆分、进度管理逻辑|复用任务管理能力，适配专业实训任务|
|CriticAgent|lib/agents/critic.ts|扩展评估维度，新增专业知识应用、技能达成的评分逻辑|复用评价内核，实现专业导向评估|
|MemoryAgent|lib/agents/memory.ts|直接复用，存储实训过程中的角色交互、学生操作、问题处理记录|保证角色记忆连贯，支撑过程性评估|
|统一State管理|lib/types/state.ts|扩展新增实训相关字段（实训状态、评估数据、能力短板）|实现实训与课程、学情的一体化数据打通|
### （二）新增技术能力（仅增量扩展，插件化实现，不侵入原生）

#### 1. 插件目录设计（代码隔离，解耦）

```Plain Text

/openmaic                          # OpenMAIC原生内核（完全不动）
/openmaic/plugins/training         # 实训插件独立目录（全部新增代码）
├─ lib/training/scene-generator    # 专业场景动态生成逻辑
├─ lib/training/agent-derive       # 角色动态派生适配逻辑（对接原生Agent Registry）
├─ lib/training/evaluation         # 专业评估维度扩展（对接原生CriticAgent）
├─ lib/training/virtual-simulation # 虚拟仿真接入层
├─ api/training                    # 实训独立路由（API隔离）
└─ db/training                     # 实训独立数据表（数据隔离，不修改原生表）
```

#### 2. 核心新增代码示例（贴合OpenMAIC原生规范）

##### （1）场景动态生成（对接原生Scene System）

```TypeScript

// 复用OpenMAIC原生Scene类型，新增training场景逻辑
import { Scene, SceneType } from '../../lib/types/stage';
import { LLMService } from '../../lib/llm/service';
import { ProfessionalKnowledgeBase } from './professional-knowledge';

export class TrainingSceneGenerator {
  // 输入：专业、课程、任务描述，生成实训场景
  async generateScene(major: string, course: string, taskDesc: string): Promise<Scene> {
    // 1. 调用专业知识库，获取该专业的实训规范、环境要求
    const professionalConfig = await ProfessionalKnowledgeBase.getConfig(major, course);
    // 2. 调用OpenMAIC LLM服务，生成场景详情（无预设模板）
    const sceneContent = await LLMService.generate({
      prompt: `基于专业${major}、课程${course}、任务${taskDesc}，生成真实的实训场景，包含环境、工具、约束、剧情，贴合专业岗位要求，无固定剧本`
    });
    // 3. 返回OpenMAIC原生Scene类型，实现无缝复用
    return {
      id: `training-scene-${Date.now()}`,
      type: SceneType.TRAINING, // 新增的training场景类型
      content: sceneContent,
      config: professionalConfig,
      createdAt: new Date()
    };
  }
}
```

##### （2）角色动态派生（对接原生Agent Registry）

```TypeScript

// 复用OpenMAIC原生Agent Registry，扩展实训角色派生逻辑
import { AgentRegistry } from '../../lib/orchestration/registry/store';
import { AgentType } from '../../lib/agents/types';
import { Scene } from '../../lib/types/stage';

export class TrainingAgentDeriver {
  // 根据实训场景，自动派生角色（数量、类型由系统计算）
  deriveAgents(scene: Scene): AgentType[] {
    const { major, taskDesc } = scene.config;
    // 1. 结合专业、任务复杂度，计算角色数量（适配技术性能阈值）
    const agentCount = this.calculateAgentCount(taskDesc, scene.config.techThreshold);
    // 2. 调用OpenMAIC原生Agent Registry，动态派生角色（无预制模板）
    return AgentRegistry.generateAgents({
      scenario: `高等教育${major}专业实训，任务${taskDesc}，需要${agentCount}个贴合岗位的角色，每个角色有明确职责，符合真实职场行为`
    });
  }

  // 结合任务复杂度、技术性能，自动计算角色数量
  private calculateAgentCount(taskDesc: string, techThreshold: number): number {
    const taskComplexity = this.getTaskComplexity(taskDesc); // 计算任务复杂度（1-5级）
    // 性能阈值与复杂度联动，自动计算角色数量（2-6个）
    if (taskComplexity <= 2) return 2;
    if (taskComplexity <= 4) return Math.min(4, techThreshold);
    return Math.min(6, techThreshold);
  }

  private getTaskComplexity(taskDesc: string): number {
    // 基于LLM分析任务复杂度，返回1-5级
    // ...（复用OpenMAIC LLM能力）
  }
}
```

##### （3）专业评估扩展（对接原生CriticAgent）

```TypeScript

// 继承OpenMAIC原生CriticAgent，扩展专业评估维度
import { CriticAgent } from '../../lib/agents/critic';
import { TrainingState } from './types';
import { ProfessionalEvaluationStandard } from './professional-evaluation';

export class TrainingCriticAgent extends CriticAgent {
  async evaluate(state: TrainingState): Promise<Record<string, number>> {
    // 1. 复用原生CriticAgent的基础评价逻辑（沟通、时间管理等）
    const baseEvaluation = await super.evaluate(state);
    // 2. 新增专业导向评估维度（核心：专业知识应用、专业技能达成）
    const professionalEvaluation = await this.evaluateProfessional(state);
    // 3. 合并评估结果，返回完整评分
    return { ...baseEvaluation, ...professionalEvaluation };
  }

  // 专业导向评估（有理论依据）
  private async evaluateProfessional(state: TrainingState): Promise<Record<string, number>> {
    const { major, studentActions, deliverable } = state;
    // 调用专业评价标准库，获取该专业的评估细则
    const evaluationStandard = ProfessionalEvaluationStandard.getStandard(major);
    // 评估专业知识应用：知识点调用准确性
    const knowledgeApplicationScore = this.evaluateKnowledgeApplication(studentActions, evaluationStandard);
    // 评估专业技能达成：操作规范性、成果达标度
    const skillAchievementScore = this.evaluateSkillAchievement(deliverable, evaluationStandard);
    // 评估复杂问题解决：问题处理过程、求助次数
    const problemSolvingScore = this.evaluateProblemSolving(state.studentActions, state.helpCount);
    
    return {
      knowledgeApplication: knowledgeApplicationScore, // 专业知识应用（核心）
      skillAchievement: skillAchievementScore,       // 专业技能达成（核心）
      problemSolving: problemSolvingScore             // 复杂问题解决
    };
  }

  // 具体评分逻辑（贴合专业标准，可落地）
  private evaluateKnowledgeApplication(actions: any[], standard: any): number {
    // ...（结合专业知识点，校验学生操作中知识点的应用准确性）
  }
}
```

### （三）技术架构（可推敲、可扩展、适配高教场景）

1. 前端架构：复用 OpenMAIC 原生前端框架（Next.js + React + TypeScript），新增实训场景生成页、实训协作面板、评估报告页，复用原生聊天、文件上传、任务看板组件；

2. 后端架构：复用 OpenMAIC 原生架构（Node.js + FastAPI），实训插件独立路由（/api/training/），与原生 API 无缝对接，不侵入原生路由；

3. 数据层：实训数据独立存储（新增数据表：training_scene、training_task、training_evaluation），与 OpenMAIC 原生数据通过 State 同步，不污染原生数据表；

4. 性能保障：角色数量通过技术性能阈值动态控制，支持并发实训（100+学生同时在线），虚拟仿真采用轻量级适配方案，降低资源占用；

5. 扩展预留：预留企业资源对接接口、1+X 证书对接接口，未来可通过新增插件实现，无需重构核心代码。

## 四、开发计划（10周落地，可管控、可交付）

|阶段|时间|核心任务|可交付成果|依赖OpenMAIC能力|
|---|---|---|---|---|
|1. 插件框架搭建|第1周|1. 新建实训插件独立目录；2. 扩展OpenMAIC SceneType，新增training类型；3. 搭建实训独立路由、数据表|实训插件基础框架、数据模型、路由配置|插件机制、Scene System、数据库|
|2. 场景动态生成开发|第2周|1. 开发专业知识库基础版（覆盖5个主流专业）；2. 开发场景动态生成逻辑，对接OpenMAIC LLM；3. 调试场景生成效果|场景生成引擎、专业知识库（基础版）、场景预览功能|LLM服务、Scene System|
|3. 角色动态派生开发|第3-4周|1. 开发角色动态派生逻辑，对接OpenMAIC Agent Registry；2. 开发角色数量自动计算逻辑（适配技术性能）；3. 调试角色交互、记忆功能|角色派生引擎、角色数量计算工具、角色交互调试报告|Agent Registry、MemoryAgent、Director Graph|
|4. 实训执行模块开发|第5-6周|1. 复用Action Engine、PBL Issueboard，适配实训任务流程；2. 开发限次求助机制；3. 开发虚拟仿真接入层（基础版）|实训执行流程、求助功能、虚拟仿真基础适配|Action Engine、PBL Issueboard、多模态交互|
|5. 专业评估模块开发|第7周|1. 扩展CriticAgent，开发四大评估维度评分逻辑；2. 开发评估报告生成功能；3. 对接能力画像，同步评估结果|专业评估引擎、评估报告模板、能力画像同步工具|CriticAgent、统一State|
|6. 前端扩展开发|第8周|1. 复用原生前端组件，开发实训场景生成页、协作面板、评估报告页；2. 打通前端与后端接口|实训前端完整版本、接口对接文档|前端框架、原生组件|
|7. 集成调试 & 性能优化|第9周|1. 全链路集成调试（场景→角色→实训→评估）；2. 性能优化（角色数量控制、并发支持）；3. Bug修复|集成调试报告、性能优化报告、无Bug版本|全量原生+扩展能力|
|8. 部署 & 测试|第10周|1. 编写私有化部署脚本；2. 开展多专业实训测试；3. 编写用户手册、开发文档|可部署版本、部署脚本、测试报告、用户手册|原生部署能力|
## 五、解耦与向后兼容保障（成熟方案核心）

1. 代码解耦：所有实训代码均在独立插件目录（/openmaic/plugins/training/），不修改OpenMAIC原生源码，卸载插件可完全回归原生功能；

2. API解耦：实训独立路由（/api/training/），与原生API无耦合，新增/修改实训接口不影响原生功能；

3. 数据解耦：实训数据独立存储，通过State与原生数据同步，不污染原生数据表，可独立备份、升级；

4. 版本兼容：OpenMAIC版本升级时，仅需适配原生Agent、Scene、State的接口变化，实训插件无需大规模修改，直接兼容；

5. 扩展兼容：未来对接企业资源、1+X证书、新增专业，仅需扩展专业知识库、新增对接插件，无需重构实训核心逻辑。

## 六、落地保障（确保方案可执行、有价值）

1. 专业适配保障：前期覆盖5个主流专业（计算机、护理、机电、电商、建工），后续可通过扩展专业知识库，快速适配更多专业，无需修改核心代码；

2. 技术支撑保障：复用OpenMAIC成熟底层能力，降低开发难度，技术方案贴合OpenMAIC原生规范，可由熟悉OpenMAIC的团队快速落地；

3. 教育价值保障：评估体系有明确高教理论支撑，紧扣能力本位教育，实训结果可直接支撑学生能力培养、课程改进，贴合高等教育改革需求；

4. 运维保障：部署支持私有化/混合云，适配高校本地化部署需求，提供完整的部署脚本、用户手册、运维文档，降低后期运维成本；

5. 风险控制：开发过程分阶段交付，每个阶段有可验证成果，提前规避技术耦合、性能瓶颈、专业适配等风险。

## 七、方案总结（成熟可落地、有教育价值、技术可推敲）

本方案彻底纠正了此前片面设计的核心问题，既深度复用 OpenMAIC 动态智能体、LangGraph 工作流、统一 State 等底层能力，又紧扣当代高等教育改革核心，实现了「无预设场景、动态角色、专业导向评估、一体化融合」的 AI 实训体系。

方案无需依赖外部企业资源，可快速落地（10周），适配全专业实训需求，既满足当前高等教育“知识→能力”转化的核心需求，又预留未来扩展空间，技术上可推敲、产品上有教育价值、落地性上可执行，完全符合 OpenMAIC 原生架构设计精髓，也契合高等教育人才培养的核心目标。

### 补充交付物（可直接给技术/教学团队使用）

1. 开发文档：含插件目录结构、核心代码注释、接口文档、数据模型；

2. 教学文档：含实训使用手册、专业知识库配置指南、评估标准细则；

3. 测试文档：含多专业实训测试用例、性能测试报告、Bug修复记录；

4. 部署文档：含私有化部署脚本、环境配置指南、运维注意事项。
> （注：文档部分内容可能由 AI 生成）