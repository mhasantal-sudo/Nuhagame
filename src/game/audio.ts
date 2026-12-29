/**
 * Zero-dependency Web Audio synthesizer for playful arcade SFX & a gentle holiday loop.
 */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private coinPitchStep = 0;
  private lastCoinTime = 0;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  public unlock(): void {
    if (this.muted) return;
    if (typeof navigator !== 'undefined' && 'userActivation' in navigator && !navigator.userActivation.hasBeenActive) {
      return;
    }
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopMusic();
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public startMusic(): void {
    if (this.muted || this.bgmTimer !== null) return;
    this.unlock();
    // Cheerful bouncy winter bells melody
    const melody = [
      659.25, 0, 659.25, 0, 659.25, 0, 0, 0,
      659.25, 0, 659.25, 0, 659.25, 0, 0, 0,
      659.25, 783.99, 523.25, 587.33, 659.25, 0, 0, 0,
      698.46, 698.46, 698.46, 698.46, 698.46, 659.25, 659.25, 0,
    ];
    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const freq = melody[this.bgmStep % melody.length];
      this.bgmStep++;
      if (freq > 0) {
        this.playTone(freq, 'triangle', 0.14, 0.025, 0.01);
      }
    }, 170);
  }

  public stopMusic(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    duration: number,
    volume: number,
    slideTo?: number
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined && slideTo > 20) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCoin(): void {
    this.unlock();
    const now = performance.now();
    if (now - this.lastCoinTime < 450) {
      this.coinPitchStep = Math.min(8, this.coinPitchStep + 1);
    } else {
      this.coinPitchStep = 0;
    }
    this.lastCoinTime = now;
    const base = 780 * Math.pow(1.045, this.coinPitchStep);
    this.playTone(base, 'sine', 0.11, 0.09, base * 1.42);
  }

  public playJump(): void {
    this.unlock();
    this.playTone(260, 'sine', 0.18, 0.08, 620);
  }

  public playLand(): void {
    this.playTone(130, 'triangle', 0.08, 0.05, 65);
  }

  public playSlide(): void {
    this.unlock();
    this.playTone(340, 'triangle', 0.16, 0.055, 140);
  }

  public playLaneShift(): void {
    this.unlock();
    this.playTone(420, 'sine', 0.065, 0.04, 520);
  }

  public playPowerUp(): void {
    this.unlock();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      window.setTimeout(() => this.playTone(f, 'triangle', 0.16, 0.085), idx * 55);
    });
  }

  public playStocking(): void {
    this.unlock();
    [659.25, 880, 1174.66].forEach((f, idx) => {
      window.setTimeout(() => this.playTone(f, 'sine', 0.15, 0.09), idx * 60);
    });
  }

  public playBoardOn(): void {
    this.unlock();
    this.playTone(300, 'sawtooth', 0.16, 0.045, 740);
    window.setTimeout(() => this.playTone(880, 'triangle', 0.14, 0.06), 70);
  }

  public playBoardSave(): void {
    this.playTone(540, 'square', 0.18, 0.06, 150);
    window.setTimeout(() => this.playTone(720, 'triangle', 0.24, 0.075, 1080), 80);
  }

  public playStumble(): void {
    this.playTone(180, 'sawtooth', 0.22, 0.085, 85);
    window.setTimeout(() => this.playTone(1150, 'sine', 0.18, 0.055, 920), 60);
  }

  public playCrash(): void {
    this.stopMusic();
    this.playTone(210, 'sawtooth', 0.32, 0.1, 58);
    window.setTimeout(() => this.playTone(340, 'triangle', 0.28, 0.08, 170), 120);
  }

  public dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
