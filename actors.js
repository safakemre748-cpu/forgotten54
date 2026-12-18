import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const originals = new Map();
const tinted = new WeakMap();
const actorFiles = ['warden', 'listener', 'equipment', 'sleeves'];
const clothingColors = [null, '#806c4f', '#58604c', '#67505c'];
const alternateCoats = ['#767c65', '#735546', '#506575', '#7a7056'];
const lightColors = [null, '#9b8054', '#71878b', '#835d53'];
let loading;

/** Load once before entering a level, then reuse shared mesh buffers and maps for every actor. */
export function preloadActors() {
  if (!loading) {
    loading = Promise.all(actorFiles.map(async name => {
      const url = globalThis.forgottenAssets?.['models/'+name+'.glb'] || new URL('./assets/models/' + name + '.glb', import.meta.url).href;
      const model = await loader.loadAsync(url);
      originals.set(name, model.scene);
    })).catch(error => { loading = undefined; throw error; });
  }
  return loading;
}

function template(name) {
  const object = originals.get(name);
  if (!object) throw new Error('Önce preloadActors() çağrılmalı: ' + name);
  return object;
}

function colorMaterial(mat, color) {
  if (!color) return mat;
  let palette = tinted.get(mat);
  if (!palette) tinted.set(mat, palette = new Map());
  if (!palette.has(color)) {
    const copy = mat.clone();
    copy.color.set(color);
    palette.set(color, copy);
  }
  return palette.get(color);
}

function variantIndex(value) {
  const n = typeof value === 'object' && value !== null ? value.variant : value;
  return Math.abs(Math.trunc(Number(n) || 0)) % clothingColors.length;
}

function appearance(value) {
  const variant = variantIndex(value);
  const extraCoat = value?.skin === 1, brassLamp = value?.lamp === 1;
  return {variant, extraCoat, brassLamp, coat: (extraCoat ? alternateCoats : clothingColors)[variant], lamp: brassLamp ? '#b99a58' : lightColors[variant]};
}

function toggle(root, part, visible) {
  const object = root.getObjectByName(part);
  if (object) object.visible = visible;
}

function prepare(root, shadows, tintPart, color) {
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    if (color && mesh.material.name === tintPart) mesh.material = colorMaterial(mesh.material, color);
  });
  return root;
}

function gearObject(type, brass = false) {
  const mesh = template('equipment').getObjectByName('gear_' + type);
  if (!mesh) throw new Error('Bilinmeyen ekipman: ' + type);
  const copy = mesh.clone(true);
  if (type === 'light') toggle(copy, 'BrassFittings', brass);
  return copy;
}

function jointMap(root) {
  const joints = {};
  root.traverse(node => { if (node.name) joints[node.name] = node; });
  return joints;
}

export function makeActor(kind = 'player', variant = 0) {
  const creature = kind === 'creature';
  const body = template(creature ? 'listener' : 'warden').clone(true);
  const root = new THREE.Group();
  const colors = appearance(variant);
  root.add(prepare(body, true, 'jacket', creature ? null : colors.coat));
  if (!creature) {
    for (let i = 0; i < clothingColors.length; i++) toggle(body, 'Style' + i, colors.variant === i);
    toggle(body, 'ExtraCoat', colors.extraCoat);
  }
  const joints = jointMap(body);
  const state = { joints, creature, floor: joints.Pelvis.position.y, phase: 0, crouch: 0, gait: 0, last: undefined, gear: null, held: null, use: 0, itemCache: new Map(), colors };
  root.userData.motion = state;
  if (!creature) equipActor(state, 'light');
  return root;
}

function equipActor(s, next) {
  if (next === s.held) return;
  if (s.gear) s.gear.removeFromParent();
  s.held = next;
  s.gear = null;
  if (!next || !template('equipment').getObjectByName('gear_' + next)) return;
  if (!s.itemCache.has(next)) {
    const mesh = prepare(gearObject(next, s.colors.brassLamp), true, 'iron', next === 'light' ? s.colors.lamp : null);
    mesh.position.set(0, -.08, -.029);
    mesh.rotation.x = -.84;
    s.itemCache.set(next, mesh);
  }
  s.gear = s.itemCache.get(next);
  s.joints.HandR.add(s.gear);
}

