# 多智能体实训系统 —— 需求AI解构与场景生成引擎（详细设计文档）

# 1. 文档引言

## 1.1 文档目的

本文档为多智能体实训系统的「需求AI解构模块」与「场景生成引擎」提供详细设计规范，明确核心逻辑、字段定义、接口结构、伪代码实现及异常处理规则，供开发团队编码实现、测试团队验证，确保系统可按3元维度（立场关系、核心目标、规则约束）解构用户需求，自动生成符合真实感要求的实训场景、智能体阵营及判定机制，并通过「基本事实清单」约束所有角色互动，避免偏离场景核心；同时融入教学逻辑（布鲁姆认知层次、专业知识/技能考察），引入道具交互系统，兼顾实训的专业性、教学性与互动性，实现“游戏化形式+教学化内核”的实训目标。

## 1.2 文档范围

覆盖：需求AI的用户需求解构逻辑、3元维度组合规则、基本事实清单生成与管理（含教学适配与延展规则）、场景生成流程、智能体配置规则、任务达成判定机制（含教学考察指标）、道具交互系统（基于OpenMAIC白名单）设计、相关接口设计、伪代码实现、异常处理、测试用例。

## 核心约束

- 所有智能体（含用户关联角色）仅知晓「基本事实清单」及自身人设、立场、目标，不知晓系统身份、实训属性，杜绝“穿帮”；

- 需求解构严格遵循3元维度（R/G/C），不允许超出定义范围自由发挥，同时需适配专业教学需求，关联布鲁姆认知层次；

- 基本事实清单为所有角色互动的唯一基准，支持合理延展但需符合专业规范，任何角色发言、行为不得偏离清单核心与专业要求；

- 场景生成、智能体配置、判定机制均基于固定范式组合，确保标准化、可复用，同时兼容道具交互系统的匹配逻辑；

- 道具交互严格遵循OpenMAIC两层架构白名单（工具能力类型+渲染类型），以场景实训需求为核心，采用iframe + sandbox渲染方式，所有道具需符合生成要求（Tailwind CSS CDN、纯JavaScript），且必须贴合场景真实实训需求，禁止为了交互而添加无关道具，杜绝道具“玩具化”，确保道具服务于实训目标、提升实训实用性。

# 2. 系统核心概述

## 底层逻辑

系统以「立场关系（R）、核心目标（G）、规则约束（C）」为三大元原子维度，以「基本事实清单」为互动基准，融入布鲁姆认知层次考察要求与专业知识适配逻辑，通过需求AI对用户输入的自然语言需求进行标准化解构，匹配固定范式组合；同时引入OpenMAIC道具组件白名单（两层架构，含5种工具能力类型、14种渲染类型），根据场景类型、专业标签、核心目标匹配贴合实训需求的道具，拒绝为交互而交互，自动生成《标准实训场景生成单》，驱动多智能体引擎生成符合人设的角色、真实场景剧本、实用型道具，并执行量化的任务达成判定（含专业技能、认知层次达成情况），实现全学科、全岗位、全场景的游戏化实训覆盖，兼顾互动性与教学性，以道具的实用性为核心，提升实训效果与用户体验。

## 核心模块划分

1. 需求AI解构模块：负责解析用户自然语言需求，输出R/G/C三维度解构结果，同时关联专业标签、布鲁姆认知层次需求；

2. 基本事实清单管理模块：基于解构结果、场景类型、专业标签，自动生成、校验、更新基本事实清单，支持合理延展并约束延展边界；

3. 场景生成模块：基于R/G/C组合、事实清单，生成智能体阵营、场景剧本，并匹配对应道具组件（基于OpenMAIC白名单）；

4. 任务判定模块：基于规则约束（C）、核心目标（G）、事实清单，结合专业知识考察、布鲁姆认知层次达成情况、道具交互效果，量化判定实训结果；

5. 接口适配模块：提供与多智能体引擎、前端交互、道具组件的标准化接口；

6. 道具交互管理模块：基于OpenMAIC两层架构白名单（工具能力类型+渲染类型），以场景实训需求为核心，实现道具组件的匹配、调用、操作约束与渲染管理，衔接场景与任务判定，道具选择优先满足实训实用性，杜绝“玩具化”设计，确保每一个道具都服务于专业技能训练与教学目标，提升实训的针对性与有效性。

# 3. 核心底层定义（不可修改）

## 三大元维度（R/G/C）定义

### 立场关系（R）

|枚举值|名称|核心定义|适用场景|
|---|---|---|---|
|R1|协同（同盟）|所有角色目标一致、利益一致，需分工配合完成任务|手术、工程施工、客服协同、教学配合|
|R2|对抗（对立）|角色间目标互斥、利益冲突，需分出胜负/优劣|法庭辩论、辩论赛、单对单竞标|
|R3|中立|角色不站队，仅提供信息、执行规则、充当裁判|法官、考官、面试面试官、规则执行者|
|R4|混合阵营|存在多个阵营，队内协同、对外对抗，可搭配中立角色|组队竞标、团队对抗赛、模拟法庭（原告/被告/法官）|
### 核心目标（G）

|枚举值|名称|核心定义|能力训练重点（关联布鲁姆认知层次）|
|---|---|---|---|
|G1|解决问题|响应需求、处置困境、修复问题、提供解决方案|问题分析、流程处置、应急响应（对应：应用、分析层次）|
|G2|决策研判|基于信息/证据，进行分析、评估、诊断、裁判|逻辑推理、证据分析、判断决策（对应：分析、评价层次）|
|G3|沟通影响|通过表达、说服、教学，传递信息、改变他人认知/行为|语言表达、说服能力、教学传播（对应：理解、应用层次）|
|G4|协作执行|多角色分工，按流程完成具体任务、落地目标|分工配合、流程执行、团队协作（对应：应用、分析层次）|
|G5|竞争取胜|在对抗场景中，通过策略、能力争夺目标、赢得胜负|竞争策略、抗压能力、目标达成（对应：应用、评价层次）|
### 规则约束（C）

|枚举值|名称|核心定义|约束要求（含教学考察约束）|
|---|---|---|---|
|C1|强流程|有固定、不可跳过的操作步骤，步骤错误会导致任务失败|必须按预设流程执行，记录每一步操作，校验步骤合规性；同步考察专业流程的掌握程度（布鲁姆应用层次）|
|C2|强规则|有明确的胜负/达标标准，存在量化评分或判定依据|按规则判定胜负/达标情况，禁止违规行为；评分需包含专业知识准确率、认知层次达成情况|
|C3|弱约束|无固定操作步骤，仅关注最终结果/效果，允许灵活互动|不限制互动方式，仅校验结果是否符合目标、是否偏离事实清单；允许专业知识的合理延展，考察创新应用能力（布鲁姆创造层次）|
## 基本事实清单（世界书）定义（优化版，适配教学与延展需求）

### 核心作用

作为所有角色（用户+所有智能体）互动的唯一基准，明确场景背景、角色关联信息、核心规则、不可突破的事实边界，同时嵌入专业知识考察点、布鲁姆认知层次要求；支持AI在专业规范内的合理延展，既避免互动偏离场景、“聊飞”，又给予一定灵活空间，确保所有角色行为符合真实人设逻辑与教学目标。

