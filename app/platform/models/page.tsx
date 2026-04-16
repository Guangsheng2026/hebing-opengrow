'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Box,
  Plus,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  XCircle,
  Settings2,
  Trash2,
  Zap,
  RotateCcw,
  FileText,
  Send,
  Sparkles,
  Wrench,
  Image as ImageIcon,
  Film,
  Volume2,
  Mic,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

// 导入 OpenMAIC 的设置组件和常量
import { useSettingsStore } from '@/lib/store/settings';
import { PROVIDERS } from '@/lib/ai/providers';
import type { ProviderId, ProviderConfig, ModelInfo } from '@/lib/types/provider';
import { TTS_PROVIDERS, ASR_PROVIDERS } from '@/lib/audio/constants';
import type { TTSProviderId, ASRProviderId } from '@/lib/audio/types';
import { PDF_PROVIDERS } from '@/lib/pdf/constants';
import type { PDFProviderId } from '@/lib/pdf/types';
import { IMAGE_PROVIDERS } from '@/lib/media/image-providers';
import { VIDEO_PROVIDERS } from '@/lib/media/video-providers';
import type { ImageProviderId, VideoProviderId } from '@/lib/media/types';
import { WEB_SEARCH_PROVIDERS } from '@/lib/web-search/constants';
import type { WebSearchProviderId } from '@/lib/web-search/types';
import { ProviderConfigPanel } from '@/components/settings/provider-config-panel';
import { ImageSettings } from '@/components/settings/image-settings';
import { VideoSettings } from '@/components/settings/video-settings';
import { TTSSettings } from '@/components/settings/tts-settings';
import { ASRSettings } from '@/components/settings/asr-settings';
import { PDFSettings } from '@/components/settings/pdf-settings';
import { WebSearchSettings } from '@/components/settings/web-search-settings';
import { GeneralSettings } from '@/components/settings/general-settings';
import { ModelEditDialog } from '@/components/settings/model-edit-dialog';
import type { EditingModel } from '@/lib/types/settings';

// 格式化上下文窗口大小
function formatContextWindow(size: number | undefined): string {
  if (!size) return '';
  if (size >= 1000000) return `${(size / 1000000).toFixed(1)}M`;
  if (size >= 1000) return `${(size / 1000).toFixed(0)}K`;
  return `${size}`;
}

// 设置区域类型
type SettingsSection = 'providers' | 'image' | 'video' | 'tts' | 'asr' | 'pdf' | 'web-search' | 'general';

// 提供商名称映射
const IMAGE_PROVIDER_NAMES: Record<ImageProviderId, string> = {
  seedream: 'Seedream',
  'qwen-image': 'Qwen Image',
  'nano-banana': 'Nano Banana',
  'grok-image': 'Grok Image',
};

const VIDEO_PROVIDER_NAMES: Record<VideoProviderId, string> = {
  seedance: 'Seedance',
  kling: 'Kling',
  veo: 'Veo',
  sora: 'Sora',
  'grok-video': 'Grok Video',
};

function getTTSProviderName(providerId: TTSProviderId): string {
  const names: Record<TTSProviderId, string> = {
    'coze-tts': 'Coze 内置 TTS',
    'openai-tts': 'OpenAI TTS',
    'azure-tts': 'Azure TTS',
    'glm-tts': 'GLM TTS',
    'qwen-tts': 'Qwen TTS',
    'doubao-tts': '豆包 TTS',
    'elevenlabs-tts': 'ElevenLabs',
    'browser-native-tts': '浏览器原生',
  };
  return names[providerId];
}

function getASRProviderName(providerId: ASRProviderId): string {
  const names: Record<ASRProviderId, string> = {
    'openai-whisper': 'OpenAI Whisper',
    'browser-native': '浏览器原生',
    'qwen-asr': 'Qwen ASR',
  };
  return names[providerId];
}

