import React from 'react'

export default function MeetingGrid({ participants }) {
  const participantList = Object.values(participants || {}).filter(p => p.is_active !== false)

  return (
    <div className="meeting-grid-container">
      {participantList.length === 0 ? (
        <div className="meeting-grid-empty">
          <div className="meeting-grid-empty-icon">📹</div>
          <div>Meeting will appear here once the simulation starts</div>
        </div>
      ) : (
        <div className={`meeting-grid cells-${Math.min(participantList.length, 6)}`}>
          {participantList.map(p => (
            <div
              key={p.participant_id}
              className={`video-cell ${p.is_speaking ? 'video-cell-speaking' : ''}`}
            >
              {/* Video / Camera area */}
              <div className="video-area">
                {p.camera_on ? (
                  <div className="video-feed-active">
                    <div className="video-feed-pulse"></div>
                    <div className="video-feed-icon">📷</div>
                  </div>
                ) : (
                  <div className="video-feed-off">
                    <div className="video-avatar">
                      {p.display_name.charAt(0).toUpperCase()}
                    </div>
                  </div>
                )}

                {/* Speaking glow ring */}
                {p.is_speaking && <div className="speaking-ring"></div>}
              </div>

              {/* Name bar */}
              <div className="video-namebar">
                <span className="video-name">{p.display_name}</span>
                <div className="video-icons">
                  {p.is_speaking && <span className="video-mic-active" title="Speaking">🎙️</span>}
                  {!p.camera_on && <span className="video-cam-off" title="Camera off">📵</span>}
                  {p.is_screen_sharing && <span title="Screen sharing">🖥️</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
