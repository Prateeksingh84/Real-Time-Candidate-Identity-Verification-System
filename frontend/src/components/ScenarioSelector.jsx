/**
 * Scenario Selector Component
 * Left panel for choosing demo scenarios and entering meeting config.
 */

import React, { useState } from 'react'

const SCENARIOS = [
  {
    id: 'happy_path',
    emoji: '✅',
    title: 'Happy Path',
    desc: 'Candidate joins with correct name. Should identify in <30s.',
  },
  {
    id: 'device_name',
    emoji: '💻',
    title: 'Device Name Join',
    desc: 'Candidate\'s MacBook name auto-fills. Tests alternative signals.',
  },
  {
    id: 'nickname',
    emoji: '🎭',
    title: 'Nickname / Initials',
    desc: 'Candidate uses initials. Tests fuzzy + LLM disambiguation.',
  },
  {
    id: 'multiple_observers',
    emoji: '👥',
    title: 'Multiple Observers',
    desc: '5 participants: 2 interviewers, 2 observers, 1 candidate.',
  },
  {
    id: 'name_change',
    emoji: '✏️',
    title: 'Mid-Interview Rename',
    desc: 'Candidate joins as iPhone, then fixes display name.',
  },
]

export default function ScenarioSelector({ onStart, isRunning, onStop }) {
  const [selectedId, setSelectedId] = useState('happy_path')
  const [candidateName, setCandidateName] = useState('John Smith')
  const [interviewerNames, setInterviewerNames] = useState('Sarah Connor, Mike Johnson')
  const [speed, setSpeed] = useState(3)

  const handleStart = () => {
    const interviewers = interviewerNames
      .split(',')
      .map(n => n.trim())
      .filter(Boolean)

    onStart({
      scenario_id: selectedId,
      candidate_name: candidateName,
      interviewer_names: interviewers,
      speed_multiplier: speed,
    })
  }

  return (
    <div className="glass-card scenario-selector">
      <div className="card-header">
        <div className="card-title">
          <span className="icon">🎬</span>
          Demo Scenarios
        </div>
      </div>

      <div className="scenario-list">
        {SCENARIOS.map(s => (
          <button
            key={s.id}
            className={`scenario-item ${selectedId === s.id ? 'active' : ''}`}
            onClick={() => !isRunning && setSelectedId(s.id)}
            disabled={isRunning}
            id={`scenario-${s.id}`}
            aria-pressed={selectedId === s.id}
          >
            <span className="scenario-emoji">{s.emoji}</span>
            <div className="scenario-info">
              <div className="scenario-title">{s.title}</div>
              <div className="scenario-desc">{s.desc}</div>
            </div>
          </button>
        ))}
      </div>

      <div className="meeting-config">
        <div>
          <div className="config-label">Expected Candidate Name</div>
          <input
            id="candidate-name-input"
            className="config-input"
            type="text"
            value={candidateName}
            onChange={e => setCandidateName(e.target.value)}
            placeholder="e.g., John Smith"
            disabled={isRunning}
          />
        </div>

        <div>
          <div className="config-label">Interviewer Names (comma-separated)</div>
          <input
            id="interviewer-names-input"
            className="config-input"
            type="text"
            value={interviewerNames}
            onChange={e => setInterviewerNames(e.target.value)}
            placeholder="e.g., Sarah Connor, Mike Johnson"
            disabled={isRunning}
          />
        </div>

        <div>
          <div className="config-label">Playback Speed: {speed}x</div>
          <input
            id="speed-slider"
            type="range"
            min={1}
            max={10}
            step={1}
            value={speed}
            onChange={e => setSpeed(Number(e.target.value))}
            disabled={isRunning}
            style={{ width: '100%', accentColor: 'var(--brand-primary)', cursor: 'pointer' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
            <span>1x (slow)</span>
            <span>10x (fast)</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {!isRunning ? (
            <button
              id="start-simulation-btn"
              className="btn btn-primary w-full"
              onClick={handleStart}
              disabled={!candidateName.trim()}
            >
              <span>▶</span>
              Start Simulation
            </button>
          ) : (
            <>
              <button
                id="stop-simulation-btn"
                className="btn btn-danger"
                onClick={onStop}
                style={{ flex: 1 }}
              >
                ⏹ Stop
              </button>
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <div className="loading-spinner" />
                <span style={{ fontSize: 12, color: 'var(--brand-secondary)' }}>Running...</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
