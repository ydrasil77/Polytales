// Audio Engine for the Frontend
// Handles mixing of Text-To-Speech (Foreground) and Sound Effects (Background)

class AudioEngine {
  constructor() {
    // Only initialize in browser
    if (typeof window !== 'undefined') {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      
      // Master gain node
      this.masterGain = this.audioContext.createGain();
      this.masterGain.connect(this.audioContext.destination);
      
      // TTS gain (Foreground - 100%)
      this.ttsGain = this.audioContext.createGain();
      this.ttsGain.gain.value = 1.0;
      this.ttsGain.connect(this.masterGain);
      
      // SFX gain (Background - 30%)
      this.sfxGain = this.audioContext.createGain();
      this.sfxGain.gain.value = 0.3;
      this.sfxGain.connect(this.masterGain);

      this.activeSFX = new Map();
    }
  }

  // Play browser based TTS as fallback
  playBrowserTTS(text, lang = 'en-US') {
    if (typeof window === 'undefined') return;
    
    // We use the SpeechSynthesis API, but it bypasses the AudioContext mixer unfortunately.
    // In a real premium app, we route ElevenLabs audio buffer through `ttsGain`.
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 1.0;
    window.speechSynthesis.speak(utterance);
  }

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