### 必含内容模块（固定字段，新增教学相关字段）

|模块名称|字段定义|说明|教学适配要求|
|---|---|---|---|
|场景基础事实|场景背景、时间、地点、核心事件起因、场景核心目的|所有角色共享，不可修改，是场景的“底层设定”|关联对应专业场景（如医学=手术/护理，商科=竞标/谈判），嵌入基础专业知识点|
|角色专属事实|每个角色的身份、背景、立场、核心诉求、已知信息、未知信息|角色仅知晓自身专属事实+场景基础事实，不可知晓其他角色专属事实（除非场景设定允许）|匹配角色专业身份（如医生/程序员/律师），明确角色需掌握的专业技能与认知要求|
|互动边界事实|禁止讨论的内容、不可突破的行为底线、场景内的核心规则（非判定规则，是互动规则）、延展边界|所有角色必须遵守，违规将触发场景中止或判定扣分|明确专业知识延展的边界，禁止偏离专业规范的无效延展|
|核心信息事实|场景相关的关键数据、证据、规则细节（如竞标金额、法律条款、医疗参数）、专业知识点|作为角色互动的依据（如谈判的价格底线、诊断的症状数据）|量化专业参数，关联布鲁姆认知层次（如记忆=基础知识点，应用=参数运用）|
|延展规则事实|允许延展的范围、延展的专业依据、延展校验标准|新增模块，用于规范AI的延展行为，避免无限蔓延|延展需围绕专业知识点，贴合布鲁姆认知层次，禁止无依据延展|
### 生成规则（新增延展与教学适配规则）

1. 事实清单与R/G/C组合、专业标签强绑定，由需求AI解构完成后，自动生成基础框架，再结合场景类型、布鲁姆认知层次补充细节；

2. 角色专属事实需匹配其立场（R）、目标（G）和专业身份，例如：对抗角色的专属事实需包含“自身利益诉求”“对手的已知弱点”，医生角色需包含“自身专业资质”“诊疗规范”；

3. 互动边界事实需明确禁止“跳出人设”“提及实训/AI身份”“偏离场景核心”，同时明确专业延展边界（如“可基于已知医疗参数推导护理方案，不可编造未提及的疾病症状”）；

4. 核心信息事实需量化、具体，嵌入专业知识点，避免模糊表述；同时关联布鲁姆认知层次，明确每个知识点对应的考察层次（如“股骨颈骨折护理参数”对应记忆、应用层次）；

5. 延展规则事实需明确3点：① 可延展范围（如专业知识点的合理推导、场景细节的补充完善）；② 延展依据（如专业教材、行业规范）；③ 校验标准（如延展内容需贴合核心事实、符合专业规范）；

6. 事实清单生成后，由系统自动校验完整性（必含5个模块）、专业适配性（贴合专业标签）、延展规则合理性，校验通过后才可进入场景生成环节。

### 使用约束（新增延展约束）

- 所有智能体的对话、行为必须基于事实清单，禁止输出清单外的信息；允许在延展规则范围内进行专业相关的合理延展，延展内容需经系统实时校验（贴合专业规范、核心事实）；

- 用户的行为、发言需符合事实清单中的自身角色设定和专业要求，违规将提示并引导纠正；

- 场景推进中，可补充事实清单（如新增证据、场景变化、专业知识点），但不可修改原有核心事实和延展规则；

- 任务判定时，需校验角色互动是否符合事实清单、延展内容是否合规，同时考察专业知识运用准确性、布鲁姆认知层次达成情况，偏离清单或违规延展将扣除判定分数或直接判定失败。

## 铁律与范式组合规则

### 核心铁律

任何实训场景 = 1种立场关系（R） + 1~2个核心目标（G） + 1种规则约束（C） + 1份基本事实清单（含延展规则、教学适配） + 适配的道具组件（基于OpenMAIC两层架构白名单），五者缺一不可，且G最多选择2个（主目标+辅助目标）；道具组件需严格贴合场景实训需求、专业标签和核心目标，优先选择实用型道具，拒绝为了添加交互而引入无关道具，杜绝道具“玩具化”，确保道具服务于实训效果。

### 固定范式组合（可直接编码，共8种标准范式，新增道具匹配建议）

|范式编号|R（立场）|G（核心目标）|C（约束）|适用场景|事实清单重点|适配道具组件（OpenMAIC两层架构，贴合场景刚需，杜绝玩具化）|
|---|---|---|---|---|---|---|
|范式1|R1（协同）|G4（协作执行）|C1（强流程）|手术、工程施工、设备维修、救援|重点补充“流程步骤事实”“角色分工事实”“操作规范事实”“专业参数”|核心：reference_card（操作规范卡）、flowchart（流程演示）、calculator（专业参数计算）；按需适配interactive_html（仅在需实操模拟场景，如手术操作、设备调试时使用，聚焦实训刚需）|
|范式2|R1（协同）|G1（解决问题）|C3（弱约束）|客服、售后、咨询、答疑、家校沟通|重点补充“问题事实”“解决方案边界事实”“用户需求事实”“专业答疑知识点”|核心：document（知识库文档）、form（需求收集表单）、chat_window（聊天窗口）；无需强制适配interactive_html，避免冗余交互|
|范式3|R2（对抗）|G5（竞争取胜）|C2（强规则）|法庭辩论、辩论赛、单对单竞标|重点补充“胜负规则事实”“双方核心诉求事实”“证据/论据事实”|核心：document（证据文档）、comparison_table（论据对比表）、whiteboard（辩论思路梳理）；按需适配interactive_html（仅用于计分、报价等核心实训环节，不添加无关交互）|
|范式4|R2（对抗）|G3（沟通影响）|C3（弱约束）|商务谈判、价格博弈、异议处理|重点补充“利益底线事实”“谈判议题事实”“双方已知信息事实”|核心：document（谈判方案）、comparison_table（价格对比）、form（意向确认表单）；无需强制适配interactive_html，聚焦谈判逻辑训练|
|范式5|R3（中立）|G2（决策研判）|C2（强规则）|面试、考核、裁判、诊断、评估|重点补充“评判标准事实”“被评估者信息事实”“核心研判依据事实”|核心：document（评估标准）、form（评分表）、chart（评估数据图表）；按需适配interactive_html（仅用于诊断仿真、评分录入等刚需环节，杜绝冗余交互）|
|范式6|R1（协同）|G3（沟通影响）|C1（强流程）|授课、教学、宣讲、汇报|重点补充“教学/宣讲内容事实”“流程步骤事实”“受众需求事实”|核心：document（课件文档）、chart（教学数据图表）、reference_card（知识点卡片）；无需强制适配interactive_html，聚焦教学内容传递与表达训练|
|范式7|R4（混合）|G5+G3|C2（强规则）|组队竞标、团队对抗赛、多方博弈|重点补充“阵营分工事实”“胜负规则事实”“竞标/对抗议题事实”|核心：document（竞标方案）、chart（竞标数据图表）、comparison_table（阵营对比表）；按需适配interactive_html（仅用于报价、分工等核心实训环节）|
|范式8|R4（混合）|G4+G5|C1（强流程）|团队工程对抗、模拟经营对抗|重点补充“流程步骤事实”“阵营分工事实”“对抗评判事实”|核心：flowchart（工程流程）、chart（经营数据）、record_table（数据记录表）；按需适配interactive_html（仅用于工程操作、经营参数调节等刚需环节）|
### 组合约束（禁止违规组合）

