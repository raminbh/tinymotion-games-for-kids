// Parent-recorded voice clips (stored in IndexedDB on the device), with a
// text-to-speech fallback in the voice language when a clip is missing.
//
// The clip list is a shared library of word KEYS: the kit has the common words,
// and each game adds its own keys with Voice.register([...]). The text of each
// word is in web/lang/<code>.js (`words`). A word is recorded once per language
// (stored as '<lang>:<key>') and every game uses it.

import { audioCtx, out } from './audio.js';
import { I18n } from './i18n.js';

// Common words; games add more with Voice.register().
export const KIT_WORDS = ['car', 'ball', 'red', 'blue', 'yellow', 'green', 'where', 'bravo', 'bye'];
const CLIPS = [...KIT_WORDS];

const DB_NAME = 'mashin-toop';
const STORE = 'clips';
let dbPromise = null;

function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
  });
}

const blobs = new Map();
const buffers = new Map();
let current = null;
let token = 0;
let ttsVoices = [];
let mic = null;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Trim leading/trailing silence and normalize loudness.
function trimAndNormalize(buf, ctx) {
  const ch = buf.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < ch.length; i++) {
    const a = Math.abs(ch[i]);
    if (a > peak) peak = a;
  }
  if (peak < 0.005) return buf;
  const th = Math.max(0.08 * peak, 0.01);
  let s = 0;
  let e = ch.length - 1;
  while (s < e && Math.abs(ch[s]) < th) s++;
  while (e > s && Math.abs(ch[e]) < th) e--;
  const pad = Math.floor(buf.sampleRate * 0.04);
  s = Math.max(0, s - pad);
  e = Math.min(ch.length - 1, e + pad * 3);
  const len = e - s + 1;
  const res = ctx.createBuffer(buf.numberOfChannels, len, buf.sampleRate);
  const gain = Math.min(0.9 / peak, 6);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const src = buf.getChannelData(c);
    const dst = res.getChannelData(c);
    for (let i = 0; i < len; i++) dst[i] = src[s + i] * gain;
  }
  return res;
}

// The stored key of a word in the current voice language.
const full = (key) => `${I18n.voice}:${key}`;

function loadTTSVoices() {
  if (!('speechSynthesis' in window)) return;
  const get = () => { ttsVoices = speechSynthesis.getVoices().filter((voice) => voice.localService); };
  get();
  speechSynthesis.addEventListener?.('voiceschanged', get);
}

// A text-to-speech voice for the voice language (or null).
function ttsVoice() {
  const tag = (I18n.pack(I18n.voice).tts || I18n.voice).toLowerCase();
  return ttsVoices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith(tag)) || null;
}

function speak(key) {
  const voice = ttsVoice();
  if (!voice) return Promise.resolve();
  const text = I18n.word(key).replace(/[؟?!¡¿]/g, '').trim();
  if (!text) return Promise.resolve();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.85;
    u.pitch = 1.2;
    u.onend = resolve;
    u.onerror = resolve;
    speechSynthesis.speak(u);
    setTimeout(resolve, 3000);
  });
}

export const Voice = {
  clips: CLIPS, // word keys

  get hasTTS() { return !!ttsVoice(); },

  // Add word keys from a game: ['stop', 'go'] (texts in lang/*.js), or the old
  // format [{ key, fa, en }] (texts used when a language file lacks the word).
  register(list = []) {
    for (const c of list) {
      const key = typeof c === 'string' ? c : c?.key;
      if (!key) continue;
      if (typeof c === 'object') I18n.addWords(c);
      if (!CLIPS.includes(key)) CLIPS.push(key);
    }
  },

  async load() {
    loadTTSVoices();
    try {
      const d = await db();
      const keys = await new Promise((resolve, reject) => {
        const req = d.transaction(STORE, 'readonly').objectStore(STORE).getAllKeys();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      for (const k of keys) {
        const b = await tx('readonly', (s) => s.get(k));
        if (!b) continue;
        if (String(k).includes(':')) { blobs.set(k, b); continue; }
        // Recordings from before languages existed are Persian: move them to 'fa:<key>'.
        const nk = `fa:${k}`;
        if (!keys.includes(nk)) {
          await tx('readwrite', (s) => s.put(b, nk));
          blobs.set(nk, b);
        }
        await tx('readwrite', (s) => s.delete(k));
      }
    } catch (e) {
      console.warn('[voice] could not load clips', e);
    }
  },

  // All keys below are word keys ('red'); the voice language is added here.
  has(key) { return blobs.has(full(key)); },

  async decode(key) {
    const k = full(key);
    if (buffers.has(k)) return buffers.get(k);
    const blob = blobs.get(k);
    if (!blob) return null;
    const ctx = audioCtx();
    const raw = await ctx.decodeAudioData(await blob.arrayBuffer());
    const buf = trimAndNormalize(raw, ctx);
    buffers.set(k, buf);
    return buf;
  },

  async save(key, blob) {
    const k = full(key);
    blobs.set(k, blob);
    buffers.delete(k);
    await tx('readwrite', (s) => s.put(blob, k));
  },

  async remove(key) {
    const k = full(key);
    blobs.delete(k);
    buffers.delete(k);
    await tx('readwrite', (s) => s.delete(k));
  },

  cancel() {
    token++;
    if (current) {
      try { current.stop(); } catch { /* already stopped */ }
      current = null;
    }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  },

  async playOne(key) {
    let buf = null;
    try { buf = await this.decode(key); } catch (e) { console.warn('[voice] decode failed', key, e); }
    if (!buf) return speak(key);
    return new Promise((resolve) => {
      const c = audioCtx();
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(out());
      src.onended = () => {
        if (current === src) current = null;
        resolve();
      };
      current = src;
      src.start();
    });
  },

  async playSeq(keys) {
    this.cancel();
    const my = token;
    for (const k of keys) {
      if (my !== token) return;
      await this.playOne(k);
      await wait(70);
    }
  },

  // Returns { stop(), done: Promise<Blob> }
  async startRecording(maxMs = 3000) {
    if (!mic || !mic.active) {
      mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    }
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
    const mime = types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
    const rec = new MediaRecorder(mic, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise((resolve) => {
      rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }));
    });
    rec.start();
    const timer = setTimeout(() => { if (rec.state !== 'inactive') rec.stop(); }, maxMs);
    return {
      stop() {
        clearTimeout(timer);
        if (rec.state !== 'inactive') rec.stop();
      },
      done,
    };
  },

  releaseMic() {
    if (mic) mic.getTracks().forEach((t) => t.stop());
    mic = null;
  },
};