// 提供商列表列组件
function ProviderListColumn<T extends string>({
  providers,
  configs,
  selectedId,
  onSelect,
}: {
  providers: Array<{ id: T; name: string; icon?: string }>;
  configs: Record<string, { isServerConfigured?: boolean }>;
  selectedId: T;
  onSelect: (id: T) => void;
}) {
  return (
    <div className="w-48 flex-shrink-0 bg-background flex flex-col">
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {providers.map((provider) => (
          <button
            key={provider.id}
            onClick={() => onSelect(provider.id)}
            className={cn(
              'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-all border text-left',
              selectedId === provider.id
                ? 'bg-morning-orange/5 border-morning-orange/30 shadow-sm'
                : 'border-transparent hover:bg-warm-wood/5'
            )}
          >
            {provider.icon ? (
              <img src={provider.icon} alt={provider.name} className="w-5 h-5 rounded" />
            ) : (
              <Box className="w-5 h-5 text-warm-wood/40" />
            )}
            <span className="font-medium text-sm text-warm-wood truncate flex-1">
              {provider.name}
            </span>
            {configs[provider.id]?.isServerConfigured && (
              <span className="text-[10px] px-1 py-0.5 rounded bg-sky-blue/10 text-sky-blue">
                已配置
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ModelConfigPage() {
  // 从 Store 获取配置
  const providerId = useSettingsStore((state) => state.providerId);
  const providersConfig = useSettingsStore((state) => state.providersConfig);
  const pdfProviderId = useSettingsStore((state) => state.pdfProviderId);
  const pdfProvidersConfig = useSettingsStore((state) => state.pdfProvidersConfig);
  const webSearchProviderId = useSettingsStore((state) => state.webSearchProviderId);
  const webSearchProvidersConfig = useSettingsStore((state) => state.webSearchProvidersConfig);
  const imageProviderId = useSettingsStore((state) => state.imageProviderId);
  const imageProvidersConfig = useSettingsStore((state) => state.imageProvidersConfig);
  const videoProviderId = useSettingsStore((state) => state.videoProviderId);
  const videoProvidersConfig = useSettingsStore((state) => state.videoProvidersConfig);
  const ttsProviderId = useSettingsStore((state) => state.ttsProviderId);
  const ttsProvidersConfig = useSettingsStore((state) => state.ttsProvidersConfig);
  const asrProviderId = useSettingsStore((state) => state.asrProviderId);
  const asrProvidersConfig = useSettingsStore((state) => state.asrProvidersConfig);

  // Store actions
  const setModel = useSettingsStore((state) => state.setModel);
  const setProviderConfig = useSettingsStore((state) => state.setProviderConfig);

  // 导航状态
  const [activeSection, setActiveSection] = useState<SettingsSection>('providers');
  const [selectedProviderId, setSelectedProviderId] = useState<ProviderId>(providerId);
  const [selectedPdfProviderId, setSelectedPdfProviderId] = useState<PDFProviderId>(pdfProviderId);
  const [selectedWebSearchProviderId, setSelectedWebSearchProviderId] = useState<WebSearchProviderId>(webSearchProviderId);
  const [selectedImageProviderId, setSelectedImageProviderId] = useState<ImageProviderId>(imageProviderId);
  const [selectedVideoProviderId, setSelectedVideoProviderId] = useState<VideoProviderId>(videoProviderId);

  // 模型编辑状态
  const [editingModel, setEditingModel] = useState<EditingModel | null>(null);
  const [showModelDialog, setShowModelDialog] = useState(false);
  const [providerToDelete, setProviderToDelete] = useState<ProviderId | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');

  // 处理提供商选择
  const handleProviderSelect = (pid: ProviderId) => {
    setSelectedProviderId(pid);
  };

  // 处理配置变更
  const handleProviderConfigChange = (
    pid: ProviderId,
    apiKey: string,
    baseUrl: string,
    requiresApiKey: boolean,
  ) => {
    setProviderConfig(pid, { apiKey, baseUrl, requiresApiKey });
  };

  // 处理配置保存
  const handleProviderConfigSave = () => {
    setSaveStatus('saved');
    setTimeout(() => setSaveStatus('idle'), 2000);
  };

  // 获取选中的提供商
  const selectedProvider = providersConfig[selectedProviderId]
    ? {
        id: selectedProviderId,
        name: providersConfig[selectedProviderId].name,
        type: providersConfig[selectedProviderId].type,
        defaultBaseUrl: providersConfig[selectedProviderId].defaultBaseUrl,
        icon: providersConfig[selectedProviderId].icon,
        requiresApiKey: providersConfig[selectedProviderId].requiresApiKey,
        models: providersConfig[selectedProviderId].models,
      }
    : undefined;

  // 处理模型编辑
  const handleEditModel = (pid: ProviderId, modelIndex: number) => {
    const allModels = providersConfig[pid]?.models || [];
    setEditingModel({
      providerId: pid,
      modelIndex,
      model: { ...allModels[modelIndex] },
    });
    setShowModelDialog(true);
  };

  // 处理添加模型
  const handleAddModel = () => {
    setEditingModel({
      providerId: selectedProviderId,
      modelIndex: null,
      model: {
        id: '',
        name: '',
        capabilities: { streaming: true, tools: true, vision: false },
      },
    });
    setShowModelDialog(true);
  };

  // 处理删除模型
  const handleDeleteModel = (pid: ProviderId, modelIndex: number) => {
    const currentModels = providersConfig[pid]?.models || [];
    const newModels = currentModels.filter((_, i) => i !== modelIndex);
    setProviderConfig(pid, { models: newModels });
  };

  // 处理自动保存模型
  const handleAutoSaveModel = () => {
    if (!editingModel) return;
    const { providerId: pid, modelIndex, model } = editingModel;
    if (!model.id.trim()) return;
    const currentModels = providersConfig[pid]?.models || [];
    let newModels: typeof currentModels;

    if (modelIndex === null) {
      const existingIndex = currentModels.findIndex((m) => m.id === model.id);
      if (existingIndex >= 0) {
        newModels = [...currentModels];
        newModels[existingIndex] = model;
      } else {
        newModels = [...currentModels, model];
      }
      setProviderConfig(pid, { models: newModels });
    } else {
      newModels = [...currentModels];
      newModels[modelIndex] = model;
      setProviderConfig(pid, { models: newModels });
    }
  };

  // 处理保存模型
  const handleSaveModel = () => {
    if (!editingModel) return;
    const { providerId: pid, modelIndex, model } = editingModel;
    if (!model.id.trim()) return;
    const currentModels = providersConfig[pid]?.models || [];
    let newModels: typeof currentModels;
    if (modelIndex === null) {
      newModels = [...currentModels, model];
    } else {
      newModels = [...currentModels];
      newModels[modelIndex] = model;
    }
    setProviderConfig(pid, { models: newModels });
    setShowModelDialog(false);
    setEditingModel(null);
  };

  // 处理重置提供商
  const handleResetProvider = (pid: ProviderId) => {
    const provider = PROVIDERS[pid];
    if (!provider) return;
    setProviderConfig(pid, { models: [...provider.models] });
  };

  // 处理删除提供商
  const handleDeleteProvider = (pid: ProviderId) => {
    if (providersConfig[pid]?.isBuiltIn) return;
    setProviderToDelete(pid);
  };

  // 确认删除提供商
  const confirmDeleteProvider = () => {
    if (!providerToDelete) return;
    const pid = providerToDelete;
    const updatedConfig = { ...providersConfig };
    delete updatedConfig[pid];
    // setProvidersConfig(updatedConfig); // 需要添加这个 action
    if (selectedProviderId === pid) {
      const firstRemainingPid = Object.keys(updatedConfig)[0] as ProviderId | undefined;
      if (firstRemainingPid) {
        setSelectedProviderId(firstRemainingPid);
      }
    }
    setProviderToDelete(null);
  };

  // 所有提供商列表
  const allProviders = Object.entries(providersConfig).map(([id, config]) => ({
    id: id as ProviderId,
    name: config.name,
    type: config.type,
    defaultBaseUrl: config.defaultBaseUrl,
    icon: config.icon,
    requiresApiKey: config.requiresApiKey,
    models: config.models,
    isServerConfigured: config.isServerConfigured,
  }));

  // 获取头部内容
  const getHeaderContent = () => {
    switch (activeSection) {
      case 'general':
        return <h2 className="text-lg font-semibold text-warm-wood">系统设置</h2>;
      case 'providers':
        if (selectedProvider) {
          return (
            <>
              {selectedProvider.icon ? (
                <img src={selectedProvider.icon} alt="" className="w-8 h-8 rounded" />
              ) : (
                <Box className="w-8 h-8 text-warm-wood/40" />
              )}
              <div>
                <h2 className="text-lg font-semibold text-warm-wood">{selectedProvider.name}</h2>
                <p className="text-xs text-warm-wood/50">
                  {selectedProvider.type === 'openai' ? 'OpenAI 协议' :
                   selectedProvider.type === 'anthropic' ? 'Anthropic 协议' :
                   selectedProvider.type === 'google' ? 'Google 协议' : 'Coze 内置'}
                </p>
              </div>
            </>
          );
        }
        return null;
      case 'image': {
        const imgProvider = IMAGE_PROVIDERS[selectedImageProviderId];
        return (
          <>
            <ImageIcon className="w-6 h-6 text-warm-wood/60" />
            <h2 className="text-lg font-semibold text-warm-wood">
              {IMAGE_PROVIDER_NAMES[selectedImageProviderId] || imgProvider?.name}
            </h2>
          </>
        );
      }
      case 'video': {
        const vidProvider = VIDEO_PROVIDERS[selectedVideoProviderId];
        return (
          <>
            <Film className="w-6 h-6 text-warm-wood/60" />
            <h2 className="text-lg font-semibold text-warm-wood">
              {VIDEO_PROVIDER_NAMES[selectedVideoProviderId] || vidProvider?.name}
            </h2>
          </>
        );
      }
      case 'tts':
        return (
          <>
            <Volume2 className="w-6 h-6 text-warm-wood/60" />
            <h2 className="text-lg font-semibold text-warm-wood">{getTTSProviderName(ttsProviderId)}</h2>
          </>
        );
      case 'asr':
        return (
          <>
            <Mic className="w-6 h-6 text-warm-wood/60" />
            <h2 className="text-lg font-semibold text-warm-wood">{getASRProviderName(asrProviderId)}</h2>
          </>
        );
      case 'pdf': {
        const pdfProvider = PDF_PROVIDERS[selectedPdfProviderId];
        return (
          <>
            <FileText className="w-6 h-6 text-warm-wood/60" />
            <h2 className="text-lg font-semibold text-warm-wood">{pdfProvider?.name}</h2>
          </>
        );
      }
      case 'web-search': {
        const wsProvider = WEB_SEARCH_PROVIDERS[selectedWebSearchProviderId];
        return (
          <>
            <Search className="w-6 h-6 text-warm-wood/60" />
            <h2 className="text-lg font-semibold text-warm-wood">{wsProvider?.name}</h2>
          </>
        );
      }
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-cream-white">
      <header className="sticky top-0 z-50 bg-cream-white/80 backdrop-blur-xl border-b border-warm-wood/10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-blue to-sky-blue/80 flex items-center justify-center">
              <Settings2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-warm-wood">AI 模型配置管理</h1>
              <p className="text-xs text-warm-wood/50">统一配置平台所有 AI 模型，包括 LLM、图像、视频、语音等</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto">
        <div className="flex h-[calc(100vh-80px)]">
          {/* 左侧导航 */}
          <div className="w-48 flex-shrink-0 bg-muted/30 p-3 space-y-1">
            <button
              onClick={() => setActiveSection('providers')}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors text-left min-w-0',
                activeSection === 'providers'
                  ? 'bg-morning-orange/10 text-morning-orange font-medium'
                  : 'hover:bg-warm-wood/5 text-warm-wood'
              )}
            >
              <Box className="w-4 w-4 shrink-0" />
              <span className="truncate">语言模型</span>
            </button>

            <button
              onClick={() => setActiveSection('image')}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors text-left min-w-0',
                activeSection === 'image'
                  ? 'bg-morning-orange/10 text-morning-orange font-medium'
                  : 'hover:bg-warm-wood/5 text-warm-wood'
              )}
            >
              <ImageIcon className="w-4 h-4 shrink-0" />
              <span className="truncate">图像生成</span>
            </button>

            <button
              onClick={() => setActiveSection('video')}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors text-left min-w-0',
                activeSection === 'video'
                  ? 'bg-morning-orange/10 text-morning-orange font-medium'
                  : 'hover:bg-warm-wood/5 text-warm-wood'
              )}
            >
              <Film className="w-4 h-4 shrink-0" />
              <span className="truncate">视频生成</span>
            </button>

            <button
              onClick={() => setActiveSection('tts')}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors text-left min-w-0',
                activeSection === 'tts'
                  ? 'bg-morning-orange/10 text-morning-orange font-medium'
                  : 'hover:bg-warm-wood/5 text-warm-wood'
              )}
            >
              <Volume2 className="w-4 h-4 shrink-0" />
              <span className="truncate">语音合成</span>
            </button>

            <button
              onClick={() => setActiveSection('asr')}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors text-left min-w-0',
                activeSection === 'asr'
                  ? 'bg-morning-orange/10 text-morning-orange font-medium'
                  : 'hover:bg-warm-wood/5 text-warm-wood'
              )}
            >
              <Mic className="w-4 h-4 shrink-0" />
              <span className="truncate">语音识别</span>
            </button>

            <button
              onClick={() => setActiveSection('pdf')}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors text-left min-w-0',
                activeSection === 'pdf'
                  ? 'bg-morning-orange/10 text-morning-orange font-medium'
                  : 'hover:bg-warm-wood/5 text-warm-wood'
              )}
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span className="truncate">PDF 解析</span>
            </button>

            <button
              onClick={() => setActiveSection('web-search')}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors text-left min-w-0',
                activeSection === 'web-search'
                  ? 'bg-morning-orange/10 text-morning-orange font-medium'
                  : 'hover:bg-warm-wood/5 text-warm-wood'
              )}
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="truncate">网络搜索</span>
            </button>

            <button
              onClick={() => setActiveSection('general')}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors text-left min-w-0',
                activeSection === 'general'
                  ? 'bg-morning-orange/10 text-morning-orange font-medium'
                  : 'hover:bg-warm-wood/5 text-warm-wood'
              )}
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span className="truncate">系统设置</span>
            </button>
          </div>

          {/* 中间：提供商列表（部分模态需要） */}
          {activeSection === 'providers' && (
            <ProviderListColumn
              providers={allProviders}
              configs={providersConfig}
              selectedId={selectedProviderId}
              onSelect={handleProviderSelect}
            />
          )}

          {activeSection === 'image' && (
            <ProviderListColumn
              providers={Object.values(IMAGE_PROVIDERS).map((p) => ({
                id: p.id,
                name: IMAGE_PROVIDER_NAMES[p.id] || p.name,
                icon: p.icon,
              }))}
              configs={imageProvidersConfig}
              selectedId={selectedImageProviderId}
              onSelect={setSelectedImageProviderId}
            />
          )}

          {activeSection === 'video' && (
            <ProviderListColumn
              providers={Object.values(VIDEO_PROVIDERS).map((p) => ({
                id: p.id,
                name: VIDEO_PROVIDER_NAMES[p.id] || p.name,
                icon: p.icon,
              }))}
              configs={videoProvidersConfig}
              selectedId={selectedVideoProviderId}
              onSelect={setSelectedVideoProviderId}
            />
          )}

          {activeSection === 'tts' && (
            <ProviderListColumn
              providers={Object.values(TTS_PROVIDERS).map((p) => ({
                id: p.id,
                name: getTTSProviderName(p.id),
                icon: p.icon,
              }))}
              configs={ttsProvidersConfig}
              selectedId={ttsProviderId}
              onSelect={useSettingsStore.getState().setTTSProvider}
            />
          )}

          {activeSection === 'asr' && (
            <ProviderListColumn
              providers={Object.values(ASR_PROVIDERS).map((p) => ({
                id: p.id,
                name: getASRProviderName(p.id),
                icon: p.icon,
              }))}
              configs={asrProvidersConfig}
              selectedId={asrProviderId}
              onSelect={useSettingsStore.getState().setASRProvider}
            />
          )}

          {activeSection === 'pdf' && (
            <ProviderListColumn
              providers={Object.values(PDF_PROVIDERS)}
              configs={pdfProvidersConfig}
              selectedId={selectedPdfProviderId}
              onSelect={setSelectedPdfProviderId}
            />
          )}

          {activeSection === 'web-search' && (
            <ProviderListColumn
              providers={Object.values(WEB_SEARCH_PROVIDERS)}
              configs={webSearchProvidersConfig}
              selectedId={selectedWebSearchProviderId}
              onSelect={setSelectedWebSearchProviderId}
            />
          )}

          {/* 右侧：配置面板 */}
          <div className="flex-1 flex flex-col overflow-hidden min-w-0">
            {/* 头部 */}
            <div className="flex items-center justify-between p-5 border-b border-warm-wood/10">
              <div className="flex items-center gap-3">{getHeaderContent()}</div>
              {activeSection === 'providers' &&
                !providersConfig[selectedProviderId]?.isBuiltIn && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-coral-red hover:text-coral-red"
                    onClick={() => handleDeleteProvider(selectedProviderId)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
            </div>

            {/* 内容区 */}
            <div className="flex-1 overflow-y-auto p-5">
              {activeSection === 'general' && <GeneralSettings />}

              {activeSection === 'providers' && selectedProvider && (
                <ProviderConfigPanel
                  provider={selectedProvider}
                  initialApiKey={providersConfig[selectedProviderId]?.apiKey || ''}
                  initialBaseUrl={providersConfig[selectedProviderId]?.baseUrl || ''}
                  initialRequiresApiKey={providersConfig[selectedProviderId]?.requiresApiKey ?? true}
                  providersConfig={providersConfig}
                  onConfigChange={(apiKey, baseUrl, requiresApiKey) =>
                    handleProviderConfigChange(selectedProviderId, apiKey, baseUrl, requiresApiKey)
                  }
                  onSave={handleProviderConfigSave}
                  onEditModel={(index) => handleEditModel(selectedProviderId, index)}
                  onDeleteModel={(index) => handleDeleteModel(selectedProviderId, index)}
                  onAddModel={handleAddModel}
                  onResetToDefault={() => handleResetProvider(selectedProviderId)}
                  isBuiltIn={providersConfig[selectedProviderId]?.isBuiltIn ?? true}
                />
              )}

              {activeSection === 'image' && (
                <ImageSettings selectedProviderId={selectedImageProviderId} />
              )}
              {activeSection === 'video' && (
                <VideoSettings selectedProviderId={selectedVideoProviderId} />
              )}
              {activeSection === 'tts' && <TTSSettings selectedProviderId={ttsProviderId} />}
              {activeSection === 'asr' && <ASRSettings selectedProviderId={asrProviderId} />}
              {activeSection === 'pdf' && <PDFSettings selectedProviderId={selectedPdfProviderId} />}
              {activeSection === 'web-search' && (
                <WebSearchSettings selectedProviderId={selectedWebSearchProviderId} />
              )}
            </div>

            {/* 底部 */}
            <div className="flex items-center justify-end gap-3 px-5 py-3 border-t border-warm-wood/10 bg-cream-white/50">
              {saveStatus === 'saved' && (
                <div className="flex items-center gap-1.5 text-sm text-mint-green">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>已保存</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* 模型编辑对话框 */}
      <ModelEditDialog
        open={showModelDialog}
        onOpenChange={setShowModelDialog}
        editingModel={editingModel}
        setEditingModel={setEditingModel}
        onSave={handleSaveModel}
        onAutoSave={handleAutoSaveModel}
        providerId={selectedProviderId}
        apiKey={providersConfig[selectedProviderId]?.apiKey || ''}
        baseUrl={providersConfig[selectedProviderId]?.baseUrl}
        providerType={providersConfig[selectedProviderId]?.type}
        requiresApiKey={providersConfig[selectedProviderId]?.requiresApiKey}
      />

      {/* 删除提供商确认 */}
      <AlertDialog
        open={providerToDelete !== null}
        onOpenChange={(open) => !open && setProviderToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除提供商</AlertDialogTitle>
            <AlertDialogDescription>确定要删除此提供商吗？此操作无法撤销。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteProvider}>删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
