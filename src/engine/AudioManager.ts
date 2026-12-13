import { GearState } from '../types';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenPhase = 0;
  private bgmEl: HTMLAudioElement | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private loopNoiseBuf: AudioBuffer | null = null;
  private unlocked = false;
  private muted = false;
  private masterVolume = 0.8;
  private hornActive = false;
  private lastVirtualGear = 1;

  constructor(initialMuted = false, initialVolume = 0.8) {
    this.muted = initialMuted;
    this.masterVolume = Math.max(0, Math.min(1, initialVolume));
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume,
        this.ctx.currentTime,
        0.04
      );
    }
    if (this.bgmEl) {
      this.bgmEl.volume = 0.22 * this.masterVolume;
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.bgmEl) {
      this.bgmEl.muted = m;
      this.bgmEl.volume = 0.22 * this.masterVolume;
      if (!m && this.unlocked && this.bgmEl.paused) {
        this.bgmEl.play().catch(() => {});
      }
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : this.masterVolume, this.ctx.currentTime, 0.05);
    }
    if (m && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.bgmEl && !this.muted && this.bgmEl.paused) {
        this.bgmEl.play().catch(() => {});
      }
      return;
    }
    this.unlocked = true;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      const sr = this.ctx.sampleRate;
      // Short impact noise buffer
      this.noiseBuf = this.ctx.createBuffer(1, Math.floor(sr * 0.45), sr);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.12));
      }

      // Looping 2-second pink-ish noise buffer for tire grip & ambient rain
      this.loopNoiseBuf = this.ctx.createBuffer(1, Math.floor(sr * 2.0), sr);
      const ldata = this.loopNoiseBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < ldata.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.95 * b2 + w * 0.048;
        ldata[i] = (b0 + b1 + b2 + w * 0.06) * 0.55;
      }

      // Adaptive Engine Synth (dual-oscillator + dynamic lowpass filter)
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 220;
      this.engineFilter.Q.value = 1.4;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 52;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 78;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.engineOsc1.start();
      this.engineOsc2.start();

      // Tire grip / screech loop
      const tireSrc = this.ctx.createBufferSource();
      tireSrc.buffer = this.loopNoiseBuf;
      tireSrc.loop = true;
      this.tireFilter = this.ctx.createBiquadFilter();
      this.tireFilter.type = 'bandpass';
      this.tireFilter.frequency.value = 1450;
      this.tireFilter.Q.value = 5.5;
      this.tireGain = this.ctx.createGain();
      this.tireGain.gain.value = 0;
      tireSrc.connect(this.tireFilter);
      this.tireFilter.connect(this.tireGain);
      this.tireGain.connect(this.masterGain);
      tireSrc.start();

      // Ambient rain / city air bed
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.loopNoiseBuf;
      rainSrc.loop = true;
      this.rainFilter = this.ctx.createBiquadFilter();
      this.rainFilter.type = 'bandpass';
      this.rainFilter.frequency.value = 1100;
      this.rainFilter.Q.value = 0.7;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(this.rainFilter);
      this.rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      // Emergency Siren oscillator
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0.0;
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'triangle';
      this.sirenOsc.frequency.value = 680;
      this.sirenOsc.connect(this.sirenGain);
      this.sirenGain.connect(this.masterGain);
      this.sirenOsc.start();
    } catch {
      this.ctx = null;
    }

    // Background music element
    try {
      this.bgmEl = new Audio('./assets/audio/bgm_city.mp3');
      this.bgmEl.loop = true;
      this.bgmEl.volume = 0.22 * this.masterVolume;
      this.bgmEl.muted = this.muted;
      if (!this.muted) {
        this.bgmEl.play().catch(() => {});
      }
    } catch {
      this.bgmEl = null;
    }
  }

  public updateEngine(
    speedKmh: number,
    active: boolean,
    gear: GearState = 'D',
    revving = false
  ): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const absSpeed = Math.abs(speedKmh);
    let rpm01 = 0.08;
    if (gear === 'N' || gear === 'P') {
      rpm01 = revving ? 0.62 : 0.06;
    } else if (gear === 'R') {
      rpm01 = Math.min(1, 0.14 + (absSpeed / 30) * 0.78);
    } else {
      // Simulate 5-speed automatic gear shifts for realistic RPM cadence
      const thresholds = [0, 22, 44, 68, 94, 140];
      let vGear = 1;
      for (let g = 1; g <= 5; g++) {
        if (absSpeed >= thresholds[g - 1]) vGear = g;
      }
      if (vGear > this.lastVirtualGear && absSpeed > 18) {
        this.lastVirtualGear = vGear;
      } else if (vGear < this.lastVirtualGear) {
        this.lastVirtualGear = vGear;
      }
      const lo = thresholds[vGear - 1];
      const hi = thresholds[vGear];
      const gearFrac = Math.max(0, Math.min(1, (absSpeed - lo) / Math.max(1, hi - lo)));
      rpm01 = 0.12 + gearFrac * 0.76 + (vGear - 1) * 0.03;
    }

    const baseFreq = 46 + rpm01 * 112;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.055);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * (gear === 'R' ? 1.62 : 1.49), now, 0.055);
    this.engineFilter.frequency.setTargetAtTime(180 + rpm01 * 520, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.025 + rpm01 * 0.045, now, 0.07);
  }

  public updateTireScreech(intensity01: number): void {
    if (!this.ctx || !this.tireGain || !this.tireFilter) return;
    const now = this.ctx.currentTime;
    const clamped = this.muted ? 0 : Math.max(0, Math.min(1, intensity01));
    this.tireGain.gain.setTargetAtTime(clamped * 0.055, now, 0.05);
    this.tireFilter.frequency.setTargetAtTime(1250 + clamped * 550, now, 0.05);
  }

  public updateAmbientWeather(isRain: boolean, isSnow: boolean, active: boolean): void {
    if (!this.ctx || !this.rainGain || !this.rainFilter) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.rainGain.gain.setTargetAtTime(0, now, 0.15);
      return;
    }
    if (isRain) {
      this.rainFilter.frequency.setTargetAtTime(1350, now, 0.1);
      this.rainGain.gain.setTargetAtTime(0.065, now, 0.15);
    } else if (isSnow) {
      this.rainFilter.frequency.setTargetAtTime(480, now, 0.1);
      this.rainGain.gain.setTargetAtTime(0.032, now, 0.15);
    } else {
      // Subtle city breeze
      this.rainFilter.frequency.setTargetAtTime(340, now, 0.1);
      this.rainGain.gain.setTargetAtTime(0.012, now, 0.2);
    }
  }

  public updateSiren(dt: number, active: boolean, proximity01 = 1): void {
    if (!this.ctx || !this.sirenGain || !this.sirenOsc) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    this.sirenPhase += dt * 4.2;
    const freq = 660 + Math.sin(this.sirenPhase) * 210;
    this.sirenOsc.frequency.setTargetAtTime(freq, now, 0.03);
    const vol = Math.max(0.01, Math.min(0.085, 0.085 * proximity01));
    this.sirenGain.gain.setTargetAtTime(vol, now, 0.05);
  }

  public setHorn(on: boolean): void {
    if (on === this.hornActive) return;
    this.hornActive = on;
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (on) {
      this.hornGain = this.ctx.createGain();
      this.hornGain.gain.setValueAtTime(0.001, now);
      this.hornGain.gain.exponentialRampToValueAtTime(0.11, now + 0.03);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 820;
      filter.Q.value = 1.5;

      this.hornOsc1 = this.ctx.createOscillator();
      this.hornOsc1.type = 'sawtooth';
      this.hornOsc1.frequency.value = 415;
      this.hornOsc2 = this.ctx.createOscillator();
      this.hornOsc2.type = 'sawtooth';
      this.hornOsc2.frequency.value = 515;

      this.hornOsc1.connect(filter);
      this.hornOsc2.connect(filter);
      filter.connect(this.hornGain);
      this.hornGain.connect(this.masterGain);
      this.hornOsc1.start(now);
      this.hornOsc2.start(now);
    } else {
      if (this.hornGain) {
        this.hornGain.gain.setTargetAtTime(0.0001, now, 0.03);
      }
      const o1 = this.hornOsc1;
      const o2 = this.hornOsc2;
      setTimeout(() => {
        try {
          o1?.stop();
          o2?.stop();
        } catch {}
      }, 90);
      this.hornOsc1 = null;
      this.hornOsc2 = null;
      this.hornGain = null;
    }
  }

  public playGearShift(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.06);
    g.gain.setValueAtTime(0.085, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playUiClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(1240, now + 0.025);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  public playWiperSwish(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.frequency.linearRampToValueAtTime(980, now + 0.14);
    bp.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.03, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  public playSeatbeltClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [1200, 1680];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.045;
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.07, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.04);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.045);
    });
  }

  public playSwitchClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(840, now);
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playCrash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, now);
      bp.Q.value = 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
    }

    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(140, now);
    thud.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    thudGain.gain.setValueAtTime(0.32, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.26);

    const clang = this.ctx.createOscillator();
    const clangGain = this.ctx.createGain();
    clang.type = 'square';
    clang.frequency.setValueAtTime(480, now);
    clang.frequency.exponentialRampToValueAtTime(210, now + 0.18);
    clangGain.gain.setValueAtTime(0.09, now);
    clangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    clang.connect(clangGain);
    clangGain.connect(this.masterGain);
    clang.start(now);
    clang.stop(now + 0.22);

    try {
      navigator.vibrate?.([40, 20, 40]);
    } catch {}
  }

  public playOffRoadWarning(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      const t0 = now + i * 0.09;
      osc.frequency.setValueAtTime(340 - i * 45, t0);
      g.gain.setValueAtTime(0.06, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.07);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.08);
    }
  }

  public playCheckpoint(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.12);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playTurnClick(high: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(high ? 920 : 640, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 880];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.09, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  }

  public playSuccess(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.085;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.11, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.38);
    });
  }

  public playViolation(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t0 = now + i * 0.14;
      osc.frequency.setValueAtTime(i === 0 ? 220 : 175, t0);
      gain.gain.setValueAtTime(0.08, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.13);
    }
  }

  public announceSign(speechText: string): void {
    this.playChime();
    if (this.muted) return;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(speechText);
        utter.lang = 'uz-UZ';
        utter.rate = 1.02;
        utter.volume = 0.85 * this.masterVolume;
        window.speechSynthesis.speak(utter);
      } catch {}
    }
  }

  public dispose(): void {
    this.setHorn(false);
    try {
      if (this.bgmEl) {
        this.bgmEl.pause();
        this.bgmEl.src = '';
        this.bgmEl = null;
      }
      if (this.ctx) {
        this.ctx.close().catch(() => {});
        this.ctx = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}
