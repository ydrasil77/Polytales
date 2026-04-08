import Link from 'next/link';

export default function Home() {
  return (
    <main className="container animate-fade-in page-wrapper" aria-label="Polytales Main Navigation">
      <header className="hero-header">
        <h1 className="text-gradient hero-title">Polytales</h1>
        <p className="hero-subtitle">
          Immersive Audio Adventures. Upload a story or an idea, and let the AI shape your destiny.
        </p>
      </header>

      <div className="grid-layout" role="region" aria-label="Adventure Options">
        
        <section className="glass-panel panel-content-flex" aria-labelledby="new-adventure-heading">
          <div>
            <h2 id="new-adventure-heading" className="panel-header-title">New Adventure</h2>
            <p className="panel-header-subtitle">Start your journey with a thought or a text.</p>
          </div>
          
          <div className="w-full flex-col-gap">
            <Link href="/play" className="no-underline" aria-label="Upload Book Option">
              <button className="btn w-full">Upload Book (.txt)</button>
            </Link>
            <Link href="/play" className="no-underline" aria-label="Enter Idea Option">
              <button className="btn btn-secondary w-full">Enter Idea</button>
            </Link>
          </div>
        </section>

        <section className="glass-panel panel-content-between" aria-labelledby="settings-heading">
          <div>
            <h2 id="settings-heading" className="panel-header-title text-center mb-1">Settings</h2>
            
            <div className="form-group">
              <label htmlFor="language-select" className="form-label">Language</label>
              <select id="language-select" className="select-input" aria-label="Select story language">
                <option value="en">English</option>
                <option value="de">German</option>
                <option value="da">Danish</option>
              </select>
            </div>

            <div>
              <span className="form-label" id="content-version-group">Content Version</span>
              <div className="radio-group" role="radiogroup" aria-labelledby="content-version-group">
                <label className="radio-label">
                  <input type="radio" name="version" value="adult" defaultChecked aria-label="Adult Version" />
                  <span>Adult</span>
                </label>
                <label className="radio-label">
                  <input type="radio" name="version" value="child" aria-label="Child Default Version" />
                  <span>Child Default</span>
                </label>
              </div>
            </div>

            <div className="panel-footer-border">
              <Link href="/settings" className="no-underline" aria-label="Manage API Keys and Sounds">
                <button className="btn btn-secondary w-full footer-btn">⚙️ Manage API Keys & Sounds</button>
              </Link>
            </div>
          </div>
        </section>

        <section className="glass-panel panel-wide-between" aria-labelledby="continue-heading">
          <div>
            <h2 id="continue-heading">Continue Journey</h2>
            <p className="panel-header-subtitle">Pick up where you left off.</p>
          </div>
          <Link href="/library" className="no-underline">
            <button className="btn w-full" aria-label="Poly Treasury Assets">Poly Treasury</button>
          </Link>
        </section>

      </div>
    </main>
  )
}
