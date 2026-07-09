/**
 * Signal Breakdown Component
 * Displays a bar chart of all 8 signal scores for a participant.
 */

import React from 'react'

const SIGNAL_DISPLAY_NAMES = {
  name_match: 'Name Match',
  join_order: 'Join Order',
  speaking_time: 'Speaking',
  behavioral: 'Behavioral',
  role_exclusion: 'Not Interviewer',
  transcript_mention: 'Transcript',
  display_name_semantic: 'Name Format',
  llm_reasoning: 'LLM Reasoning',
}

const SIGNAL_ICONS = {
  name_match: '🔤',
  join_order: '🚪',
  speaking_time: '🎙️',
  behavioral: '📸',
  role_exclusion: '✂️',
  transcript_mention: '💬',
  display_name_semantic: '🏷️',
  llm_reasoning: '🧠',
}

function getSignalClass(score, isAvailable) {
  if (!isAvailable) return 'na'
  if (score >= 0.65) return 'good'
  if (score >= 0.35) return 'medium'
  return 'poor'
}

export default function SignalBreakdown({ signals }) {
  if (!signals || signals.length === 0) {
    return (
      <div className="signal-breakdown">
        <p className="text-xs text-muted">Signal data loading...</p>
      </div>
    )
  }

  return (
    <div className="signal-breakdown">
      <div className="signal-breakdown-title">Signal Analysis</div>
      {signals.map((signal) => {
        const cls = getSignalClass(signal.score, signal.is_available)
        const pct = signal.is_available ? Math.round(signal.score * 100) : null
        const displayName = SIGNAL_DISPLAY_NAMES[signal.signal_name] || signal.signal_name
        const icon = SIGNAL_ICONS[signal.signal_name] || '●'

        return (
          <div
            key={signal.signal_name}
            className="signal-row"
            title={signal.explanation}
          >
            <span className="signal-name">
              <span style={{ marginRight: 4 }}>{icon}</span>
              {displayName}
            </span>
            <div className="signal-bar-mini">
              <div
                className={`signal-bar-mini-fill signal-bar-${cls}`}
                style={{ width: signal.is_available ? `${pct}%` : '5%' }}
              />
            </div>
            <span className={`signal-score-text signal-score-${cls}`}>
              {signal.is_available ? `${pct}%` : 'N/A'}
            </span>
          </div>
        )
      })}
    </div>
  )
}
