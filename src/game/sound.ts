export class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  public unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    delay = 0
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playJump(): void {
    this.tone(310, 640, 0.14, 'sine', 0.14);
  }

  public playLand(): void {
    this.tone(165, 90, 0.07, 'triangle', 0.08);
  }

  public playHit(): void {
    this.tone(230, 75, 0.24, 'sawtooth', 0.16);
    this.tone(145, 55, 0.28, 'square', 0.1, 0.04);
  }

  public playFall(): void {
    this.tone(480, 110, 0.36, 'triangle', 0.14);
  }

  public playTick(): void {
    this.tone(880, 720, 0.06, 'sine', 0.08);
  }

  public playWin(): void {
    this.tone(523.25, 523.25, 0.14, 'triangle', 0.15, 0);
    this.tone(659.25, 659.25, 0.14, 'triangle', 0.15, 0.11);
    this.tone(783.99, 783.99, 0.16, 'triangle', 0.15, 0.22);
    this.tone(1046.5, 1046.5, 0.38, 'triangle', 0.17, 0.34);
  }

  public playLose(): void {
    this.tone(340, 300, 0.18, 'sawtooth', 0.11, 0);
    this.tone(290, 240, 0.22, 'sawtooth', 0.11, 0.18);
    this.tone(220, 115, 0.36, 'sawtooth', 0.12, 0.38);
  }
}
