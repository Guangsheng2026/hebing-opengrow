/**
 * DialogueStreamBuffer — 对齐 OpenMAIC StreamBuffer 的对话播放控制层
 * 
 * 核心设计（复制 OpenMAIC）：
 * 1. ONE source of pacing (tick loop) — no double typewriter
 * 2. 队列化处理：消息先进队列，tick 按顺序处理
 * 3. TTS 同步：shouldHoldAfterReveal 等待 TTS 播完才显示下一条
 * 4. 逐字符显示：每 tickMs 显示 charsPerTick 个字符
 */

import type { TrainingCharacter } from './types';

// ─── Buffer Item Types ───────────────────────────────────────────────

export interface CharacterStartItem {
  kind: 'character_start';
  characterId: string;
  characterName: string;
  avatar?: string;
}

export interface CharacterEndItem {
  kind: 'character_end';
  characterId: string;
}

export interface TextItem {
  kind: 'text';
  messageId: string;
  characterId: string;
  text: string;
  /** When true, no more text will be appended. Tick can advance past once fully revealed. */
  sealed: boolean;
}

export interface ActionItem {
  kind: 'action';
  actionId: string;
  actionName: string;
  params: Record<string, unknown>;
}

export interface DoneItem {
  kind: 'done';
}

export type BufferItem =
  | CharacterStartItem
  | CharacterEndItem
  | TextItem
  | ActionItem
  | DoneItem;

// ─── Callbacks ───────────────────────────────────────────────────────

export interface DialogueBufferCallbacks {
  /** 角色开始发言 */
  onCharacterStart(characterId: string, characterName: string, avatar?: string): void;
  /** 角色发言结束 */
  onCharacterEnd(characterId: string): void;
  /**
   * 文本逐字符显示回调
   * @param characterId 角色ID
   * @param revealedText 当前显示的文本
   * @param fullText 完整文本
   * @param isComplete 是否完成（完全显示且已封印）
   */
  onTextReveal(
    characterId: string,
    revealedText: string,
    fullText: string,
    isComplete: boolean
  ): void;
  /** 动作触发 */
  onActionReady(actionId: string, actionName: string, params: Record<string, unknown>): void;
  /** 所有消息播放完成 */
  onDone(): void;
  /**
   * ⭐ TTS 同步回调（核心！）
   * 当文本显示完后，询问是否需要等待 TTS
   * 返回 { holding: true } 则等待，返回 { holding: false } 则继续下一条
   */
  shouldHoldForTTS?: () => { holding: boolean; segmentDone: number } | boolean;
}

// ─── Options ─────────────────────────────────────────────────────────

export interface DialogueBufferOptions {
  /** tick 间隔（毫秒），默认 30ms */
  tickMs?: number;
  /** 每次 tick 显示的字符数，默认 1 */
  charsPerTick?: number;
  /** 文本显示完后的延迟（毫秒），默认 500ms */
  postTextDelayMs?: number;
}

// ─── DialogueStreamBuffer Class ──────────────────────────────────────────────

export class DialogueStreamBuffer {
  // Queue
  private items: BufferItem[] = [];
  private readIndex = 0;
  private charCursor = 0;

  // Current state
  private currentCharacterId: string | null = null;
  private currentText = '';

  // Control
  private _paused = false;
  private _disposed = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  // Dwell / delay counters (in ticks)
  private _dwellTicksRemaining = 0;
  private _holdingForTTS = false;
  private _holdSegmentSnapshot = -1;
  private _segmentCounter = 0;

  // Config
  private readonly tickMs: number;
  private readonly charsPerTick: number;
  private readonly postTextDelayTicks: number;
  private readonly cb: DialogueBufferCallbacks;

  constructor(callbacks: DialogueBufferCallbacks, options?: DialogueBufferOptions) {
    this.cb = callbacks;
    this.tickMs = options?.tickMs ?? 30;
    this.charsPerTick = options?.charsPerTick ?? 1;
    this.postTextDelayTicks = Math.ceil((options?.postTextDelayMs ?? 500) / this.tickMs);
  }

  // ─── Push Methods ────────────────────────────────────────────────

  /** 推送角色开始发言 */
  pushCharacterStart(data: Omit<CharacterStartItem, 'kind'>): void {
    if (this._disposed) return;
    this.sealLastText();
    this.items.push({ kind: 'character_start', ...data });
  }

  /** 推送角色发言结束 */
  pushCharacterEnd(data: Omit<CharacterEndItem, 'kind'>): void {
    if (this._disposed) return;
    this.sealLastText();
    this.items.push({ kind: 'character_end', ...data });
  }

  /**
   * 推送文本
   * 如果最后一个 item 是未封印的 text，则追加到该 item
   * 否则创建新的 text item
   */
  pushText(messageId: string, delta: string, characterId?: string): void {
    if (this._disposed) return;
    const last = this.items[this.items.length - 1];
    if (last && last.kind === 'text' && !last.sealed) {
      last.text += delta;
    } else {
      this.items.push({
        kind: 'text',
        messageId,
        characterId: characterId ?? this.currentCharacterId ?? '',
        text: delta,
        sealed: false,
      });
    }
  }

