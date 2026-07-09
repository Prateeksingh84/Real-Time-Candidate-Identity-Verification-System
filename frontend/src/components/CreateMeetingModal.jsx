import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'

const inputStyle = {
  width: '100%', padding: '10px 12px',
  background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 8, color: '#f1f5f9', fontSize: 13,
  outline: 'none', boxSizing: 'border-box',
  transition: 'border-color 0.2s',
}

const labelStyle = {
  display: 'block', fontSize: 11, fontWeight: 600,
  color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8,
  marginBottom: 5,
}

const sectionStyle = {
  borderBottom: '1px solid rgba(255,255,255,0.06)',
  paddingBottom: 18, marginBottom: 18,
}

const sectionTitle = {
  fontSize: 12, fontWeight: 700, color: '#22c55e',
  textTransform: 'uppercase', letterSpacing: 1,
  marginBottom: 12,
}

const rowStyle = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }

export default function CreateMeetingModal({ onStart, onClose }) {
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [config, setConfig] = useState({
    // ── Candidate Info ──────────────────────
    candidate_name: '',
    candidate_email: '',
    candidate_gender: '',
    candidate_age: '',
    candidate_school: '',
    candidate_education: '',
    candidate_expected_salary: '',
    candidate_contact: '',
    // ── Interview Info ──────────────────────
    role_name: '',
    company_name: 'Sherlock AI',
    interviewer_names: '',
    interviewer_designation: '',
    interviewer_department: '',
    // ── Session Config ──────────────────────
    scenario_id: 'happy_path',
    speed_multiplier: 3,
    platform: 'google_meet',
  })
  const [meetLink, setMeetLink] = useState('')
  const [copied, setCopied] = useState(false)

  const set = (key, val) => setConfig(prev => ({ ...prev, [key]: val }))

  const platforms = [
    { id: 'google_meet', label: 'Google Meet', emoji: '🟢' },
    { id: 'zoom', label: 'Zoom', emoji: '🔵' },
    { id: 'teams', label: 'Microsoft Teams', emoji: '🟣' },
  ]

  const scenarios = [
    { id: 'happy_path', label: '✅ Standard Interview', desc: 'Candidate joins with correct name' },
    { id: 'device_name', label: '💻 Device Name', desc: 'Candidate joins as "MacBook Pro"' },
    { id: 'nickname', label: '🔤 Nickname / Initials', desc: 'Candidate uses nickname or initials' },
    { id: 'multiple_observers', label: '👥 Multiple Observers', desc: '5 participants join silently' },
    { id: 'mid_interview_rename', label: '✏️ Mid-Interview Rename', desc: 'Candidate changes name during call' },
  ]

  const handleNext = () => {
    if (!config.candidate_name) return
    const id = Math.random().toString(36).substring(2, 10)
    setMeetLink(`https://meet.sherlock.ai/interview/${id}`)
    setStep(2)
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(meetLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleStart = () => {
    const interviewers = config.interviewer_names
      ? config.interviewer_names.split(',').map(s => s.trim()).filter(Boolean)
      : []
    const fullConfig = {
      scenario_id: config.scenario_id,
      speed_multiplier: config.speed_multiplier,
      platform: config.platform,
      // Candidate
      candidate_name: config.candidate_name || 'Candidate',
      candidate_email: config.candidate_email || '',
      candidate_gender: config.candidate_gender || '',
      candidate_age: config.candidate_age || '',
      candidate_school: config.candidate_school || '',
      candidate_education: config.candidate_education || '',
      candidate_expected_salary: config.candidate_expected_salary || '',
      candidate_contact: config.candidate_contact || '',
      // Interview
      role_name: config.role_name || 'Software Engineer',
      company_name: config.company_name || 'Sherlock AI',
      interviewer_names: interviewers,
      interviewer_designation: config.interviewer_designation || '',
      interviewer_department: config.interviewer_department || '',
    }
    sessionStorage.setItem('sherlock_meeting_config', JSON.stringify(fullConfig))
    navigate('/meeting', { state: { config: fullConfig } })
    onClose()
  }

  return (
    <div className="modal-overlay">
      <div className="modal-card" style={{ maxWidth: 640, maxHeight: '90vh', overflowY: 'auto' }}>
        {/* Header */}
        <div className="modal-header">
          <div>
            <div className="modal-title">{step === 1 ? '📋 Create Interview Session' : '🔗 Invite Candidate'}</div>
            <div className="modal-subtitle">Step {step} of 2</div>
          </div>
          <button className="modal-close-btn" onClick={onClose}>✕</button>
        </div>

        {/* Step indicator */}
        <div className="modal-steps">
          <div className={`modal-step ${step >= 1 ? 'active' : ''}`}>
            <div className="modal-step-num">1</div>
            <span>Configure</span>
          </div>
          <div className="modal-step-line"></div>
          <div className={`modal-step ${step >= 2 ? 'active' : ''}`}>
            <div className="modal-step-num">2</div>
            <span>Invite &amp; Launch</span>
          </div>
        </div>

        {step === 1 && (
          <div className="modal-body">

            {/* ── INTERVIEW INFO ─────────────────────── */}
            <div style={sectionStyle}>
              <div style={sectionTitle}>🏢 Interview Details</div>
              <div style={rowStyle}>
                <div>
                  <label style={labelStyle}>Company Name</label>
                  <input style={inputStyle} placeholder="e.g. Sherlock AI" value={config.company_name}
                    onChange={e => set('company_name', e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Role / Position</label>
                  <input style={inputStyle} placeholder="e.g. Senior Frontend Engineer" value={config.role_name}
                    onChange={e => set('role_name', e.target.value)} />
                </div>
              </div>
            </div>

            {/* ── INTERVIEWER INFO ────────────────────── */}
            <div style={sectionStyle}>
              <div style={sectionTitle}>👤 Interviewer / Supervisor</div>
              <div style={{ marginBottom: 12 }}>
                <label style={labelStyle}>Interviewer Name(s) (comma-separated)</label>
                <input style={inputStyle} placeholder="Sarah Connor, Mike Johnson" value={config.interviewer_names}
                  onChange={e => set('interviewer_names', e.target.value)} />
              </div>
              <div style={rowStyle}>
                <div>
                  <label style={labelStyle}>Designation</label>
                  <input style={inputStyle} placeholder="e.g. HR Manager" value={config.interviewer_designation}
                    onChange={e => set('interviewer_designation', e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Department</label>
                  <input style={inputStyle} placeholder="e.g. Engineering" value={config.interviewer_department}
                    onChange={e => set('interviewer_department', e.target.value)} />
                </div>
              </div>
            </div>

            {/* ── CANDIDATE INFO ─────────────────────── */}
            <div style={sectionStyle}>
              <div style={sectionTitle}>🧑‍💼 Candidate Information</div>

              <div style={rowStyle}>
                <div>
                  <label style={labelStyle}>Candidate Name *</label>
                  <input style={inputStyle} placeholder="e.g. John Smith" value={config.candidate_name}
                    onChange={e => set('candidate_name', e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Email ID</label>
                  <input style={inputStyle} placeholder="john@gmail.com" type="email" value={config.candidate_email}
                    onChange={e => set('candidate_email', e.target.value)} />
                </div>
              </div>

              <div style={{ ...rowStyle, marginTop: 12 }}>
                <div>
                  <label style={labelStyle}>Gender</label>
                  <select style={{ ...inputStyle, cursor: 'pointer' }} value={config.candidate_gender}
                    onChange={e => set('candidate_gender', e.target.value)}>
                    <option value="">Select...</option>
                    <option>Male</option>
                    <option>Female</option>
                    <option>Non-Binary</option>
                    <option>Prefer not to say</option>
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Age</label>
                  <input style={inputStyle} placeholder="e.g. 26" type="number" min="16" max="80"
                    value={config.candidate_age} onChange={e => set('candidate_age', e.target.value)} />
                </div>
              </div>

              <div style={{ marginTop: 12 }}>
                <label style={labelStyle}>Contact Number</label>
                <input style={inputStyle} placeholder="e.g. +91 98765 43210" value={config.candidate_contact}
                  onChange={e => set('candidate_contact', e.target.value)} />
              </div>

              <div style={{ marginTop: 12 }}>
                <label style={labelStyle}>School / College / University</label>
                <input style={inputStyle} placeholder="e.g. IIT Delhi" value={config.candidate_school}
                  onChange={e => set('candidate_school', e.target.value)} />
              </div>

              <div style={{ ...rowStyle, marginTop: 12 }}>
                <div>
                  <label style={labelStyle}>Education / Qualification</label>
                  <input style={inputStyle} placeholder="e.g. B.Tech Computer Science" value={config.candidate_education}
                    onChange={e => set('candidate_education', e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Expected Salary</label>
                  <input style={inputStyle} placeholder="e.g. ₹12 LPA" value={config.candidate_expected_salary}
                    onChange={e => set('candidate_expected_salary', e.target.value)} />
                </div>
              </div>
            </div>

            {/* ── PLATFORM ────────────────────────────── */}
            <div style={sectionStyle}>
              <div style={sectionTitle}>💻 Meeting Platform</div>
              <div className="platform-selector">
                {platforms.map(p => (
                  <button key={p.id}
                    className={`platform-btn ${config.platform === p.id ? 'selected' : ''}`}
                    onClick={() => set('platform', p.id)}>
                    {p.emoji} {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* ── TEST SCENARIO ───────────────────────── */}
            <div style={sectionStyle}>
              <div style={sectionTitle}>🧪 Test Scenario</div>
              <div className="scenario-selector">
                {scenarios.map(s => (
                  <button key={s.id}
                    className={`scenario-btn ${config.scenario_id === s.id ? 'selected' : ''}`}
                    onClick={() => set('scenario_id', s.id)}>
                    <div className="scenario-btn-label">{s.label}</div>
                    <div className="scenario-btn-desc">{s.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* ── SPEED ───────────────────────────────── */}
            <div>
              <div style={sectionTitle}>⚡ Simulation Speed</div>
              <label style={{ ...labelStyle, textTransform: 'none', fontSize: 12 }}>
                Speed: <strong style={{ color: '#22c55e' }}>{config.speed_multiplier}x</strong>
              </label>
              <input type="range" min="1" max="10" step="1"
                value={config.speed_multiplier}
                onChange={e => set('speed_multiplier', Number(e.target.value))}
                className="speed-slider" />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748b', marginTop: 4 }}>
                <span>1x (real time)</span><span>10x (fastest)</span>
              </div>
            </div>

            <button className="modal-primary-btn" style={{ marginTop: 20 }}
              onClick={handleNext} disabled={!config.candidate_name}>
              Generate Meeting Link →
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="modal-body">
            {/* Summary preview */}
            <div className="invite-summary">
              {[
                ['Candidate', config.candidate_name],
                config.candidate_email && ['Email', config.candidate_email],
                config.candidate_gender && ['Gender', config.candidate_gender],
                config.candidate_age && ['Age', config.candidate_age],
                config.role_name && ['Role', config.role_name],
                config.company_name && ['Company', config.company_name],
                config.interviewer_names && ['Interviewer(s)', config.interviewer_names],
                config.candidate_school && ['School / College', config.candidate_school],
                config.candidate_education && ['Education', config.candidate_education],
                config.candidate_expected_salary && ['Expected Salary', config.candidate_expected_salary],
                config.candidate_contact && ['Contact', config.candidate_contact],
                ['Platform', platforms.find(p => p.id === config.platform)?.label],
              ].filter(Boolean).map(([label, value]) => (
                <div className="invite-summary-row" key={label}>
                  <span className="invite-label">{label}</span>
                  <span className="invite-value">{value}</span>
                </div>
              ))}
            </div>

            {/* Meet Link */}
            <div className="invite-link-block">
              <div className="invite-link-label">🔗 Meeting Link (share with candidate)</div>
              <div className="invite-link-row">
                <div className="invite-link-url">{meetLink}</div>
                <button className="invite-copy-btn" onClick={handleCopy}>
                  {copied ? '✓ Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Email preview */}
            <div className="invite-email-preview">
              <div className="invite-email-header">📧 Email Invite Preview</div>
              <div className="invite-email-body">
                <p>Hi <strong>{config.candidate_name}</strong>,</p>
                <p>You are invited to interview for the <strong>{config.role_name || 'position'}</strong> role at <strong>{config.company_name}</strong>. Please join using the link below:</p>
                <p className="invite-email-link">{meetLink}</p>
                <p style={{ color: 'var(--text-muted)', fontSize: 12 }}>Sherlock AI will monitor this session to ensure secure candidate verification.</p>
              </div>
            </div>

            <div className="modal-btn-row">
              <button className="modal-secondary-btn" onClick={() => setStep(1)}>← Back</button>
              <button className="modal-primary-btn" onClick={handleStart}>
                🚀 Launch Sherlock Monitor
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
