"use client";
import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function SettingsAndAssets() {
  const [keys, setKeys] = useState({
    requestyKey: '',
    requestyModel: 'anthropic/claude-3.5-sonnet',
    elevenLabsKey: '',
    ollamaHost: 'http://host.docker.internal:11434',
    ollamaModel: '',
    provider: 'requesty', // requesty or ollama
    ttsEngine: 'browser', // browser | kokoro
    ttsVoiceURI: '',      // browser voice URI
    ttsVoiceGender: 'all', // all | female | male
    ttsSpeechRate: 0.95,
    kokoroVoice: 'af_sky', // kokoro voice id
    ttsReadChoices: true,  // also read choices aloud
  });

  const [ollamaModels, setOllamaModels] = useState([]);
  const [ollamaStatus, setOllamaStatus] = useState('idle');
  const [requestyStatus, setRequestyStatus] = useState('idle');
  const [requestyMessage, setRequestyMessage] = useState('');
  const [browserVoices, setBrowserVoices] = useState([]);
  const [kokoroVoices, setKokoroVoices] = useState([]);
  const [kokoroStatus, setKokoroStatus] = useState('idle'); // idle | loading | ok | error
  const [soundTag, setSoundTag] = useState('');
  const [sounds, setSounds] = useState([]);
  const [uploading, setUploading] = useState(false);

  // Load from local storage + populate voices
  useEffect(() => {
    const saved = localStorage.getItem('aether_settings');
    if (saved) setKeys(JSON.parse(saved));
    fetchSounds();
    fetchKokoroVoices();
    // Browser voices load async
    const loadVoices = () => {
      const all = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
      if (all.length > 0) setBrowserVoices(all);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }, []);

  const fetchKokoroVoices = async () => {
    setKokoroStatus('loading');
    try {
      const res = await fetch('/api/tts');
      const data = await res.json();
      if (data.voices) { setKokoroVoices(data.voices); setKokoroStatus('ok'); }
      else setKokoroStatus('error');
    } catch { setKokoroStatus('error'); }
  };

  const filteredBrowserVoices = browserVoices.filter(v => {
    if (keys.ttsVoiceGender === 'all') return true;
    const n = v.name.toLowerCase();
    const femaleKeys = ['female','samantha','victoria','karen','moira','tessa','veena','fiona','zira','hazel','susan','linda','emily','kate','heather','alice','ava','emma','isabella','sky','bella','sarah','nicole'];
    const maleKeys   = ['male','daniel','alex','david','james','fred','thomas','lee','oliver','george','rishi','adam','michael','lewis'];
    const isFemale = femaleKeys.some(k => n.includes(k));
    const isMale   = maleKeys.some(k => n.includes(k));
    if (keys.ttsVoiceGender === 'female') return isFemale || (!isFemale && !isMale);
    if (keys.ttsVoiceGender === 'male')   return isMale   || (!isFemale && !isMale);
    return true;
  });

  const testKokoroTTS = async () => {
    setKokoroStatus('loading');
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Testing Kokoro neural voice. How do I sound?', voice: keys.kokoroVoice, speed: 1.0 })
      });
      if (!res.ok) { setKokoroStatus('error'); return; }
      const buf = await res.arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(buf);
      const src = ctx.createBufferSource();
      src.buffer = decoded;
      src.connect(ctx.destination);
      src.start(0);
      setKokoroStatus('ok');
    } catch { setKokoroStatus('error'); }
  };

  const saveSettings = () => {
    localStorage.setItem('aether_settings', JSON.stringify(keys));
    alert('Settings Saved Successfully!');
  };

  const testRequestyConnection = async () => {
    setRequestyStatus('loading');
    setRequestyMessage('');
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'requesty',
          model: keys.requestyModel || 'anthropic/claude-3.5-sonnet',
          requestyKey: keys.requestyKey,
          systemPrompt: 'You are a test assistant.',
          prompt: 'Reply with exactly: OK'
        })
      });
      const data = await res.json();
      if (data.error) {
        setRequestyStatus('error');
        setRequestyMessage(data.error);
      } else {
        setRequestyStatus('ok');
        setRequestyMessage(data.text?.trim()?.substring(0, 80) || 'Connected');
      }
    } catch (e) {
      setRequestyStatus('error');
      setRequestyMessage(e.message || 'Network error');
    }
  };

  const fetchOllamaModels = async () => {
    setOllamaStatus('loading');
    setOllamaModels([]);
    try {
      const res = await fetch(`/api/ollama-models?host=${encodeURIComponent(keys.ollamaHost)}`);
      const data = await res.json();
      if (data.models && data.models.length > 0) {
        setOllamaModels(data.models);
        if (!keys.ollamaModel || !data.models.includes(keys.ollamaModel)) {
          setKeys(prev => ({ ...prev, ollamaModel: data.models[0] }));
        }
        setOllamaStatus('ok');
      } else {
        setOllamaStatus('error');
      }
    } catch {
      setOllamaStatus('error');
    }
  };

  const fetchSounds = async () => {
    try {
      const res = await fetch('/api/sounds');
      const data = await res.json();
      if (data.sounds) setSounds(data.sounds);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSoundUpload = async (e) => {
    e.preventDefault();
    setUploading(true);
    const formData = new FormData(e.target);
    
    try {
      const res = await fetch('/api/sounds', {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        alert('Sound uploaded successfully!');
        e.target.reset();
        fetchSounds();
      } else {
        alert('Upload failed');
      }
    } catch (error) {
      console.error(error);
    }
    setUploading(false);
  };

  return (
    <main className="container animate-fade-in page-wrapper" aria-label="Settings and Assets">
      <header className="page-header">
        <h1 className="text-gradient">Settings & Assets</h1>
        <Link href="/" className="no-underline">
          <button className="btn btn-secondary">◄ Back</button>
        </Link>
      </header>

      <div className="grid-layout mt-1">
        
        {/* Core Settings / APIs */}
        <section className="glass-panel flex-col-gap" aria-labelledby="api-heading">
          <h2 id="api-heading" className="panel-header-title">API Configurations</h2>
          
          <div className="form-group">
            <label htmlFor="provider-select" className="form-label">AI Generation Provider</label>
            <select 
              id="provider-select"
              value={keys.provider} 
              onChange={e => setKeys({...keys, provider: e.target.value})}
              className="select-input"
            >
              <option value="requesty">Requesty.ai API</option>
              <option value="ollama">Local Ollama</option>
            </select>
          </div>

          {keys.provider === 'requesty' && (
            <>
              <div className="form-group">
                <label htmlFor="requesty-key" className="form-label">Requesty.ai API Key</label>
                <input 
                  id="requesty-key"
                  type="password" 
                  value={keys.requestyKey} 
                  onChange={e => setKeys({...keys, requestyKey: e.target.value})}
                  placeholder="sk-..."
                  className="text-input"
                />
              </div>
              <div className="form-group">
                <label htmlFor="requesty-model" className="form-label">Requesty Model</label>
                <input 
                  id="requesty-model"
                  type="text" 
                  value={keys.requestyModel} 
                  onChange={e => setKeys({...keys, requestyModel: e.target.value})}
                  placeholder="anthropic/claude-3.5-sonnet"
                  className="text-input"
                />
                <p className="panel-header-subtitle mt-1">e.g. anthropic/claude-3.5-sonnet, openai/gpt-4o</p>
              </div>
              <div className="form-group">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ flexShrink: 0 }}
                    onClick={testRequestyConnection}
                    disabled={requestyStatus === 'loading' || !keys.requestyKey}
                  >
                    {requestyStatus === 'loading' ? 'Testing...' : 'Test Connection'}
                  </button>
                  {requestyStatus === 'ok' && <span style={{ color: 'var(--accent)', fontSize: '0.85rem' }}>Connected ✓</span>}
                  {requestyStatus === 'error' && <span style={{ color: '#ff6b6b', fontSize: '0.85rem' }}>Failed ✗</span>}
                </div>
                {requestyMessage && (
                  <p style={{ marginTop: '0.4rem', fontSize: '0.8rem', fontFamily: 'var(--font-mono)', color: requestyStatus === 'ok' ? 'var(--accent)' : '#ff6b6b', wordBreak: 'break-word' }}>
                    {requestyStatus === 'ok' ? '▶ ' : '⚠ '}{requestyMessage}
                  </p>
                )}
              </div>
            </>
          )}

          {keys.provider === 'ollama' && (
            <>
              <div className="form-group">
                <label htmlFor="ollama-host" className="form-label">Ollama Host URL</label>
                <input 
                  id="ollama-host"
                  type="text" 
                  value={keys.ollamaHost} 
                  onChange={e => setKeys({...keys, ollamaHost: e.target.value})}
                  placeholder="http://host.docker.internal:11434"
                  className="text-input"
                />
              </div>

              <div className="form-group">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ flexShrink: 0 }}
                    onClick={fetchOllamaModels}
                    disabled={ollamaStatus === 'loading'}
                    aria-label="Load available Ollama models"
                  >
                    {ollamaStatus === 'loading' ? 'Connecting...' : 'Load Models'}
                  </button>
                  {ollamaStatus === 'ok' && <span style={{ color: 'var(--accent)', fontSize: '0.85rem' }}>Connected ✓</span>}
                  {ollamaStatus === 'error' && <span style={{ color: '#ff6b6b', fontSize: '0.85rem' }}>Could not reach Ollama</span>}
                </div>
              </div>

              {ollamaModels.length > 0 && (
                <div className="form-group">
                  <label htmlFor="ollama-model" className="form-label">Ollama Model</label>
                  <select
                    id="ollama-model"
                    value={keys.ollamaModel}
                    onChange={e => setKeys({...keys, ollamaModel: e.target.value})}
                    className="select-input"
                  >
                    {ollamaModels.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              )}

              {ollamaModels.length === 0 && keys.ollamaModel && (
                <div className="form-group">
                  <label htmlFor="ollama-model-manual" className="form-label">Ollama Model (manual)</label>
                  <input
                    id="ollama-model-manual"
                    type="text"
                    value={keys.ollamaModel}
                    onChange={e => setKeys({...keys, ollamaModel: e.target.value})}
                    placeholder="llama3"
                    className="text-input"
                  />
                </div>
              )}
            </>
          )}

          <div className="form-group">
            <label htmlFor="tts-select" className="form-label">Text-To-Speech (TTS) Engine</label>
            <select
              id="tts-select"
              value={keys.ttsEngine}
              onChange={e => setKeys({...keys, ttsEngine: e.target.value})}
              className="select-input"
            >
              <option value="browser">Browser TTS (Free, built-in)</option>
              <option value="kokoro">Kokoro Neural TTS (Local Docker — sounds human)</option>
            </select>
          </div>

          {/* Also read choices aloud */}
          <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <input
              id="read-choices"
              type="checkbox"
              checked={!!keys.ttsReadChoices}
              onChange={e => setKeys({...keys, ttsReadChoices: e.target.checked})}
              style={{ width: '1rem', height: '1rem', accentColor: 'var(--accent)', cursor: 'pointer' }}
            />
            <label htmlFor="read-choices" className="form-label" style={{ margin: 0, cursor: 'pointer' }}>Read choices (chochies) aloud too</label>
          </div>

          {keys.ttsEngine === 'browser' && (
            <>
              <div className="form-group">
                <label className="form-label">Voice Gender Filter</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  {['all','female','male'].map(g => (
                    <button key={g} type="button"
                      className={`btn ${keys.ttsVoiceGender === g ? '' : 'btn-secondary'}`}
                      style={{ flex: 1, padding: '0.35rem', fontSize: '0.82rem', textTransform: 'capitalize' }}
                      onClick={() => setKeys({...keys, ttsVoiceGender: g, ttsVoiceURI: ''})}>
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="browser-voice" className="form-label">Voice ({filteredBrowserVoices.length} available)</label>
                <select
                  id="browser-voice"
                  value={keys.ttsVoiceURI}
                  onChange={e => setKeys({...keys, ttsVoiceURI: e.target.value})}
                  className="select-input"
                >
                  <option value="">— Default system voice —</option>
                  {filteredBrowserVoices.map(v => (
                    <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Speech Rate: {keys.ttsSpeechRate}</label>
                <input type="range" min="0.5" max="1.5" step="0.05"
                  value={keys.ttsSpeechRate}
                  onChange={e => setKeys({...keys, ttsSpeechRate: parseFloat(e.target.value)})}
                  style={{ width: '100%', accentColor: 'var(--accent)' }}
                />
              </div>
            </>
          )}

          {keys.ttsEngine === 'kokoro' && (
            <>
              <div className="form-group">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-secondary"
                    onClick={testKokoroTTS}
                    disabled={kokoroStatus === 'loading'}>
                    {kokoroStatus === 'loading' ? 'Testing...' : '▶ Test Voice'}
                  </button>
                  {kokoroStatus === 'ok'    && <span style={{ color: 'var(--accent)', fontSize: '0.85rem' }}>Kokoro ready ✓</span>}
                  {kokoroStatus === 'error' && <span style={{ color: '#ff6b6b', fontSize: '0.85rem' }}>Not reachable — is the Docker container running?</span>}
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Voice Gender Filter</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  {['all','female','male'].map(g => (
                    <button key={g} type="button"
                      className={`btn ${keys.ttsVoiceGender === g ? '' : 'btn-secondary'}`}
                      style={{ flex: 1, padding: '0.35rem', fontSize: '0.82rem', textTransform: 'capitalize' }}
                      onClick={() => setKeys({...keys, ttsVoiceGender: g, kokoroVoice: g === 'male' ? 'am_adam' : 'af_sky'})}>
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              {kokoroVoices.length > 0 && (
                <div className="form-group">
                  <label htmlFor="kokoro-voice" className="form-label">Kokoro Voice</label>
                  <select id="kokoro-voice"
                    value={keys.kokoroVoice}
                    onChange={e => setKeys({...keys, kokoroVoice: e.target.value})}
                    className="select-input">
                    {kokoroVoices
                      .filter(v => keys.ttsVoiceGender === 'all' || v.gender === keys.ttsVoiceGender)
                      .map(v => (
                        <option key={v.id} value={v.id}>{v.label}</option>
                      ))}
                  </select>
                </div>
              )}
            </>
          )}

          <button className="btn mt-1" onClick={saveSettings} aria-label="Save Settings Configurations">Save Configs</button>
        </section>


        {/* Sound Effect DB Manager */}
        <section className="glass-panel flex-col-gap" aria-labelledby="sound-heading">
          <h2 id="sound-heading" className="panel-header-title">Sound Database</h2>
          
          <form onSubmit={handleSoundUpload} className="settings-form-bg" aria-labelledby="upload-heading">
            <div className="sr-only" id="upload-heading">Upload new sound</div>
            <div className="form-group">
              <label htmlFor="sound-tag" className="form-label">Sound Tag (e.g. 'rain')</label>
              <input 
                id="sound-tag"
                type="text" 
                name="tag"
                required
                value={soundTag} 
                onChange={e => setSoundTag(e.target.value)}
                placeholder="summer_wind"
                className="text-input"
              />
              <p className="panel-header-subtitle mt-1">
                The AI will use this tag to dynamically trigger the sound during stories.
              </p>
            </div>
            
            <div className="form-group">
              <label htmlFor="sound-file" className="form-label">Audio File</label>
              <input id="sound-file" type="file" name="file" accept="audio/*" required />
            </div>

            <button type="submit" className="btn btn-secondary w-full" disabled={uploading}>
              {uploading ? 'Uploading...' : 'Upload Sound'}
            </button>
          </form>

          <div className="mt-1">
            <h3 className="panel-header-subtitle mb-1">Persisted Sounds</h3>
            {sounds.length === 0 ? (
              <p className="panel-header-subtitle">No sounds added yet.</p>
            ) : (
              <ul className="flex-col-gap no-underline">
                {sounds.map(s => (
                  <li key={s.id} className="glass-panel panel-wide-between" style={{ padding: '0.8rem' }}>
                    <strong className="text-gradient">{s.tag}</strong>
                    <button onClick={() => {
                       const audio = new Audio(s.filePath);
                       audio.play();
                    }} className="btn btn-secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
                    aria-label={`Play sound ${s.tag}`}
                    >
                      Play
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

        </section>

      </div>
    </main>
  );
}

