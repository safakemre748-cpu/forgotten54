// Rooms forward these small signalling objects only. WebRTC carries live audio.
function configuredServers(value) {
  const list = Array.isArray(value) ? value : value?.iceServers;
  return Array.isArray(list) && list.every(entry => entry && typeof entry === 'object' &&
    (typeof entry.urls === 'string' || Array.isArray(entry.urls))) ? list : null;
}

export class Voice {
  constructor(send,onStatus = () => {}) {
    this.send = send;
    this.onStatus = onStatus;
    this.selfId = '';
    this.players = new Map();
    this.peers = new Map();
    this.ready = new Set();
    this.announced = new Set();
    this.queued = new Map();
    this.stream = null;
    this.context = null;
    this.intent = false;
    this.epoch = 0;
    this.pending = null;
    this.ice = [];
    this.pendingConfig = null;
    this.outputVolume = 1;
  }
  async config() {
    const supplied = configuredServers(globalThis.ICE_SERVERS);
    if (supplied) return supplied;
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(),2200);
    try {
      const res = await fetch(new URL('./api/ice',document.baseURI),{
        signal:abort.signal,headers:{Accept:'application/json'},cache:'no-store',
      });
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const servers = configuredServers(await res.json());
        if (servers) return servers;
      }
    } catch { /* Hosts may supply ICE_SERVERS directly instead. */ }
    finally { clearTimeout(timeout); }
    return [{urls:'stun:stun.l.google.com:19302'}];
  }
  setRoster(selfId,players = []) {
    const id = selfId == null ? '' : String(selfId);
    if (this.selfId && this.selfId !== id) this.close();
    this.selfId = id;
    const current = new Map(players.filter(p => p && p.id != null && p.connected !== false)
      .map(p => [String(p.id),p]));
    for (const oldId of this.players.keys()) {
      if (!current.has(oldId)) {
        this.dropPeer(oldId);
        this.ready.delete(oldId); this.announced.delete(oldId); this.queued.delete(oldId);
      }
    }
    this.players = current;
    if (this.stream) this.announce();
    this.adjustVolumes();
  }
  announce() {
    for (const id of this.players.keys()) {
      if (id === this.selfId || this.announced.has(id)) continue;
      this.announced.add(id);
      this.send(id,{type:'ready'});
    }
  }
  async press() {
    this.intent = true;
    if (!this.selfId) {
      this.onStatus('Bas-konuş için bir odaya katıl.');
      return false;
    }
    if (!globalThis.isSecureContext || !navigator.mediaDevices?.getUserMedia ||
      typeof RTCPeerConnection !== 'function') {
      this.onStatus('Sesli sohbet için oyunu HTTPS veya localhost üzerinden aç.');
      return false;
    }
    if (this.stream) {
      this.stream.getAudioTracks().forEach(track => { track.enabled = true; });
      this.context?.resume().catch(() => {});
      return true;
    }
    if (this.pending) return this.pending;
    const epoch = this.epoch;
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (Audio && !this.context) {
      this.context = new Audio();
      this.context.resume().catch(() => {});
    }
    this.pendingConfig ||= this.config();
    this.pending = this.activate(epoch);
    try { return await this.pending; }
    finally { if (epoch === this.epoch) this.pending = null; }
  }
  async activate(epoch) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false,
      });
      // Do not transmit while signalling is warming up, or after a released key.
      stream.getAudioTracks().forEach(track => { track.enabled = false; });
      const servers = await this.pendingConfig;
      if (epoch !== this.epoch) { stream.getTracks().forEach(t => t.stop()); return false; }
      this.ice = servers;
      this.stream = stream;
      stream.getAudioTracks().forEach(track => { track.enabled = this.intent; });
      this.announce();
      this.onStatus('Yakınlık sesi açık. Konuşmak için basılı tut.');
      return true;
    } catch (err) {
      if (epoch !== this.epoch) return false;
      const denied = ['NotAllowedError','SecurityError'].includes(err?.name);
      this.intent = false;
      this.onStatus(denied ? 'Mikrofon izni kapalı. Yazılı sohbeti kullanabilirsin.' :
        'Mikrofon açılamadı. Ses girişini kontrol et.');
      return false;
    }
  }
  release() {
    this.intent = false;
    this.stream?.getAudioTracks().forEach(track => { track.enabled = false; });
  }
  volume(value) {
    if (!Number.isFinite(value)) return;
    this.outputVolume = Math.max(0,Math.min(1,value));
    this.adjustVolumes();
  }
  adjustVolumes() {
    const self = this.players.get(this.selfId);
    for (const [id,entry] of this.peers) {
      const other = this.players.get(id);
      const distance = self && other ? Math.hypot(self.x-other.x,self.z-other.z) : Infinity;
      const reach = Number.isFinite(distance) ? Math.max(0,Math.min(1,(20-distance)/17)) : 0;
      const level = this.outputVolume * reach * reach;
      if (entry.gain && this.context) entry.gain.gain.setTargetAtTime(level,this.context.currentTime,.075);
      else if (entry.element) entry.element.volume = level;
    }
  }
  receiveTrack(entry,stream) {
    if (!stream || entry.element) return;
    const el = document.createElement('audio');
    el.autoplay = true;
    el.playsInline = true;
    el.hidden = true;
    el.srcObject = stream;
    entry.element = el;
    if (this.context) {
      el.muted = true;
      entry.gain = this.context.createGain();
      entry.gain.gain.value = 0;
      entry.input = this.context.createMediaStreamSource(stream);
      entry.input.connect(entry.gain).connect(this.context.destination);
    } else el.volume = 0;
    document.body.append(el);
    el.play().catch(() => {});
    this.adjustVolumes();
  }
  peer(id) {
    let entry = this.peers.get(id);
    if (entry) return entry;
    const pc = new RTCPeerConnection({iceServers:this.ice});
    entry = {pc,offered:false,chain:Promise.resolve()};
    this.peers.set(id,entry);
    this.stream.getAudioTracks().forEach(t => pc.addTrack(t,this.stream));
    pc.onicecandidate = e => {
      if (e.candidate && this.peers.get(id) === entry) this.send(id,{type:'ice',candidate:e.candidate.toJSON()});
    };
    pc.ontrack = event => this.receiveTrack(entry,event.streams[0] || new MediaStream([event.track]));
    pc.onconnectionstatechange = () => {
      if (pc.connectionState !== 'failed' || this.peers.get(id) !== entry) return;
      this.dropPeer(id);
      this.ready.delete(id); this.announced.delete(id);
      this.onStatus('Ses bağlantısı kesildi. Oda üzerinden yeniden bağlanılıyor.');
      this.announce();
    };
    return entry;
  }
  async offer(id) {
    if (!(this.selfId < id) || !this.ready.has(id)) return;
    const entry = this.peer(id);
    if (entry.offered) return;
    entry.offered = true;
    const offer = await entry.pc.createOffer();
    if (this.peers.get(id) !== entry) return;
    await entry.pc.setLocalDescription(offer);
    this.send(id,{type:'offer',sdp:entry.pc.localDescription.sdp});
  }
  async signal(from,data) {
    const id = String(from);
    if (!data || typeof data !== 'object' || id === this.selfId || !this.players.has(id)) return;
    if (data.type === 'bye') {
      this.dropPeer(id); this.ready.delete(id); this.announced.delete(id); this.queued.delete(id);
      return;
    }
    if (data.type === 'ready' || data.type === 'ack') {
      this.ready.add(id);
      if (!this.stream) return;
      if (data.type === 'ready') this.send(id,{type:'ack'});
      try { await this.offer(id); } catch { this.dropPeer(id); this.announced.delete(id); }
      return;
    }
    if (!this.stream || !this.ready.has(id)) return;
    if (data.type === 'ice' && typeof data.candidate?.candidate === 'string' && data.candidate.candidate.length < 4096) {
      const pc = this.peers.get(id)?.pc;
      if (pc?.remoteDescription) {
        try { await pc.addIceCandidate(data.candidate); } catch { /* An obsolete ICE generation. */ }
      } else {
        let queue = this.queued.get(id);
        if (!queue) this.queued.set(id,queue = []);
        if (queue.length < 32) queue.push(data.candidate);
      }
      return;
    }
    if (!['offer','answer'].includes(data.type) || typeof data.sdp !== 'string' || data.sdp.length > 65536) return;
    if ((data.type === 'offer') !== (id < this.selfId)) return;
    const entry = this.peer(id);
    entry.chain = entry.chain.then(async () => {
      const pc = entry.pc;
      if (data.type === 'answer' && pc.signalingState !== 'have-local-offer') return;
      await pc.setRemoteDescription({type:data.type,sdp:data.sdp});
      for (const ice of this.queued.get(id) || []) {
        try { await pc.addIceCandidate(ice); } catch { /* Discard stale remote candidates. */ }
      }
      this.queued.delete(id);
      if (data.type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (this.peers.get(id) === entry) this.send(id,{type:'answer',sdp:pc.localDescription.sdp});
      }
    }).catch(() => {
      if (this.peers.get(id) === entry) { this.dropPeer(id); this.announced.delete(id); }
    });
    return entry.chain;
  }
  dropPeer(id) {
    const entry = this.peers.get(id);
    if (!entry) return;
    this.peers.delete(id);
    entry.pc.onicecandidate = entry.pc.onconnectionstatechange = entry.pc.ontrack = null;
    entry.pc.close();
    entry.input?.disconnect(); entry.gain?.disconnect();
    if (entry.element) { entry.element.pause(); entry.element.srcObject = null; entry.element.remove(); }
  }
  close() {
    ++this.epoch;
    this.release();
    for (const id of this.announced) {
      if (this.players.has(id)) {
        try { this.send(id,{type:'bye'}); } catch { /* The signalling socket can close before audio. */ }
      }
    }
    for (const id of this.peers.keys()) this.dropPeer(id);
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    if (this.context && this.context.state !== 'closed') this.context.close().catch(() => {});
    this.context = null; this.pending = null; this.pendingConfig = null;
    this.ready.clear(); this.announced.clear(); this.queued.clear();
  }
}