- C1（强流程）仅可与R1、R4绑定，不可与R2、R3绑定；

- C2（强规则）仅可与R2、R3、R4绑定，不可与R1绑定；

- C3（弱约束）仅可与R1、R2绑定，不可与R3、R4绑定；

- G5（竞争取胜）仅可与R2、R4绑定，不可与R1、R3绑定；

- G4（协作执行）仅可与R1、R4绑定，不可与R2、R3绑定；

- G2（决策研判）可与所有R绑定，但与R3绑定时必配C2；

- 道具组件严格遵循OpenMAIC两层架构白名单（5种工具能力类型、14种渲染类型），采用iframe + sandbox渲染，符合Tailwind CSS、纯JavaScript等生成要求；道具需与场景、专业标签、核心目标深度匹配，以实训实用性为核心，按需选择是否适配interactive_html，杜绝为了交互而添加无关道具，避免道具“玩具化”，确保服务于实训效果。

# 4. 需求AI解构模块详细设计（优化版，适配教学与道具）

## 模块功能

接收用户自然语言需求（输入长度10~50字），通过关键词匹配、语义分析，自动解构出R（立场）、G（核心目标）、C（规则约束），关联专业标签、布鲁姆认知层次需求，生成基础事实清单框架（含延展规则模块），校验组合合规性（含道具匹配合规性），输出解构结果（供场景生成模块、道具交互管理模块调用）；重点优化道具建议逻辑，以OpenMAIC两层架构白名单为基础，道具选择完全贴合场景实训需求，按需适配interactive_html，拒绝过度交互和“玩具化”道具，确保道具服务于实训目标。

## 输入输出定义（新增教学与道具相关字段）

### 输入（Input）

|字段名|类型|必填|说明|
|---|---|---|---|
|userDemand|String|是|用户自然语言需求，例：“我要练组队竞标，抢一个项目”“我要模拟护理术后病人”|
|userRole|String|是|用户在实训中扮演的角色，需明确专业身份，例：“外科医生”“竞标团队成员”“护理师”“面试官”|
|majorTag|String|否|用户指定的专业标签，例：“医学”“商科”“法学”“工科”，未指定则由系统根据userRole自动识别|
|cognitiveLevel|String|否|指定的布鲁姆认知层次，可选“记忆”“理解”“应用”“分析”“评价”“创造”，未指定则由系统根据场景自动匹配|
### 输出（Output）

|字段名|类型|说明|关联教学/道具要求|
|---|---|---|---|
|rCode|String|解构出的立场关系枚举值（R1/R2/R3/R4）|决定道具组件的基础匹配方向（如协同场景优先适配协作类道具）|
|gCodes|List<String>|解构出的核心目标枚举值列表（1~2个，如[G4, G5]）|关联布鲁姆认知层次，目标不同对应认知考察重点不同|
|cCode|String|解构出的规则约束枚举值（C1/C2/C3）|约束道具使用场景（如强流程场景需适配流程类道具）|
|majorTag|String|最终确定的专业标签，用户指定则沿用，未指定则自动识别|核心适配依据，决定专业知识点嵌入和道具匹配（如医学适配image-viewer）|
|cognitiveLevel|String|最终确定的布鲁姆认知层次，用户指定则沿用，未指定则自动匹配|决定事实清单中专业知识点的考察深度和延展范围|
|factListFrame|Map<String, Object>|基本事实清单基础框架，包含5个必含模块的核心字段，待补充细节|框架中预留专业知识点、认知层次、延展规则的填充位|
|toolSuggest|List<String>|适配的OpenMAIC道具组件建议列表（基于R/G/C/专业标签）|toolSuggest<br>List<String><br>适配的OpenMAIC道具组件建议列表（基于R/G/C/专业标签，遵循两层架构，优先推荐interactive_html）<br>供场景生成模块调用，道具选择贴合场景实训需求，按需适配interactive_html，杜绝“玩具化”，确保道具与教学、场景深度匹配，聚焦实训效果提升|
|isValid|Boolean|解构结果是否合规（组合合规、道具匹配合规、专业适配合规）|不合规则需提示用户调整需求，确保教学与互动目标达成|
|errorMsg|String|不合规时的错误提示，合规则为null|提示内容需包含专业适配、认知层次、道具匹配相关问题|
## 4.3 解构逻辑（新增教学与道具适配逻辑）

需求AI解构采用“关键词提取→语义匹配→组合校验→教学适配→道具建议→框架生成”六步逻辑，确保解构结果贴合用户需求、教学目标和道具交互要求，具体步骤如下：

1. 关键词提取：从userDemand、userRole中提取核心关键词，分为4类——立场关键词（如“组队”“对抗”“裁判”对应R1/R2/R3）、目标关键词（如“解决”“谈判”“协作”对应G1/G3/G4）、场景关键词（如“手术”“竞标”“授课”）、专业关键词（如“医生”“律师”“工程师”对应专业标签）；

2. 语义匹配：将提取的关键词与R/G/C的核心定义、专业标签库、布鲁姆认知层次库进行匹配，初步确定rCode、gCodes、cCode、majorTag、cognitiveLevel；其中，认知层次匹配遵循“基础场景→记忆/理解，应用场景→应用/分析，高阶场景→评价/创造”原则；

3. 组合校验：对照“组合约束”规则，校验R/G/C组合是否合规（如C1不可与R2绑定），若不合规则调整匹配结果（优先保留用户核心需求），并生成errorMsg；

4. 教学适配：根据majorTag和cognitiveLevel，确定事实清单框架中需嵌入的专业知识点类型、考察深度，明确延展规则的核心边界（如医学专业禁止编造疾病症状）；

5. 道具建议：基于R/G/C组合、专业标签、场景关键词，遵循OpenMAIC两层架构白名单，以场景实训需求为核心，按需匹配道具组件，不强制优先interactive_html；仅在场景确实需要实操模拟、参数调节等核心实训环节时，适配interactive_html（明确生成要求：Tailwind CSS CDN、纯JavaScript），采用iframe + sandbox渲染，确保交互服务于实训目标，杜绝“玩具化”道具，避免冗余交互影响实训效果。

6. 框架生成：基于上述结果，生成factListFrame，填充5个必含模块的核心字段，预留专业知识点、认知层次、延展规则的补充位，最终输出完整解构结果。

## 4.4 伪代码实现（适配新OpenMAIC白名单，突出interactive_html核心）

