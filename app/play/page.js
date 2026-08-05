"use client";

import { useState, useRef, useEffect, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { engine } from '../utils/audioEngine';
import Link from 'next/link';

// ---- Setup progress steps ----
const SETUP_STEPS = [
  { key: 'upload',     label: 'Uploading story files...',         pct: 10 },
  { key: 'saving',     label: 'Saving adventure to database...',  pct: 25 },
  { key: 'analyzing',  label: 'AI analyzing story content...',    pct: 40 },
  { key: 'characters', label: 'Extracting characters...',         pct: 60 },
  { key: 'soundscan',  label: 'Detecting atmosphere & sound tags...', pct: 78 },
  { key: 'world',      label: 'Building your world...',           pct: 90 },
  { key: 'ready',      label: 'Adventure ready!',                 pct: 100 },
];

function SceneLoadingOverlay() {
  return (
    <div className="scene-loading-overlay" role="status" aria-live="polite" aria-label="Loading next scene">
      <div className="scene-loading-box">
        <div className="scene-loading-dots">
          <span /><span /><span />
        </div>
        <p className="scene-loading-title">WEAVING FATE</p>
        <p className="scene-loading-sub">Preparing narrator...</p>
      </div>
    </div>
  );
}

function AudioReadyOverlay({ status, onSkip }) {
  return (
    <div className="audio-ready-overlay" role="status" aria-live="polite" aria-label="Loading audio">
      <div className="audio-ready-box">
        <p className="setup-progress-title">LOADING AUDIO</p>
        <div className="audio-loading-dots">
          <span /><span /><span />
        </div>
        <p className="audio-status-msg">{status}</p>
        <button className="btn btn-secondary" style={{ marginTop: '1rem', fontSize: '0.75rem', fontFamily: 'var(--font-mono)' }} onClick={onSkip}>
          SKIP →
        </button>
      </div>
    </div>
  );
}

function SetupProgressOverlay({ currentKey }) {
  const currentIdx = SETUP_STEPS.findIndex(s => s.key === currentKey);
  const current    = SETUP_STEPS[currentIdx] || SETUP_STEPS[0];

  return (
    <div className="setup-progress-wrap" role="status" aria-live="polite" aria-label="Setting up adventure">
      <div className="setup-progress-box">
        <p className="setup-progress-title">LOADING ADVENTURE</p>
        <p className="setup-step-name">{current.label}</p>

        <div className="progress-track" aria-valuemin={0} aria-valuemax={100} aria-valuenow={current.pct} role="progressbar">
          <div className="progress-fill" style={{ width: `${current.pct}%` }} />
        </div>
        <p className="progress-pct">{current.pct}%</p>

        <div className="progress-steps-list">
          {SETUP_STEPS.map((s, i) => (
            <div
              key={s.key}
              className={`progress-step-item ${i < currentIdx ? 'done' : i === currentIdx ? 'active' : ''}`}
            >
              <span className="step-icon">
                {i < currentIdx ? '✓' : i === currentIdx ? '►' : '·'}
              </span>
              {s.label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PlayContent() {
  const router = useRouter();

  const [step, setStep] = useState('upload');
  const [loading, setLoading] = useState(false);

  // Setup progress
  const [setupStep, setSetupStep] = useState(null); // null = not in setup

  // Game & Session data
  const [adventures, setAdventures] = useState([]);
  const [activeGame, setActiveGame] = useState(null);
  const [activeSave, setActiveSave] = useState(null);

  // Story state
  const [storyNodes, setStoryNodes] = useState([]);
  const [choices, setChoices] = useState([]);
  const [diceRolls, setDiceRolls] = useState([]);
  const [characters, setCharacters] = useState([]);
  const [activeCharacter, setActiveCharacter] = useState(null);

  // Sound tags
  const [storyTags, setStoryTags] = useState([]);
  const [availableSoundTags, setAvailableSoundTags] = useState([]);

  // TTS controls
  const [ttsStatus, setTtsStatus] = useState('idle'); // idle | playing | paused | muted
  const [ttsMuted, setTtsMuted] = useState(false);
  const lastSpokenRef = useRef(''); // track what's currently set for replay

  // Scene loading gate (blocks new text until TTS is preloaded)
  const [sceneLoading, setSceneLoading] = useState(false);

  // Transcript scroll ref
  const transcriptRef = useRef(null);

  // Audio ready gate
  const [audioReady, setAudioReady] = useState(false);
  const [audioStatus, setAudioStatus] = useState('Checking audio systems...');

  useEffect(() => {
    engine.onTTSStateChange(s => setTtsStatus(s));
  }, []);

  useEffect(() => {
    if (step !== 'playing' || audioReady) return;
    let cancelled = false;

    const check = async () => {
      const settings = JSON.parse(localStorage.getItem('aether_settings') || '{}');

      if (settings.ttsEngine === 'kokoro') {
        if (!cancelled) setAudioStatus('Connecting to Kokoro voice engine...');
        try {
          const r = await fetch('/api/tts', { signal: AbortSignal.timeout(5000) });
          const data = await r.json();
          if (!cancelled) setAudioStatus(`Voice engine ready — ${(data.voices || []).length} voices available`);
        } catch {
          if (!cancelled) setAudioStatus('Voice engine offline — falling back to browser TTS');
        }
      } else {
        if (!cancelled) setAudioStatus('Loading browser voices...');
        await new Promise(resolve => {
          if (typeof window === 'undefined' || !window.speechSynthesis) return resolve();
          if (window.speechSynthesis.getVoices().length > 0) return resolve();
          window.speechSynthesis.addEventListener('voiceschanged', resolve, { once: true });
          setTimeout(resolve, 3000);
        });
        if (!cancelled) setAudioStatus('Browser voices ready');
      }

      await new Promise(r => setTimeout(r, 700));
      if (!cancelled) setAudioReady(true);
    };

    check();
    return () => { cancelled = true; };
  }, [step, audioReady]);

  // Auto-scroll transcript to bottom when new nodes arrive
  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [storyNodes]);

  const speakText = (text) => {
    const settings = JSON.parse(localStorage.getItem('aether_settings') || '{}');
    lastSpokenRef.current = text;
    if (settings.ttsEngine === 'kokoro') {
      engine.speakKokoro(text, settings.kokoroVoice || 'af_sky', 1.0);
    } else {
      engine.speakText(text, settings.ttsVoiceURI || null, settings.ttsSpeechRate || 0.95);
    }
  };

  const handlePauseTTS  = () => { ttsStatus === 'paused' ? engine.resumeTTS() : engine.pauseTTS(); };
  const handleStopTTS   = () => { engine.stopTTS(); engine.stopPremiumTTS(); };
  const handleReplayTTS = () => {
    const settings = JSON.parse(localStorage.getItem('aether_settings') || '{}');
    if (settings.ttsEngine === 'kokoro') engine.speakKokoro(lastSpokenRef.current, settings.kokoroVoice || 'af_sky', 1.0);
    else engine.replayTTS(settings.ttsVoiceURI || null, settings.ttsSpeechRate || 0.95);
  };
  const handleToggleMute = () => {
    const next = !ttsMuted;
    setTtsMuted(next);
    engine.setTTSMuted(next);
  };

  useEffect(() => {
    fetchAdventures();
    setStep('library');
    fetchAvailableSoundTags();
  }, []);

  const fetchAvailableSoundTags = async () => {
    try {
      const res = await fetch('/api/sounds');
      const data = await res.json();
      setAvailableSoundTags((data.sounds || []).map(s => s.tag));
    } catch {}
  };

  const fetchAdventures = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/adventures');
      const data = await res.json();
      setAdventures(data.adventures || []);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  // --- Step 1: Library Logic ---
  const handleSelectSave = (adventure, save) => {
    setActiveGame(adventure);
    setActiveSave(save);
    setCharacters([]);

    const history = JSON.parse(save.history || '[]');
    const current = JSON.parse(save.currentNode || '{}');
    const savedChoices = current.choices || [];

    setStoryNodes(history);
    setChoices(savedChoices);
    setDiceRolls(savedChoices.map(() => Math.ceil(Math.random() * 20)));

    const gameTags = adventure.soundTags ? JSON.parse(adventure.soundTags) : [];
    setStoryTags(gameTags);
    setAudioReady(false);
    setStep('playing');
  };

  const handleStartNewFromBook = (adventure) => {
    setActiveGame(adventure);
    setActiveSave(null);
    setStoryNodes([]);
    setStoryTags([]);
    extractCharacters(adventure.originalText, adventure);
  };

  // --- Step 2: Upload Logic ---
  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setSetupStep('upload');
    const formData = new FormData(e.target);
    const idea = formData.get('idea');
    const title = formData.get('title');
    const imageFile = formData.get('image');

    let imagePath = null;
    if (imageFile && imageFile.size > 0) {
      const imgForm = new FormData();
      imgForm.append('file', imageFile);
      const imgRes = await fetch('/api/upload-image', { method: 'POST', body: imgForm });
      const imgData = await imgRes.json();
      imagePath = imgData.imagePath;
    }

    setSetupStep('saving');
    const advRes = await fetch('/api/adventures', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        originalText: idea,
        imagePath,
        snippet: idea.substring(0, 100) + '...'
      })
    });
    const advData = await advRes.json();
    setActiveGame(advData.adventure);
    setStoryTags([]);

    setSetupStep('analyzing');
    await extractCharacters(idea, advData.adventure);
  };

  const extractCharacters = async (text, game) => {
    setLoading(true);
    setSetupStep('characters');
    const settings = JSON.parse(localStorage.getItem('aether_settings') || '{}');
    const model = settings.provider === 'ollama' ? (settings.ollamaModel || 'llama3') : (settings.requestyModel || 'anthropic/claude-3.5-sonnet');

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: settings.provider || 'requesty',
          model,
          requestyKey: settings.requestyKey,
          ollamaHost: settings.ollamaHost,
          systemPrompt: 'You are a character extractor. Respond with ONLY a valid JSON array, no explanation, no markdown. Format: [{"name":"CharacterName","description":"Brief description of who they are"},{"name":"...","description":"..."}]',
          prompt: `Extract exactly 3 main characters from this story text:\n\n${text.substring(0, 2000)}`
        })
      });
      const data = await res.json();
      // Primary parse from structured data; fallback: brute-force match array in raw text
      let chars = data.data;
      if (!Array.isArray(chars) || chars.length === 0) {
        try {
          const rawMatch = (data.text || '').match(/\[[\s\S]*\]/s);
          if (rawMatch) chars = JSON.parse(rawMatch[0]);
        } catch (_) {}
      }
      setCharacters(Array.isArray(chars) && chars.length > 0 ? chars : []);
      setSetupStep(null);   // clear overlay BEFORE showing charSelect
      setStep('charSelect');
    } catch (e) { console.error(e); setSetupStep(null); setStep('charSelect'); }
    setLoading(false);
  };

  const handleDeleteAdventure = async (adv) => {
    if (!confirm(`Delete "${adv.title}" and all its saves? This cannot be undone.`)) return;
    try {
      await fetch(`/api/adventures?id=${adv.id}`, { method: 'DELETE' });
      setAdventures(prev => prev.filter(a => a.id !== adv.id));
    } catch (e) { console.error(e); }
  };

  // Merge new tags into story-level tag list and persist to DB
  const mergeStoryTags = async (newTags, gameId) => {
    if (!newTags || newTags.length === 0) return;
    setStoryTags(prev => {
      const merged = Array.from(new Set([...prev, ...newTags]));
      fetch('/api/adventures', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: gameId, soundTags: merged })
      }).catch(() => {});
      return merged;
    });
  };

  // --- Step 3: Gameplay Logic ---
  const handleSelectCharacter = async (char) => {
    engine.resumeAudioContext(); // unblock AudioContext from user gesture
    setLoading(true);
    setSetupStep('soundscan');
    setActiveCharacter(char);
    await advanceStory(`Start the journey for ${char.name}.`);
    setSetupStep('world');
    // brief pause for "world building" feel
    await new Promise(r => setTimeout(r, 600));
    setSetupStep('ready');
    await new Promise(r => setTimeout(r, 700));
    setSetupStep(null);
    setAudioReady(false);
    setStep('playing');
    setLoading(false);
  };

  const advanceStory = async (userPrompt) => {
    setLoading(true);
    setSceneLoading(true);
    const settings = JSON.parse(localStorage.getItem('aether_settings') || '{}');
    const model = settings.provider === 'ollama' ? (settings.ollamaModel || 'llama3') : (settings.requestyModel || 'anthropic/claude-3.5-sonnet');

    const knownTags = availableSoundTags.length > 0
      ? `Available sound library tags: ${availableSoundTags.join(', ')}.`
      : '';

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: settings.provider || 'requesty',
          model,
          requestyKey: settings.requestyKey,
          ollamaHost: settings.ollamaHost,
          systemPrompt: `You are a CYOA Narrator with atmospheric awareness. Return ONLY valid JSON with keys: "narrative" (story text), "choices" (array of exactly 3 short choices), "soundTags" (array of 2-6 lowercase sound effect tags matching the scene's atmosphere, environment and actions — e.g. ["rain","footsteps","fire_crackling"]). ${knownTags} Prefer reusing existing tags when they fit, but also add new tags if the scene calls for them.`,
          prompt: `Adventure: ${activeGame?.originalText || ''}. Current State: ${userPrompt}`
        })
      });
      const data = await res.json();
      const node = (data.data && typeof data.data === 'object' && data.data.narrative)
        ? data.data
        : { narrative: data.text || '', choices: [], soundTags: [] };

      const sceneTags = Array.isArray(node.soundTags) ? node.soundTags.map(t => String(t).toLowerCase().replace(/\s+/g, '_')) : [];
      const newNode = { text: node.narrative, isPlayer: false, soundTags: sceneTags };
      const updatedHistory = [...storyNodes, newNode];

      // Build TTS text and kick off pre-fetch immediately (runs in parallel with DB ops)
      const choicesSuffix = (settings.ttsReadChoices && node.choices?.length > 0)
        ? '. Your choices are: ' + node.choices.map((c, i) => `${i + 1}. ${c}`).join('. ')
        : '';
      const textToSpeak = node.narrative ? (node.narrative + choicesSuffix) : '';
      const ttsPreload = (settings.ttsEngine === 'kokoro' && textToSpeak)
        ? engine.preloadKokoro(textToSpeak, settings.kokoroVoice || 'af_sky', 1.0)
        : Promise.resolve();

      // Fire DB ops in parallel — don't block the TTS wait
      if (activeGame) {
        mergeStoryTags(sceneTags, activeGame.id);
      }
      fetch('/api/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: activeSave?.id,
          gameId: activeGame?.id,
          title: activeSave?.title || `Journey of ${activeCharacter?.name || 'Hero'}`,
          currentNode: JSON.stringify(node),
          history: JSON.stringify(updatedHistory),
          lastNodeText: node.narrative.substring(0, 60) + '...',
          turnCount: (activeSave?.turnCount || 0) + 1
        })
      }).then(r => r.json()).then(d => setActiveSave(d.save)).catch(() => {});

      // Wait for TTS — then reveal content and speak simultaneously
      await ttsPreload;
      setSceneLoading(false);
      setStoryNodes(updatedHistory);
      setChoices(node.choices || []);
      setDiceRolls((node.choices || []).map(() => Math.ceil(Math.random() * 20)));
      if (textToSpeak) speakText(textToSpeak);

    } catch (e) { console.error(e); setSceneLoading(false); }
    setLoading(false);
  };

  const handleChoice = (choice, roll) => {
    // Resume AudioContext immediately inside the user gesture handler
    engine.resumeAudioContext();
    const label = rollLabel(roll);
    const actionStr = `Choice: ${choice}. D20 Roll: ${roll}/20 — ${label}.`;

    const newNode = { text: actionStr, isPlayer: true };
    setStoryNodes(prev => [...prev, newNode]);
    setChoices([]);
    setDiceRolls([]);
    advanceStory(actionStr);
  };

  // Tag badge helpers
  const tagHasSound = (tag) => availableSoundTags.includes(tag);

  // D20 roll helpers
  const rollLabel = (n) => {
    if (n === 20) return 'Critical Hit!';
    if (n >= 15)  return 'Success';
    if (n >= 6)   return 'Neutral';
    if (n > 1)    return 'Failure';
    return 'Critical Fail!';
  };
  const rollClass = (n) => {
    if (n === 20) return 'd20-crit-hit';
    if (n >= 15)  return 'd20-success';
    if (n >= 6)   return 'd20-neutral';
    if (n > 1)    return 'd20-fail';
    return 'd20-crit-fail';
  };

  return (
    <main className="container animate-fade-in page-wrapper" aria-label="Game Master Platform">
      {setupStep && <SetupProgressOverlay currentKey={setupStep} />}
      {step === 'playing' && !audioReady && (
        <AudioReadyOverlay status={audioStatus} onSkip={() => setAudioReady(true)} />
      )}
      {step === 'playing' && audioReady && sceneLoading && <SceneLoadingOverlay />}
      <header className="page-header-simple" style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <div style={{ display:'flex', alignItems:'center', gap:'1rem' }}>
          {step === 'library' ? (
            <Link href="/" className="no-underline">
              <button className="btn btn-secondary" style={{ fontFamily:'var(--font-mono)', fontSize:'0.85rem' }}>◄ MENU</button>
            </Link>
          ) : (
            <button className="btn btn-secondary" style={{ fontFamily:'var(--font-mono)', fontSize:'0.85rem' }}
              onClick={() => { setSetupStep(null); setStep('library'); fetchAdventures(); }}>
              ◄ BACK
            </button>
          )}
          <h1 className="text-gradient">Poly Library</h1>
        </div>
        {activeGame && step === 'playing' && <p className="panel-header-subtitle">Adventure: <strong>{activeGame.title}</strong></p>}
      </header>

      {/* STEP 0: LIBRARY */}
      {step === 'library' && (
        <div className="flex-col-gap">
          <div className="page-header">
            <h2 className="panel-header-title">Your Adventures</h2>
            <button className="btn btn-secondary" onClick={() => setStep('upload')}>+ New Book</button>
          </div>
          
          <div className="library-grid">
            {adventures.map(adv => {
              const totalTurns = (adv.saves || []).reduce((sum, s) => sum + (s.turnCount || 0), 0);
              const hasPlayed = adv.saves?.length > 0;
              return (
                <div key={adv.id} className="glass-panel adventure-card">
                  <div className="adventure-img-container">
                    <img src={adv.imagePath || 'https://via.placeholder.com/400x200?text=No+Cover'} className="adventure-img" alt={adv.title} />
                  </div>
                  <div className="adventure-body">
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'0.4rem' }}>
                      <h3 className="text-gradient" style={{ flex:1, marginRight:'0.5rem' }}>{adv.title}</h3>
                      <button
                        onClick={() => handleDeleteAdventure(adv)}
                        style={{ background:'rgba(255,60,60,0.15)', border:'1px solid rgba(255,60,60,0.4)', color:'#ff6b6b', borderRadius:'3px', padding:'0.2rem 0.5rem', cursor:'pointer', fontSize:'0.78rem', fontFamily:'var(--font-mono)', flexShrink:0 }}
                        title="Delete adventure">
                        ✕ DEL
                      </button>
                    </div>

                    {/* Play stats */}
                    <div style={{ display:'flex', gap:'0.5rem', flexWrap:'wrap', marginBottom:'0.5rem' }}>
                      <span style={{ fontSize:'0.72rem', padding:'0.18rem 0.5rem', borderRadius:'999px', background: hasPlayed ? 'rgba(0,255,157,0.15)' : 'rgba(255,255,255,0.06)', color: hasPlayed ? 'var(--accent)' : 'var(--text-muted)', border:`1px solid ${hasPlayed ? 'rgba(0,255,157,0.3)' : 'rgba(255,255,255,0.1)'}`, fontFamily:'var(--font-mono)' }}>
                        {hasPlayed ? `▶ ${adv.saves.length} save${adv.saves.length > 1 ? 's' : ''}` : '○ Not played'}
                      </span>
                      {hasPlayed && (
                        <span style={{ fontSize:'0.72rem', padding:'0.18rem 0.5rem', borderRadius:'999px', background:'rgba(255,204,0,0.12)', color:'#ffcc00', border:'1px solid rgba(255,204,0,0.25)', fontFamily:'var(--font-mono)' }}>
                          ⚡ {totalTurns} turn{totalTurns !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>

                    <p className="panel-header-subtitle mb-1">{adv.snippet}</p>
                    {adv.soundTags && JSON.parse(adv.soundTags || '[]').length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginBottom: '0.75rem' }}>
                        {JSON.parse(adv.soundTags).map(tag => (
                          <span key={tag} className="badge" style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem', background: availableSoundTags.includes(tag) ? 'rgba(var(--accent-rgb),0.25)' : 'rgba(255,255,255,0.08)', color: availableSoundTags.includes(tag) ? 'var(--accent)' : 'var(--text-muted)' }}>
                            {availableSoundTags.includes(tag) ? '🔊' : '○'} {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    <button className="btn w-full mb-1" onClick={() => handleStartNewFromBook(adv)}>New Journey</button>
                  </div>

                  {adv.saves?.length > 0 && (
                    <div className="session-list">
                      <p className="form-label">Continue Journey</p>
                      {adv.saves.map(save => (
                        <button key={save.id} className="session-item" onClick={() => handleSelectSave(adv, save)}>
                          <div className="session-meta">
                            <span style={{fontWeight: 600}}>{new Date(save.updatedAt).toLocaleDateString()}</span>
                            <span className="session-hint">{save.lastNodeText}</span>
                          </div>
                          <span className="badge">{save.turnCount} turns</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {adventures.length === 0 && !loading && <p className="text-center panel-header-subtitle">No adventures found. Start by uploading a book!</p>}
        </div>
      )}

      {/* STEP 1: UPLOAD */}
      {step === 'upload' && !setupStep && (
        <form onSubmit={handleUploadSubmit} className="glass-panel form-container-centered max-w-800">
          <h2 className="panel-header-title">Create New Adventure</h2>
          
          <div className="form-group">
            <label htmlFor="title-input" className="form-label">Adventure Title</label>
            <input id="title-input" name="title" className="text-input" placeholder="The Eternal Woods..." required />
          </div>

          <div className="form-group">
            <label htmlFor="idea-input" className="form-label">Story Content (Book or Idea)</label>
            <textarea id="idea-input" name="idea" rows={6} className="textarea-input" placeholder="Paste your story here..." required />
          </div>

          <div className="form-group">
            <label htmlFor="image-input" className="form-label">Story Picture (Optional)</label>
            <input id="image-input" name="image" type="file" accept="image/*" className="text-input" />
          </div>

          <button type="submit" className="btn w-full" disabled={loading}>
            {loading ? 'Crafting World...' : 'Save & Extract Characters'}
          </button>
          <button type="button" className="btn btn-secondary w-full" onClick={() => setStep('library')}>Back to Library</button>
        </form>
      )}

      {/* STEP 2: CHARACTER SELECT */}
      {step === 'charSelect' && !setupStep && (
        <div className="form-container-centered max-w-800">
           <h2 className="panel-header-title text-center">Select Your Hero</h2>
           <p className="panel-header-subtitle text-center" style={{ marginBottom:'1rem' }}>Choose who you want to play as</p>
           <div className="char-grid">
             {characters.map((c, i) => (
               <button key={i} className="glass-panel text-left w-full" onClick={() => handleSelectCharacter(c)}>
                 <h3 className="text-gradient mb-1">{c.name}</h3>
                 <p className="panel-header-subtitle">{c.description}</p>
               </button>
             ))}
           </div>
        </div>
      )}

      {/* STEP 3: PLAYING */}
      {step === 'playing' && (
        <div className="story-container">
          <div className="story-transcript" ref={transcriptRef} role="log" aria-live="polite">
            {storyNodes.map((n, i) => (
              <div key={i} className={`glass-panel ${n.isPlayer ? 'story-node-player' : 'story-node-gm'}`}>
                <p style={{ margin: 0 }}>{n.text}</p>
                {!n.isPlayer && n.soundTags && n.soundTags.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.6rem' }} aria-label="Scene sound tags">
                    {n.soundTags.map(tag => (
                      <span
                        key={tag}
                        title={tagHasSound(tag) ? 'Sound available in library' : 'No sound uploaded yet — go to Settings to add one'}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                          fontSize: '0.72rem', padding: '0.18rem 0.5rem', borderRadius: '999px',
                          background: tagHasSound(tag) ? 'rgba(var(--accent-rgb),0.2)' : 'rgba(255,255,255,0.07)',
                          color: tagHasSound(tag) ? 'var(--accent)' : 'var(--text-muted)',
                          border: `1px solid ${tagHasSound(tag) ? 'rgba(var(--accent-rgb),0.4)' : 'rgba(255,255,255,0.12)'}`,
                          cursor: 'default'
                        }}
                      >
                        {tagHasSound(tag) ? '🔊' : '○'} {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="glass-panel gm-controls">
            <h2 className="panel-header-title">GM Panel</h2>
            {/* TTS Control Bar */}
            <div style={{ display:'flex', flexDirection:'column', gap:'0.35rem', padding:'0.5rem 0.6rem', marginBottom:'0.75rem', background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.1)', borderRadius:'6px' }}>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:'0.65rem', color:'var(--text-muted)', letterSpacing:'0.08em' }}>NARRATOR</span>
              <div style={{ display:'flex', gap:'0.35rem' }}>
                <button onClick={handlePauseTTS} disabled={ttsStatus === 'idle' || ttsMuted}
                  style={{ background:'transparent', border:'1px solid rgba(0,255,157,0.3)', color:'var(--accent)', borderRadius:'4px', padding:'0.15rem 0.5rem', cursor:'pointer', fontFamily:'var(--font-mono)', fontSize:'0.9rem' }}
                  title={ttsStatus === 'paused' ? 'Resume' : 'Pause'}>
                  {ttsStatus === 'paused' ? '▶' : '⏸'}
                </button>
                <button onClick={handleStopTTS}
                  style={{ background:'transparent', border:'1px solid rgba(255,255,255,0.15)', color:'var(--text-muted)', borderRadius:'4px', padding:'0.15rem 0.5rem', cursor:'pointer', fontFamily:'var(--font-mono)', fontSize:'0.9rem' }}
                  title="Stop">⏹</button>
                <button onClick={handleReplayTTS}
                  style={{ background:'transparent', border:'1px solid rgba(0,255,157,0.3)', color:'var(--accent)', borderRadius:'4px', padding:'0.15rem 0.5rem', cursor:'pointer', fontFamily:'var(--font-mono)', fontSize:'0.9rem' }}
                  title="Replay">⟳</button>
                <button onClick={handleToggleMute}
                  style={{ background: ttsMuted ? 'rgba(255,60,60,0.15)' : 'transparent', border:`1px solid ${ttsMuted ? 'rgba(255,60,60,0.4)' : 'rgba(255,255,255,0.15)'}`, color: ttsMuted ? '#ff6b6b' : 'var(--text-muted)', borderRadius:'4px', padding:'0.15rem 0.5rem', cursor:'pointer', fontFamily:'var(--font-mono)', fontSize:'0.9rem' }}
                  title={ttsMuted ? 'Unmute' : 'Mute'}>
                  {ttsMuted ? '🔇' : '🔊'}
                </button>
              </div>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:'0.6rem', color: ttsStatus === 'playing' ? 'var(--accent)' : ttsStatus === 'paused' ? '#ffcc00' : 'var(--text-muted)' }}>
                {ttsMuted ? 'MUTED' : ttsStatus.toUpperCase()}
              </span>
            </div>
            <div className="flex-col-gap">
              <h3 className="panel-header-subtitle">Available Choices</h3>
              {choices.map((c, i) => {
                const colorClass = ['choice-green','choice-yellow','choice-red'][i] || 'choice-green';
                const dotClass   = ['dot-green','dot-yellow','dot-red'][i] || 'dot-green';
                const roll = diceRolls[i];
                return (
                  <button key={i}
                    className={`btn ${colorClass} w-full text-left`}
                    style={{ display:'flex', alignItems:'center', gap:'0.6rem', fontFamily:'var(--font-mono)', fontSize:'0.95rem', flexWrap:'wrap' }}
                    onClick={() => handleChoice(c, roll)}>
                    <span className={`choice-dot ${dotClass}`} />
                    {i+1}. {c}
                    {roll != null && (
                      <span className={`d20-badge ${rollClass(roll)}`}>
                        ⚄ {roll} — {rollLabel(roll)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Story-level sound tags panel */}
            {storyTags.length > 0 && (
              <div style={{ marginTop: '1.25rem' }}>
                <h3 className="panel-header-subtitle" style={{ marginBottom: '0.5rem' }}>Story Sound Tags</h3>
                <p className="panel-header-subtitle" style={{ fontSize: '0.75rem', marginBottom: '0.5rem', opacity: 0.7 }}>
                  🔊 = sound in library &nbsp; ○ = missing, upload in Settings
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {storyTags.map(tag => (
                    <span
                      key={tag}
                      title={tagHasSound(tag) ? 'Sound available' : 'Upload this sound in Settings > Sound Database'}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                        fontSize: '0.75rem', padding: '0.2rem 0.55rem', borderRadius: '999px',
                        background: tagHasSound(tag) ? 'rgba(var(--accent-rgb),0.2)' : 'rgba(255,165,0,0.12)',
                        color: tagHasSound(tag) ? 'var(--accent)' : '#ffab40',
                        border: `1px solid ${tagHasSound(tag) ? 'rgba(var(--accent-rgb),0.4)' : 'rgba(255,165,0,0.3)'}`,
                        cursor: 'default'
                      }}
                    >
                      {tagHasSound(tag) ? '🔊' : '○'} {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <button className="btn mt-2 w-full" onClick={() => router.push('/play?step=library')}>Save & Library</button>
          </div>
        </div>
      )}
    </main>
  );
}

export default function PlayDashboard() {
  return (
    <Suspense fallback={<div>Loading Platform...</div>}>
      <PlayContent />
    </Suspense>
  );
}
