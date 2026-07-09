/**
 * Reasoning Panel Component
 * Shows the top identified candidate and LLM reasoning explanation.
 */

import React from 'react'
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer, Tooltip } from 'recharts'

const STATUS_LABELS = {
  identified: { label: '🎯 Candidate Identified', cls: 'identified' },
  likely: { label: '🟡 Likely Candidate', cls: 'likely' },
  uncertain: { label: '⚠️ Uncertain', cls: 'uncertain' },
  running: { label: '⚙️ Analyzing...', cls: 'running' },
}

const SIGNAL_SHORT = {
  name_match: 'Name',
  join_order: 'Order',
  speaking_time: 'Speech',
  behavioral: 'Behavior',
  role_exclusion: 'Role',
  transcript_mention: 'Transcript',
  display_name_semantic: 'Format',
  llm_reasoning: 'LLM',
}

const CustomTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    return (
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-sm)',
        padding: '8px 12px',
        fontSize: 12,
        color: 'var(--text-secondary)',
      }}>
        {payload[0].payload.fullName}: {Math.round(payload[0].value * 100)}%
      </div>
    )
  }
  return null
}

export default function ReasoningPanel({ result }) {
  const top = result?.top_candidate
  const status = STATUS_LABELS[result?.system_status] || STATUS_LABELS.running

  // Prepare radar chart data from top candidate's signals
  const radarData = top?.signal_scores
    ?.filter(s => s.is_available)
    .map(s => ({
      signal: SIGNAL_SHORT[s.signal_name] || s.signal_name,
      fullName: s.signal_name.replace(/_/g, ' '),
      score: s.score,
    })) || []

  return (
    <div className="glass-card reasoning-panel">
      <div className="card-header">
        <div className="card-title">
          <span className="icon">🎯</span>
          Identification Result
        </div>
        <span className="llm-badge">🧠 LLM + Bayesian</span>
      </div>

      {/* System Status */}
      <div className="reasoning-top-candidate">
        <div className="top-candidate-label">Top Candidate</div>
        {top ? (
          <>
            <div className="top-candidate-name">{top.display_name}</div>
            <div className="top-candidate-confidence">
              Confidence: <strong style={{ color: 'var(--conf-high)' }}>
                {Math.round(top.overall_confidence * 100)}%
              </strong>
            </div>
          </>
        ) : (
          <div style={{ color: 'var(--text-muted)', fontSize: 14, fontStyle: 'italic' }}>
            Waiting for participants...
          </div>
        )}
        <div className={`system-status-indicator ${status.cls}`}>
          {status.label}
        </div>
      </div>

      {/* Radar Chart */}
      {radarData.length > 0 && (
        <div style={{ padding: '12px 16px 0' }}>
          <div className="reasoning-section-title">
            📊 Signal Radar — {top?.display_name}
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <RadarChart data={radarData} margin={{ top: 0, right: 20, bottom: 0, left: 20 }}>
              <PolarGrid stroke="rgba(255,255,255,0.08)" />
              <PolarAngleAxis
                dataKey="signal"
                tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'Inter' }}
              />
              <Radar
                name="Confidence"
                dataKey="score"
                stroke="var(--brand-primary)"
                fill="var(--brand-primary)"
                fillOpacity={0.25}
                strokeWidth={2}
              />
              <Tooltip content={<CustomTooltip />} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* LLM Reasoning */}
      <div className="reasoning-content">
        {top?.llm_reasoning ? (
          <div>
            <div className="reasoning-section-title">
              🧠 AI Reasoning
            </div>
            <div className="reasoning-text">
              {top.llm_reasoning.replace('[LLM] ', '')}
            </div>
          </div>
        ) : (
          <div>
            <div className="reasoning-section-title">
              🧠 AI Reasoning
            </div>
            <div className="reasoning-placeholder">
              {top
                ? '⏳ LLM analysis running...\nRule-based signals active.'
                : '🔍 Start a meeting simulation\nto see reasoning here.'}
            </div>
          </div>
        )}

        {/* How it works */}
        {!top && (
          <div style={{ marginTop: 'auto', padding: '16px', background: 'rgba(108,99,255,0.06)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(108,99,255,0.15)' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand-primary)', marginBottom: 8 }}>
              HOW SHERLOCK WORKS
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.7 }}>
              • <strong style={{ color: 'var(--text-secondary)' }}>8 signals</strong> analyzed per participant<br />
              • <strong style={{ color: 'var(--text-secondary)' }}>Bayesian fusion</strong> combines weak signals<br />
              • <strong style={{ color: 'var(--text-secondary)' }}>GPT-4o-mini</strong> explains the reasoning<br />
              • <strong style={{ color: 'var(--text-secondary)' }}>Confidence updates</strong> every tick
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
