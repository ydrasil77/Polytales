// Audio Engine for the Frontend
// Handles mixing of Text-To-Speech (Foreground) and Sound Effects (Background)

class AudioEngine {
  constructor() {
    this._currentText = '';
    this._currentUtterance = null;
    this._ttsMuted = false;
    this._ttsStateListeners = [];
    this._premiumSource = null;

    if (typeof window !== 'undefined') {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();

      this.masterGain = this.audioContext.createGain();
      this.masterGain.connect(this.audioContext.destination);

      this.ttsGain = this.audioContext.createGain();
      this.ttsGain.gain.value = 1.0;
      this.ttsGain.connect(this.masterGain);

      this.sfxGain = this.audioContext.createGain();
      this.sfxGain.gain.value = 0.3;
      this.sfxGain.connect(this.masterGain);

      this.activeSFX = new Map();
      this._kokoroCache = new Map(); // key: "voice::text" → AudioBuffer
    }
  }

  // ── TTS state listeners ──────────────────────────────────────────────────
  onTTSStateChange(fn) { this._ttsStateListeners.push(fn); }
  _notifyTTS(state) { this._ttsStateListeners.forEach(fn => fn(state)); }

  // Call from a user gesture handler to unblock AudioContext
  resumeAudioContext() {
    if (this.audioContext && this.audioContext.state === 'suspended') {
      this.audioContext.resume().catch(() => {});
    }
  }

  // ── Voice helpers ────────────────────────────────────────────────────────
  getEnglishVoices() {
    if (typeof window === 'undefined') return [];
    return window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
  }

  // Returns 'female' | 'male' | 'unknown' using heuristics on the voice name
  _guessGender(voice) {
    const n = voice.name.toLowerCase();
    const female = ['female','samantha','victoria','karen','moira','tessa','veena','fiona','zira','hazel','susan','linda','emily','kate','heather','alice','ava','emma','isabella','sky','bella','sarah','nicole','matilda','grace'];
    const male   = ['male','daniel','alex','david','james','fred','thomas','lee','oliver','george','rishi','adam','michael','lewis'];
    if (female.some(k => n.includes(k))) return 'female';
    if (male.some(k => n.includes(k))) return 'male';
    return 'unknown';
  }

  getVoicesByGender(gender = 'all') {
    const voices = this.getEnglishVoices();
    if (gender === 'all') return voices;
    return voices.filter(v => {
      const g = this._guessGender(v);
      return g === gender || g === 'unknown';
    });
  }

  // ── Browser TTS with full controls ──────────────────────────────────────
  speakText(text, voiceURI = null, rate = 0.95) {
    if (typeof window === 'undefined' || this._ttsMuted) return;
    window.speechSynthesis.cancel();
    this._currentText = text;
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = 'en-US';
    utt.rate = rate;
    if (voiceURI) {
      const v = window.speechSynthesis.getVoices().find(v => v.voiceURI === voiceURI);
      if (v) utt.voice = v;
    }
    utt.onstart   = () => this._notifyTTS('playing');
    utt.onpause   = () => this._notifyTTS('paused');
    utt.onresume  = () => this._notifyTTS('playing');
    utt.onend     = () => this._notifyTTS('idle');
    utt.onerror   = () => this._notifyTTS('idle');
    this._currentUtterance = utt;
    window.speechSynthesis.speak(utt);
    this._notifyTTS('playing');
  }

  pauseTTS()  { if (typeof window !== 'undefined') { window.speechSynthesis.pause();  this._notifyTTS('paused');  } }
  resumeTTS() { if (typeof window !== 'undefined') { window.speechSynthesis.resume(); this._notifyTTS('playing'); } }
  stopTTS()   { if (typeof window !== 'undefined') { window.speechSynthesis.cancel(); this._notifyTTS('idle');    } }

  replayTTS(voiceURI = null, rate = 0.95) {
    if (this._currentText) this.speakText(this._currentText, voiceURI, rate);
  }

  setTTSMuted(muted) {
    this._ttsMuted = muted;
    if (muted) this.stopTTS();
    this._notifyTTS(muted ? 'muted' : 'idle');
  }

  // ── Premium TTS (Kokoro neural) ──────────────────────────────────────────

  // Pre-fetch and decode TTS audio into memory cache (call early, before speakKokoro)
  async preloadKokoro(text, voice = 'af_sky', speed = 1.0) {
    if (!text || this._ttsMuted) return;
    const key = `${voice}::${text}`;
    if (this._kokoroCache.has(key)) return; // already ready
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice, speed })
      });
      if (!res.ok) return;
      const ab = await res.arrayBuffer();
      if (!this.audioContext) return;
      if (this.audioContext.state === 'suspended') await this.audioContext.resume();
      const buf = await this.audioContext.decodeAudioData(ab);
      this._kokoroCache.set(key, buf);
    } catch { /* silent — speakKokoro will handle live fallback */ }
  }

  // Fetches audio from /api/tts (or in-memory cache) and plays through the gain graph
  async speakKokoro(text, voice = 'af_sky', speed = 1.0) {
    if (this._ttsMuted) return;
    try {
      this._notifyTTS('playing');
      const key = `${voice}::${text}`;
      let buf = this._kokoroCache.get(key);
      if (!buf) {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, voice, speed })
        });
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
        const ab = await res.arrayBuffer();
        if (!this.audioContext) return;
        if (this.audioContext.state === 'suspended') await this.audioContext.resume();
        buf = await this.audioContext.decodeAudioData(ab);
        this._kokoroCache.set(key, buf);
      }
      if (this._premiumSource) { try { this._premiumSource.stop(); } catch {} }
      if (!this.audioContext) return;
      if (this.audioContext.state === 'suspended') await this.audioContext.resume();
      const source = this.audioContext.createBufferSource();
      source.buffer = buf;
      source.connect(this.ttsGain);
      source.onended = () => this._notifyTTS('idle');
      source.start(0);
      this._premiumSource = source;
      this._currentText = text;
    } catch (e) {
      console.error('Kokoro TTS error, falling back to browser TTS:', e);
      this.speakText(text);
    }
  }

  stopPremiumTTS() {
    if (this._premiumSource) { try { this._premiumSource.stop(); } catch {} this._premiumSource = null; }
    this._notifyTTS('idle');
  }

  // Legacy compat
  playBrowserTTS(text) { this.speakText(text); }

  // Play pre-rendered TTS buffer (from ElevenLabs API)
  async playPremiumTTS(audioBuffer) {
    if (!this.audioContext) return;
    const source = this.audioContext.createBufferSource();
    const buffer = await this.audioContext.decodeAudioData(audioBuffer);
    source.buffer = buffer;
    source.connect(this.ttsGain);
    source.start(0);
  }

  // Play background sound effect
  async playSFX(url, tag, loop = true) {
    if (!this.audioContext) return;
    
    try {
      const response = await fetch(url);
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
      
      const source = this.audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.loop = loop;
      
      // Stop existing if tag matches
      if (this.activeSFX.has(tag)) {
        this.activeSFX.get(tag).stop();
      }
      
      source.connect(this.sfxGain);
      source.start(0);
      
      this.activeSFX.set(tag, source);
    } catch (err) {
      console.error('Error playing SFX:', err);
    }
  }

  stopSFX(tag) {
    if (this.activeSFX.has(tag)) {
      this.activeSFX.get(tag).stop();
      this.activeSFX.delete(tag);
    }
  }

  stopAllSFX() {
    this.activeSFX.forEach(source => source.stop());
    this.activeSFX.clear();
  }
}

// Singleton export
export const engine = new AudioEngine();