```java
// 需求AI解构核心方法
public class DemandAIAnalyzer {
    // 专业标签库（可扩展）
    private static final Map<String, String> MAJOR_TAG_MAP = new HashMap<>() {{
        put("医生", "医学"); put("护士", "医学"); put("律师", "法学");
        put("竞标", "商科"); put("工程师", "工科"); put("教师", "教育学");
    }};
    // 布鲁姆认知层次匹配库
    private static final Map<String, String> COGNITIVE_MAP = new HashMap<>() {{
        put("基础", "记忆"); put("理解", "理解"); put("应用", "应用");
        put("分析", "分析"); put("评价", "评价"); put("创新", "创造");
    }};
    // 道具组件匹配库（基于OpenMAIC两层架构，优先匹配interactive_html，关联R/G/C/专业标签）
    // 格式：key=R+G组合+专业标签，value=道具列表（首项为interactive_html，后续为辅助道具）
    private static final Map<String, List<String>> TOOL_MATCH_MAP = new HashMap<>() {{
        put("R1+G4+医学", Arrays.asList("interactive_html(手术操作面板)", "reference_card(操作规范)", "flowchart(手术流程)", "calculator(参数计算)"));
        put("R2+G5+商科", Arrays.asList("interactive_html(竞标报价界面)", "document(竞标方案)", "compare-table(报价对比)", "chart(竞标数据)"));
        put("R3+G2+医学", Arrays.asList("interactive_html(诊断仿真界面)", "form(诊断记录表)", "reference_card(诊断标准)", "chart(诊断数据)"));
        put("R4+G4+G5+工科", Arrays.asList("interactive_html(工程操作仿真)", "flowchart(工程流程)", "record_table(工程数据)", "code-display(工程代码)"));
        // 可扩展更多组合匹配规则，均遵循两层架构，优先interactive_html
    }};
    // interactive_html生成要求（固定配置，供场景生成模块调用）
    private static final Map<String, String> INTERACTIVE_HTML_CONFIG = new HashMap<>() {{
        put("renderMode", "iframe+sandbox");
        put("style", "Tailwind CSS CDN");
        put("script", "纯JavaScript（支持Canvas、SVG）");
        put("interaction", "支持拖拽、滑块、点击、动画、LaTeX公式");
        put("dependency", "完全自包含，无外部依赖");
    }};

    // 核心解构方法
    public DemandAnalysisResult analyze(DemandInput input) {
        DemandAnalysisResult result = new DemandAnalysisResult();
        // 1. 提取关键词
        List<String> keywords = extractKeywords(input.getUserDemand(), input.getUserRole());
        // 2. 语义匹配R/G/C、专业标签、认知层次
        matchRGC(keywords, result, input);
        // 3. 组合合规性校验
        if (!checkCombinationValid(result)) {
            result.setValid(false);
            result.setErrorMsg("需求解构不合规：R/G/C组合违规，请调整需求（如强流程场景不可为对抗立场）");
            return result;
        }
        // 4. 教学适配：确定专业知识点和认知层次细节
        adaptTeaching(result, input);
        // 5. 道具建议：基于新OpenMAIC两层架构，优先匹配interactive_html
        matchTools(result, keywords);
        // 6. 生成事实清单框架
        generateFactListFrame(result, input);
        // 校验通过
        result.setValid(true);
        return result;
    }

    // 关键词提取方法（不变）
    private List<String> extractKeywords(String userDemand, String userRole) {
        List<String> keywords = new ArrayList<>();
        // 提取需求中的关键词
        keywords.addAll(Arrays.asList(userDemand.split("，|。| ")));
        // 提取角色中的专业关键词
        keywords.add(userRole);
        return keywords.stream().filter(k -> k.length() >= 2).distinct().collect(Collectors.toList());
    }

    // 语义匹配R/G/C、专业标签、认知层次（不变）
    private void matchRGC(List<String> keywords, DemandAnalysisResult result, DemandInput input) {
        // 匹配立场R
        if (keywords.contains("组队") || keywords.contains("协同") || keywords.contains("配合")) {
            result.setRCode("R1");
        } else if (keywords.contains("对抗") || keywords.contains("辩论") || keywords.contains("竞标")) {
            result.setRCode("R2");
        } else if (keywords.contains("裁判") || keywords.contains("考官") || keywords.contains("面试")) {
            result.setRCode("R3");
        } else if (keywords.contains("阵营") || keywords.contains("团队对抗")) {
            result.setRCode("R4");
        }
        // 匹配目标G（最多2个）
        List<String> gCodes = new ArrayList<>();
        if (keywords.contains("解决") || keywords.contains("修复") || keywords.contains("答疑")) {
            gCodes.add("G1");
        }
        if (keywords.contains("判断") || keywords.contains("评估") || keywords.contains("诊断")) {
            gCodes.add("G2");
        }
        if (keywords.contains("谈判") || keywords.contains("说服") || keywords.contains("授课")) {
            gCodes.add("G3");
        }
        if (keywords.contains("协作") || keywords.contains("执行") || keywords.contains("施工")) {
            gCodes.add("G4");
        }
        if (keywords.contains("竞争") || keywords.contains("取胜") || keywords.contains("争夺")) {
            gCodes.add("G5");
        }
        // 保留1~2个核心目标
        result.setGCodes(gCodes.size() > 2 ? gCodes.subList(0, 2) : gCodes);
        // 匹配约束C
        if (keywords.contains("流程") || keywords.contains("步骤") || keywords.contains("顺序")) {
            result.setCCode("C1");
        } else if (keywords.contains("规则") || keywords.contains("评分") || keywords.contains("胜负")) {
            result.setCCode("C2");
        } else {
            result.setCCode("C3");
        }
        // 匹配专业标签
        if (input.getMajorTag() != null && !input.getMajorTag().isEmpty()) {
            result.setMajorTag(input.getMajorTag());
        } else {
            for (Map.Entry<String, String> entry : MAJOR_TAG_MAP.entrySet()) {
                if (keywords.contains(entry.getKey())) {
                    result.setMajorTag(entry.getValue());
                    break;
                }
            }
            // 未识别到专业标签，默认设为“通用”
            if (result.getMajorTag() == null) {
                result.setMajorTag("通用");
            }
        }
        // 匹配认知层次
        if (input.getCognitiveLevel() != null && !input.getCognitiveLevel().isEmpty()) {
            result.setCognitiveLevel(input.getCognitiveLevel());
        } else {
            // 根据目标自动匹配
            if (result.getGCodes().contains("G1") || result.getGCodes().contains("G3")) {
                result.setCognitiveLevel("应用");
            } else if (result.getGCodes().contains("G2") || result.getGCodes().contains("G5")) {
                result.setCognitiveLevel("分析");
            } else if (result.getGCodes().contains("G4")) {
                result.setCognitiveLevel("理解");
            }
        }
    }

    // 组合合规性校验（不变）
    private boolean checkCombinationValid(DemandAnalysisResult result) {
        String rCode = result.getRCode();
        String cCode = result.getCCode();
        List<String> gCodes = result.getGCodes();
        // 约束1：C1仅可与R1、R4绑定
        if ("C1".equals(cCode) && !Arrays.asList("R1", "R4").contains(rCode)) {
            return false;
        }
        // 约束2：C2仅可与R2、R3、R4绑定
        if ("C2".equals(cCode) && !Arrays.asList("R2", "R3", "R4").contains(rCode)) {
            return false;
        }
        // 约束3：C3仅可与R1、R2绑定
        if ("C3".equals(cCode) && !Arrays.asList("R1", "R2").contains(rCode)) {
            return false;
        }
        // 约束4：G5仅可与R2、R4绑定
        if (gCodes.contains("G5") && !Arrays.asList("R2", "R4").contains(rCode)) {
            return false;
        }
        // 约束5：G4仅可与R1、R4绑定
        if (gCodes.contains("G4") && !Arrays.asList("R1", "R4").contains(rCode)) {
            return false;
        }
        // 约束6：G2与R3绑定时必配C2
        if (gCodes.contains("G2") && "R3".equals(rCode) && !"C2".equals(cCode)) {
            return false;
        }
        return true;
    }

    // 教学适配：补充专业知识点和认知层次细节（不变）
    private void adaptTeaching(DemandAnalysisResult result, DemandInput input) {
        String majorTag = result.getMajorTag();
        String cognitiveLevel = result.getCognitiveLevel();
        // 根据专业标签和认知层次，预设知识点类型（可扩展）
        Map<String, String> knowledgeTip = new HashMap<>();
        if ("医学".equals(majorTag)) {
            if ("记忆".equals(cognitiveLevel)) {
                knowledgeTip.put("type", "基础医学参数");
                knowledgeTip.put("example", "正常体温36.5~37.5℃");
            } else if ("应用".equals(cognitiveLevel)) {
                knowledgeTip.put("type", "诊疗流程与操作规范");
                knowledgeTip.put("example", "术后护理流程：生命体征监测→伤口护理→饮食指导");
            }
        } else if ("商科".equals(majorTag)) {
            if ("分析".equals(cognitiveLevel)) {
                knowledgeTip.put("type", "竞标策略分析");
                knowledgeTip.put("example", "基于对手报价和自身成本制定报价策略");
            }
        }
        result.getFactListFrame().put("knowledgeTip", knowledgeTip);
        // 补充延展规则的专业依据
        result.getFactListFrame().put("extendRule", "可基于" + majorTag + "专业教材、行业规范进行延展，不可偏离核心事实");
    }

    // 道具匹配：基于新OpenMAIC两层架构，优先匹配interactive_html
    private void matchTools(DemandAnalysisResult result, List<String> keywords) {
        // 构建匹配key：R+G组合+专业标签
        String gCodeStr = String.join("+", result.getGCodes());
        String key = result.getRCode() + "+" + gCodeStr + "+" + result.getMajorTag();
        List<String> tools = TOOL_MATCH_MAP.getOrDefault(key, new ArrayList<>());
        
        // 若未匹配到，按专业标签默认匹配（优先interactive_html）
        if (tools.isEmpty()) {
            switch (result.getMajorTag()) {
                case "医学":
                    tools = Arrays.asList("interactive_html(通用医疗仿真界面)", "reference_card(医疗规范)", "form(医疗记录表)");
                    break;
                case "工科":
                    tools = Arrays.asList("interactive_html(通用工程操作界面)", "flowchart(工程流程)", "record_table(工程数据)");
                    break;
                case "法学":
                    tools = Arrays.asList("interactive_html(法律辩论/裁判界面)", "document(法律条款)", "compare-table(论据对比)");
                    break;
                case "教育学":
                    tools = Arrays.asList("interactive_html(教学交互界面)", "document(课件)", "whiteboard(教学板书)");
                    break;
                default:
                    tools = Arrays.asList("interactive_html(通用交互界面)", "document(参考文档)", "whiteboard(交互白板)");
            }
        }
        
        // 补充interactive_html生成配置，供场景生成模块调用
        result.getFactListFrame().put("interactiveHtmlConfig", INTERACTIVE_HTML_CONFIG);
        result.setToolSuggest(tools);
    }

    // 生成事实清单基础框架（补充interactive_html配置关联）
    private void generateFactListFrame(DemandAnalysisResult result, DemandInput input) {
        Map<String, Object> frame = new HashMap<>();
        // 场景基础事实框架
        frame.put("sceneBase", new HashMap<String, String>() {{
            put("background", "待补充：" + input.getUserDemand() + "相关场景背景");
            put("time", "当前时间");
            put("location", "待补充：" + input.getUserRole() + "相关场景地点");
            put("purpose", input.getUserDemand());
            // 关联interactive_html场景适配说明
            put("interactiveSceneDesc", "待补充：" + input.getUserDemand() + "场景下interactive_html的交互需求（如操作步骤、参数要求）");
        }});
        // 角色专属事实框架
        frame.put("role专属", new HashMap<String, String>() {{
            put("roleName", input.getUserRole());
            put("position", result.getRCode());
            put("demand", "待补充：" + input.getUserRole() + "的核心诉求");
            put("knownInfo", "待补充：" + input.getUserRole() + "已知的专业信息和场景信息");
            put("unknownInfo", "待补充：" + input.getUserRole() + "未知的信息");
            put("interactivePermission", "待补充：" + input.getUserRole() + "在interactive_html中的操作权限（如参数调节、步骤执行）");
        }});
        // 互动边界事实框架
        frame.put("interactionBoundary", new HashMap<String, String>() {{
            put("forbiddenContent", "禁止提及实训、AI、系统等相关内容，禁止跳出人设");
            put("extendBoundary", result.getFactListFrame().get("extendRule").toString());
            // 补充interactive_html交互边界
            put("interactiveBoundary", "interactive_html操作需符合场景专业规范，禁止违规操作（如篡改参数、跳过核心步骤）");
        }});
        // 核心信息事实框架
        frame.put("coreInfo", new HashMap<String, String>() {{
            put("professionalKnowledge", result.getFactListFrame().get("knowledgeTip").toString());
            put("keyData", "待补充：场景相关的专业数据、证据等（供interactive_html调用）");
            put("interactiveParam", "待补充：interactive_html所需的核心参数（如医疗参数、工程参数）");
        }});
        // 延展规则事实框架
        frame.put("extendRule", new HashMap<String, String>() {{
            put("extendRange", "专业知识点的合理推导、场景细节的补充完善，interactive_html交互功能的合理延展");
            put("extendBasis", result.getFactListFrame().get("extendRule").toString());
            put("checkStandard", "贴合核心事实、符合" + result.getMajorTag() + "专业规范，interactive_html延展需符合生成要求");
        }});
        // 关联interactive_html生成配置
        frame.put("interactiveHtmlConfig", result.getFactListFrame().get("interactiveHtmlConfig"));
        result.setFactListFrame(frame);
    }
}

// 输入实体（不变）
class DemandInput {
    private String userDemand;
    private String userRole;
    private String majorTag;
    private String cognitiveLevel;
    // getter/setter省略
}

// 输出实体（不变）
class DemandAnalysisResult {
    private String rCode;
    private List<String> gCodes;
    private String cCode;
    private String majorTag;
    private String cognitiveLevel;
    private Map<String, Object> factListFrame;
    private List<String> toolSuggest;
    private boolean isValid;
    private String errorMsg;
    // getter/setter省略
}

```

