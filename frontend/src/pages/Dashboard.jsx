/**
 * Sherlock — Dashboard Page
 * Full real-time observation deck after auth
 */

import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import ScenarioSelector from '../components/ScenarioSelector'
import ParticipantCard from '../components/ParticipantCard'
import ReasoningPanel from '../components/ReasoningPanel'
import EventTimeline from '../components/EventTimeline'
import MeetingGrid from '../components/MeetingGrid'
import LiveTranscript from '../components/LiveTranscript'
import CreateMeetingModal from '../components/CreateMeetingModal'
import { useWebSocket } from '../hooks/useWebSocket'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export default function Dashboard() {
  const navigate = useNavigate()
  const [meetingId, setMeetingId] = useState(null)
  const [isRunning, setIsRunning] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [showModal, setShowModal] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [user, setUser] = useState({ name: 'User', email: '' })

  const { status: wsStatus, lastMessage, sendMessage, disconnect } = useWebSocket(meetingId)

  useEffect(() => {
    const stored = sessionStorage.getItem('sherlock_user')
    if (stored) setUser(JSON.parse(stored))
  }, [])

  useEffect(() => {
    if (!lastMessage) return
    if (lastMessage.type === 'identification_update') {
      setResult(lastMessage.data)
    }
  }, [lastMessage])

  const handleStart = useCallback(async (config) => {
    setError(null)
    setResult(null)
    try {
      const res = await fetch(`${API_BASE}/meetings/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || 'Failed to start meeting')
      }
      const data = await res.json()
      setMeetingId(data.meeting_id)
      setIsRunning(true)
    } catch (err) {
      setError(err.message)
      console.error('[Sherlock] Start error:', err)
    }
  }, [])

  const handleStop = useCallback(async () => {
    if (meetingId) {
      try { await fetch(`${API_BASE}/meetings/${meetingId}`, { method: 'DELETE' }) } catch {}
      disconnect()
    }
    setMeetingId(null)
    setIsRunning(false)
    setResult(null)
  }, [meetingId, disconnect])

  const handleTriggerLLM = useCallback(async () => {
    if (!meetingId) return
    sendMessage({ action: 'trigger_llm' })
    try { await fetch(`${API_BASE}/meetings/${meetingId}/trigger-llm`, { method: 'POST' }) } catch {}
  }, [meetingId, sendMessage])

  const handleLogout = () => {
    sessionStorage.removeItem('sherlock_user')
    navigate('/')
  }

  const participants = result?.participants || []
  const events = result?.event_log || []
  const rawParticipants = result?.raw_state?.participants || {}
  const recentTranscripts = result?.raw_state?.recent_transcripts || []

  const wsStatusCls = wsStatus === 'connected' ? 'connected' : wsStatus === 'connecting' ? 'connecting' : 'disconnected'
  const wsStatusLabel = wsStatus === 'connected' ? 'Live' : wsStatus === 'connecting' ? 'Connecting...' : isRunning ? 'Reconnecting...' : 'Offline'

  return (
    <div className="dashboard-shell">
      {/* === HEADER === */}
      <header className="dash-header">
        <div className="dash-header-left">
          <div className="dash-logo" onClick={() => navigate('/')} style={{cursor:'pointer'}}>
            <span className="dash-logo-icon">🔍</span>
            <span className="dash-logo-text">Sherlock</span>
          </div>

          {isRunning && result?.top_candidate && (
            <div className="dash-candidate-banner">
              <span className="dash-candidate-crown">👑</span>
              <span className="dash-candidate-name">{result.top_candidate.display_name}</span>
              <span className="dash-candidate-conf">
                {Math.round(result.top_candidate.overall_confidence * 100)}% confidence
              </span>
              <span className={`dash-status-pill dash-status-${result.system_status}`}>
                {result.system_status === 'identified' ? 'IDENTIFIED' : result.system_status === 'likely' ? 'LIKELY' : 'ANALYZING...'}
              </span>
            </div>
          )}
        </div>

        <div className="dash-header-right">
          <div className={`dash-ws-badge ${wsStatusCls}`}>
            <span className={`dash-ws-dot ${wsStatus === 'connected' ? 'pulse' : ''}`}></span>
            {wsStatusLabel}
          </div>

          {isRunning && (
            <>
              <button className="btn btn-secondary btn-sm" onClick={handleTriggerLLM} title="Force LLM re-evaluation">
                🧠 Force LLM
              </button>
              <button className="btn btn-danger btn-sm" onClick={handleStop}>
                ⏹ End Session
              </button>
            </>
          )}

          {!isRunning && (
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>
              + New Interview
            </button>
          )}

          <div className="dash-user-menu" onClick={() => setSidebarOpen(v => !v)}>
            <div className="dash-user-avatar">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <span className="dash-user-name">{user.name}</span>
            <span style={{fontSize:10,color:'var(--text-muted)'}}>▾</span>
          </div>

          {sidebarOpen && (
            <div className="dash-user-dropdown">
              <div className="dash-dropdown-email">{user.email}</div>
              <button className="dash-dropdown-item" onClick={() => setSidebarOpen(false)}>⚙️ Settings</button>
              <button className="dash-dropdown-item" onClick={() => setSidebarOpen(false)}>📊 Past Reports</button>
              <button className="dash-dropdown-item" onClick={handleLogout}>🚪 Sign Out</button>
            </div>
          )}
        </div>
      </header>

      {/* === ERROR BANNER === */}
      {error && (
        <div className="dash-error-banner">
          ⚠️ {error}
          <button onClick={() => setError(null)}>✕</button>
        </div>
      )}

      {/* === EMPTY STATE (no session) === */}
      {!isRunning && !result && (
        <div className="dash-empty-state">
          <div className="empty-hero-icon">🔍</div>
          <h2 className="empty-hero-title">Ready to monitor your next interview</h2>
          <p className="empty-hero-desc">
            Create an interview session, invite the candidate, and Sherlock will automatically<br />
            identify them in real time using 5 AI signals.
          </p>
          <button className="btn-landing-hero" onClick={() => setShowModal(true)}>
            + Create Interview Session
          </button>
          <div className="empty-hero-platforms">
            <span>Works with:</span>
            <span>🟢 Google Meet</span>
            <span>🔵 Zoom</span>
            <span>🟣 Microsoft Teams</span>
          </div>
        </div>
      )}

      {/* === ACTIVE SESSION LAYOUT === */}
      {(isRunning || result) && (
        <main className="dash-main">

          {/* LEFT: Participants */}
          <aside className="dash-sidebar">
            <div className="dash-sidebar-title">
              Participants
              {participants.length > 0 && <span className="dash-count-badge">{participants.length}</span>}
            </div>
            {participants.length === 0 ? (
              <div className="dash-sidebar-empty">Waiting for participants...</div>
            ) : (
              <div className="participants-column">
                {participants.map((p, i) => (
                  <ParticipantCard key={p.participant_id} participant={p} rank={i + 1} />
                ))}
              </div>
            )}
          </aside>

          {/* CENTER: Observation Deck */}
          <section className="dash-center">
            <div className="dash-center-label">
              <span className="dash-center-indicator"></span>
              LIVE MEETING FEED
            </div>
            <MeetingGrid participants={rawParticipants} />
            <LiveTranscript transcripts={recentTranscripts} />
          </section>

          {/* RIGHT: AI Engine */}
          <aside className="dash-right">
            <ReasoningPanel result={result} />
            <EventTimeline events={events} participants={participants} />
          </aside>

        </main>
      )}

      {/* === CREATE MEETING MODAL === */}
      {showModal && (
        <CreateMeetingModal
          onStart={handleStart}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  )
}
