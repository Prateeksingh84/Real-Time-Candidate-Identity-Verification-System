/**
 * Participant Card Component
 * Displays a single participant's confidence score, signal breakdown,
 * and behavioral indicators.
 */

import React, { useState } from 'react'
import SignalBreakdown from './SignalBreakdown'

function getInitials(name) {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0][0]?.toUpperCase() || '?'
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function getConfidenceClass(level) {
  switch (level) {
    case 'high': return 'high'
    case 'medium': return 'medium'
    default: return 'low'
  }
}

function getConfidenceLabel(level) {
  switch (level) {
    case 'high': return '✅ Identified as Candidate'
    case 'medium': return '🟡 Likely Candidate'
    default: return '❓ Uncertain'
  }
}

export default function ParticipantCard({ participant, rank }) {
  const [expanded, setExpanded] = useState(false)
  const level = participant.confidence_level || 'low'
  const cls = getConfidenceClass(level)
  const pct = Math.round((participant.overall_confidence || 0) * 100)
  const isTopCandidate = level === 'high'

  return (
    <div
      className={`participant-card ${
        level === 'high'
          ? 'candidate-identified' + (isTopCandidate ? ' candidate-glow-border' : '')
          : level === 'medium'
          ? 'candidate-likely'
          : 'candidate-uncertain'
      }`}
      id={`participant-${participant.participant_id}`}
    >
      {isTopCandidate && <div className="candidate-crown">👑</div>}

      <div className="participant-header">
        <div className={`participant-avatar ${cls}`}>
          {getInitials(participant.display_name)}
          <div className="camera-indicator on" title="Camera status tracked" />
        </div>

        <div className="participant-info">
          <div className="participant-name" title={participant.display_name}>
            {participant.display_name}
          </div>
          <div className="participant-badges">
            {level === 'high' && <span className="badge badge-candidate">Candidate</span>}
            {level === 'medium' && (
              <span className="badge" style={{ background: 'rgba(255,209,102,0.1)', color: '#ffd166', border: '1px solid rgba(255,209,102,0.3)' }}>
                Likely
              </span>
            )}
            {rank && (
              <span className="badge" style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)' }}>
                #{rank}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="confidence-display">
        <div className="confidence-row">
          <span className="confidence-label">Candidate Confidence</span>
          <span className={`confidence-level-label ${cls}`}>
            {getConfidenceLabel(level)}
          </span>
        </div>

        <div className={`confidence-value ${cls}`}>
          {pct}%
        </div>

        <div className="confidence-bar-wrapper">
          <div className="confidence-bar-track">
            <div
              className={`confidence-bar-fill ${cls}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Short LLM explanation */}
      {participant.llm_explanation_short && (
        <div style={{ padding: '0 20px 12px', fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>
          🧠 {participant.llm_explanation_short}
        </div>
      )}

      {/* Signal breakdown toggle */}
      <button
        className="btn btn-secondary btn-sm"
        style={{ margin: '0 20px 16px', width: 'calc(100% - 40px)', justifyContent: 'center' }}
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        id={`expand-signals-${participant.participant_id}`}
      >
        {expanded ? '▲ Hide Signal Analysis' : '▼ Show Signal Analysis'}
      </button>

      {expanded && (
        <SignalBreakdown signals={participant.signal_scores || []} />
      )}
    </div>
  )
}
