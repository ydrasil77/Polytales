"use client";

import { useState, useRef, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { engine } from '../utils/audioEngine';
import Link from 'next/link';

function PlayContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  
  const [step, setStep] = useState('upload'); // library, upload, charSelect, playing
  const [loading, setLoading] = useState(false);
  
  // Game & Session data
  const [adventures, setAdventures] = useState([]);
  const [activeGame, setActiveGame] = useState(null);
  const [activeSave, setActiveSave] = useState(null);
  
  // Story state
  const [storyNodes, setStoryNodes] = useState([]);
  const [choices, setChoices] = useState([]);
  const [diceInput, setDiceInput] = useState('');
  const [characters, setCharacters] = useState([]);
  const [activeCharacter, setActiveCharacter] = useState(null);

  // Initialize Library if requested
  useEffect(() => {
    const s = searchParams.get('step');
    if (s === 'library') {
      fetchAdventures();
      setStep('library');
    }
  }, [searchParams]);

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
    setCharacters([]); // Not needed for existing save
    
    // Resume story state
    const history = JSON.parse(save.history || '[]');
    const current = JSON.parse(save.currentNode || '{}');
    
    setStoryNodes(history);
    setChoices(current.choices || []);
    setStep('playing');
  };

  const handleStartNewFromBook = (adventure) => {
    setActiveGame(adventure);
    setActiveSave(null);
    setStoryNodes([]);
    extractCharacters(adventure.originalText);
  };

  // --- Step 2: Upload Logic ---
  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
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

    // Save Adventure to DB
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
    
    await extractCharacters(idea);
  };

  const extractCharacters = async (text) => {
    setLoading(true);
    const settings = JSON.parse(localStorage.getItem('aether_settings') || '{}');
    
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: settings.provider || 'requesty',
          requestyKey: settings.requestyKey,
          ollamaHost: settings.ollamaHost,
          systemPrompt: 'Extract 3 characters (name, description) in JSON array format.',
          prompt: `Text: ${text}`
        })
      });
      const data = await res.json();
      setCharacters(data.data || []);
      setStep('charSelect');
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  // --- Step 3: Gameplay Logic ---
  const handleSelectCharacter = async (char) => {
    setLoading(true);
    setActiveCharacter(char);
    await advanceStory(`Start the journey for ${char.name}.`);
    setStep('playing');
    setLoading(false);
  };

  const advanceStory = async (userPrompt) => {
    setLoading(true);
    const settings = JSON.parse(localStorage.getItem('aether_settings') || '{}');
    
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: settings.provider || 'requesty',
          requestyKey: settings.requestyKey,
          ollamaHost: settings.ollamaHost,
          systemPrompt: 'You are a CYOA Narrator. JSON keys: "narrative", "choices" (array of 3).',
          prompt: `Adventure: ${activeGame.originalText}. Current State: ${userPrompt}`
        })
      });
      const data = await res.json();
      const node = data.data || { narrative: data.text, choices: [] };

      const newNode = { text: node.narrative, isPlayer: false };
      const updatedHistory = [...storyNodes, newNode];
      
      setStoryNodes(updatedHistory);
      setChoices(node.choices || []);
      setDiceInput('');
      engine.playBrowserTTS(node.narrative);

      // AUTO-SAVE to DB
      await fetch('/api/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: activeSave?.id,
          gameId: activeGame.id,
          title: activeSave?.title || `Journey of ${activeCharacter?.name || 'Hero'}`,
          currentNode: JSON.stringify(node),
          history: JSON.stringify(updatedHistory),
          lastNodeText: node.narrative.substring(0, 60) + '...',
          turnCount: (activeSave?.turnCount || 0) + 1
        })
      }).then(r => r.json()).then(d => setActiveSave(d.save));

    } catch (e) { console.error(e); }
    setLoading(false);
  };

  const handleChoice = (choice) => {
    let actionStr = `Choice: ${choice}.`;
    if (diceInput) actionStr += ` Roll: ${diceInput}.`;
    
    const newNode = { text: actionStr, isPlayer: true };
    setStoryNodes(prev => [...prev, newNode]);
    setChoices([]);
    advanceStory(actionStr);
  };

  return (
    <main className="container animate-fade-in page-wrapper" aria-label="Game Master Platform">
      <header className="page-header-simple">
        <h1 className="text-gradient">Poly Library</h1>
        {activeGame && <p className="panel-header-subtitle">Adventure: <strong>{activeGame.title}</strong></p>}
      </header>

      {/* STEP 0: LIBRARY */}
      {step === 'library' && (
        <div className="flex-col-gap">
          <div className="page-header">
            <h2 className="panel-header-title">Your Adventures</h2>
            <button className="btn btn-secondary" onClick={() => setStep('upload')}>+ New Book</button>
          </div>
          
          <div className="library-grid">
            {adventures.map(adv => (
              <div key={adv.id} className="glass-panel adventure-card">
                <div className="adventure-img-container">
                  <img src={adv.imagePath || 'https://via.placeholder.com/400x200?text=No+Cover'} className="adventure-img" alt={adv.title} />
                </div>
                <div className="adventure-body">
                   <h3 className="text-gradient mb-1">{adv.title}</h3>
                   <p className="panel-header-subtitle mb-1">{adv.snippet}</p>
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
            ))}
          </div>
          {adventures.length === 0 && !loading && <p className="text-center panel-header-subtitle">No adventures found. Start by uploading a book!</p>}
        </div>
      )}

      {/* STEP 1: UPLOAD */}
      {step === 'upload' && (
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
      {step === 'charSelect' && (
        <div className="form-container-centered max-w-800">
           <h2 className="panel-header-title text-center">Select Your Hero</h2>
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
          <div className="story-transcript" role="log" aria-live="polite">
            {storyNodes.map((n, i) => (
              <div key={i} className={`glass-panel ${n.isPlayer ? 'story-node-player' : 'story-node-gm'}`}>
                {n.text}
              </div>
            ))}
            {loading && <div className="glass-panel text-center">Narrator is weaving fate...</div>}
          </div>

          <div className="glass-panel gm-controls">
            <h2 className="panel-header-title">GM Panel</h2>
            <div className="form-group">
              <label htmlFor="d20" className="form-label">D20 Result</label>
              <input id="d20" type="number" value={diceInput} onChange={e => setDiceInput(e.target.value)} className="text-input" placeholder="1-20" />
            </div>
            <div className="flex-col-gap">
              <h3 className="panel-header-subtitle">Available Choices</h3>
              {choices.map((c, i) => (
                <button key={i} className="btn btn-secondary w-full text-left" onClick={() => handleChoice(c)}>
                  {i + 1}. {c}
                </button>
              ))}
            </div>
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
