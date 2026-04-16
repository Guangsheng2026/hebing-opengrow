/**
 * Audio Player - Audio player interface
 *
 * Handles audio playback, pause, stop, and other operations
 * Loads pre-generated TTS audio files from IndexedDB or OSS
 *
 */

import { db } from '@/lib/utils/database';
import { getOSSMediaUrl } from '@/lib/utils/oss-media';
import { createLogger } from '@/lib/logger';

const log = createLogger('AudioPlayer');

/**
 * Audio player implementation
 */
export class AudioPlayer {
  private audio: HTMLAudioElement | null = null;
  private audioContext: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private onEndedCallback: (() => void) | null = null;
  private muted: boolean = false;
  private volume: number = 1;
  private playbackRate: number = 1;

  /**
   * Initialize audio context and gain node for volume amplification
   */
  private initAudioContext(audioElement: HTMLAudioElement): void {
    try {
      // Create audio context if not exists
      if (!this.audioContext) {
        this.audioContext = new AudioContext();
      }

      // Resume context if suspended (browsers suspend until user interaction)
      if (this.audioContext.state === 'suspended') {
        this.audioContext.resume();
      }

      // Create gain node if not exists
      if (!this.gainNode) {
        this.gainNode = this.audioContext.createGain();
        this.gainNode.gain.value = 1.5; // 1.5x volume boost
        this.gainNode.connect(this.audioContext.destination);
      }

      // Create source node and connect
      if (!this.sourceNode) {
        this.sourceNode = this.audioContext.createMediaElementSource(audioElement);
        this.sourceNode.connect(this.gainNode);
      }
    } catch (error) {
      log.error('Failed to init audio context:', error);
    }
  }

  /**
   * Play audio (from URL, OSS, or IndexedDB pre-generated cache)
   * @param audioId Audio ID
   * @param audioUrl Optional server-generated audio URL (takes priority over IndexedDB)
   * @returns true if audio started playing, false if no audio (TTS disabled or not generated)
   */
  public async play(audioId: string, audioUrl?: string): Promise<boolean> {
    try {
      // 1. Try audioUrl first (server-generated TTS)
      if (audioUrl) {
        this.stop();
        this.audio = new Audio();
        this.audio.src = audioUrl;
        
        // Use Web Audio API for volume boost
        this.initAudioContext(this.audio);
        
        if (this.muted) {
          this.audio.volume = 0;
          if (this.gainNode) this.gainNode.gain.value = 0;
        } else {
          this.audio.volume = 1.0; // Keep at max, use gainNode for control
          if (this.gainNode) this.gainNode.gain.value = this.volume * 1.5; // Apply volume with boost
        }
        
        this.audio.defaultPlaybackRate = this.playbackRate;
        this.audio.playbackRate = this.playbackRate;
        
        this.audio.addEventListener('ended', () => {
          this.onEndedCallback?.();
        });
        
        await this.audio.play();
        this.audio.playbackRate = this.playbackRate;
        return true;
      }

      // 2. Try IndexedDB (client-generated TTS)
      const audioRecord = await db.audioFiles.get(audioId);

      if (!audioRecord) {
        // Pre-generated audio does not exist (generation failed), skip silently
        return false;
      }

      // 3. Priority: OSS URL > Local blob
      let audioSrc: string;
      let needsRevoke = false;
      
      if (audioRecord.ossKey) {
        // Try to get presigned URL from OSS
        const ossUrl = await getOSSMediaUrl(audioRecord.ossKey);
        if (ossUrl) {
          audioSrc = ossUrl;
        } else {
          // Fallback to local blob if OSS URL fetch fails
          audioSrc = URL.createObjectURL(audioRecord.blob);
          needsRevoke = true;
        }
      } else {
        // No OSS key, use local blob
        audioSrc = URL.createObjectURL(audioRecord.blob);
        needsRevoke = true;
      }

      // Stop current playback
      this.stop();

      // Create audio element
      this.audio = new Audio();
      this.audio.src = audioSrc;

      // Use Web Audio API for volume boost
      this.initAudioContext(this.audio);
      
      // Set audio source
      if (this.muted) {
        this.audio.volume = 0;
        if (this.gainNode) this.gainNode.gain.value = 0;
      } else {
        this.audio.volume = 1.0; // Keep at max, use gainNode for control
        if (this.gainNode) this.gainNode.gain.value = this.volume * 1.5; // Apply volume with boost
      }

      // Apply playback rate
      this.audio.defaultPlaybackRate = this.playbackRate;
      this.audio.playbackRate = this.playbackRate;

      // Set ended callback
      this.audio.addEventListener('ended', () => {
        if (needsRevoke) {
          URL.revokeObjectURL(audioSrc);
        }
        this.onEndedCallback?.();
      });

      // Play
      await this.audio.play();
      // Re-apply after play() — some browsers reset during load
      this.audio.playbackRate = this.playbackRate;
      return true;
    } catch (error) {
      log.error('Failed to play audio:', error);
      throw error;
    }
  }

  /**
   * Pause playback
   */
  public pause(): void {
    if (this.audio && !this.audio.paused) {
      this.audio.pause();
    }
  }

  /**
   * Stop playback
   */
  public stop(): void {
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
      this.audio = null;
    }
    // Note: onEndedCallback intentionally NOT cleared here because play()
    // calls stop() internally — clearing would break the callback chain.
    // Stale callbacks are harmless: engine mode check prevents processNext().
  }

  /**
   * Resume playback
   */
  public resume(): void {
    if (this.audio?.paused) {
      this.audio.playbackRate = this.playbackRate;
      this.audio.play().catch((error) => {
        log.error('Failed to resume audio:', error);
      });
    }
  }

  /**
   * Get current playback status (actively playing, not paused)
   */
  public isPlaying(): boolean {
    return this.audio !== null && !this.audio.paused;
  }

  /**
   * Whether there is active audio (playing or paused, but not ended)
   * Used to decide whether to resume playback or skip to the next line
   */
  public hasActiveAudio(): boolean {
    return this.audio !== null;
  }

  /**
   * Get current playback time (milliseconds)
   */
  public getCurrentTime(): number {
    return this.audio ? this.audio.currentTime * 1000 : 0;
  }

  /**
   * Get audio duration (milliseconds)
   */
  public getDuration(): number {
    return this.audio && !isNaN(this.audio.duration) ? this.audio.duration * 1000 : 0;
  }

  /**
   * Set playback ended callback
   */
  public onEnded(callback: () => void): void {
    this.onEndedCallback = callback;
  }

  /**
   * Set mute state (takes effect immediately on currently playing audio)
   */
  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.audio) {
      if (muted) {
        this.audio.volume = 0;
        if (this.gainNode) this.gainNode.gain.value = 0;
      } else {
        this.audio.volume = 1.0;
        if (this.gainNode) this.gainNode.gain.value = this.volume * 1.5;
      }
    }
  }

  /**
   * Set volume (0-1)
   */
  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.audio && !this.muted) {
      this.audio.volume = 1.0;
      if (this.gainNode) this.gainNode.gain.value = this.volume * 1.5;
    }
  }

  /**
   * Set playback speed (takes effect immediately on currently playing audio)
   */
  public setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.5, Math.min(2, rate));
    if (this.audio) {
      this.audio.playbackRate = this.playbackRate;
    }
  }

  /**
   * Destroy the player
   */
  public destroy(): void {
    this.stop();
    this.onEndedCallback = null;
  }
}

/**
 * Create an audio player instance
 */
export function createAudioPlayer(): AudioPlayer {
  return new AudioPlayer();
}
