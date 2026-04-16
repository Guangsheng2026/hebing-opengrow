'use client';

import { useState, useEffect, useRef } from 'react';
import { ChevronRight, Search, X, BookOpen, Building2, Check, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MajorTag {
  id: string;
  code: string;
  name: string;
  level: number;
  parent_id: string | null;
  category: string;
  keywords?: string[];
  children?: MajorTag[];
}

interface MajorTagSelectorProps {
  value?: string;           // 选中的标签ID
  onChange: (tagId: string, tagName: string, tagPath: string) => void;
  placeholder?: string;
  className?: string;
}

export function MajorTagSelector({ value, onChange, placeholder = '选择专业标签', className }: MajorTagSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tags, setTags] = useState<MajorTag[]>([]);
  const [selectedTag, setSelectedTag] = useState<MajorTag | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<'academic' | 'industry'>('academic');

  const dropdownRef = useRef<HTMLDivElement>(null);

  // 加载标签数据
  useEffect(() => {
    fetchTags();
  }, []);

  // 根据value找到选中的标签
  useEffect(() => {
    if (value && tags.length > 0) {
      const findTag = (tagList: MajorTag[], id: string): MajorTag | null => {
        for (const tag of tagList) {
          if (tag.id === id) return tag;
          if (tag.children) {
            const found = findTag(tag.children, id);
            if (found) return found;
          }
        }
        return null;
      };
      const tag = findTag(tags, value);
      if (tag) setSelectedTag(tag);
    }
  }, [value, tags]);

  // 点击外部关闭
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 获取标签数据
  const fetchTags = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/major-tags?tree=true');
      const data = await res.json();
      if (data.success) {
        setTags(data.data);
      }
    } catch (error) {
      console.error('加载专业标签失败:', error);
    } finally {
      setLoading(false);
    }
  };

  // 切换展开
  const toggleExpand = (tagId: string) => {
    const newExpanded = new Set(expandedIds);
    if (newExpanded.has(tagId)) {
      newExpanded.delete(tagId);
    } else {
      newExpanded.add(tagId);
    }
    setExpandedIds(newExpanded);
  };

  // 选择标签
  const handleSelect = (tag: MajorTag, path: string) => {
    setSelectedTag(tag);
    onChange(tag.id, tag.name, path);
    setIsOpen(false);
  };

  // 获取标签路径
  const getTagPath = (tag: MajorTag, parentPath = ''): string => {
    return parentPath ? `${parentPath}/${tag.name}` : tag.name;
  };

  // 搜索过滤
  const filterTags = (tagList: MajorTag[], query: string): MajorTag[] => {
    if (!query) return tagList;
    const lowerQuery = query.toLowerCase();

    return tagList.reduce((acc: MajorTag[], tag) => {
      const matchesName = tag.name.toLowerCase().includes(lowerQuery);
      const matchesKeywords = tag.keywords?.some(k => k.toLowerCase().includes(lowerQuery));
      const filteredChildren = tag.children ? filterTags(tag.children, query) : [];

      if (matchesName || matchesKeywords || filteredChildren.length > 0) {
        acc.push({
          ...tag,
          children: filteredChildren.length > 0 ? filteredChildren : tag.children,
        });
      }
      return acc;
    }, []);
  };

  // 渲染标签树
  const renderTagTree = (tagList: MajorTag[], level = 0, parentPath = '') => {
    return tagList.map(tag => {
      const hasChildren = tag.children && tag.children.length > 0;
      const isExpanded = expandedIds.has(tag.id);
      const path = getTagPath(tag, parentPath);
      const isSelected = selectedTag?.id === tag.id;
      const isLeaf = !hasChildren || level >= 2; // 最多展开3层

      return (
        <div key={tag.id}>
          <div
            className={cn(
              'flex items-center gap-1 px-3 py-2 cursor-pointer rounded-lg transition-colors',
              isSelected ? 'bg-morning-orange/20 text-warm-wood' : 'hover:bg-gray-100',
              level > 0 && 'ml-4'
            )}
            onClick={() => {
              if (hasChildren && !isLeaf) {
                toggleExpand(tag.id);
              } else {
                handleSelect(tag, path);
              }
            }}
          >
            {hasChildren && !isLeaf ? (
              <ChevronRight
                className={cn(
                  'w-4 h-4 text-gray-400 transition-transform',
                  isExpanded && 'rotate-90'
                )}
              />
            ) : (
              <span className="w-4" />
            )}
            <span className="flex-1 text-sm">{tag.name}</span>
            {isSelected && <Check className="w-4 h-4 text-morning-orange" />}
          </div>
          {hasChildren && isExpanded && (
            <div className="border-l border-gray-200 ml-5">
              {renderTagTree(tag.children!, level + 1, path)}
            </div>
          )}
        </div>
      );
    });
  };

  // 按类别过滤
  const filteredByCategory = tags.filter(t => t.category === activeTab);
  const filteredTags = searchQuery ? filterTags(filteredByCategory, searchQuery) : filteredByCategory;

  return (
    <div ref={dropdownRef} className={cn('relative', className)}>
      {/* 选择器 */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-all',
          'bg-white border-warm-wood/20 hover:border-morning-orange/50',
          isOpen && 'border-morning-orange ring-2 ring-morning-orange/20'
        )}
      >
        <span className={cn('text-sm', selectedTag ? 'text-warm-wood' : 'text-warm-wood/50')}>
          {selectedTag ? selectedTag.name : placeholder}
        </span>
        {selectedTag ? (
          <X
            className="w-4 h-4 text-gray-400 hover:text-gray-600"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedTag(null);
              onChange('', '', '');
            }}
          />
        ) : (
          <ChevronRight className={cn('w-4 h-4 text-gray-400 transition-transform', isOpen && 'rotate-90')} />
        )}
      </button>

      {/* 下拉面板 */}
      {isOpen && (
        <div className="absolute z-50 mt-2 w-full min-w-[320px] bg-white rounded-xl border border-gray-200 shadow-lg overflow-hidden">
          {/* 搜索框 */}
          <div className="p-3 border-b border-gray-100">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索专业或行业..."
                className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-morning-orange"
              />
            </div>
          </div>

          {/* 分类标签 */}
          <div className="flex border-b border-gray-100">
            <button
              onClick={() => setActiveTab('academic')}
              className={cn(
                'flex-1 flex items-center justify-center gap-1 py-2 text-sm font-medium transition-colors',
                activeTab === 'academic'
                  ? 'text-morning-orange border-b-2 border-morning-orange'
                  : 'text-gray-500 hover:text-gray-700'
              )}
            >
              <BookOpen className="w-4 h-4" />
              学科专业
            </button>
            <button
              onClick={() => setActiveTab('industry')}
              className={cn(
                'flex-1 flex items-center justify-center gap-1 py-2 text-sm font-medium transition-colors',
                activeTab === 'industry'
                  ? 'text-morning-orange border-b-2 border-morning-orange'
                  : 'text-gray-500 hover:text-gray-700'
              )}
            >
              <Building2 className="w-4 h-4" />
              行业场景
            </button>
          </div>

          {/* 标签列表 */}
          <div className="max-h-[300px] overflow-y-auto p-2">
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-morning-orange" />
              </div>
            ) : filteredTags.length === 0 ? (
              <div className="text-center py-8 text-gray-500 text-sm">
                没有找到匹配的标签
              </div>
            ) : (
              renderTagTree(filteredTags)
            )}
          </div>

          {/* 提示信息 */}
          {selectedTag && (
            <div className="px-4 py-2 bg-amber-50 border-t border-amber-100">
              <p className="text-xs text-amber-700">
                已选择：{selectedTag.name}
                {selectedTag.category === 'academic' && '（学科专业）'}
                {selectedTag.category === 'industry' && '（行业场景）'}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