function actionAmount(value) {
  if (typeof value === 'number') return THREE.MathUtils.clamp(value, 0, 1);
  return value && value !== 'idle' && value !== 'walk' ? 1 : 0;
}
function delta(s, time) {
  const d = s.last === undefined ? 1 / 60 : THREE.MathUtils.clamp(time - s.last, 0, .1);
  s.last = time;
  return d;
}
function gait(speed) { return Math.min(1, Math.max(0, Number(speed) || 0)); }

/** Pose the articulated GLB. The caller owns world position and heading. time is in seconds. */
export function updateActor(actor, {time = 0, speed = 0, crouch = false, action = 0, item} = {}) {
  const s = actor.userData.motion;
  if (!s) return;
  const dt = delta(s, time), ease = 1 - Math.exp(-dt * 12), j = s.joints;
  const target = gait(speed);
  s.gait += (target - s.gait) * ease;
  s.crouch += (Number(!!crouch) - s.crouch) * ease;
  s.use += (actionAmount(action) - s.use) * ease;
  const a = s.gait, c = s.crouch, use = s.use, odd = s.creature;
  s.phase += dt * (odd ? 3 + a * 4 : 4.5 + a * 5.8) * (.5 + .5 * a) * (1 - .35 * c);
  const stride = Math.sin(s.phase), breath = Math.sin(time * (odd ? 1.65 : 2.1));
  j.Pelvis.position.y = s.floor - c * .26 + a * Math.abs(Math.cos(s.phase)) * .019 + breath * .0035;
  j.Pelvis.rotation.y = stride * a * .085;
  j.Chest.rotation.set((odd ? .055 : 0) - c * .14 - a * .052 + breath * .013, -stride * a * .13, stride * a * .027);
  j.Head.rotation.set(.034 * breath + c * .1 - (odd ? use * .24 : 0), Math.sin(time * (odd ? 1.2 : .64)) * (odd ? .15 : .039), odd ? -.105 + Math.sin(time * .8) * .047 : stride * a * -.016);
  if (!odd && item !== undefined) equipActor(s, item);
  for (const [side, sign] of [['L', -1], ['R', 1]]) {
    const step = stride * sign, swing = step * a, swingBack = Math.max(0, -step) * a;
    j['Leg' + side].rotation.set(swing * (.57 - .2 * c) + c * .84, 0, sign * (.034 + c * .07));
    j['Shin' + side].rotation.x = -swingBack * .72 - c * 1.58;
    const boot = j['Boot' + side];
    if (boot) boot.rotation.x = Math.max(0, swing) * -.24 + c * .70;
    if (odd) {
      j['Arm' + side].rotation.set(-swing * .45 + .12 + use * (.91 + .14 * sign), sign * .05, sign * (.07 + use * .16));
      j['Fore' + side].rotation.x = .13 + swingBack * .3 + use * .36;
      j['Hand' + side].rotation.set(-.16 + breath * .09, sign * .2, sign * .11);
    } else {
      const holding = side === 'R' && !!s.gear;
      j['Arm' + side].rotation.set(holding ? .36 - swing * .13 + use * .42 : -.1 - swing * .54, 0, sign * (.09 + c * .045));
      j['Fore' + side].rotation.x = holding ? .72 + use * .16 : .20 + swingBack * .28;
      j['Hand' + side].rotation.x = holding ? -.10 : -.03;
    }
  }
}

