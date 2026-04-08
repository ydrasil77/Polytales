"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function AetherTreasury() {
  const [activeTab, setActiveTab] = useState('books'); // books, ideas, sounds
  const [adventures, setAdventures] = useState([]);
  const [sounds, setSounds] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchAssets();
  }, []);

  const fetchAssets = async () => {
    setLoading(true);
    try {
      const advRes = await fetch('/api/adventures');
      const advData = await advRes.json();
      setAdventures(advData.adventures || []);

      const soundRes = await fetch('/api/sounds');
      const soundData = await soundRes.json();
      setSounds(soundData.sounds || []);
    } catch (e) {
      console.error('Failed to load treasury:', e);
    }
    setLoading(false);
  };

  const filteredAdventures = adventures.filter(a => {
    if (activeTab === 'books') return a.originalText.length > 500; // Simplified heuristic for "Book"
    if (activeTab === 'ideas') return a.originalText.length <= 500;
    return false;
  });

  return (
    <main className="container animate-fade-in page-wrapper" aria-label="Poly Treasury Assets">
      <header className="page-header">
        <h1 className="text-gradient">Poly Treasury</h1>
        <Link href="/" className="no-underline">
          <button className="btn btn-secondary">Back to Menu</button>
        </Link>
      </header>

      <nav className="flex-row-gap mb-2" role="tablist">
        <button 
          className={`btn ${activeTab === 'books' ? '' : 'btn-secondary'}`} 
          onClick={() => setActiveTab('books')}
          role="tab"
          aria-selected={activeTab === 'books'}
        >
          Adventure Books
        </button>
        <button 
          className={`btn ${activeTab === 'ideas' ? '' : 'btn-secondary'}`} 
          onClick={() => setActiveTab('ideas')}
          role="tab"
          aria-selected={activeTab === 'ideas'}
        >
          Story Ideas
        </button>
        <button 
          className={`btn ${activeTab === 'sounds' ? '' : 'btn-secondary'}`} 
          onClick={() => setActiveTab('sounds')}
          role="tab"
          aria-selected={activeTab === 'sounds'}
        >
          Sound Effects
        </button>
      </nav>

      <div className="grid-layout">
        
        {(activeTab === 'books' || activeTab === 'ideas') && (
          <div className="library-grid">
            {filteredAdventures.map(adv => (
              <div key={adv.id} className="glass-panel adventure-card">
                <div className="adventure-img-container">
                  <img src={adv.imagePath || 'https://via.placeholder.com/400x200?text=No+Cover'} className="adventure-img" alt={adv.title} />
                </div>
                <div className="adventure-body">
                  <h3 className="text-gradient mb-1">{adv.title}</h3>
                  <p className="panel-header-subtitle mb-1">{adv.snippet || 'A mysterious journey awaits...'}</p>
                  <div className="flex-row-gap">
                    <Link href={`/play?gameId=${adv.id}`} className="w-full">
                      <button className="btn w-full">Play</button>
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'sounds' && (
          <div className="library-grid">
             {sounds.map(s => (
               <div key={s.id} className="glass-panel flex-col-gap p-1">
                 <div className="flex-row-between">
                   <strong className="text-gradient">{s.tag}</strong>
                   <span className="badge">Audio</span>
                 </div>
                 <button 
                   onClick={() => new Audio(s.filePath).play()} 
                   className="btn btn-secondary w-full"
                 >
                   Play Sound
                 </button>
                 <p className="panel-header-subtitle text-center">Path: {s.filePath}</p>
               </div>
             ))}
          </div>
        )}

        {!loading && (activeTab === 'sounds' ? sounds.length === 0 : filteredAdventures.length === 0) && (
          <div className="glass-panel w-full text-center">
            <p className="panel-header-subtitle">Your treasury is empty. Start by uploading content in the Play or Settings menu.</p>
          </div>
        )}

      </div>
    </main>
  );
}
