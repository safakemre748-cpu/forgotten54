const asset = name => globalThis.forgottenAssets?.['audio/'+name+'.wav'] || new URL('./assets/audio/' + name + '.wav', import.meta.url);
const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const materials = ['concrete', 'wood', 'metal'];
const levels = {
  ui: .19, pickup: .38, door: .64, power: .52, scare: .53, howl: .51, radio: .32,
  success: .48, fail: .46, heartbeat: .41, breath: .36, wind: .13, rain: .13, step: .47,
};
const allNames = Object.keys(levels).filter(name => name !== 'step')
  .concat(materials.flatMap(kind => [1, 2].map(n => 'step-' + kind + '-' + n)));

function surfaceName(surface) {
  const name = String(surface || '').toLowerCase();
  if (/metal|steel|demir|çelik|grate/.test(name)) return 'metal';
  if (/wood|ahşap|tahta|toprak|soil|grass|earth|forest|leaf|dirt/.test(name)) return 'wood';
  return 'concrete';
}

function roomImpulse(context) {
  const duration = 1.35;
  const size = Math.round(context.sampleRate * duration);
  const buffer = context.createBuffer(2, size, context.sampleRate);
  let seed = 908;
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let smooth = 0;
    for (let i = 0; i < size; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      smooth = .63 * smooth + .37 * (seed / 2147483648 - 1);
      const t = i / context.sampleRate;
      data[i] = t > .018 ? smooth * Math.exp(-t * 5.6) * Math.min(1,(t-.018)*60) : 0;
    }
  }
  return buffer;
}

