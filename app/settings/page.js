"use client";
import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function SettingsAndAssets() {
  const [keys, setKeys] = useState({
    requestyKey: '',
    elevenLabsKey: '',
    ollamaHost: 'http://localhost:11434',
    provider: 'requesty', // requesty or ollama
    ttsEngine: 'browser' // browser or elevenlabs
  });

  const [soundTag, setSoundTag] = useState('');
  const [sounds, setSounds] = useState([]);
  const [uploading, setUploading] = useState(false);

  // Load from local storage
  useEffect(() => {
    const saved = localStorage.getItem('aether_settings');
    if (saved) setKeys(JSON.parse(saved));
    fetchSounds();
  }, []);

  const saveSettings = () => {
    localStorage.setItem('aether_settings', JSON.stringify(keys));
    alert('Settings Saved Successfully!');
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
          <button className="btn btn-secondary">Back to Menu</button>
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
            <label htmlFor="ollama-host" className="form-label">Ollama Host URL</label>
            <input 
              id="ollama-host"
              type="text" 
              value={keys.ollamaHost} 
              onChange={e => setKeys({...keys, ollamaHost: e.target.value})}
              placeholder="http://localhost:11434"
              className="text-input"
            />
          </div>

          <div className="form-group">
            <label htmlFor="tts-select" className="form-label">Text-To-Speech (TTS) Engine</label>
            <select 
              id="tts-select"
              value={keys.ttsEngine} 
              onChange={e => setKeys({...keys, ttsEngine: e.target.value})}
              className="select-input"
            >
              <option value="browser">Free System TTS (Browser Engine)</option>
              <option value="elevenlabs">ElevenLabs Studio API</option>
            </select>
          </div>

          {keys.ttsEngine === 'elevenlabs' && (
            <div className="form-group">
              <label htmlFor="eleven-key" className="form-label">ElevenLabs API Key</label>
              <input 
                id="eleven-key"
                type="password" 
                value={keys.elevenLabsKey} 
                onChange={e => setKeys({...keys, elevenLabsKey: e.target.value})}
                placeholder="..."
                className="text-input"
              />
            </div>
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
                The AI will use this tag to dynamically trigger the sound.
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
