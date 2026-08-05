"use client";
import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function Home() {
  const [adventures, setAdventures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('all');

  useEffect(() => {
    fetch('/api/adventures')
      .then(r => r.json())
      .then(d => { setAdventures(d.adventures || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const filtered =
    tab === 'books' ? adventures.filter(a => a.originalText.length > 500) :
    tab === 'ideas' ? adventures.filter(a => a.originalText.length <= 500) :
    adventures;

  return (
    <main className="arcade-home animate-fade-in" aria-label="Polytales Main Screen">
      <div className="crt-overlay" aria-hidden="true" />

      {/* Gear icon — top right */}
      <Link href="/settings" className="no-underline" aria-label="Open Settings">
        <button className="gear-btn" title="Settings">⚙</button>
      </Link>

      {/* Hero */}
      <header className="arcade-hero">
        <h1 className="text-gradient hero-title">Polytales</h1>
        <p className="hero-subtitle">Immersive Audio Adventures</p>
        <p className="insert-coin" aria-live="polite">▶▶▶ INSERT COIN ◄◄◄</p>
      </header>

      {/* New adventure actions */}
      <div className="arcade-new-row">
        <Link href="/play" className="no-underline">
          <button className="btn arcade-action-btn">⬆ Upload Book</button>
        </Link>
        <Link href="/play" className="no-underline">
          <button className="btn btn-secondary arcade-action-btn">💡 Enter Idea</button>
        </Link>
      </div>

      {/* Tab bar — only when adventures exist */}
      {adventures.length > 0 && (
        <nav className="arcade-tab-bar" role="tablist" aria-label="Filter adventures">
          {[['all','ALL'],['books','BOOKS'],['ideas','IDEAS']].map(([v, l]) => (
            <button key={v} role="tab" aria-selected={tab === v}
              className={`arcade-tab ${tab === v ? 'arcade-tab--active' : ''}`}
              onClick={() => setTab(v)}>
              {l}
            </button>
          ))}
        </nav>
      )}

      {/* Adventure grid */}
      {loading ? (
        <p className="arcade-status">LOADING...</p>
      ) : filtered.length === 0 ? (
        <div className="arcade-empty">
          <p>NO ADVENTURES LOADED</p>
          <p className="arcade-empty-sub">Upload a book or enter an idea above to begin your journey</p>
        </div>
      ) : (
        <div className="arcade-grid">
          {filtered.map(adv => (
            <Link key={adv.id} href={`/play?gameId=${adv.id}`} className="no-underline">
              <article className="arcade-card" aria-label={`Play ${adv.title}`}>
                <div className="arcade-card-img">
                  <img
                    src={adv.imagePath || 'https://placehold.co/400x160/070a0f/00ff9d?text=POLYTALES'}
                    alt={adv.title}
                    loading="lazy"
                  />
                </div>
                <div className="arcade-card-body">
                  <h3 className="text-gradient arcade-card-title">{adv.title}</h3>
                  <p className="panel-header-subtitle arcade-card-snippet">
                    {adv.snippet || 'A mysterious journey awaits...'}
                  </p>
                </div>
                <div className="arcade-card-footer">
                  <span className="btn w-full arcade-play-btn">▶ PLAY</span>
                </div>
              </article>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