```java
// 需求AI解构核心方法
public class DemandAIAnalyzer {
    // 专业标签库（可扩展）
    private static final Map<String, String> MAJOR_TAG_MAP = new HashMap<>() {{
        put("医生", "医学"); put("护士", "医学"); put("律师", "法学");
        put("竞标", "商科"); put("工程师", "工科"); put("教师", "教育学");
    }};
    // 布鲁姆认知层次匹配库
    private static final Map<String, String> COGNITIVE_MAP = new HashMap<>() {{
        put("基础", "记忆"); put("理解", "理解"); put("应用", "应用");
        put("分析", "分析"); put("评价", "评价"); put("创新", "创造");
    }};
    // 道具组件匹配库（关联R/G/C/专业标签）
    private static final Map<String, List<String>> TOOL_MATCH_MAP = new HashMap<>() {{
        put("R1+G4+医学", Arrays.asList("image-viewer", "whiteboard", "formula"));
        put("R2+G5+商科", Arrays.asList("doc-viewer", "compare-table", "timeline"));
        // 可扩展更多组合匹配规则
    }};

    // 核心解构方法
    public DemandAnalysisResult analyze(DemandInput input) {
        DemandAnalysisResult result = new DemandAnalysisResult();
        // 1. 提取关键词
        List<String> keywords = extractKeywords(input.getUserDemand(), input.getUserRole());
        // 2. 语义匹配R/G/C、专业标签、认知层次
        matchRGC(keywords, result, input);
        // 3. 组合合规性校验
        if (!checkCombinationValid(result)) {
            result.setValid(false);
            result.setErrorMsg("需求解构不合规：R/G/C组合违规，请调整需求（如强流程场景不可为对抗立场）");
            return result;
        }
        // 4. 教学适配：确定专业知识点和认知层次细节
        adaptTeaching(result, input);
        // 5. 道具建议：匹配OpenMAIC白名单组件
        matchTools(result);
        // 6. 生成事实清单框架
        generateFactListFrame(result, input);
        // 校验通过
        result.setValid(true);
        return result;
    }

    // 关键词提取方法
    private List<String> extractKeywords(String userDemand, String userRole) {
        List<String> keywords = new ArrayList<>();
        // 提取需求中的关键词
        keywords.addAll(Arrays.asList(userDemand.split("，|。| ")));
        // 提取角色中的专业关键词
        keywords.add(userRole);
        return keywords.stream().filter(k -> k.length() >= 2).distinct().collect(Collectors.toList());
    }

    // 语义匹配R/G/C、专业标签、认知层次
    private void matchRGC(List<String> keywords, DemandAnalysisResult result, DemandInput input) {
        // 匹配立场R
        if (keywords.contains("组队") || keywords.contains("协同") || keywords.contains("配合")) {
            result.setRCode("R1");
        } else if (keywords.contains("对抗") || keywords.contains("辩论") || keywords.contains("竞标")) {
            result.setRCode("R2");
        } else if (keywords.contains("裁判") || keywords.contains("考官") || keywords.contains("面试")) {
            result.setRCode("R3");
        } else if (keywords.contains("阵营") || keywords.contains("团队对抗")) {
            result.setRCode("R4");
        }
        // 匹配目标G（最多2个）
        List<String> gCodes = new ArrayList<>();
        if (keywords.contains("解决") || keywords.contains("修复") || keywords.contains("答疑")) {
            gCodes.add("G1");
        }
        if (keywords.contains("判断") || keywords.contains("评估") || keywords.contains("诊断")) {
            gCodes.add("G2");
        }
        if (keywords.contains("谈判") || keywords.contains("说服") || keywords.contains("授课")) {
            gCodes.add("G3");
        }
        if (keywords.contains("协作") || keywords.contains("执行") || keywords.contains("施工")) {
            gCodes.add("G4");
        }
        if (keywords.contains("竞争") || keywords.contains("取胜") || keywords.contains("争夺")) {
            gCodes.add("G5");
        }
        // 保留1~2个核心目标
        result.setGCodes(gCodes.size() > 2 ? gCodes.subList(0, 2) : gCodes);
        // 匹配约束C
        if (keywords.contains("流程") || keywords.contains("步骤") || keywords.contains("顺序")) {
            result.setCCode("C1");
        } else if (keywords.contains("规则") || keywords.contains("评分") || keywords.contains("胜负")) {
            result.setCCode("C2");
        } else {
            result.setCCode("C3");
        }
        // 匹配专业标签
        if (input.getMajorTag() != null && !input.getMajorTag().isEmpty()) {
            result.setMajorTag(input.getMajorTag());
        } else {
            for (Map.Entry<String, String> entry : MAJOR_TAG_MAP.entrySet()) {
                if (keywords.contains(entry.getKey())) {
                    result.setMajorTag(entry.getValue());
                    break;
                }
            }
            // 未识别到专业标签，默认设为“通用”
            if (result.getMajorTag() == null) {
                result.setMajorTag("通用");
            }
        }
        // 匹配认知层次
        if (input.getCognitiveLevel() != null && !input.getCognitiveLevel().isEmpty()) {
            result.setCognitiveLevel(input.getCognitiveLevel());
        } else {
            // 根据目标自动匹配
            if (result.getGCodes().contains("G1") || result.getGCodes().contains("G3")) {
                result.setCognitiveLevel("应用");
            } else if (result.getGCodes().contains("G2") || result.getGCodes().contains("G5")) {
                result.setCognitiveLevel("分析");
            } else if (result.getGCodes().contains("G4")) {
                result.setCognitiveLevel("理解");
            }
        }
    }

    // 组合合规性校验
    private boolean checkCombinationValid(DemandAnalysisResult result) {
        String rCode = result.getRCode();
        String cCode = result.getCCode();
        List<String> gCodes = result.getGCodes();
        // 约束1：C1仅可与R1、R4绑定
        if ("C1".equals(cCode) && !Arrays.asList("R1", "R4").contains(rCode)) {
            return false;
        }
        // 约束2：C2仅可与R2、R3、R4绑定
        if ("C2".equals(cCode) && !Arrays.asList("R2", "R3", "R4").contains(rCode)) {
            return false;
        }
        // 约束3：C3仅可与R1、R2绑定
        if ("C3".equals(cCode) && !Arrays.asList("R1", "R2").contains(rCode)) {
            return false;
        }
        // 约束4：G5仅可与R2、R4绑定
        if (gCodes.contains("G5") && !Arrays.asList("R2", "R4").contains(rCode)) {
            return false;
        }
        // 约束5：G4仅可与R1、R4绑定
        if (gCodes.contains("G4") && !Arrays.asList("R1", "R4").contains(rCode)) {
            return false;
        }
        // 约束6：G2与R3绑定时必配C2
        if (gCodes.contains("G2") && "R3".equals(rCode) && !"C2".equals(cCode)) {
            return false;
        }
        return true;
    }

    // 教学适配：补充专业知识点和认知层次细节
    private void adaptTeaching(DemandAnalysisResult result, DemandInput input) {
        String majorTag = result.getMajorTag();
        String cognitiveLevel = result.getCognitiveLevel();
        // 根据专业标签和认知层次，预设知识点类型（可扩展）
        Map<String, String> knowledgeTip = new HashMap<>();
        if ("医学".equals(majorTag)) {
            if ("记忆".equals(cognitiveLevel)) {
                knowledgeTip.put("type", "基础医学参数");
                knowledgeTip.put("example", "正常体温36.5~37.5℃");
            } else if ("应用".equals(cognitiveLevel)) {
                knowledgeTip.put("type", "诊疗流程与操作规范");
                knowledgeTip.put("example", "术后护理流程：生命体征监测→伤口护理→饮食指导");
            }
        } else if ("商科".equals(majorTag)) {
            if ("分析".equals(cognitiveLevel)) {
                knowledgeTip.put("type", "竞标策略分析");
                knowledgeTip.put("example", "基于对手报价和自身成本制定报价策略");
            }
        }
        result.getFactListFrame().put("knowledgeTip", knowledgeTip);
        // 补充延展规则的专业依据
        result.getFactListFrame().put("extendRule", "可基于" + majorTag + "专业教材、行业规范进行延展，不可偏离核心事实");
    }

    // 道具匹配：从OpenMAIC白名单中匹配适配组件
    private void matchTools(DemandAnalysisResult result) {
        String key = result.getRCode() + "+" + String.join("+", result.getGCodes()) + "+" + result.getMajorTag();
        List<String> tools = TOOL_MATCH_MAP.getOrDefault(key, new ArrayList<>());
        // 若未匹配到，按专业标签默认匹配
        if (tools.isEmpty()) {
            switch (result.getMajorTag()) {
                case "医学":
                    tools = Arrays.asList("image-viewer", "whiteboard", "formula");
                    break;
                case "工科":
                    tools = Arrays.asList("flowchart", "code-display", "image-viewer");
                    break;
                case "法学":
                    tools = Arrays.asList("doc-viewer", "compare-table", "timeline");
                    break;
                default:
                    tools = Arrays.asList("doc-viewer", "whiteboard");
            }
        }
        result.setToolSuggest(tools);
    }

    // 生成事实清单基础框架
    private void generateFactListFrame(DemandAnalysisResult result, DemandInput input) {
        Map<String, Object> frame = new HashMap<>();
        // 场景基础事实框架
        frame.put("sceneBase", new HashMap<String, String>() {{
            put("background", "待补充：" + input.getUserDemand() + "相关场景背景");
            put("time", "当前时间");
            put("location", "待补充：" + input.getUserRole() + "相关场景地点");
            put("purpose", input.getUserDemand());
        }});
        // 角色专属事实框架
        frame.put("role专属", new HashMap<String, String>() {{
            put("roleName", input.getUserRole());
            put("position", result.getRCode());
            put("demand", "待补充：" + input.getUserRole() + "的核心诉求");
            put("knownInfo", "待补充：" + input.getUserRole() + "已知的专业信息和场景信息");
            put("unknownInfo", "待补充：" + input.getUserRole() + "未知的信息");
        }});
        // 互动边界事实框架
        frame.put("interactionBoundary", new HashMap<String, String>() {{
            put("forbiddenContent", "禁止提及实训、AI、系统等相关内容，禁止跳出人设");
            put("extendBoundary", result.getFactListFrame().get("extendRule").toString());
        }});
        // 核心信息事实框架
        frame.put("coreInfo", new HashMap<String, String>() {{
            put("professionalKnowledge", result.getFactListFrame().get("knowledgeTip").toString());
            put("keyData", "待补充：场景相关的专业数据、证据等");
        }});
        // 延展规则事实框架
        frame.put("extendRule", new HashMap<String, String>() {{
            put("extendRange", "专业知识点的合理推导、场景细节的补充完善");
            put("extendBasis", result.getFactListFrame().get("extendRule").toString());
            put("checkStandard", "贴合核心事实、符合" + result.getMajorTag() + "专业规范");
        }});
        result.setFactListFrame(frame);
    }
}

// 输入实体
class DemandInput {
    private String userDemand;
    private String userRole;
    private String majorTag;
    private String cognitiveLevel;
    // getter/setter省略
}

// 输出实体
class DemandAnalysisResult {
    private String rCode;
    private List<String> gCodes;
    private String cCode;
    private String majorTag;
    private String cognitiveLevel;
    private Map<String, Object> factListFrame;
    private List<String> toolSuggest;
    private boolean isValid;
    private String errorMsg;
    // getter/setter省略
}

```

