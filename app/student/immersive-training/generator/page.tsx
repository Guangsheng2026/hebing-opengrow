'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { 
  ArrowLeft, 
  Sparkles, 
  Image, 
  Users, 
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface ScenePreview {
  id: string;
  title: string;
  description: string;
  background?: {
    url: string;
  };
  characters: Array<{
    id: string;
    name: string;
    role: string;
    portrait?: {
      url: string;
    };
  }>;
}

interface GenerationStatus {
  stage: 'idle' | 'generating_scene' | 'generating_background' | 'generating_portraits' | 'completed' | 'error';
  message: string;
  progress?: number;
}

export default function SceneGeneratorPage() {
  const router = useRouter();
  
  const [sceneTitle, setSceneTitle] = useState('销售谈判实训');
  const [sceneDescription, setSceneDescription] = useState('模拟销售员与客户进行商务谈判的场景');
  const [isGenerating, setIsGenerating] = useState(false);
  const [status, setStatus] = useState<GenerationStatus>({
    stage: 'idle',
    message: '准备就绪',
  });
  const [generatedScene, setGeneratedScene] = useState<ScenePreview | null>(null);

  // 模拟场景生成
  const handleGenerate = async () => {
    if (!sceneTitle.trim()) return;

    setIsGenerating(true);
    setStatus({ stage: 'generating_scene', message: '正在创建场景...', progress: 10 });
    
    try {
      // 阶段 1: 创建场景
      await simulateDelay(1000);
      setStatus({ stage: 'generating_scene', message: '场景创建完成，正在生成背景图...', progress: 30 });

      // 阶段 2: 生成背景图
      await simulateDelay(1500);
      setStatus({ stage: 'generating_background', message: '背景图生成中...', progress: 50 });

      await simulateDelay(2000);
      setStatus({ stage: 'generating_background', message: '背景图生成完成，正在生成角色立绘...', progress: 70 });

      // 阶段 3: 生成角色立绘
      await simulateDelay(1000);
      setStatus({ stage: 'generating_portraits', message: '生成角色立绘 (1/3)...', progress: 75 });
      
      await simulateDelay(1500);
      setStatus({ stage: 'generating_portraits', message: '生成角色立绘 (2/3)...', progress: 85 });
      
      await simulateDelay(1500);
      setStatus({ stage: 'generating_portraits', message: '生成角色立绘 (3/3)...', progress: 92 });

      // 阶段 4: 完成
      await simulateDelay(500);
      setStatus({ stage: 'completed', message: '场景生成完成！', progress: 100 });

      // 生成模拟场景数据
      setGeneratedScene({
        id: `scene-${Date.now()}`,
        title: sceneTitle,
        description: sceneDescription,
        background: {
          url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=1920&h=1080&fit=crop',
        },
        characters: [
          {
            id: 'char-1',
            name: '王总',
            role: '客户',
            portrait: {
              url: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=400&h=600&fit=crop',
            },
          },
          {
            id: 'char-2',
            name: '李经理',
            role: '销售主管',
            portrait: {
              url: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=400&h=600&fit=crop',
            },
          },
        ],
      });

    } catch (error) {
      setStatus({ stage: 'error', message: '生成失败，请重试', progress: 0 });
    } finally {
      setIsGenerating(false);
    }
  };

  const simulateDelay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50 to-orange-50 dark:from-gray-900 dark:to-gray-800">
      {/* 顶部导航 */}
      <div className="sticky top-0 z-50 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md border-b border-amber-100 dark:border-gray-800">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="p-2 rounded-xl hover:bg-amber-100 dark:hover:bg-gray-800 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-amber-900 dark:text-amber-100" />
          </button>
          <h1 className="text-xl font-semibold text-amber-900 dark:text-amber-100">
            沉浸式场景生成器
          </h1>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* 左侧：配置表单 */}
          <div className="space-y-6">
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm border border-amber-100 dark:border-gray-700">
              <h2 className="text-lg font-semibold text-amber-900 dark:text-amber-100 mb-4 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-orange-500" />
                场景配置
              </h2>

              {/* 场景标题 */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  场景标题
                </label>
                <input
                  type="text"
                  value={sceneTitle}
                  onChange={(e) => setSceneTitle(e.target.value)}
                  disabled={isGenerating}
                  placeholder="例如：销售谈判实训"
                  className="w-full px-4 py-3 rounded-xl border border-amber-200 dark:border-gray-600 bg-amber-50/50 dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-500/50 disabled:opacity-50"
                />
              </div>

              {/* 场景描述 */}
              <div className="space-y-2 mt-4">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  场景描述
                </label>
                <textarea
                  value={sceneDescription}
                  onChange={(e) => setSceneDescription(e.target.value)}
                  disabled={isGenerating}
                  placeholder="描述场景的背景和目标..."
                  rows={4}
                  className="w-full px-4 py-3 rounded-xl border border-amber-200 dark:border-gray-600 bg-amber-50/50 dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-500/50 resize-none disabled:opacity-50"
                />
              </div>

              {/* 生成按钮 */}
              <button
                onClick={handleGenerate}
                disabled={isGenerating || !sceneTitle.trim()}
                className={cn(
                  "w-full mt-6 py-3 px-6 rounded-xl font-medium transition-all flex items-center justify-center gap-2",
                  "bg-gradient-to-r from-orange-500 to-amber-500 text-white",
                  "hover:from-orange-600 hover:to-amber-600 shadow-lg shadow-orange-500/25",
                  "disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:from-orange-500 disabled:hover:to-amber-500"
                )}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    生成中...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    开始生成
                  </>
                )}
              </button>
            </div>

            {/* 生成状态 */}
            {status.stage !== 'idle' && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm border border-amber-100 dark:border-gray-700"
              >
                <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-4">
                  生成进度
                </h3>

                {/* 进度条 */}
                <div className="h-2 bg-amber-100 dark:bg-gray-700 rounded-full overflow-hidden mb-4">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${status.progress || 0}%` }}
                    className="h-full bg-gradient-to-r from-orange-500 to-amber-500 rounded-full"
                  />
                </div>

                {/* 状态消息 */}
                <div className="flex items-center gap-3">
                  {status.stage === 'completed' ? (
                    <CheckCircle2 className="w-5 h-5 text-green-500" />
                  ) : status.stage === 'error' ? (
                    <AlertCircle className="w-5 h-5 text-red-500" />
                  ) : (
                    <Loader2 className="w-5 h-5 text-orange-500 animate-spin" />
                  )}
                  <span className="text-sm text-gray-600 dark:text-gray-400">
                    {status.message}
                  </span>
                </div>

                {/* 生成步骤 */}
                <div className="mt-6 space-y-3">
                  <StepItem
                    label="创建场景数据"
                    completed={!!(status.progress && status.progress > 10)}
                    active={status.stage === 'generating_scene'}
                  />
                  <StepItem
                    label="生成场景背景图"
                    completed={!!(status.progress && status.progress > 50)}
                    active={status.stage === 'generating_background'}
                  />
                  <StepItem
                    label="生成角色立绘"
                    completed={!!(status.progress && status.progress > 92)}
                    active={status.stage === 'generating_portraits'}
                  />
                  <StepItem
                    label="抠像处理（白色背景 → 透明）"
                    completed={status.stage === 'completed'}
                    active={false}
                  />
                </div>
              </motion.div>
            )}
          </div>

          {/* 右侧：预览 */}
          <div className="space-y-6">
            {generatedScene ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden shadow-sm border border-amber-100 dark:border-gray-700"
              >
                {/* 场景预览 */}
                <div className="relative aspect-video bg-gray-100 dark:bg-gray-700">
                  {generatedScene.background?.url && (
                    <img
                      src={generatedScene.background.url}
                      alt="场景背景"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4">
                    <h3 className="text-xl font-bold text-white mb-1">
                      {generatedScene.title}
                    </h3>
                    <p className="text-sm text-white/80">
                      {generatedScene.description}
                    </p>
                  </div>
                </div>

                {/* 角色立绘 */}
                <div className="p-6">
                  <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-4 flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    角色立绘（已抠像）
                  </h4>
                  <div className="flex gap-4">
                    {generatedScene.characters.map((char) => (
                      <div key={char.id} className="text-center">
                        <div className="relative w-24 h-36 mx-auto mb-2 rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-700">
                          {char.portrait?.url ? (
                            <img
                              src={char.portrait.url}
                              alt={char.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Users className="w-8 h-8 text-gray-400" />
                            </div>
                          )}
                        </div>
                        <p className="text-sm font-medium text-gray-900 dark:text-white">
                          {char.name}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {char.role}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 操作按钮 */}
                <div className="px-6 pb-6 flex gap-3">
                  <button
                    onClick={() => router.push(`/student/immersive-training?sceneId=${generatedScene.id}`)}
                    className="flex-1 py-3 px-6 rounded-xl font-medium bg-gradient-to-r from-orange-500 to-amber-500 text-white hover:from-orange-600 hover:to-amber-600 shadow-lg shadow-orange-500/25 transition-all"
                  >
                    开始实训
                  </button>
                  <button
                    onClick={() => setGeneratedScene(null)}
                    className="py-3 px-6 rounded-xl font-medium border border-amber-200 dark:border-gray-600 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-gray-700 transition-colors"
                  >
                    重新生成
                  </button>
                </div>
              </motion.div>
            ) : (
              <div className="bg-white dark:bg-gray-800 rounded-2xl p-12 shadow-sm border border-amber-100 dark:border-gray-700 text-center">
                <Image className="w-16 h-16 mx-auto mb-4 text-gray-300 dark:text-gray-600" />
                <p className="text-gray-500 dark:text-gray-400">
                  填写左侧配置并点击「开始生成」<br />
                  系统将自动生成场景背景和角色立绘
                </p>
              </div>
            )}

            {/* 技术说明 */}
            <div className="bg-gradient-to-r from-amber-50 to-orange-50 dark:from-gray-800 dark:to-gray-700 rounded-2xl p-6 border border-amber-100 dark:border-gray-700">
              <h4 className="text-sm font-medium text-amber-900 dark:text-amber-100 mb-3">
                技术说明
              </h4>
              <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-2">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" />
                  <span>角色立绘：AI 生成竖版白色背景图片 → Python Pillow 抠像 → 透明 PNG</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" />
                  <span>抠像算法：RGB &ge; 240 的像素设为透明，边缘高斯模糊（半径2px）</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" />
                  <span>图片上传：生成后自动上传到 OSS，支持 CDN 加速</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StepItem({ 
  label, 
  completed, 
  active 
}: { 
  label: string; 
  completed?: boolean; 
  active: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className={cn(
        "w-6 h-6 rounded-full flex items-center justify-center",
        completed ? "bg-green-500" : active ? "bg-orange-500" : "bg-gray-200 dark:bg-gray-600"
      )}>
        {completed ? (
          <CheckCircle2 className="w-4 h-4 text-white" />
        ) : active ? (
          <Loader2 className="w-4 h-4 text-white animate-spin" />
        ) : (
          <span className="w-2 h-2 rounded-full bg-gray-400" />
        )}
      </div>
      <span className={cn(
        "text-sm",
        completed ? "text-green-600 dark:text-green-400" : 
        active ? "text-orange-600 dark:text-orange-400" : 
        "text-gray-500 dark:text-gray-400"
      )}>
        {label}
      </span>
    </div>
  );
}
