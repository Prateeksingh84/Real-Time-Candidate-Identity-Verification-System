/**
 * SherlockSidebar — Floating AI analysis panel inside the meeting room
 * Connects via WebSocket and shows real-time candidate identification.
 * Only displays participants who are actually active in the meeting.
 */
import React, { useEffect, useState } from 'react'
import { useWebSocket } from '../hooks/useWebSocket'

export default function SherlockSidebar({ meetingId, platform, accentColor, onResult, result, onClose }) {
  const { status: wsStatus, lastMessage } = useWebSocket(meetingId)

  const [feedbackSent, setFeedbackSent] = useState(false)

  useEffect(() => {
    if (lastMessage?.type === 'identification_update' && typeof onResult === 'function') {
      onResult(lastMessage.data)
    }
  }, [lastMessage])

  const handleFeedback = async () => {
    if (!meetingId || !result?.top_candidate) return
    try {
      await fetch(`http://localhost:8000/meetings/${meetingId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ true_candidate_id: result.top_candidate.participant_id })
      })
      setFeedbackSent(true)
      setTimeout(() => setFeedbackSent(false), 3000)
    } catch (e) {
      console.warn('Failed to send feedback', e)
    }
  }

  // Only show active participants (filter out anyone who has left or is a host/interviewer with very low signal)
  const allParticipants = result?.participants || []
  const top = result?.top_candidate
  const status = result?.system_status || 'waiting'

  // Only show participants that have meaningful confidence (i.e., real people Sherlock is analysing)
  // Cap to top 3, and only if there is more than 1 person
  const participants = allParticipants.filter(p => p.overall_confidence > 0.05)

  const statusColors = {
    identified: '#00d4aa',
    likely: '#ffd166',
    uncertain: '#ff6b6b',
    waiting: '#94a3b8',
  }

  const platformColors = {
    google_meet: '#8ab4f8',
    zoom: '#2d8cff',
    teams: '#6264a7',
  }
  const panelAccent = platformColors[platform] || accentColor

  const signalColor = (score) => {
    if (score > 0.7) return '#00d4aa'
    if (score > 0.4) return '#ffd166'
    return '#ff6b6b'
  }

  return (
    <div className="sherlock-sidebar">
      {/* Header */}
      <div className="ss-header">
        <div className="ss-logo">🔍</div>
        <div>
          <div className="ss-title">Sherlock AI</div>
          <div className="ss-subtitle">Real-time candidate identification</div>
        </div>
        <div className={`ss-ws-dot ${wsStatus === 'connected' ? 'ws-live' : ''}`}></div>
      </div>

      {/* Status Banner */}
      <div className="ss-status-banner" style={{ borderColor: statusColors[status] + '40', background: statusColors[status] + '10' }}>
        {status === 'waiting' || !result ? (
          <div className="ss-waiting">
            <div className="ss-waiting-dot"></div>
            <span>Waiting for meeting data...</span>
          </div>
        ) : status === 'identified' ? (
          <div>
            <div className="ss-status-label" style={{ color: statusColors.identified }}>✓ CANDIDATE IDENTIFIED</div>
            <div className="ss-top-name">{top?.display_name}</div>
            <div className="ss-top-conf" style={{ color: statusColors.identified }}>
              {Math.round((top?.overall_confidence || 0) * 100)}% confidence
            </div>
            
            <button 
              onClick={handleFeedback}
              disabled={feedbackSent}
              style={{
                marginTop: 12, padding: '6px 12px', background: feedbackSent ? '#27272a' : statusColors.identified + '20',
                border: `1px solid ${feedbackSent ? '#3f3f46' : statusColors.identified}`,
                color: feedbackSent ? '#a1a1aa' : statusColors.identified, borderRadius: 6,
                fontSize: 12, fontWeight: 600, cursor: feedbackSent ? 'default' : 'pointer',
                display: 'flex', alignItems: 'center', gap: 6, width: '100%', justifyContent: 'center',
                transition: 'all 0.2s ease'
              }}
            >
              {feedbackSent ? '✓ Weights Tuned!' : 'Verify Candidate (Tune Weights)'}
            </button>
          </div>
        ) : (
          <div>
            <div className="ss-status-label" style={{ color: statusColors[status] }}>
              {status === 'likely' ? '~ LIKELY CANDIDATE' : '? ANALYZING...'}
            </div>
            {top && <div className="ss-top-name">{top.display_name}</div>}
          </div>
        )}
      </div>

      {/* Participants — only shown when multiple real people are in the call */}
      {participants.length > 1 && (
        <div className="ss-participants">
          <div className="ss-section-label">SIGNAL SCORES</div>
          {participants.slice(0, 3).map((p, i) => (
            <div key={p.participant_id} className={`ss-participant ${i === 0 ? 'ss-top' : ''}`}>
              <div className="ss-p-rank" style={{ color: i === 0 ? panelAccent : '#475569' }}>
                {i === 0 ? '👑' : `#${i + 1}`}
              </div>
              <div className="ss-p-info">
                <div className="ss-p-name">{p.display_name}</div>
                <div className="ss-p-bar-wrap">
                  <div
                    className="ss-p-bar"
                    style={{
                      width: `${Math.round(p.overall_confidence * 100)}%`,
                      background: i === 0 ? panelAccent : '#334155',
                      transition: 'width 0.6s ease-in-out',
                    }}
                  ></div>
                </div>
              </div>
              <div className="ss-p-pct" style={{ color: i === 0 ? panelAccent : '#64748b' }}>
                {Math.round(p.overall_confidence * 100)}%
              </div>
            </div>
          ))}
        </div>
      )}

      {/* AI Signal Scores — always shown for the top candidate */}
      {top?.signal_scores?.length > 0 && (
        <div className="ss-signals">
          <div className="ss-section-label">AI SIGNALS</div>
          {top.signal_scores
            .filter(sig => sig.is_available)
            .slice(0, 6)
            .map(sig => (
              <div key={sig.signal_name} className="ss-signal-row">
                <div className="ss-sig-name">{sig.signal_name.replace(/_/g, ' ')}</div>
                <div className="ss-sig-bar-wrap">
                  <div
                    className="ss-sig-bar"
                    style={{
                      width: `${Math.round(sig.score * 100)}%`,
                      background: signalColor(sig.score),
                      transition: 'width 0.6s ease-in-out',
                    }}
                  ></div>
                </div>
                <div className="ss-sig-val">{Math.round(sig.score * 100)}%</div>
              </div>
          ))}
        </div>
      )}

      {/* When only one person is in the call, show a friendlier message */}
      {participants.length === 1 && status !== 'waiting' && (
        <div style={{ padding: '12px 16px', color: '#64748b', fontSize: 12, textAlign: 'center' }}>
          Only {top?.display_name || 'one participant'} in the call.<br/>
          Scores will update as others join.
        </div>
      )}

      {/* LLM Reasoning */}
      {top?.llm_explanation_short && (
        <div className="ss-llm-box">
          <div className="ss-section-label">🧠 LLM REASONING</div>
          <p className="ss-llm-text">{top.llm_explanation_short}</p>
        </div>
      )}

      {/* Connection status */}
      <div className="ss-footer">
        <div className={`ss-connection ${wsStatus}`}>
          <span className="ss-conn-dot"></span>
          {wsStatus === 'connected' ? 'Live' : wsStatus === 'connecting' ? 'Connecting...' : meetingId ? 'Reconnecting...' : 'Waiting to start'}
        </div>
      </div>
    </div>
  )
}