## 4.5 异常处理规则（新增教学与道具相关异常）

需求AI解构过程中，针对输入不合规、组合违规、专业适配异常、道具匹配异常等情况，制定以下异常处理规则，确保系统稳定运行，同时引导用户调整需求以贴合教学目标：

1. 输入异常：
                  userDemand为空或长度不足10字/超过50字：返回isValid=false，errorMsg=“请输入10~50字的实训需求，明确实训场景和目标”；

2. userRole为空或未明确专业身份：返回isValid=false，errorMsg=“请明确您在实训中扮演的角色（如外科医生、竞标团队成员），便于匹配专业场景和教学需求”；

3. 用户指定的majorTag、cognitiveLevel无效（如专业标签为“无效专业”，认知层次为“无效层次”）：返回isValid=false，errorMsg=“专业标签或认知层次无效，请选择有效选项（专业标签：医学/商科/法学/工科等；认知层次：记忆/理解/应用/分析/评价/创造）”。

需求AI解构过程中，针对输入不合规、组合违规、专业适配异常、道具匹配异常等情况，制定以下异常处理规则，确保系统稳定运行，同时引导用户调整需求以贴合教学目标；新增interactive_html相关异常处理，保障核心交互功能合规可用：

## 4.5 异常处理规则（新增interactive_html相关异常）

