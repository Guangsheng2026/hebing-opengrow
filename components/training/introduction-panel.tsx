'use client';

import { ScenarioIntroduction, TrainingTask } from '@/lib/training/types';
import { cn } from '@/lib/utils';

/**
 * 内涵展示面板
 * 
 * v2.0 新增：结构化展示实训内涵数据
 * 用于在任务面板中展示任务的定位、目标、动机、引导、评估和角色交互信息
 */

interface IntroductionPanelProps {
  /** 场景开场介绍数据 */
  introduction?: ScenarioIntroduction;
  /** 当前任务 */
  currentTask?: TrainingTask;
  /** 展示模式 */
  mode: 'introduction' | 'task';
  /** 是否展开 */
  defaultExpanded?: boolean;
  /** 样式类 */
  className?: string;
}

/**
 * 场景介绍面板
 */
function SceneIntroductionPanel({ introduction }: { introduction: ScenarioIntroduction }) {
  const { sceneContext, studentProfile, npcProfiles, taskMotivation, learningObjectives, taskBreakdown, guidance } = introduction;

  return (
    <div className="space-y-6">
      {/* 场景设定 */}
      {sceneContext && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">场景设定</h3>
          <div className="bg-muted/30 rounded-lg p-4 space-y-3">
            {sceneContext.time && (
              <div>
                <div className="flex items-start gap-2">
                  <span className="text-xs text-muted-foreground shrink-0">时间：</span>
                  <span className="text-sm font-medium">{sceneContext.time.label}</span>
                </div>
                {sceneContext.time.description && (
                  <p className="text-xs text-muted-foreground mt-0.5 ml-6">{sceneContext.time.description}</p>
                )}
              </div>
            )}
            {sceneContext.location && (
              <div>
                <div className="flex items-start gap-2">
                  <span className="text-xs text-muted-foreground shrink-0">地点：</span>
                  <span className="text-sm font-medium">{sceneContext.location.label}</span>
                </div>
                {sceneContext.location.description && (
                  <p className="text-xs text-muted-foreground mt-0.5 ml-6">{sceneContext.location.description}</p>
                )}
              </div>
            )}
            {sceneContext.event && (
              <div>
                <div className="flex items-start gap-2">
                  <span className="text-xs text-muted-foreground shrink-0">事件：</span>
                  <div className="flex-1">
                    <span className="text-sm">{sceneContext.event.summary}</span>
                    {sceneContext.event.urgency && (
                      <span className={cn(
                        'ml-2 text-xs px-1.5 py-0.5 rounded',
                        sceneContext.event.urgency === 'high' ? 'bg-destructive/10 text-destructive' :
                        sceneContext.event.urgency === 'medium' ? 'bg-amber-500/10 text-amber-600' :
                        'bg-muted text-muted-foreground'
                      )}>
                        {sceneContext.event.urgency === 'high' ? '紧急' :
                         sceneContext.event.urgency === 'medium' ? '中等' : '一般'}
                      </span>
                    )}
                  </div>
                </div>
                {sceneContext.event.background && (
                  <p className="text-xs text-muted-foreground mt-0.5 ml-6">{sceneContext.event.background}</p>
                )}
              </div>
            )}
            {sceneContext.atmosphere && (
              <div className="flex items-start gap-2">
                <span className="text-xs text-muted-foreground shrink-0">氛围：</span>
                <span className="text-sm">{sceneContext.atmosphere.visual || sceneContext.atmosphere.emotional}</span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 学生角色 */}
      {studentProfile && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">你的角色</h3>
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 space-y-2">
            {studentProfile.identity && (
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-medium">{studentProfile.identity.title}</span>
                  <span className="text-xs text-muted-foreground">{studentProfile.identity.level}</span>
                </div>
                {studentProfile.identity.description && (
                  <p className="text-sm text-muted-foreground mt-1">{studentProfile.identity.description}</p>
                )}
              </div>
            )}
            {studentProfile.responsibilities && studentProfile.responsibilities.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {studentProfile.responsibilities.map((resp, index) => (
                  <span key={index} className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded">
                    {resp}
                  </span>
                ))}
              </div>
            )}
            {studentProfile.backstory && (
              <p className="text-xs text-muted-foreground mt-2 pt-2 border-t border-primary/10">
                {studentProfile.backstory}
              </p>
            )}
          </div>
        </section>
      )}

      {/* NPC 角色 */}
      {npcProfiles && npcProfiles.length > 0 && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">NPC 角色</h3>
          <div className="space-y-2">
            {npcProfiles.map((npc, index) => (
              <div key={index} className="bg-muted/30 rounded-lg p-3">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm">{npc.name}</span>
                  <span className="text-xs text-muted-foreground">{npc.role}</span>
                </div>
                {npc.firstImpression && (
                  <p className="text-xs text-muted-foreground mt-1">{npc.firstImpression}</p>
                )}
                {npc.emotion && (
                  <div className="flex items-center gap-1 mt-1">
                    <span className="text-xs text-muted-foreground">情绪：</span>
                    <span className="text-xs">{npc.emotion}</span>
                  </div>
                )}
                {npc.demand && (
                  <div className="flex items-center gap-1 mt-1">
                    <span className="text-xs text-muted-foreground">诉求：</span>
                    <span className="text-xs">{npc.demand}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 任务动机 */}
      {taskMotivation && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">任务动机</h3>
          <div className="bg-muted/30 rounded-lg p-4 space-y-3">
            {taskMotivation.businessContext && (
              <div>
                <span className="text-xs text-primary font-medium">{taskMotivation.businessContext.title}</span>
                <p className="text-sm text-muted-foreground mt-1">{taskMotivation.businessContext.description}</p>
                {taskMotivation.businessContext.data && (
                  <div className="flex gap-4 mt-2">
                    {taskMotivation.businessContext.data.satisfactionRate && (
                      <span className="text-xs text-muted-foreground">
                        满意度：{taskMotivation.businessContext.data.satisfactionRate}
                      </span>
                    )}
                    {taskMotivation.businessContext.data.revenueImpact && (
                      <span className="text-xs text-muted-foreground">
                        营收影响：{taskMotivation.businessContext.data.revenueImpact}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
            {taskMotivation.personalImpact && (
              <div className="space-y-2">
                {taskMotivation.personalImpact.positive && taskMotivation.personalImpact.positive.length > 0 && (
                  <div>
                    <span className="text-xs text-muted-foreground">正面影响</span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {taskMotivation.personalImpact.positive.map((item, index) => (
                        <span key={index} className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded">
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {taskMotivation.personalImpact.negative && taskMotivation.personalImpact.negative.length > 0 && (
                  <div>
                    <span className="text-xs text-muted-foreground">负面影响</span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {taskMotivation.personalImpact.negative.map((item, index) => (
                        <span key={index} className="text-xs bg-destructive/10 text-destructive px-2 py-0.5 rounded">
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 学习目标 */}
      {learningObjectives && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">学习目标</h3>
          <div className="space-y-3">
            {learningObjectives.coreSkills && learningObjectives.coreSkills.length > 0 && (
              <div className="bg-muted/30 rounded-lg p-3">
                <span className="text-xs text-muted-foreground">核心能力</span>
                <div className="mt-1 space-y-1">
                  {learningObjectives.coreSkills.map((skill, index) => (
                    <div key={index} className="flex items-start gap-2">
                      <span className={cn(
                        'text-xs px-1.5 py-0.5 rounded shrink-0',
                        skill.level === 'mastery' ? 'bg-primary/20 text-primary' :
                        skill.level === 'application' ? 'bg-amber-500/10 text-amber-600' :
                        'bg-muted text-muted-foreground'
                      )}>
                        {skill.level === 'mastery' ? '精通' : skill.level === 'application' ? '应用' : '认知'}
                      </span>
                      <div>
                        <span className="text-sm">{skill.skill}</span>
                        {skill.realWorldApplication && (
                          <p className="text-xs text-muted-foreground">{skill.realWorldApplication}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {learningObjectives.successCriteria && (
              <div className="grid grid-cols-2 gap-2">
                {learningObjectives.successCriteria.quantitative && learningObjectives.successCriteria.quantitative.length > 0 && (
                  <div className="bg-primary/5 border border-primary/20 rounded-lg p-2">
                    <span className="text-xs text-primary font-medium">定量标准</span>
                    <ul className="mt-1 space-y-0.5">
                      {learningObjectives.successCriteria.quantitative.map((item, index) => (
                        <li key={index} className="text-xs text-primary/80">{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {learningObjectives.successCriteria.qualitative && learningObjectives.successCriteria.qualitative.length > 0 && (
                  <div className="bg-primary/5 border border-primary/20 rounded-lg p-2">
                    <span className="text-xs text-primary font-medium">定性标准</span>
                    <ul className="mt-1 space-y-0.5">
                      {learningObjectives.successCriteria.qualitative.map((item, index) => (
                        <li key={index} className="text-xs text-primary/80">{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            {learningObjectives.knowledgePoints && learningObjectives.knowledgePoints.length > 0 && (
              <div className="bg-muted/30 rounded-lg p-3">
                <span className="text-xs text-muted-foreground">知识要点</span>
                <div className="flex flex-wrap gap-1 mt-1">
                  {learningObjectives.knowledgePoints.map((point, index) => (
                    <span key={index} className="text-xs bg-muted px-2 py-0.5 rounded">
                      {point}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 任务分解 */}
      {taskBreakdown && taskBreakdown.length > 0 && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">任务流程</h3>
          <div className="space-y-2">
            {taskBreakdown.map((task, index) => (
              <div key={index} className="flex items-start gap-3">
                <span className="flex items-center justify-center w-5 h-5 rounded-full bg-primary/10 text-xs text-primary shrink-0">
                  {task.phase}
                </span>
                <div className="flex-1">
                  <span className="text-sm font-medium">{task.title}</span>
                  {task.objective && (
                    <p className="text-xs text-muted-foreground mt-0.5">{task.objective}</p>
                  )}
                  {task.hints && task.hints.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {task.hints.map((hint, hintIndex) => (
                        <span key={hintIndex} className="text-xs bg-primary/5 text-primary/80 px-1.5 py-0.5 rounded">
                          💡 {hint}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 引导配置 */}
      {guidance && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">引导配置</h3>
          <div className="bg-muted/30 rounded-lg p-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="flex items-center gap-1">
                <span className={cn('w-2 h-2 rounded-full', guidance.showTaskHints ? 'bg-primary' : 'bg-muted')} />
                <span className="text-xs">任务提示</span>
              </div>
              <div className="flex items-center gap-1">
                <span className={cn('w-2 h-2 rounded-full', guidance.showKnowledgeCards ? 'bg-primary' : 'bg-muted')} />
                <span className="text-xs">知识卡片</span>
              </div>
              <div className="flex items-center gap-1">
                <span className={cn('w-2 h-2 rounded-full', guidance.showRealtimeFeedback ? 'bg-primary' : 'bg-muted')} />
                <span className="text-xs">实时反馈</span>
              </div>
            </div>
            {guidance.feedbackDelay > 0 && (
              <p className="text-xs text-muted-foreground mt-2">
                反馈延迟：{guidance.feedbackDelay}ms
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * 任务内涵面板
 */
function TaskConnotationPanel({ task }: { task: TrainingTask }) {
  const { positioning, objective, motivation, guidance, evaluation, npcBehavior } = task;

  const getPositioningLabel = (type: string) => {
    const labels: Record<string, string> = {
      opening: '开场任务',
      core: '核心任务',
      checkpoint: '检查点',
      challenge: '挑战任务',
      closing: '收尾任务',
    };
    return labels[type] || type;
  };

  return (
    <div className="space-y-5">
      {/* 任务定位 */}
      {positioning && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">
            任务 {positioning.sequence + 1} · {getPositioningLabel(positioning.type)}
          </h3>
        </section>
      )}

      {/* 任务目标 */}
      {objective && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">任务目标</h3>
          <div className="bg-muted/30 rounded-lg p-4 space-y-3">
            {objective.immediate && (
              <div>
                <span className="text-xs text-primary font-medium">立即目标</span>
                <p className="text-sm mt-1">{objective.immediate}</p>
              </div>
            )}
            {objective.intermediate && objective.intermediate.length > 0 && (
              <div>
                <span className="text-xs text-muted-foreground">中间目标</span>
                <div className="flex flex-wrap gap-1 mt-1">
                  {objective.intermediate.map((item, index) => (
                    <span key={index} className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded">
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {objective.ultimate && (
              <div>
                <span className="text-xs text-muted-foreground">最终目标</span>
                <p className="text-sm mt-1">{objective.ultimate}</p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 任务动机 */}
      {motivation && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">为什么重要</h3>
          <div className="space-y-3">
            <div className="bg-muted/30 rounded-lg p-3">
              <span className="text-xs text-muted-foreground">重要性</span>
              <p className="text-sm mt-1">{motivation.importance}</p>
            </div>
            {motivation.consequences && motivation.consequences.length > 0 && (
              <div className="bg-destructive/5 border border-destructive/20 rounded-lg p-3">
                <span className="text-xs text-destructive">做不好会怎样</span>
                <ul className="mt-1 space-y-0.5">
                  {motivation.consequences.map((item, index) => (
                    <li key={index} className="text-sm text-destructive/80 flex items-start gap-1">
                      <span>⚠️</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {motivation.benefits && motivation.benefits.length > 0 && (
              <div className="bg-primary/5 border border-primary/20 rounded-lg p-3">
                <span className="text-xs text-primary">做好了会怎样</span>
                <ul className="mt-1 space-y-0.5">
                  {motivation.benefits.map((item, index) => (
                    <li key={index} className="text-sm text-primary/80 flex items-start gap-1">
                      <span>✨</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 引导 */}
      {guidance && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">怎么做</h3>
          <div className="space-y-3">
            {guidance.correctApproach && guidance.correctApproach.length > 0 && (
              <div className="bg-primary/5 border border-primary/20 rounded-lg p-3">
                <span className="text-xs text-primary font-medium">正确做法</span>
                <ul className="mt-1 space-y-0.5">
                  {guidance.correctApproach.map((item, index) => (
                    <li key={index} className="text-sm text-primary/80 flex items-start gap-1">
                      <span>✓</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {guidance.commonMistakes && guidance.commonMistakes.length > 0 && (
              <div className="bg-destructive/5 border border-destructive/20 rounded-lg p-3">
                <span className="text-xs text-destructive font-medium">常见错误</span>
                <ul className="mt-1 space-y-0.5">
                  {guidance.commonMistakes.map((item, index) => (
                    <li key={index} className="text-sm text-destructive/80 flex items-start gap-1">
                      <span>✗</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {guidance.knowledgeCards && guidance.knowledgeCards.length > 0 && (
              <div className="bg-muted/30 rounded-lg p-3">
                <span className="text-xs text-muted-foreground font-medium">知识卡片</span>
                <div className="mt-2 space-y-2">
                  {guidance.knowledgeCards.map((card, index) => (
                    <div key={index} className="border-l-2 border-primary/30 pl-2">
                      <span className="text-xs font-medium">{card.title}</span>
                      <p className="text-xs text-muted-foreground mt-0.5">{card.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 评估标准 */}
      {evaluation && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">评估标准</h3>
          <div className="space-y-3">
            {evaluation.quantitative && evaluation.quantitative.length > 0 && (
              <div className="bg-muted/30 rounded-lg p-3">
                <span className="text-xs text-muted-foreground font-medium">定量标准</span>
                <div className="mt-1 space-y-1">
                  {evaluation.quantitative.map((item, index) => (
                    <div key={index} className="flex items-center justify-between text-sm">
                      <span>{item.metric}</span>
                      <span className="text-primary">{item.target}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {evaluation.qualitative && evaluation.qualitative.length > 0 && (
              <div className="bg-muted/30 rounded-lg p-3">
                <span className="text-xs text-muted-foreground font-medium">定性标准</span>
                <div className="mt-1 space-y-1">
                  {evaluation.qualitative.map((item, index) => (
                    <div key={index}>
                      <span className="text-sm">{item.dimension}</span>
                      <div className="flex flex-wrap gap-1 mt-0.5">
                        {item.indicators.map((indicator, i) => (
                          <span key={i} className="text-xs bg-muted px-1.5 py-0.5 rounded">{indicator}</span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {evaluation.successIndicators && evaluation.successIndicators.length > 0 && (
              <div className="bg-primary/5 border border-primary/20 rounded-lg p-3">
                <span className="text-xs text-primary font-medium">成功标志</span>
                <ul className="mt-1 space-y-0.5">
                  {evaluation.successIndicators.map((item, index) => (
                    <li key={index} className="text-sm text-primary/80 flex items-start gap-1">
                      <span>🎯</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {evaluation.failureIndicators && evaluation.failureIndicators.length > 0 && (
              <div className="bg-destructive/5 border border-destructive/20 rounded-lg p-3">
                <span className="text-xs text-destructive font-medium">失败标志</span>
                <ul className="mt-1 space-y-0.5">
                  {evaluation.failureIndicators.map((item, index) => (
                    <li key={index} className="text-sm text-destructive/80 flex items-start gap-1">
                      <span>⚠️</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 角色交互 */}
      {npcBehavior && (
        <section>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">角色交互</h3>
          <div className="bg-muted/30 rounded-lg p-3 space-y-2">
            {npcBehavior.initialEmotion && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">NPC 情绪：</span>
                <span className="text-sm">{npcBehavior.initialEmotion}</span>
              </div>
            )}
            {npcBehavior.npcGoal && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">NPC 目标：</span>
                <span className="text-sm">{npcBehavior.npcGoal}</span>
              </div>
            )}
            {npcBehavior.expectedStudentBehavior && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">期望行为：</span>
                <span className="text-sm">{npcBehavior.expectedStudentBehavior}</span>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

export function IntroductionPanel({
  introduction,
  currentTask,
  mode,
  defaultExpanded = true,
  className,
}: IntroductionPanelProps) {
  return (
    <div className={cn('rounded-lg', className)}>
      {mode === 'introduction' && introduction && (
        <SceneIntroductionPanel introduction={introduction} />
      )}
      {mode === 'task' && currentTask && (
        <TaskConnotationPanel task={currentTask} />
      )}
    </div>
  );
}

export default IntroductionPanel;
