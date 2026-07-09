import React, { useEffect, useRef } from 'react'

export default function LiveTranscript({ transcripts }) {
  const endRef = useRef(null)

  useEffect(() => {
    if (endRef.current) {
      endRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [transcripts])

  return (
    <div className="live-transcript-container">
      <div className="live-transcript-header">
        <span className="live-transcript-icon">💬</span>
        <span className="live-transcript-title">LIVE TRANSCRIPT</span>
        {transcripts.length > 0 && (
          <span className="live-transcript-badge">{transcripts.length} lines</span>
        )}
      </div>
      <div className="live-transcript-body">
        {transcripts.length === 0 ? (
          <div className="live-transcript-empty">
            Dialogue will appear here when participants speak...
          </div>
        ) : (
          transcripts.map((t, idx) => {
            const time = new Date(t.timestamp).toLocaleTimeString([], {
              hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit',
            })
            return (
              <div key={idx} className="transcript-line">
                <div className="transcript-line-header">
                  <span className="transcript-speaker">{t.participant_name}</span>
                  <span className="transcript-time">{time}</span>
                </div>
                <div className="transcript-text">{t.text}</div>
              </div>
            )
          })
        )}
        <div ref={endRef} />
      </div>
    </div>
  )
}
