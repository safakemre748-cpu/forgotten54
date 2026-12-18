// Original, deterministic Foley for The Forgotten. Run with Node.js from any directory.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('../public/assets/audio/', import.meta.url));
mkdirSync(folder, { recursive: true });
const sr = 22050;
const tau = Math.PI * 2;

function source(seed) {
  let value = seed >>> 0;
  return () => {
    value = (1664525 * value + 1013904223) >>> 0;
    return value / 2147483648 - 1;
  };
}
function smoothNoise() {
  let state = 0;
  return (value, hz) => (state += (1 - Math.exp(-tau * hz / sr)) * (value - state));
}
function bandpass(hz, q = 1) {
  const w = tau * hz / sr;
  const alpha = Math.sin(w) / (2 * q);
  const b = alpha / (1 + alpha);
  const a1 = -2 * Math.cos(w) / (1 + alpha);
  const a2 = (1 - alpha) / (1 + alpha);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x => {
    const y = b * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}
const sin = Math.sin;
const exp = Math.exp;
const bell = (t, center, width) => exp(-Math.pow((t - center) / width, 2));
function impact(t, start, decay, attack = .005) {
  const d = t - start;
  return d > 0 ? (1 - exp(-d / attack)) * exp(-d / decay) : 0;
}

function write(name, duration, sample, peak = .75, loop = false) {
  const size = Math.floor(duration * sr);
  const overlap = loop ? Math.floor(.7 * sr) : 0;
  const data = new Float32Array(size + overlap);
  let avg = 0, previous = 0;
  for (let i = 0; i < data.length; i++) {
    // DC blocker protects small transducers from subsonic energy.
    const raw = sample(i / sr, i);
    avg = raw - previous + .996 * avg;
    previous = raw;
    data[i] = avg;
  }
  if (loop) {
    for (let i = 0; i < overlap; i++) {
      const k = i / overlap;
      data[i] = data[size + i] * (1 - k) + data[i] * k;
    }
  } else {
    for (let i = 0; i < size; i++) data[i] *= Math.min(1, i / 70, (size - 1 - i) / 290);
  }
  let top = .001;
  for (let i = 0; i < size; i++) top = Math.max(top, Math.abs(data[i]));
  const wav = Buffer.alloc(44 + size * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 2, 28); wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(size * 2, 40);
  for (let i = 0; i < size; i++) wav.writeInt16LE(Math.round(32767 * peak * data[i] / top), 44 + i * 2);
  writeFileSync(new URL('../public/assets/audio/' + name + '.wav', import.meta.url), wav);
}

for (const [j, material] of ['concrete', 'wood', 'metal'].entries()) {
  for (let v = 0; v < 2; v++) {
    const rnd = source(330 + 831 * j + 13 * v);
    const body = bandpass(95 + j * 28 + v * 10, .75);
    const scuff = bandpass(775 + 143 * v);
    const grit = bandpass(1760 + j * 140), low = smoothNoise();
    write('step-' + material + '-' + (v + 1), .58, t => {
      const n = rnd(), toe = .096 + .014 * v;
      const boot = impact(t, .008, .045) + impact(t, toe, .035) * .62;
      const soft = body(n) * 4 + .17 * sin(tau * (80 + 18 * j) * t) * exp(-t * 31);
      const grains = grit(n) * .13 * (impact(t, toe + .024, .06, .014) + impact(t, .008, .025));
      let ring = 0;
      const modes = [[142, 213, 339], [112, 262, 484], [189, 487, 911]][j];
      for (const [k, hz] of modes.entries()) {
        ring += sin(tau * hz * (1 + v * .028) * t) / (k + 1) * impact(t, .013, [.024, .062, .113][j]);
      }
      const cloth = low(n, 320) * .23 * bell(t, toe + .12, .061);
      return boot * soft + cloth + grains + scuff(n) * .22 * boot + ring * [.09,.14,.18][j];
    });
  }
}
{
  const rnd = source(994), scrape = bandpass(680, 1.7), body = bandpass(135);
  let phase = 0;
  write('door', 1.76, t => {
    const n = rnd();
    phase += tau * (225 + 56 * sin(6 * t) + 25 * sin(17 * t) + n * 2) / sr;
    const creak = bell(t, .55, .32) + .6 * bell(t, 1.02, .1);
    return (sin(phase) + .4 * sin(2.04 * phase) + .12 * sin(4.96 * phase)) *
      (.08 + .12 * Math.pow(sin(50 * t + sin(17 * t)), 4)) * creak +
      scrape(n) * .16 * creak + (body(n) + .2 * sin(tau * 85 * t)) *
      (impact(t, .028, .038) + 2 * impact(t, 1.32, .13));
  });
}
{
  const rnd = source(151), rattle = bandpass(1700), body = bandpass(550);
  write('pickup', .49, t => {
    const n = rnd(), lift = impact(t, .015, .066, .015);
    return body(n) * lift + (rattle(n) * .45 + sin(tau * 1250 * t) * .05) *
      (impact(t, .145, .05) + impact(t, .22, .038));
  }, .53);
}
{
  const rnd = source(59), lo = smoothNoise(), grit = bandpass(1100);
  write('power', 1.46, t => {
    const n = rnd();
    return Math.min(1,t * 1.5) * (.17 * sin(tau * 52 * t + 3 * Math.exp(-t * 4)) +
      .04 * sin(tau * 104 * t)) * exp(-t) +
      impact(t,.045,.11) * (lo(n,220) + .24 * sin(tau*96*t)) +
      grit(n) * (.8 * impact(t,.12,.065) + .6 * impact(t,.35,.08) + .5 * impact(t,.55,.055));
  });
}
{
  const rnd = source(14), lo = smoothNoise(), wind = bandpass(360, .8), air = bandpass(1180, 1);
  write('wind', 11, t => {
    const n = rnd(), gust = .37 + .15 * sin(t * 1.02) + .19 * sin(.33 + t * .71);
    return (.7 * lo(n, 110) + .38 * wind(n) + .06 * air(n)) * gust +
      .009 * sin(tau * 47.2 * t) + .005 * sin(tau * 49.1 * t);
  }, .72, true);
}
{
  const rnd = source(576), drops = bandpass(1310, .9), drain = bandpass(550, 1.4);
  let a = 0, last = 0;
  write('rain', 8.4, t => {
    const n = rnd();
    if (n > .998) a = .22 + Math.abs(rnd()) * .7;
    a *= .995;
    const hiss = n - last; last = n;
    return (.8 * drops(n) + .22 * drain(n) + hiss * .035) * (.16 + .05 * sin(t*.9) + a * .4);
  }, .59, true);
}
{
  const rnd = source(217), air = bandpass(575,.82), noise = bandpass(1550,1.2);
  let phase = 0;
  write('howl', 2.7, t => {
    phase += tau * (67 + 32 * bell(t,.86,.53) + 1.8 * sin(24*t) + 4*sin(9.3*t)) / sr;
    const n = rnd(), bow = bell(t,.96,.43) + .46 * bell(t,1.68,.35);
    return (.22 * sin(phase) + .11 * sin(1.49 * phase) + .06 * sin(3.02*phase + .5 * sin(phase)) +
      .06 * sin(5.13*phase) + .49 * air(n) * (.2 + .8 * Math.pow(sin(phase/6),2)) + noise(n) * .09) * bow;
  });
}
{
  const rnd = source(45), air = bandpass(820,.8), scrape = bandpass(336,1.3);
  write('scare', 1.5, t => {
    const n = rnd(), e = impact(t,.025,.33,.023);
    return e * (.58 * scrape(n) + .36 * air(n) + .28 * sin(tau*(67*t + 3*(1-exp(-t*8))))
      + .11*sin(tau*(192*t - 34*t*t))) + .18 * impact(t,.52,.22,.027) * scrape(n);
  }, .7);
}
{
  const rnd = source(961), inhale = bandpass(1160,.82), exhale = bandpass(480,.83);
  write('breath', 1.65, t => {
    const n = rnd();
    return inhale(n) * .32 * bell(t,.33,.2) + exhale(n) * .8 * bell(t,1.02,.31);
  }, .64);
  write('heartbeat', .53, t =>
    impact(t,.012,.060,.014)*sin(tau*(53*t + .7*(1-exp(-t*20)))) +
    .84 * impact(t,.178,.052,.01)*sin(tau*66*(t-.178)), .62);
}
{
  const rnd = source(360), mid = bandpass(1480), click = bandpass(880);
  write('radio', .68, t => {
    const n = rnd();
    return mid(n) * (.4 * bell(t,.24,.13) + .26 * bell(t,.46,.058)) +
      click(n) * impact(t,.035,.008) + .12 * sin(tau*744*t) * impact(t,.54,.025);
  }, .49);
  write('ui', .15, t => .22 * sin(tau*443*t) * impact(t,.003,.018,.002)
    + click(rnd()) * .6 * impact(t,.015,.026,.003), .49);
}
for (const [name, notes] of [['success',[164.81,246.94,329.63]],['fail',[141.6,126,94.39]]]) {
  write(name, 2.6, t => notes.reduce((sum, hz, i) => {
    const d = t - .19 * i;
    return sum + (sin(tau*hz*d) + .23 * sin(tau*hz*2.01*d)) * impact(t,.06+.19*i,.57+.08*i,.095);
  }, 0), .56);
}