export class Soundscape {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.masterLevel = .73;
    this.stems = new Map();
    this.surface = 'concrete';
    this.stepSide = 0;
    this.gait = 0;
    this.pulse = 0;
    this.breath = .5;
    this.ambientClock = 12;
    this.position = {x:0,y:1.7,z:0,yaw:0};
    this.playing = false;
  }
  async unlock() {
    if (!this.ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return false;
      const ctx = this.ctx = new Audio();
      this.master = ctx.createGain();
      this.master.gain.value = this.masterLevel;
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 20;
      this.compressor.ratio.value = 5;
      this.master.connect(this.compressor).connect(ctx.destination);
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = roomImpulse(ctx);
      this.wet = ctx.createGain();
      this.wet.gain.value = .12;
      this.reverb.connect(this.wet).connect(this.master);
      this.loading = Promise.all(allNames.map(async name => {
        try {
          const response = await fetch(asset(name));
          if (!response.ok) throw new Error(String(response.status));
          const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
          if (ctx === this.ctx) this.buffers.set(name, buffer);
        } catch (err) { console.warn('Ses dosyası yüklenemedi', name, err.message); }
      }));
    }
    try { await this.ctx.resume(); } catch { return false; }
    await this.loading;
    return this.ctx?.state === 'running';
  }
  volume(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    this.masterLevel = clamp(n);
    if (this.ctx) this.master.gain.setTargetAtTime(this.masterLevel, this.ctx.currentTime, .04);
  }
  listener({x = 0,y = 1.7,z = 0,yaw = 0}) {
    this.position = {x,y,z,yaw};
    const l = this.ctx?.listener;
    if (!l) return;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (l.positionX) {
      l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z;
      l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz;
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else {
      l.setPosition(x,y,z);
      l.setOrientation(fx,0,fz,0,1,0);
    }
  }
  play(name, position, strength = 1) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !Number.isFinite(strength) || strength <= .001) return;
    const key = name === 'step' ? 'step-' + this.surface + '-' + (1 + this.stepSide++ % 2) : name;
    const buffer = this.buffers.get(key);
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = clamp(strength,0,2) * (levels[name] ?? .5);
    if (['step','door','pickup','howl','breath'].includes(name)) source.playbackRate.value = .94 + Math.random() * .12;
    source.connect(gain);
    let output = gain;
    if (position && Number.isFinite(position.x) && Number.isFinite(position.z)) {
      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 2.3;
      panner.rolloffFactor = .8;
      panner.maxDistance = 48;
      const y = Number.isFinite(position.y) ? position.y : this.position.y - .4;
      if (panner.positionX) {
        panner.positionX.value = position.x; panner.positionY.value = y; panner.positionZ.value = position.z;
      } else panner.setPosition(position.x,y,position.z);
      gain.connect(panner);
      output = panner;
    }
    output.connect(this.master);
    if (!['ui','heartbeat','breath','success','fail'].includes(name)) output.connect(this.reverb);
    source.onended = () => {
      source.disconnect(); gain.disconnect();
      if (gain !== output) output.disconnect();
    };
    source.start();
  }
  ambience(name, target) {
    const ctx = this.ctx;
    let stem = this.stems.get(name);
    if (!stem) {
      const buffer = this.buffers.get(name);
      if (!buffer || target <= .0001) return;
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.loop = true;
      const volume = ctx.createGain();
      volume.gain.value = 0;
      node.connect(volume).connect(this.master);
      node.start(0,Math.random()*buffer.duration);
      stem = {node,volume,target:-1};
      this.stems.set(name,stem);
    }
    if (Math.abs(target - stem.target) < .002) return;
    stem.target = target;
    stem.volume.gain.setTargetAtTime(target,ctx.currentTime,.35);
  }
  tick({dt = .016,speed = 0,running = false,stamina = 1,danger = 0,surface = 'concrete',roomSize = 12,playing = true} = {}) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    dt = clamp(dt,0,.2);
    this.surface = surfaceName(surface);
    if (roomSize === Infinity) roomSize = 65;
    const size = Number.isFinite(roomSize) ? roomSize : 12;
    const exposed = size >= 40 || /forest|grass|dirt|earth|toprak|soil|leaf/.test(surface);
    this.ambience('wind', playing ? (exposed ? .2 : .11) : 0);
    this.ambience('rain', playing ? (exposed ? .15 : .035) : 0);
    this.wet.gain.setTargetAtTime(exposed ? .023 : clamp(.07 + size * .008,.075,.33),ctx.currentTime,.18);
    if (!playing) {
      this.gait = 0; this.pulse = 0; this.breath = .4; this.playing = false;
      return;
    }
    if (!this.playing) { this.playing = true; this.ambientClock = 14 + Math.random() * 9; }
    if (speed > .12) {
      const cadence = running ? .325 : speed < 1.7 ? .69 : .49;
      this.gait -= dt;
      if (this.gait <= 0) {
        this.play('step',null,running ? .91 : speed < 1.7 ? .35 : .62);
        this.gait = cadence;
      }
    } else this.gait = Math.min(Math.max(this.gait,0),.07);
    stamina = clamp(stamina > 1 ? stamina/100 : stamina);
    danger = clamp(danger);
    this.pulse -= dt; this.breath -= dt; this.ambientClock -= dt;
    if (this.pulse <= 0) {
      if (danger > .12) this.play('heartbeat',null,.10 + .83*danger);
      this.pulse = 1.0 - .53*danger;
    }
    if (this.breath <= 0) {
      const effort = Math.max((1-stamina)*.95,running ? .55 : 0,danger*.48);
      this.play('breath',null, .072 + .86*effort);
      this.breath = 3.2 - 1.52*effort;
    }
    if (this.ambientClock <= 0) {
      const a = Math.random()*Math.PI*2, r = 8+Math.random()*7;
      this.play(Math.random() > .67 ? 'door' : 'step',{
        x:this.position.x+Math.sin(a)*r,y:this.position.y-.8,z:this.position.z+Math.cos(a)*r,
      },.49);
      this.ambientClock = 17 + Math.random()*18;
    }
  }
  dispose() {
    for (const {node,volume} of this.stems.values()) {
      node.stop(); node.disconnect(); volume.disconnect();
    }
    this.stems.clear();
    this.buffers.clear();
    if (this.ctx && this.ctx.state !== 'closed') this.ctx.close().catch(() => {});
    this.ctx = null; this.loading = null;
  }
}