const gripOffsets = {
  light: [0, 0, 0, 0, 0, 0], battery: [-.004, .019, -.002, -.25, 0, -.15],
  key: [-.001, .032, .003, -.14, .55, .03], fuse: [-.001,.015, .002, -.25, 0, -.12],
  radio: [-.004,.045,-.005,-.11, 2.87, -.12], tablet: [-.06,.067,-.019,-.20, 2.83, -.08],
  sensor: [-.003,.037,-.007,-.11,2.92,-.09], nightcam: [-.01,.019,-.022,.03,-.03,-.06],
  document: [-.049,.073,-.023,-.2,2.90,-.08]
};

export function makeHands(variant = 0) {
  const colors = appearance(variant), root = new THREE.Group(), pivot = new THREE.Group(), items = new Map();
  const sleeve = prepare(template('sleeves').clone(true), false, 'jacket', colors.coat);
  toggle(sleeve, 'ExtraCuff', colors.extraCoat);
  root.add(pivot); pivot.add(sleeve);
  let diode;
  for (const [type, [x,y,z,rx,ry,rz]] of Object.entries(gripOffsets)) {
    const gear = prepare(gearObject(type, colors.brassLamp), false, 'iron', type === 'light' ? colors.lamp : null);
    gear.position.set(x,y,z); gear.rotation.set(rx,ry,rz); gear.visible = type === 'light';
    if (type === 'light') gear.traverse(mesh => {
      if (mesh.isMesh && mesh.material.name === 'lamp') { diode = mesh.material = mesh.material.clone(); }
    });
    items.set(type,gear); pivot.add(gear);
  }
  root.userData.hands = { pivot, items, diode, current: 'light', next: 'light', switchTime: 1, use: 0, gait: 0, phase: 0, last: undefined };
  updateHands(root);
  return root;
}

/** View model, mounted directly under the perspective camera. Optional shake=false disables gait bob. */
export function updateHands(hands, {time = 0, speed = 0, crouch = false, item = 'light', action = 0, light = true, shake = true} = {}) {
  const s = hands.userData.hands;
  if (!s) return;
  const dt = delta(s,time),ease=1-Math.exp(-dt*12);
  if (item !== s.next) { s.next = item; s.switchTime = 0; }
  s.switchTime = Math.min(1, s.switchTime + dt * 4.5);
  if (s.switchTime >= .46 && s.next !== s.current) {
    if (s.items.has(s.current)) s.items.get(s.current).visible = false;
    if (s.items.has(s.next)) s.items.get(s.next).visible = true;
    s.current = s.next;
  }
  s.use += (actionAmount(action) - s.use) * ease;
  s.gait += (gait(speed) - s.gait) * ease;
  s.phase += dt * (6.5+s.gait*4.5);
  const swap = Math.sin(s.switchTime * Math.PI), a = shake ? s.gait : 0;
  const breathing = shake ? Math.sin(time * 1.75) * .0019 : 0;
  const pivot = s.pivot;
  pivot.position.set(.181 + Math.sin(s.phase) * a * .009 - s.use * .04, -.166 + Math.abs(Math.cos(s.phase)) * a * .009 + breathing - swap * .14 - (crouch ? .006 : 0), -.388 + a * .017 - s.use * .057);
  pivot.rotation.set(-.032 - swap * .62 + s.use * .20, -.045 + Math.sin(s.phase) * a * .023, -.095 + swap * .34 + Math.sin(s.phase) * a * .031);
  if (s.diode) s.diode.emissiveIntensity = light ? 1.5 : .03;
}

/** Returns a floor-aligned equipment object, in metres. Its geometry can be reused on shelves. */
export function makePickup(type) {
  const root = new THREE.Group(), part = prepare(gearObject(type),true);
  if (['document','key','tablet','radio','sensor'].includes(type)) part.rotation.x = Math.PI * .47;
  if (type === 'battery' || type === 'fuse') part.rotation.z = 1.37;
  if (type === 'light') part.rotation.z = .19;
  root.add(part);
  const box = new THREE.Box3().setFromObject(part);
  part.position.y -= box.min.y;
  root.userData.itemType = type;
  return root;
}
