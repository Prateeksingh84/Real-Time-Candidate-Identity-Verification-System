import React, { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'

export default function LandingPage() {
  const navigate = useNavigate()
  const canvasRef = useRef(null)

  // Animated particle background
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    canvas.width = window.innerWidth
    canvas.height = window.innerHeight

    const particles = Array.from({ length: 80 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.5 + 0.3,
      dx: (Math.random() - 0.5) * 0.4,
      dy: (Math.random() - 0.5) * 0.4,
      alpha: Math.random() * 0.5 + 0.1,
    }))

    let animId
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      particles.forEach(p => {
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(108,99,255,${p.alpha})`
        ctx.fill()
        p.x += p.dx
        p.y += p.dy
        if (p.x < 0 || p.x > canvas.width) p.dx *= -1
        if (p.y < 0 || p.y > canvas.height) p.dy *= -1
      })
      // Draw connecting lines
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dist = Math.hypot(particles[i].x - particles[j].x, particles[i].y - particles[j].y)
          if (dist < 120) {
            ctx.beginPath()
            ctx.moveTo(particles[i].x, particles[i].y)
            ctx.lineTo(particles[j].x, particles[j].y)
            ctx.strokeStyle = `rgba(108,99,255,${0.12 * (1 - dist / 120)})`
            ctx.lineWidth = 0.5
            ctx.stroke()
          }
        }
      }
      animId = requestAnimationFrame(draw)
    }
    draw()
    const onResize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }
    window.addEventListener('resize', onResize)
    return () => { cancelAnimationFrame(animId); window.removeEventListener('resize', onResize) }
  }, [])

  return (
    <div className="landing-page">
      <canvas ref={canvasRef} className="landing-canvas" />

      {/* NAV */}
      <nav className="landing-nav">
        <div className="landing-nav-logo">
          <span className="landing-logo-icon">🔍</span>
          <span className="landing-logo-text">Sherlock</span>
          <span className="landing-logo-badge">AI</span>
        </div>
        <div className="landing-nav-links">
          <a href="#features" className="landing-nav-link">Features</a>
          <a href="#how-it-works" className="landing-nav-link">How It Works</a>
          <a href="#scenarios" className="landing-nav-link">Scenarios</a>
          <button className="btn-landing-outline" onClick={() => navigate('/login')}>Sign In</button>
          <button className="btn-landing-primary" onClick={() => navigate('/login')}>Get Started Free</button>
        </div>
      </nav>

      {/* HERO */}
      <section className="landing-hero">
        <div className="landing-hero-badge">
          <span className="hero-badge-dot"></span>
          Real-time AI · Interview Security
        </div>
        <h1 className="landing-hero-title">
          Know <span className="landing-gradient-text">exactly</span> who<br />
          you're interviewing.
        </h1>
        <p className="landing-hero-subtitle">
          Sherlock automatically identifies the real candidate in live interviews on Zoom, 
          Google Meet, and Teams — in real time, with 95%+ accuracy.
        </p>
        <div className="landing-hero-actions">
          <button className="btn-landing-hero" onClick={() => navigate('/login')}>
            Start Free Trial
            <span className="btn-arrow">→</span>
          </button>
          <button className="btn-landing-ghost" onClick={() => navigate('/login')}>
            Live Demo
            <span className="btn-play">▶</span>
          </button>
        </div>
        <div className="landing-hero-stats">
          <div className="hero-stat">
            <span className="hero-stat-num">95%+</span>
            <span className="hero-stat-label">Accuracy</span>
          </div>
          <div className="hero-stat-divider"></div>
          <div className="hero-stat">
            <span className="hero-stat-num">&lt;30s</span>
            <span className="hero-stat-label">Detection Time</span>
          </div>
          <div className="hero-stat-divider"></div>
          <div className="hero-stat">
            <span className="hero-stat-num">5</span>
            <span className="hero-stat-label">AI Signals</span>
          </div>
          <div className="hero-stat-divider"></div>
          <div className="hero-stat">
            <span className="hero-stat-num">3</span>
            <span className="hero-stat-label">Platforms</span>
          </div>
        </div>
      </section>

      {/* MOCK DASHBOARD PREVIEW */}
      <section className="landing-preview">
        <div className="landing-preview-window">
          <div className="preview-window-bar">
            <span className="preview-dot red"></span>
            <span className="preview-dot yellow"></span>
            <span className="preview-dot green"></span>
            <span className="preview-window-url">sherlock.ai/dashboard</span>
          </div>
          <div className="preview-window-body">
            <div className="preview-grid">
              <div className="preview-cell speaking">
                <div className="preview-avatar">JS</div>
                <div className="preview-name">John Smith <span className="preview-live-dot"></span></div>
              </div>
              <div className="preview-cell">
                <div className="preview-avatar interviewer">SC</div>
                <div className="preview-name">Sarah Connor</div>
              </div>
              <div className="preview-cell">
                <div className="preview-avatar interviewer">MJ</div>
                <div className="preview-name">Mike Johnson</div>
              </div>
            </div>
            <div className="preview-ai-panel">
              <div className="preview-ai-title">🎯 CANDIDATE IDENTIFIED</div>
              <div className="preview-ai-name">John Smith</div>
              <div className="preview-ai-conf">Confidence: 94%</div>
              <div className="preview-bar-row">
                <span>Name Match</span><div className="preview-bar"><div style={{width:'95%'}}></div></div>
              </div>
              <div className="preview-bar-row">
                <span>Speaking Time</span><div className="preview-bar"><div style={{width:'82%'}}></div></div>
              </div>
              <div className="preview-bar-row">
                <span>Join Order</span><div className="preview-bar"><div style={{width:'78%'}}></div></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section className="landing-features" id="features">
        <div className="landing-section-label">What Sherlock Does</div>
        <h2 className="landing-section-title">AI signals working together</h2>
        <div className="features-grid">
          {[
            { icon: '🎙️', title: 'Voice Analysis', desc: 'Tracks speaking duration and frequency per participant to identify who talks most — the candidate.' },
            { icon: '📋', title: 'Name Matching', desc: 'Fuzzy-matches display names against calendar invites. Works even with nicknames, initials, or device names.' },
            { icon: '🗓️', title: 'Join Order', desc: 'Candidates typically join after the interviewer. Our model weights the exact join sequence as a key signal.' },
            { icon: '💬', title: 'Transcript NLP', desc: 'GPT-4o reads the live transcript and identifies who is answering interview questions vs. asking them.' },
            { icon: '🎥', title: 'Camera Behavior', desc: 'Monitors who keeps their camera on, and tracks webcam vs. screen-share patterns unique to candidates.' },
            { icon: '🧠', title: 'Bayesian Fusion', desc: 'All 5 signals are fused using a Bayesian engine that updates confidence in real time as new evidence arrives.' },
          ].map(f => (
            <div className="feature-card" key={f.title}>
              <div className="feature-icon">{f.icon}</div>
              <div className="feature-title">{f.title}</div>
              <div className="feature-desc">{f.desc}</div>
            </div>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="landing-how" id="how-it-works">
        <div className="landing-section-label">How It Works</div>
        <h2 className="landing-section-title">Three steps to fraud-proof interviews</h2>
        <div className="how-steps">
          <div className="how-step">
            <div className="how-step-num">01</div>
            <div className="how-step-title">Invite Sherlock to your meeting</div>
            <div className="how-step-desc">Paste your Zoom/Meet/Teams link or send a calendar invite with Sherlock as a participant.</div>
          </div>
          <div className="how-step-arrow">→</div>
          <div className="how-step">
            <div className="how-step-num">02</div>
            <div className="how-step-title">Sherlock observes in real time</div>
            <div className="how-step-desc">Our AI silently monitors all 5 signals as the meeting runs, updating confidence every few seconds.</div>
          </div>
          <div className="how-step-arrow">→</div>
          <div className="how-step">
            <div className="how-step-num">03</div>
            <div className="how-step-title">Get live alerts & report</div>
            <div className="how-step-desc">See the candidate highlighted in your dashboard live. Get a full report after the meeting ends.</div>
          </div>
        </div>
      </section>

      {/* SCENARIOS */}
      <section className="landing-scenarios" id="scenarios">
        <div className="landing-section-label">Edge Cases We Handle</div>
        <h2 className="landing-section-title">Even the tricky ones</h2>
        <div className="scenarios-list">
          {[
            { tag: '✅ Handled', title: 'Candidate joins as "MacBook Pro"', desc: 'Device-name detection catches this in seconds.' },
            { tag: '✅ Handled', title: 'Candidate uses nickname or initials', desc: 'LLM + fuzzy name matching identifies them anyway.' },
            { tag: '✅ Handled', title: 'Interviewer enters wrong name', desc: 'Sherlock overrides with transcript + behavioral signals.' },
            { tag: '✅ Handled', title: 'Multiple interviewers join', desc: 'Join order + speaking role separates candidate from interviewers.' },
            { tag: '✅ Handled', title: 'Candidate changes display name mid-call', desc: 'Name history tracking maintains the chain of identity.' },
            { tag: '✅ Handled', title: 'Silent observers join', desc: 'Behavioral signals (no speaking, no camera) correctly exclude them.' },
          ].map(s => (
            <div className="scenario-item" key={s.title}>
              <span className="scenario-tag">{s.tag}</span>
              <div className="scenario-title">{s.title}</div>
              <div className="scenario-desc">{s.desc}</div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="landing-cta">
        <h2 className="landing-cta-title">Ready to secure your interviews?</h2>
        <p className="landing-cta-sub">Join 500+ companies already using Sherlock AI to protect their hiring pipeline.</p>
        <button className="btn-landing-hero" onClick={() => navigate('/login')}>
          Get Started Free — No Credit Card Required
        </button>
      </section>

      {/* FOOTER */}
      <footer className="landing-footer">
        <span>🔍 Sherlock AI · Built for the future of trust in hiring</span>
        <span style={{color:'var(--text-muted)', fontSize:13}}>© 2025 Sherlock AI Inc.</span>
      </footer>
    </div>
  )
}