  /** 封印文本（表示该消息已完整） */
  sealText(messageId: string): void {
    if (this._disposed) return;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      if (item.kind === 'text' && item.messageId === messageId && !item.sealed) {
        item.sealed = true;
        break;
      }
    }
  }

  /** 推送动作 */
  pushAction(data: Omit<ActionItem, 'kind'>): void {
    if (this._disposed) return;
    this.sealLastText();
    this.items.push({ kind: 'action', ...data });
  }

  /** 推送完成标记 */
  pushDone(): void {
    if (this._disposed) return;
    this.sealLastText();
    this.items.push({ kind: 'done' });
  }

  // ─── Control ─────────────────────────────────────────────────────

  /** 开始 tick 循环 */
  start(): void {
    if (this._disposed || this.timer) return;
    this.timer = setInterval(() => this.tick(), this.tickMs);
  }

  /** 暂停 */
  pause(): void {
    this._paused = true;
  }

  /** 继续 */
  resume(): void {
    this._paused = false;
  }

  /** 立即显示所有剩余内容 */
  flush(): void {
    if (this._disposed) return;
    while (this.readIndex < this.items.length) {
      const item = this.items[this.readIndex];
      switch (item.kind) {
        case 'text':
          this.cb.onTextReveal(item.characterId, item.text, item.text, true);
          this.currentText = item.text;
          break;
        case 'character_start':
          this.currentCharacterId = item.characterId;
          this.currentText = '';
          this.cb.onCharacterStart(item.characterId, item.characterName, item.avatar);
          break;
        case 'character_end':
          this.cb.onCharacterEnd(item.characterId);
          break;
        case 'action':
          this.currentText = '';
          this.cb.onActionReady(item.actionId, item.actionName, item.params);
          break;
        case 'done':
          this.cb.onDone();
          break;
      }
      this.readIndex++;
      this.charCursor = 0;
    }
  }

  /** 停止并释放资源 */
  dispose(): void {
    if (this._disposed) return;
    this._disposed = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  get paused(): boolean {
    return this._paused;
  }

  get disposed(): boolean {
    return this._disposed;
  }

  // ─── Internals ───────────────────────────────────────────────────

  private sealLastText(): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      if (item.kind === 'text' && !item.sealed) {
        item.sealed = true;
        break;
      }
      if (item.kind !== 'text') break;
    }
  }

  private tick(): void {
    if (this._paused || this._disposed) return;

    // 处理延迟计数
    if (this._dwellTicksRemaining > 0) {
      this._dwellTicksRemaining--;
      if (this._dwellTicksRemaining === 0 && this._holdingForTTS) {
        // 延迟结束，检查 TTS 是否还在播放
      } else {
        return;
      }
    }

    // TTS 等待检查（核心！）
    if (this._holdingForTTS) {
      const result = this.cb.shouldHoldForTTS?.();
      if (result) {
        if (typeof result === 'object') {
          if (!result.holding) {
            // TTS 播放完毕，继续下一条
            this._holdingForTTS = false;
            this._holdSegmentSnapshot = -1;
            this.readIndex++;
            this.charCursor = 0;
            return;
          }
          if (result.segmentDone !== this._holdSegmentSnapshot) {
            // 新段落开始，释放当前段落
            this._holdingForTTS = false;
            this._holdSegmentSnapshot = -1;
            this.readIndex++;
            this.charCursor = 0;
            return;
          }
          return; // 同一段落还在播放，继续等待
        }
        return; // boolean 形式，true 则继续等待
      }
      this._holdingForTTS = false;
      this._holdSegmentSnapshot = -1;
      this.readIndex++;
      this.charCursor = 0;
      return;
    }

    const item = this.items[this.readIndex];
    if (!item) return; // 队列空或追上，等待

    switch (item.kind) {
      case 'text': {
        // 推进字符光标
        this.charCursor = Math.min(this.charCursor + this.charsPerTick, item.text.length);
        const revealed = item.text.slice(0, this.charCursor);
        const fullyRevealed = this.charCursor >= item.text.length;
        const isComplete = fullyRevealed && item.sealed;

        // 回调：文本显示
        this.cb.onTextReveal(item.characterId, revealed, item.text, isComplete);
        this.currentText = revealed;

        // 如果完成，设置延迟并等待 TTS
        if (isComplete) {
          this._segmentCounter++;
          
          // 文本显示完后的延迟（给读者呼吸空间）
          if (this.postTextDelayTicks > 0) {
            this._dwellTicksRemaining = this.postTextDelayTicks;
          }

          // TTS 同步：等待语音播放完毕
          if (this.cb.shouldHoldForTTS) {
            this._holdingForTTS = true;
            const snap = this.cb.shouldHoldForTTS();
            this._holdSegmentSnapshot = typeof snap === 'object' ? snap.segmentDone : -1;
          } else {
            // 没有 TTS 回调，直接进入下一条
            this.readIndex++;
            this.charCursor = 0;
          }
        }
        break;
      }

      case 'character_start':
        this.currentCharacterId = item.characterId;
        this.currentText = '';
        this.cb.onCharacterStart(item.characterId, item.characterName, item.avatar);
        this.readIndex++;
        this.charCursor = 0;
        break;

      case 'character_end':
        this.cb.onCharacterEnd(item.characterId);
        this.readIndex++;
        this.charCursor = 0;
        break;

      case 'action':
        this.currentText = '';
        this.cb.onActionReady(item.actionId, item.actionName, item.params);
        this.readIndex++;
        this.charCursor = 0;
        break;

      case 'done':
        this.cb.onDone();
        if (this.timer) {
          clearInterval(this.timer);
          this.timer = null;
        }
        break;
    }
  }
}

// ─── Helper Function ───────────────────────────────────────────────

/**
 * 创建对话流缓冲区
 */
export function createDialogueStreamBuffer(
  callbacks: DialogueBufferCallbacks,
  options?: DialogueBufferOptions
): DialogueStreamBuffer {
  return new DialogueStreamBuffer(callbacks, options);
}
