'use client';

import { useState, useRef, useCallback } from 'react';
import { Upload, X, Image, Video, Music, File, Loader2, Check, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface UploadedResource {
  id: string;
  title: string;
  type: 'image' | 'video' | 'audio' | 'document';
  file_url: string;
  file_key: string;
  file_size: number;
  mime_type: string;
}

interface ResourceUploaderProps {
  textbookId: string;
  chapterId?: string;
  onUploadComplete?: (resource: UploadedResource) => void;
  onClose?: () => void;
  acceptedTypes?: ('image' | 'video' | 'audio')[];
}

const ACCEPTED_MIME_TYPES: Record<string, string[]> = {
  image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'],
  video: ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'],
  audio: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp3', 'audio/aac'],
};

const TYPE_ICONS: Record<string, typeof Image> = {
  image: Image,
  video: Video,
  audio: Music,
  document: File,
};

const TYPE_NAMES: Record<string, string> = {
  image: '图片',
  video: '视频',
  audio: '音频',
  document: '文档',
};

export function ResourceUploader({
  textbookId,
  chapterId,
  onUploadComplete,
  onClose,
  acceptedTypes = ['image', 'video', 'audio'],
}: ResourceUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState<Map<string, { 
    progress: number; 
    status: 'uploading' | 'success' | 'error';
    error?: string;
  }>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getAcceptedMimeTypes = useCallback(() => {
    const types: string[] = [];
    acceptedTypes.forEach(type => {
      if (ACCEPTED_MIME_TYPES[type]) {
        types.push(...ACCEPTED_MIME_TYPES[type]);
      }
    });
    return types.join(',');
  }, [acceptedTypes]);

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const getFileType = (mimeType: string): string | null => {
    for (const [type, mimes] of Object.entries(ACCEPTED_MIME_TYPES)) {
      if (mimes.includes(mimeType)) return type;
    }
    return null;
  };

  const uploadFile = async (file: File): Promise<void> => {
    const fileId = `${file.name}_${Date.now()}`;
    
    // 检查文件类型
    const fileType = getFileType(file.type);
    if (!fileType || !acceptedTypes.includes(fileType as any)) {
      setUploadingFiles(prev => new Map(prev).set(fileId, {
        progress: 0,
        status: 'error',
        error: '不支持的文件类型',
      }));
      return;
    }

    // 检查文件大小
    if (file.size > 100 * 1024 * 1024) {
      setUploadingFiles(prev => new Map(prev).set(fileId, {
        progress: 0,
        status: 'error',
        error: '文件大小超过 100MB 限制',
      }));
      return;
    }

    setUploadingFiles(prev => new Map(prev).set(fileId, {
      progress: 0,
      status: 'uploading',
    }));

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('textbook_id', textbookId);
      if (chapterId) {
        formData.append('chapter_id', chapterId);
      }
      formData.append('title', file.name);

      console.log('[ResourceUploader] 开始上传:', { 
        fileName: file.name, 
        fileType: file.type, 
        fileSize: file.size,
        textbookId,
        chapterId 
      });

      const response = await fetch('/api/resources/upload', {
        method: 'POST',
        body: formData,
      });

      // 尝试解析响应
      let data: any = {};
      try {
        const text = await response.text();
        if (text) {
          data = JSON.parse(text);
        }
      } catch (parseError) {
        console.error('[ResourceUploader] 解析响应失败:', parseError);
        throw new Error('服务器响应格式错误');
      }
      
      console.log('[ResourceUploader] 响应:', { 
        ok: response.ok, 
        status: response.status,
        data 
      });

      if (!response.ok) {
        // 构建详细的错误消息
        let errorMsg = '上传失败';
        if (data.error) {
          errorMsg = data.error;
        }
        if (data.details) {
          // 解析外键约束错误，给用户更友好的提示
          if (typeof data.details === 'string' && data.details.includes('foreign key constraint')) {
            errorMsg = '教材不存在，请刷新页面后重试';
          } else {
            errorMsg = `${data.error}: ${data.details}`;
          }
        }
        throw new Error(errorMsg);
      }

      setUploadingFiles(prev => new Map(prev).set(fileId, {
        progress: 100,
        status: 'success',
      }));

      // 回调
      if (onUploadComplete && data.resource) {
        onUploadComplete(data.resource);
      }

      // 3秒后移除成功状态
      setTimeout(() => {
        setUploadingFiles(prev => {
          const newMap = new Map(prev);
          newMap.delete(fileId);
          return newMap;
        });
      }, 3000);
    } catch (error) {
      console.error('[ResourceUploader] 上传出错:', error);
      setUploadingFiles(prev => new Map(prev).set(fileId, {
        progress: 0,
        status: 'error',
        error: error instanceof Error ? error.message : '上传失败',
      }));
    }
  };

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach(file => uploadFile(file));
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
    e.target.value = '';
  };

  const uploadingFilesArray = Array.from(uploadingFiles.entries());

  return (
    <div className="flex flex-col h-full">
      {/* 头部 */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
        <span className="text-sm font-semibold">上传资源</span>
        {onClose && (
          <button
            onClick={onClose}
            className="p-1 hover:bg-muted rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 拖拽上传区域 */}
      <div className="flex-1 p-4">
        <div
          className={cn(
            "border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-all",
            isDragging 
              ? "border-primary bg-primary/5" 
              : "border-border hover:border-primary/50 hover:bg-muted/30"
          )}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className={cn(
            "w-10 h-10 mx-auto mb-3 transition-colors",
            isDragging ? "text-primary" : "text-muted-foreground"
          )} />
          <p className="text-sm font-medium text-foreground mb-1">
            拖拽文件到此处上传
          </p>
          <p className="text-xs text-muted-foreground mb-3">
            或点击选择文件
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {acceptedTypes.map(type => {
              const Icon = TYPE_ICONS[type];
              return (
                <span 
                  key={type}
                  className="inline-flex items-center gap-1 px-2 py-1 bg-muted rounded text-xs text-muted-foreground"
                >
                  <Icon className="w-3 h-3" />
                  {TYPE_NAMES[type]}
                </span>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            最大文件大小: 100MB
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={getAcceptedMimeTypes()}
          multiple
          className="hidden"
          onChange={handleFileSelect}
        />

        {/* 上传进度列表 */}
        {uploadingFilesArray.length > 0 && (
          <div className="mt-4 space-y-2">
            {uploadingFilesArray.map(([fileId, status]) => (
              <div
                key={fileId}
                className={cn(
                  "flex items-center gap-3 p-3 rounded-lg border",
                  status.status === 'error' 
                    ? "border-destructive/50 bg-destructive/5" 
                    : "border-border bg-muted/30"
                )}
              >
                {status.status === 'uploading' && (
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                )}
                {status.status === 'success' && (
                  <Check className="w-4 h-4 text-green-500" />
                )}
                {status.status === 'error' && (
                  <AlertCircle className="w-4 h-4 text-destructive" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm truncate">{fileId.split('_')[0]}</p>
                  {status.error && (
                    <p className="text-xs text-destructive">{status.error}</p>
                  )}
                </div>
                {status.status === 'uploading' && (
                  <span className="text-xs text-muted-foreground">
                    {status.progress}%
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