1. userRole为空或未明确专业身份：返回isValid=false，errorMsg=“请明确您在实训中扮演的角色（如外科医生、竞标团队成员），便于匹配专业场景和教学需求”；

2. 输入异常：
                  userDemand为空或长度不足10字/超过50字：返回isValid=false，errorMsg=“请输入10~50字的实训需求，明确实训场景和目标”；

3. 组合违规异常：
                  R/G/C组合不符合约束规则（如C1与R2绑定）：返回isValid=false，errorMsg=“R/G/C组合违规，建议调整需求（例：强流程场景不可为对抗立场，竞争场景不可为协同立场）”；

4. 用户指定的majorTag、cognitiveLevel无效（如专业标签为“无效专业”，认知层次为“无效层次”）：返回isValid=false，errorMsg=“专业标签或认知层次无效，请选择有效选项（专业标签：医学/商科/法学/工科等；认知层次：记忆/理解/应用/分析/评价/创造）”。

5. 教学适配异常：
                  无法根据userRole识别专业标签（如角色为“工作人员”，无明确专业指向）：返回isValid=true，majorTag设为“通用”，factListFrame中知识知识点设为“通用职业技能”，同时提示“未识别到明确专业标签，按通用场景适配教学需求，可手动指定专业标签优化适配效果”；

6. G目标数量超过2个：自动保留前2个核心目标，返回warning提示“核心目标数量超过2个，已保留最贴合需求的2个目标”，不影响isValid状态。

