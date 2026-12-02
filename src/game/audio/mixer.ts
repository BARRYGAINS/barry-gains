import kick from "@/assets/audio/football-kick.ogg.asset.json";
import steps from "@/assets/audio/football-steps.ogg.asset.json";

export class FootballAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private muted = false;
  private lastStep = 0;
  async start() {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain(); this.master.gain.value = .3;
      const limiter = this.context.createDynamicsCompressor();
      limiter.threshold.value = -6; limiter.ratio.value = 12;
      this.analyser = this.context.createAnalyser(); this.analyser.fftSize = 256;
      this.master.connect(limiter); limiter.connect(this.analyser); this.analyser.connect(this.context.destination);
      for (const [name, url] of [["kick", kick.url], ["step", steps.url]]) {
        if (!name || !url) continue;
        void fetch(url).then(r => { if (!r.ok) throw new Error("Son indisponible"); return r.arrayBuffer(); })
          .then(b => this.context?.decodeAudioData(b)).then(b => { if (b) this.buffers.set(name, b); }).catch(() => {});
      }
    }
    await this.context.resume();
  }
  mute(value: boolean) { this.muted = value; if (this.master && this.context) this.master.gain.setTargetAtTime(value ? 0 : .3, this.context.currentTime, .03); }
  play(event: string | null) {
    const ctx = this.context; const bus = this.master;
    if (!ctx || !bus || this.muted || document.hidden) return;
    const buffer = this.buffers.get(event === "step" ? "step" : "kick");
    if ((event === "kick" || event === "save" || event === "step") && buffer) {
      const source = ctx.createBufferSource(); source.buffer = buffer; source.connect(bus); source.start();
    }
    if (event === "goal" || event === "whistle") {
      // Procedural whistle / celebration until real stadium recordings are supplied.
      for (let i = 0; i < (event === "goal" ? 3 : 1); i++) {
        const oscillator = ctx.createOscillator(); const gain = ctx.createGain();
        oscillator.frequency.value = event === "goal" ? 440 + i * 110 : 1800;
        gain.gain.setValueAtTime(.12, ctx.currentTime + i * .13);
        gain.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + i * .13 + .22);
        oscillator.connect(gain); gain.connect(bus); oscillator.start(ctx.currentTime + i * .13); oscillator.stop(ctx.currentTime + i * .13 + .23);
      }
    }
  }
  step(moving: boolean) { const t = performance.now(); if (moving && t - this.lastStep > 420) { this.lastStep = t; this.play("step"); } }
  meters() {
    if (!this.analyser) return { peak: 0, rms: 0, loaded: this.buffers.size };
    const values = new Float32Array(this.analyser.fftSize); this.analyser.getFloatTimeDomainData(values);
    return { peak: Math.max(...values.map(Math.abs)), rms: Math.sqrt(values.reduce((a, v) => a + v * v, 0) / values.length), loaded: this.buffers.size };
  }
  close() { void this.context?.close(); this.context = null; }
}