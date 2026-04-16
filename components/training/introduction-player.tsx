'use client';

import { useState, useEffect, useRef } from 'react';
import { ScenarioIntroduction } from '@/lib/training/types';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { BookOpen, ChevronDown, Minimize2 } from 'lucide-react';

/**
 * 开场介绍播放器
 * 
 * 在实训开始时播放，帮助学生快速进入角色
 * 
 * v4.1: 支持最小化，实训过程中可随时重新打开查看
 * - 点击"跳过"最小化为页面顶部小按钮
 * - 点击顶部小按钮可重新展开，支持滚动查看全文
 */

interface IntroductionPlayerProps {
  introduction: ScenarioIntroduction;
  onComplete: () => void;
  onMinimize?: () => void;
  autoPlay?: boolean;
}

export function IntroductionPlayer({
  introduction,
  onComplete,
  onMinimize,
  autoPlay = true,
}: IntroductionPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isMinimized, setIsMinimized] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  
  // 兼容旧版 sections 格式和新版 v2.0 格式
  const sections = (introduction as any).sections;
  const sceneContext = introduction.sceneContext;
  const studentProfile = introduction.studentProfile;
  const npcProfiles = introduction.npcProfiles;
  const taskMotivation = introduction.taskMotivation;
  const learningObjectives = introduction.learningObjectives;
  const hasDetailedInfo = !!(sections || sceneContext);
  
  // 是否有音频
  const hasAudio = introduction.audio?.url && !introduction.audio.url.startsWith('data:');
  
  // 自动播放
  useEffect(() => {
    if (autoPlay && !introduction.played && !isMinimized) {
      setIsPlaying(true);
    }
  }, [autoPlay, introduction.played, isMinimized]);
  
  // 播放音频
  useEffect(() => {
    if (isPlaying && hasAudio && audioRef.current) {
      audioRef.current.play().catch(() => {
        // 自动播放可能被浏览器阻止
      });
    }
  }, [isPlaying, hasAudio]);
  
  // 音频进度更新
  const handleTimeUpdate = () => {
    if (audioRef.current) {
      const { currentTime, duration } = audioRef.current;
      setProgress((currentTime / duration) * 100);
    }
  };
  
  // 音频播放结束
  const handleEnded = () => {
    setIsPlaying(false);
  };
  
  // 最小化介绍
  const handleMinimize = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    setIsMinimized(true);
    onMinimize?.();
  };

  // 重新展开
  const handleExpand = () => {
    setIsMinimized(false);
  };
  
  // 开始实训
  const handleStart = () => {
    setIsPlaying(false);
    setIsMinimized(false);
    onComplete();
  };
  
  // 如果已经播放过且非最小化状态，不显示
  // 注意：page.tsx 传入 played: false 确保始终可显示
  // 最小化状态由 isMinimized 控制

  // ========================================
  // 最小化状态：顶部小按钮
  // ========================================
  if (isMinimized) {
    return (
      <button
        onClick={handleExpand}
        className={cn(
          'fixed top-3 left-1/2 -translate-x-1/2 z-40',
          'flex items-center gap-1.5 px-3 py-1.5',
          'rounded-full shadow-lg',
          'bg-black/60 backdrop-blur-md',
          'border border-white/10',
          'text-white/80 hover:text-white hover:bg-black/70',
          'text-xs font-medium',
          'transition-all duration-200',
          'hover:scale-105',
        )}
      >
        <BookOpen className="h-3.5 w-3.5" />
        <span>场景介绍</span>
        <ChevronDown className="h-3 w-3" />
      </button>
    );
  }

  // ========================================
  // 展开状态：全屏介绍
  // ========================================
  return (
    <div className={cn(
      'fixed inset-0 z-50',
      'bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900',
      'flex flex-col',
      'transition-opacity duration-500',
      isPlaying ? 'opacity-100' : 'opacity-100'
    )}>
      {/* 背景图片 */}
      {introduction.overviewImage?.url && (
        <div className="absolute inset-0">
          <Image
            src={introduction.overviewImage.url}
            alt="场景概览"
            fill
            className="object-cover opacity-30"
            unoptimized
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/50 to-transparent" />
        </div>
      )}
      
      {/* 顶部操作栏 */}
      <div className="relative z-10 flex items-center justify-between px-6 py-3 shrink-0">
        <h1 className="text-xl md:text-2xl font-bold text-white">
          场景介绍
        </h1>
        <div className="flex items-center gap-2">
          <button
            onClick={handleMinimize}
            className={cn(
              'flex items-center gap-1 px-3 py-1.5 rounded-lg',
              'bg-white/10 hover:bg-white/20',
              'text-white/60 hover:text-white text-sm',
              'transition-colors'
            )}
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">收起</span>
          </button>
          <button
            onClick={handleStart}
            className={cn(
              'px-3 py-1.5 rounded-lg',
              'bg-white/10 hover:bg-white/20',
              'text-white/60 hover:text-white text-sm',
              'transition-colors'
            )}
          >
            跳过
          </button>
        </div>
      </div>

      {/* 可滚动内容区域 */}
      <div 
        ref={scrollContainerRef}
        className="relative z-10 flex-1 overflow-y-auto px-6 pb-6"
      >
        <div className="max-w-4xl mx-auto">
          {/* 介绍文本 */}
          <div 
            ref={textRef}
            className="bg-black/40 backdrop-blur-sm rounded-2xl p-6 md:p-8 mb-6"
          >
            <p className="text-lg md:text-xl text-white leading-relaxed whitespace-pre-wrap">
              {introduction.text}
            </p>
          </div>
          
          {/* 结构化信息（可展开） */}
          {hasDetailedInfo && (
          <details className="bg-black/30 backdrop-blur-sm rounded-xl mb-6 group" open>
            <summary className="px-6 py-4 cursor-pointer text-white/80 hover:text-white flex items-center gap-2">
              <svg 
                className="w-5 h-5 transition-transform group-open:rotate-90" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
              查看详细信息
            </summary>
            
            <div className="px-6 pb-6 space-y-4">
              {/* 场景背景 */}
              <InfoSection title="场景背景">
                <div className="text-white/90 space-y-1">
                  {sceneContext ? (
                    <>
                      <p>时间：{sceneContext.time?.label || '未设定'}</p>
                      <p>地点：{sceneContext.location?.label || '未设定'}</p>
                      <p>事件：{sceneContext.event?.summary || '未设定'}</p>
                    </>
                  ) : sections?.background ? (
                    <>
                      <p>时间：{sections.background.time || '未设定'}</p>
                      <p>地点：{sections.background.location || '未设定'}</p>
                      <p>事件：{sections.background.event || '未设定'}</p>
                    </>
                  ) : (
                    <p className="text-white/60">暂无场景背景信息</p>
                  )}
                </div>
              </InfoSection>
              
              {/* 角色介绍 */}
              <InfoSection title="角色介绍">
                <div className="grid gap-3">
                  {npcProfiles && npcProfiles.length > 0 ? (
                    npcProfiles.map((char, i) => (
                      <div key={i} className="bg-white/5 rounded-lg p-3">
                        <div className="flex items-center gap-2 mb-1">
                          {char.gender && (
                            <span className="text-xs px-1.5 py-0.5 rounded bg-white/10 text-white/60">
                              {char.gender === 'male' ? '男' : char.gender === 'female' ? '女' : ''}
                            </span>
                          )}
                          <span className="font-medium text-white/95">{char.name}</span>
                          <span className="text-white/40">·</span>
                          <span className="text-white/70 text-sm">{char.role}</span>
                        </div>
                        {char.personality && (
                          <p className="text-white/70 text-sm">性格：{char.personality}</p>
                        )}
                        {char.expression && (
                          <p className="text-white/60 text-sm">表情：{char.expression}</p>
                        )}
                        {char.demand && (
                          <p className="text-white/70 text-sm">诉求：{char.demand}</p>
                        )}
                        {char.bottomLine && (
                          <p className="text-white/50 text-xs">底线：{char.bottomLine}</p>
                        )}
                        {char.firstImpression && !char.personality && (
                          <p className="text-white/60 text-sm mt-1">{char.firstImpression}</p>
                        )}
                      </div>
                    ))
                  ) : sections?.characters && sections.characters.length > 0 ? (
                    sections.characters.map((char: any, i: number) => (
                      <div key={i} className="bg-white/5 rounded-lg p-3">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium text-white/95">{char.name}</span>
                          <span className="text-white/40">·</span>
                          <span className="text-white/70 text-sm">{char.roleName}</span>
                        </div>
                        <p className="text-white/60 text-sm">{char.responsibility}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-white/60">暂无角色信息</p>
                  )}
                </div>
              </InfoSection>
              
              {/* 学生角色 */}
              <InfoSection title="你的角色">
                <div className="text-white/90">
                  {studentProfile ? (
                    <>
                      <p className="font-medium mb-2">{studentProfile.identity?.title || studentProfile.identity?.description || '未设定'}</p>
                      {studentProfile.responsibilities && studentProfile.responsibilities.length > 0 && (
                        <ul className="list-disc list-inside text-white/70 text-sm space-y-1">
                          {studentProfile.responsibilities.map((r: string, i: number) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      )}
                    </>
                  ) : sections?.studentRole ? (
                    <>
                      <p className="font-medium mb-2">{sections.studentRole.identity}</p>
                      <ul className="list-disc list-inside text-white/70 text-sm space-y-1">
                        {sections.studentRole.responsibilities?.map((r: string, i: number) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="text-white/60">暂无角色信息</p>
                  )}
                </div>
              </InfoSection>
              
              {/* 阶段目标 */}
              <InfoSection title="阶段目标">
                <div className="text-white/90">
                  {learningObjectives ? (
                    <>
                      {learningObjectives.coreSkills && learningObjectives.coreSkills.length > 0 && (
                        <p className="font-medium">{learningObjectives.coreSkills.map((s: any) => s.skill).join('、')}</p>
                      )}
                      {learningObjectives.successCriteria?.quantitative && learningObjectives.successCriteria.quantitative.length > 0 && (
                        <ul className="list-disc list-inside text-white/70 text-sm mt-2 space-y-1">
                          {learningObjectives.successCriteria.quantitative.map((s: string, i: number) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      )}
                    </>
                  ) : sections?.objectives ? (
                    <>
                      <p className="font-medium">{sections.objectives.primary}</p>
                      {sections.objectives.secondary && (
                        <ul className="list-disc list-inside text-white/70 text-sm mt-2 space-y-1">
                          {sections.objectives.secondary.map((s: string, i: number) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      )}
                    </>
                  ) : (
                    <p className="text-white/60">暂无目标信息</p>
                  )}
                </div>
              </InfoSection>
              
              {/* 达成条件 */}
              <InfoSection title="达成条件">
                <ul className="list-disc list-inside text-white/70 text-sm space-y-1">
                  {learningObjectives?.successCriteria?.qualitative ? (
                    learningObjectives.successCriteria.qualitative.map((c: string, i: number) => (
                      <li key={i}>{c}</li>
                    ))
                  ) : sections?.successConditions ? (
                    sections.successConditions.map((c: string, i: number) => (
                      <li key={i}>{c}</li>
                    ))
                  ) : (
                    <li className="text-white/60">暂无达成条件</li>
                  )}
                </ul>
              </InfoSection>
              
              {/* 任务动机 */}
              {taskMotivation && (
                <InfoSection title="任务动机">
                  <div className="text-white/90 space-y-2 text-sm">
                    {taskMotivation.businessContext && (
                      <div>
                        <span className="text-white/60">背景：</span>
                        <span>{taskMotivation.businessContext.description}</span>
                      </div>
                    )}
                    {taskMotivation.personalImpact?.positive && taskMotivation.personalImpact.positive.length > 0 && (
                      <div>
                        <span className="text-white/60">正面影响：</span>
                        <span>{taskMotivation.personalImpact.positive.join('、')}</span>
                      </div>
                    )}
                  </div>
                </InfoSection>
              )}
              
              {/* 可用资源 */}
              {sections?.availableResources && (sections.availableResources.tools?.length || sections.availableResources.materials?.length) && (
                <InfoSection title="可用资源">
                  <div className="text-white/90 space-y-2">
                    {sections.availableResources.tools?.length && (
                      <div>
                        <span className="text-white/60 text-sm">工具：</span>
                        <span>{sections.availableResources.tools.join('、')}</span>
                      </div>
                    )}
                    {sections.availableResources.materials?.length && (
                      <div>
                        <span className="text-white/60 text-sm">资料：</span>
                        <span>{sections.availableResources.materials.join('、')}</span>
                      </div>
                    )}
                  </div>
                </InfoSection>
              )}
              
              {/* 考察内容 */}
              <InfoSection title="考察内容">
                <div className="text-white/90 space-y-2 text-sm">
                  {learningObjectives?.knowledgePoints && learningObjectives.knowledgePoints.length > 0 ? (
                    <div>
                      <span className="text-white/60">知识点：</span>
                      <span>{learningObjectives.knowledgePoints.join('、')}</span>
                    </div>
                  ) : sections?.assessment ? (
                    <>
                      <div>
                        <span className="text-white/60">知识：</span>
                        <span>{sections.assessment.knowledge?.join('、') || '暂无'}</span>
                      </div>
                      <div>
                        <span className="text-white/60">技能：</span>
                        <span>{sections.assessment.skills?.join('、') || '暂无'}</span>
                      </div>
                      <div>
                        <span className="text-white/60">素养：</span>
                        <span>{sections.assessment.professionalism?.join('、') || '暂无'}</span>
                      </div>
                    </>
                  ) : (
                    <p className="text-white/60">暂无考察内容</p>
                  )}
                </div>
              </InfoSection>
            </div>
          </details>
          )}
        </div>
      </div>
      
      {/* 底部固定操作栏 */}
      <div className="relative z-10 shrink-0 border-t border-white/10 bg-black/30 backdrop-blur-sm px-6 py-4">
        {/* 进度条（有音频时显示） */}
        {hasAudio && (
          <div className="mb-3 max-w-4xl mx-auto">
            <div className="h-1 bg-white/20 rounded-full overflow-hidden">
              <div 
                className="h-full bg-primary transition-all duration-100"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}
        
        <div className="flex items-center justify-center gap-4 max-w-4xl mx-auto">
          {hasAudio && (
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className={cn(
                'px-6 py-3 rounded-full',
                'bg-white/10 hover:bg-white/20',
                'text-white font-medium',
                'transition-colors'
              )}
            >
              {isPlaying ? '暂停' : '播放'}
            </button>
          )}
          
          <button
            onClick={handleStart}
            className={cn(
              'px-8 py-3 rounded-full',
              'bg-primary hover:bg-primary/90',
              'text-primary-foreground font-bold',
              'transition-colors'
            )}
          >
            开始实训
          </button>
        </div>
      </div>
      
      {/* 音频元素 */}
      {hasAudio && introduction.audio?.url && (
        <audio
          ref={audioRef}
          src={introduction.audio.url}
          onTimeUpdate={handleTimeUpdate}
          onEnded={handleEnded}
          preload="auto"
        />
      )}
    </div>
  );
}

/**
 * 信息区块
 */
function InfoSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-white font-medium mb-2">{title}</h3>
      {children}
    </div>
  );
}
