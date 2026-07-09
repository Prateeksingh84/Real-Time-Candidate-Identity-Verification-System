/**
 * Event Timeline Component
 * Real-time log of meeting events with icons and timestamps.
 */

import React, { useEffect, useRef } from 'react'

const EVENT_META = {
  participant_join: { icon: '👤', label: 'Joined', highlight: true },
  participant_leave: { icon: '🚪', label: 'Left', highlight: false },
  participant_name_change: { icon: '✏️', label: 'Name Changed', highlight: true },
  camera_on: { icon: '📸', label: 'Camera On', highlight: false },
  camera_off: { icon: '🚫', label: 'Camera Off', highlight: false },
  screen_share_start: { icon: '🖥️', label: 'Screen Share', highlight: false },
  screen_share_stop: { icon: '⏹️', label: 'Share Stopped', highlight: false },
  speaking_start: { icon: '🎙️', label: 'Speaking', highlight: false },
  speaking_stop: { icon: '🔇', label: 'Stopped', highlight: false },
  transcript_update: { icon: '💬', label: 'Transcript', highlight: false },
  signal_update: { icon: '📊', label: 'Signals Updated', highlight: false },
  candidate_identified: { icon: '✅', label: 'IDENTIFIED!', highlight: true },
  meeting_start: { icon: '▶️', label: 'Meeting Started', highlight: true },
  meeting_end: { icon: '⏹️', label: 'Meeting Ended', highlight: true },
}

function formatTime(isoString) {
  if (!isoString) return ''
  try {
    const date = new Date(isoString)
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  } catch {
    return ''
  }
}

export default function EventTimeline({ events, participants }) {
  const listRef = useRef(null)

  // Auto-scroll to bottom on new events
  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [events?.length])

  const getParticipantName = (pid) => {
    if (!pid || !participants) return pid || 'Unknown'
    const match = participants.find(p => p.participant_id === pid)
    return match?.display_name || pid
  }

  return (
    <div className="glass-card event-timeline">
      <div className="card-header">
        <div className="card-title">
          <span className="icon">⚡</span>
          Live Event Feed
        </div>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {events?.length || 0} events
        </span>
      </div>

      <div className="timeline-list" ref={listRef}>
        {!events || events.length === 0 ? (
          <div className="timeline-empty">
            <div style={{ fontSize: 32, marginBottom: 8 }}>⚡</div>
            Events will appear here as the meeting progresses.
          </div>
        ) : (
          events.map((event, i) => {
            const meta = EVENT_META[event.event_type] || { icon: '●', label: event.event_type, highlight: false }
            const name = getParticipantName(event.participant_id)

            return (
              <div
                key={`${event.event_type}-${i}`}
                className={`timeline-item ${meta.highlight ? 'highlight' : ''}`}
              >
                <div className="timeline-icon">{meta.icon}</div>
                <div className="timeline-info">
                  <div className="timeline-event-name">{meta.label}</div>
                  <div className="timeline-participant">{name}</div>
                  {event.data?.old_name && (
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                      {event.data.old_name} → {event.data.new_name}
                    </div>
                  )}
                  {event.data?.text && (
                    <div style={{ fontSize: 11, color: 'var(--brand-secondary)', marginTop: 2, fontStyle: 'italic' }}>
                      "{event.data.text.substring(0, 60)}{event.data.text.length > 60 ? '...' : ''}"
                    </div>
                  )}
                </div>
                <div className="timeline-time">{formatTime(event.timestamp)}</div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