7. 道具匹配异常（新增interactive_html相关）：
                  未匹配到任何适配道具组件（极端场景）：返回isValid=true，toolSuggest设为默认道具（interactive_html(通用交互界面)、document、whiteboard），提示“未匹配到专属道具，已适配通用道具，可调整场景或专业标签优化道具匹配”；

8. 认知层次与场景不匹配（如基础场景指定“创造”层次）：自动调整认知层次为适配层级，返回warning提示“认知层次与场景不匹配，已自动调整为XX层次，可手动指定符合场景的认知层次”。

9. 场景需求无法适配interactive_html（极端场景）：返回isValid=true，toolSuggest替换为适配的非交互类道具，提示“当前场景暂无法适配interactive_html，已适配其他贴合场景的道具，可调整场景需求实现高交互实训”；

10. 用户手动指定的道具组件超出OpenMAIC两层架构白名单：返回isValid=false，errorMsg=“指定的道具组件无效，仅可选择白名单内组件（遵循5种工具能力类型、14种渲染类型，含interactive_html）”；

## 4.6 测试用例（覆盖新道具架构，突出interactive_html）

1. 未明确interactive_html交互需求：返回warning提示“请补充场景交互需求（如操作步骤、参数要求），以便优化interactive_html生成效果，提升实训交互性”。

|测试用例ID|输入参数|预期输出|测试目的|
|---|---|---|---|
|TA-001|userDemand：“模拟外科医生协同完成腹腔镜手术”；userRole：“外科医生”；majorTag：“医学”；cognitiveLevel：“应用”|rCode=R1，gCodes=[G4]，cCode=C1；majorTag=医学；cognitiveLevel=应用；toolSuggest=[interactive_html(手术操作面板), reference_card(操作规范), flowchart(手术流程), calculator(参数计算)]；isValid=true|验证协同+强流程+医学场景，interactive_html优先匹配及道具适配合理性|
|TA-002|userDemand：“模拟律师进行法庭辩论，争夺胜诉”；userRole：“律师”；majorTag：“法学”；cognitiveLevel：“分析”|rCode=R2，gCodes=[G5, G3]，cCode=C2；majorTag=法学；cognitiveLevel=分析；toolSuggest=[interactive_html(辩论计分面板), document(证据文档), compare-table(论据对比), whiteboard(辩论梳理)]；isValid=true|验证对抗+强规则+法学场景，interactive_html适配及交互逻辑合理性|
|TA-003|userDemand：“练谈判”；userRole：“工作人员”；majorTag：“无效”；cognitiveLevel：“创造”|isValid=false；errorMsg=“专业标签无效，认知层次与场景不匹配”|验证输入异常、教学适配异常的处理逻辑|
|TA-004|userDemand：“模拟考官考核应聘者专业能力”；userRole：“考官”；majorTag：“商科”；cognitiveLevel：“评价”|rCode=R3，gCodes=[G2]，cCode=C2；majorTag=商科；cognitiveLevel=评价；toolSuggest=[interactive_html(考核评分面板), document(评估标准), form(评分表), chart(评估数据)]；isValid=true|验证中立+强规则+商科场景，interactive_html适配及教学考察适配性|
|TA-005|userDemand：“组队完成工程施工，对抗另一团队”；userRole：“工程师”；majorTag：“工科”；cognitiveLevel：“应用”|rCode=R4，gCodes=[G4, G5]，cCode=C1；majorTag=工科；cognitiveLevel=应用；toolSuggest=[interactive_html(工程操作仿真), flowchart(工程流程), record_table(工程数据), code-display(工程代码)]；isValid=true|验证混合阵营+强流程+工科场景，interactive_html核心适配及多道具搭配合理性|
|TA-006||||
1. 组合违规异常：
                  R/G/C组合不符合约束规则（如C1与R2绑定）：返回isValid=false，errorMsg=“R/G/C组合违规，建议调整需求（例：强流程场景不可为对抗立场，竞争场景不可为协同立场）”；

2. G目标数量超过2个：自动保留前2个核心目标，返回warning提示“核心目标数量超过2个，已保留最贴合需求的2个目标”，不影响isValid状态。

3. 教学适配异常：
                  无法根据userRole识别专业标签（如角色为“工作人员”，无明确专业指向）：返回isValid=true，majorTag设为“通用”，factListFrame中知识知识点设为“通用职业技能”，同时提示“未识别到明确专业标签，按通用场景适配教学需求，可手动指定专业标签优化适配效果”；

4. 认知层次与场景不匹配（如基础场景指定“创造”层次）：自动调整认知层次为适配层级，返回warning提示“认知层次与场景不匹配，已自动调整为XX层次，可手动指定符合场景的认知层次”。

5. 道具匹配异常：
                  未匹配到任何适配道具组件（极端场景）：返回isValid=true，toolSuggest设为默认道具（doc-viewer、whiteboard），提示“未匹配到专属道具，已适配通用道具，可调整场景或专业标签优化道具匹配”；

6. 用户手动指定的道具组件超出OpenMAIC白名单：返回isValid=false，errorMsg=“指定的道具组件无效，仅可选择白名单内组件（doc-viewer、code-display等10种）”。

## 4.6 测试用例（覆盖教学与道具适配）

|测试用例ID|输入参数|预期输出|测试目的|
|---|---|---|---|
|TA-001|userDemand：“模拟外科医生协同完成腹腔镜手术”；userRole：“外科医生”；majorTag：“医学”；cognitiveLevel：“应用”|rCode=R1，gCodes=[G4]，cCode=C1；majorTag=医学；cognitiveLevel=应用；toolSuggest=[image-viewer, whiteboard, formula]；isValid=true|验证协同+强流程+医学场景的解构、教学适配与道具匹配|
|TA-002|userDemand：“模拟律师进行法庭辩论，争夺胜诉”；userRole：“律师”；majorTag：“法学”；cognitiveLevel：“分析”|rCode=R2，gCodes=[G5, G3]，cCode=C2；majorTag=法学；cognitiveLevel=分析；toolSuggest=[doc-viewer, compare-table, timeline]；isValid=true|验证对抗+强规则+法学场景的解构、教学适配与道具匹配|
|TA-003|userDemand：“练谈判”；userRole：“工作人员”；majorTag：“无效”；cognitiveLevel：“创造”|isValid=false；errorMsg=“专业标签无效，认知层次与场景不匹配”|验证输入异常、教学适配异常的处理逻辑|
|TA-004|userDemand：“模拟考官考核应聘者专业能力”；userRole：“考官”；majorTag：“商科”；cognitiveLevel：“评价”|rCode=R3，gCodes=[G2]，cCode=C2；majorTag=商科；cognitiveLevel=评价；toolSuggest=[doc-viewer, form, chart]；isValid=true|验证中立+强规则+商科场景的解构、教学适配与道具匹配|
|TA-005|userDemand：“组队完成工程施工，对抗另一团队”；userRole：“工程师”；majorTag：“工科”；cognitiveLevel：“应用”|rCode=R4，gCodes=[G4, G5]，cCode=C1；majorTag=工科；cognitiveLevel=应用；toolSuggest=[flowchart, code-display, image-viewer]；isValid=true|验证混合阵营+强流程+工科场景的解构、教学适配与道具匹配|
> （注：文档部分内容可能由 AI 生成）