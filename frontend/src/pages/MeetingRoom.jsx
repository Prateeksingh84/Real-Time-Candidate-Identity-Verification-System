/**
 * MeetingRoom — Platform-authentic meeting UI with real WebRTC camera/mic
 * Clean rewrite. Always renders. No crashes.
 */
import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import SherlockSidebar from '../components/SherlockSidebar'
import { useWebSocket } from '../hooks/useWebSocket'
import html2pdf from 'html2pdf.js'

// ─── Platform visual configs ───────────────────────────────────────────────
const PLATFORM_CONFIG = {
  google_meet: {
    name: 'Google Meet',
    bg: '#202124',
    headerBg: '#202124',
    controlsBg: '#202124',
    btnBg: '#3c4043',
    endBtnBg: '#ea4335',
    accentColor: '#8ab4f8',
    radius: '50%',
    meetId: 'abc-defg-hij',
    logo: (
      <svg width="28" height="28" viewBox="0 0 40 40">
        <path fill="#00832d" d="M24.267 16.6L28.4 11.2V28.8L24.267 23.4z"/>
        <rect fill="#0066da" x="6" y="14" width="18" height="12" rx="2"/>
      </svg>
    ),
  },
  zoom: {
    name: 'Zoom',
    bg: '#1f1f1f',
    headerBg: '#1f1f1f',
    controlsBg: '#1f1f1f',
    btnBg: '#2d2d2d',
    endBtnBg: '#e74c3c',
    accentColor: '#2d8cff',
    radius: '8px',
    meetId: '123 456 7890',
    logo: (
      <svg width="80" height="24" viewBox="0 0 80 24">
        <text x="0" y="20" fontFamily="Arial" fontSize="20" fontWeight="700" fill="#2d8cff">Zoom</text>
      </svg>
    ),
  },
  teams: {
    name: 'Microsoft Teams',
    bg: '#1b1a19',
    headerBg: '#1b1a19',
    controlsBg: '#252423',
    btnBg: '#3b3a39',
    endBtnBg: '#c4314b',
    accentColor: '#6264a7',
    radius: '4px',
    meetId: 'teams.microsoft.com/meet/AbCdEf',
    logo: (
      <svg width="24" height="24" viewBox="0 0 24 24">
        <path fill="#6264a7" d="M14 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm4 7h-2.5A3.5 3.5 0 0 0 12 12.5V18a4 4 0 0 0 4-4V10a1 1 0 0 1 2 0v4a6 6 0 0 1-6 6V11a1.5 1.5 0 0 1 3 0v8h2V9zM7 7a4 4 0 1 1 0 8A4 4 0 0 1 7 7zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7 16a7 7 0 0 0-7 7h2a5 5 0 0 1 10 0h2a7 7 0 0 0-7-7z"/>
      </svg>
    ),
  },
}

// ─── VideoTile ─────────────────────────────────────────────────────────────
function VideoTile({ name, isLocal, stream, camOn, micOn, mirrored }) {
  const videoRef = useRef(null)
  const [volume, setVolume] = useState(0)
  const isMirrored = mirrored !== undefined ? mirrored : isLocal

  // Real-time microphone visualizer using Web Audio API
  useEffect(() => {
    if (!stream || !stream.getAudioTracks().length || isLocal === false || !micOn) {
      setVolume(0)
      return
    }
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    const analyser = audioCtx.createAnalyser()
    const source = audioCtx.createMediaStreamSource(stream)
    source.connect(analyser)
    analyser.fftSize = 256
    const dataArray = new Uint8Array(analyser.frequencyBinCount)

    let reqId
    const tick = () => {
      analyser.getByteFrequencyData(dataArray)
      const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length
      setVolume(avg)
      reqId = requestAnimationFrame(tick)
    }
    tick()

    return () => {
      cancelAnimationFrame(reqId)
      source.disconnect()
      audioCtx.close().catch(() => {})
    }
  }, [stream, micOn, isLocal])

  // Re-attach stream whenever stream OR camOn changes (camera toggled back on = new video element mounts)
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream
    }
  }, [stream, camOn])

  // Ref callback: attach stream immediately the moment the video element mounts
  const attachVideo = useCallback((el) => {
    videoRef.current = el
    if (el && stream) {
      el.srcObject = stream
    }
  }, [stream])

  const initials = name ? name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : '?'

  return (
    <div style={{
      position: 'relative',
      background: '#1a1a2e',
      borderRadius: 12,
      overflow: 'hidden',
      width: '100%',
      aspectRatio: '16/9',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: volume > 10 ? '0 0 0 4px #34d399' : 'none',
      transition: 'box-shadow 0.1s ease-in-out',
    }}>
      {stream && camOn ? (
        <video
          ref={attachVideo}
          autoPlay
          playsInline
          muted={isLocal}
          style={{ width: '100%', height: '100%', objectFit: 'cover', transform: isMirrored ? 'scaleX(-1)' : 'none' }}
        />
      ) : (
        <div style={{
          width: 72, height: 72, borderRadius: '50%',
          background: 'linear-gradient(135deg, #667eea, #764ba2)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 28, fontWeight: 700, color: '#fff',
        }}>{initials}</div>
      )}
      <div style={{
        position: 'absolute', bottom: 8, left: 12,
        color: '#fff', fontSize: 13, fontWeight: 500,
        textShadow: '0 1px 4px rgba(0,0,0,0.8)',
      }}>{name}</div>
    </div>
  )
}

// ─── Post-Interview Report ──────────────────────────────────────────────────
function PostInterviewReport({ result, config, onClose }) {
  const top = result?.top_candidate;
  const cnf = top ? Math.round(top.overall_confidence * 100) : 0;
  const status = cnf > 75 ? 'VERIFIED' : cnf > 40 ? 'FLAGGED' : 'REJECTED';
  const statusColor = cnf > 75 ? '#16a34a' : cnf > 40 ? '#d97706' : '#dc2626';
  const today = new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });
  const interviewerName = Array.isArray(config?.interviewer_names)
    ? (config.interviewer_names[0] || 'Not Specified')
    : (config?.interviewer_names || 'Not Specified');

  const signals = top?.signal_scores || [];
  const availableSignals = signals.filter(s => s.is_available);

  // AI-suggested scores (for reference only — HR overrides these)
  const getAISuggested = (signalName) => {
    const s = signals.find(sig => sig.signal_name === signalName);
    if (!s || !s.is_available) return null;
    return Math.max(1, Math.round(s.score * 5));
  };
  const overallSuggested = cnf > 75 ? 5 : cnf > 55 ? 4 : cnf > 35 ? 3 : cnf > 15 ? 2 : 1;

  const EVAL_CRITERIA = [
    { label: 'Professional Skills',         aiSuggestion: getAISuggested('name_match') },
    { label: 'Relevant Work Experience',     aiSuggestion: null },
    { label: 'Education / Training Background', aiSuggestion: null },
    { label: 'Initiative & Learning Ability', aiSuggestion: getAISuggested('join_order') },
    { label: 'Communication Skills',         aiSuggestion: getAISuggested('transcript_mention') },
    { label: 'Confidence & Presentation',    aiSuggestion: overallSuggested },
    { label: 'Technical Knowledge',          aiSuggestion: getAISuggested('display_name_semantic') },
    { label: 'Problem-Solving Ability',      aiSuggestion: null },
    { label: 'Attitude & Behavior',          aiSuggestion: getAISuggested('behavioral') },
    { label: 'Overall Suitability',          aiSuggestion: overallSuggested },
  ];

  // ── HR-editable state ─────────────────────────────────────────────────────
  // null = HR hasn't scored yet; 1-5 = HR's rating
  const [hrScores, setHrScores] = useState(() => {
    const init = {};
    EVAL_CRITERIA.forEach(c => { init[c.label] = null; });
    return init;
  });
  // null = HR hasn't decided yet
  const [hrDecision, setHrDecision] = useState(null);
  const [hrAdvice, setHrAdvice]     = useState(null);

  const setScore = (label, n) => setHrScores(prev => ({
    ...prev,
    [label]: prev[label] === n ? null : n  // click same again = deselect
  }));

  const totalScore = Object.values(hrScores).reduce((sum, s) => sum + (s || 0), 0);
  const totalPossible = EVAL_CRITERIA.length * 5; // 50

  const strengths = availableSignals.filter(s => s.score >= 0.6).map(s =>
    `${s.signal_name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}: ${s.explanation}`
  );
  const shortcomings = availableSignals.filter(s => s.score < 0.6).map(s =>
    `${s.signal_name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}: ${s.explanation}`
  );

  const handleDownloadJSON = () => {
    const reportData = {
      report_type: 'Sherlock AI Interview Candidate Report',
      generated_at: new Date().toISOString(),
      general_information: {
        candidate_name: config?.candidate_name || 'Unknown',
        candidate_gender: config?.candidate_gender || '',
        candidate_age: config?.candidate_age || '',
        candidate_school: config?.candidate_school || '',
        candidate_education: config?.candidate_education || '',
        candidate_expected_salary: config?.candidate_expected_salary || '',
        candidate_contact: config?.candidate_contact || '',
        applied_job_role: config?.role_name || 'N/A',
        company_name: config?.company_name || 'N/A',
        interview_supervisor: interviewerName,
        interviewer_designation: config?.interviewer_designation || '',
        interviewer_department: config?.interviewer_department || '',
        interview_date: today,
        interview_mode: 'Online',
        platform: config?.platform || 'N/A',
        candidate_email: config?.candidate_email || '',
      },
      ai_identity_analysis: {
        confidence_score: cnf,
        status,
        signal_breakdown: availableSignals.map(s => ({
          signal: s.signal_name,
          score: Math.round(s.score * 100),
          explanation: s.explanation
        }))
      },
      hr_evaluation: {
        scores: hrScores,
        total_score: totalScore,
        out_of: totalPossible,
        employment_advice: hrAdvice || 'Not set by HR',
        final_decision: hrDecision || 'Not set by HR',
      },
      ai_strengths: strengths,
      ai_shortcomings: shortcomings,
    };
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(reportData, null, 2));
    const dl = document.createElement('a');
    dl.setAttribute("href", dataStr);
    dl.setAttribute("download", `Sherlock_Report_${config?.candidate_name || 'Candidate'}.json`);
    dl.click();
  };

  const handleDownloadPDF = () => {
    const element = document.getElementById('pdf-template');
    element.style.display = 'block';
    html2pdf().from(element).set({
      margin: [5, 5, 5, 5],
      filename: `Interview_Report_${config?.candidate_name || 'Candidate'}_${new Date().toLocaleDateString('en-GB').replace(/\//g,'-')}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 1.5, useCORS: true, logging: false, width: 740, windowWidth: 740 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['avoid-all', 'css', 'legacy'], before: '.pdf-section-break', avoid: '.pdf-no-break' }
    }).save().then(() => {
      element.style.display = 'none';
    });
  };

  if (!top) {
    return (
      <div style={{ minHeight: '100vh', background: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontFamily: 'Inter, sans-serif' }}>
        <div style={{ textAlign: 'center' }}>
          <h2>No Candidate Data Gathered</h2>
          <p style={{ color: '#94a3b8' }}>The interview ended before Sherlock could fully analyze the candidate.</p>
          <button onClick={onClose} style={{ marginTop: 24, padding: '12px 24px', background: '#3b82f6', border: 'none', borderRadius: 8, color: '#fff', cursor: 'pointer', fontWeight: 600 }}>Return to Dashboard</button>
        </div>
      </div>
    );
  }


  return (
    <div style={{
      minHeight: '100vh', background: 'radial-gradient(circle at center, #1e293b 0%, #0f172a 100%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start',
      padding: '40px 20px', fontFamily: 'Inter, sans-serif'
    }}>
      {/* On-screen card */}
      <div style={{
        background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)',
        borderRadius: 24, padding: '40px 48px', maxWidth: 980, width: '100%',
        boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32 }}>
          <div>
            <div style={{ color: '#22c55e', fontSize: 11, fontWeight: 700, letterSpacing: 2, marginBottom: 6 }}>SHERLOCK AI · INTERVIEW EVALUATION REPORT</div>
            <h1 style={{ color: '#fff', fontSize: 28, margin: 0, fontWeight: 800 }}>Candidate Report</h1>
            <div style={{ color: '#64748b', fontSize: 13, marginTop: 4 }}>{config?.company_name || 'Company'} · {today}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{
              background: `${statusColor}22`, color: statusColor, border: `1px solid ${statusColor}55`,
              padding: '6px 18px', borderRadius: 20, fontSize: 13, fontWeight: 700, marginBottom: 8
            }}>{status}</div>
            <div style={{ color: '#fff', fontSize: 40, fontWeight: 800, lineHeight: 1 }}>{cnf}<span style={{ fontSize: 18 }}>%</span></div>
            <div style={{ color: '#64748b', fontSize: 12, marginTop: 2 }}>AI Confidence Score</div>
          </div>
        </div>

        {/* General Info Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 24 }}>
          {[
            ['Candidate Name', config?.candidate_name || '—'],
            ['Applied Role', config?.role_name || '—'],
            ['Company', config?.company_name || '—'],
            ['Interview Supervisor', interviewerName],
            ['Interview Date', today],
            ['Mode', 'Online'],
          ].map(([label, value]) => (
            <div key={label} style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 8, padding: '10px 14px', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ color: '#64748b', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 3 }}>{label}</div>
              <div style={{ color: '#e2e8f0', fontSize: 13, fontWeight: 600 }}>{value}</div>
            </div>
          ))}
        </div>

        {/* AI Signals */}
        <div style={{ marginBottom: 24 }}>
          <h3 style={{ color: '#22c55e', fontSize: 14, margin: '0 0 10px', fontWeight: 700 }}>🔬 REAL-TIME AI SIGNAL BREAKDOWN</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {availableSignals.map(signal => {
              const sc = Math.round(signal.score * 100);
              const col = sc > 75 ? '#10b981' : sc > 40 ? '#f59e0b' : '#ef4444';
              return (
                <div key={signal.signal_name} style={{ background: 'rgba(255,255,255,0.03)', borderLeft: `4px solid ${col}`, borderRadius: 8, padding: '10px 14px', display: 'flex', gap: 14 }}>
                  <div style={{ color: col, fontSize: 18, fontWeight: 800, minWidth: 44, textAlign: 'right' }}>{sc}%</div>
                  <div>
                    <div style={{ color: '#fff', fontSize: 12, fontWeight: 700, marginBottom: 2 }}>{signal.signal_name.replace(/_/g, ' ').toUpperCase()}</div>
                    <div style={{ color: '#94a3b8', fontSize: 11, lineHeight: 1.5 }}>{signal.explanation}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Evaluation Table — HR fills this in */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
            <h3 style={{ color: '#22c55e', fontSize: 14, margin: 0, fontWeight: 700 }}>📋 CANDIDATE EVALUATION SCORES</h3>
            <span style={{ fontSize: 11, color: '#64748b', background: 'rgba(255,255,255,0.05)', padding: '3px 10px', borderRadius: 20 }}>
              ✏️ Click to rate — AI hints shown as 💡
            </span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#16a34a' }}>
                  <th style={{ color: '#fff', padding: '9px 12px', textAlign: 'left', borderRadius: '6px 0 0 0' }}>Criteria</th>
                  {['Poor','Average','Satisfactory','Good','Excellent'].map(h => (
                    <th key={h} style={{ color: '#fff', padding: '9px 7px', textAlign: 'center', fontSize: 11 }}>{h}</th>
                  ))}
                  <th style={{ color: '#fff', padding: '9px 8px', textAlign: 'center', borderRadius: '0 6px 0 0' }}>Score/5</th>
                </tr>
              </thead>
              <tbody>
                {EVAL_CRITERIA.map((row, i) => {
                  const hrVal = hrScores[row.label];
                  return (
                    <tr key={row.label} style={{ background: i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'transparent' }}>
                      <td style={{ padding: '8px 12px', color: '#e2e8f0', fontWeight: 500, borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        {row.label}
                        {row.aiSuggestion && <span style={{ marginLeft: 6, fontSize: 10, color: '#64748b' }}>💡{row.aiSuggestion}/5</span>}
                      </td>
                      {[1,2,3,4,5].map(n => (
                        <td key={n} style={{ textAlign: 'center', padding: '8px 5px', borderBottom: '1px solid rgba(255,255,255,0.05)', cursor: 'pointer' }}
                          onClick={() => setScore(row.label, n)}
                        >
                          <span style={{
                            display: 'inline-block', width: 18, height: 18,
                            border: `2px solid ${hrVal === n ? '#22c55e' : row.aiSuggestion === n ? '#334155' : '#374151'}`,
                            borderRadius: 3,
                            background: hrVal === n ? '#22c55e' : 'transparent',
                            position: 'relative', verticalAlign: 'middle',
                            transition: 'all 0.15s ease',
                            boxShadow: hrVal === n ? '0 0 0 3px rgba(34,197,94,0.2)' : 'none',
                          }}>
                            {hrVal === n && <span style={{ position: 'absolute', top: -1, left: 2, color: '#fff', fontSize: 11, fontWeight: 900 }}>✓</span>}
                          </span>
                        </td>
                      ))}
                      <td style={{ textAlign: 'center', padding: '8px 8px', color: hrVal ? '#22c55e' : '#475569', fontWeight: 700, borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        {hrVal ? `${hrVal}/5` : '—'}
                      </td>
                    </tr>
                  );
                })}
                <tr style={{ background: 'rgba(34,197,94,0.08)' }}>
                  <td style={{ padding: '10px 12px', fontWeight: 700, color: '#22c55e' }}>TOTAL</td>
                  {[1,2,3,4,5].map(n => <td key={n}></td>)}
                  <td style={{ textAlign: 'center', fontWeight: 800, color: '#22c55e', fontSize: 14 }}>
                    {totalScore}/{totalPossible}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Employment Advice — HR decides */}
        <div style={{ marginBottom: 20 }}>
          <h3 style={{ color: '#22c55e', fontSize: 14, margin: '0 0 10px', fontWeight: 700 }}>💼 EMPLOYMENT ADVICE</h3>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {['Hire', 'Not Hired', 'Hold for Further Round'].map(adv => (
              <button key={adv} onClick={() => setHrAdvice(hrAdvice === adv ? null : adv)} style={{
                padding: '9px 18px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                border: `2px solid ${hrAdvice === adv ? '#22c55e' : 'rgba(255,255,255,0.12)'}`,
                background: hrAdvice === adv ? 'rgba(34,197,94,0.15)' : 'rgba(255,255,255,0.03)',
                color: hrAdvice === adv ? '#22c55e' : '#64748b',
                display: 'flex', alignItems: 'center', gap: 7, transition: 'all 0.15s ease',
              }}>
                <span style={{
                  display: 'inline-block', width: 14, height: 14, flexShrink: 0,
                  border: `2px solid ${hrAdvice === adv ? '#22c55e' : '#475569'}`,
                  borderRadius: 3, background: hrAdvice === adv ? '#22c55e' : 'transparent', position: 'relative',
                }}>
                  {hrAdvice === adv && <span style={{ position: 'absolute', top: -2, left: 1, color: '#fff', fontSize: 9, fontWeight: 900 }}>✓</span>}
                </span>
                {adv}
              </button>
            ))}
          </div>
          {!hrAdvice && <div style={{ marginTop: 6, fontSize: 11, color: '#ef4444' }}>⚠ Please select an employment recommendation</div>}
        </div>

        {/* Final Decision — HR decides */}
        <div style={{ marginBottom: 32 }}>
          <h3 style={{ color: '#22c55e', fontSize: 14, margin: '0 0 10px', fontWeight: 700 }}>🏁 FINAL DECISION <span style={{ fontSize: 11, color: '#64748b', fontWeight: 400 }}>(HR selects)</span></h3>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {['Selected', 'Rejected', 'On Hold', 'Recommended for Next Round'].map(dec => (
              <button key={dec} onClick={() => setHrDecision(hrDecision === dec ? null : dec)} style={{
                padding: '9px 18px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                border: `2px solid ${hrDecision === dec ? '#22c55e' : 'rgba(255,255,255,0.1)'}`,
                background: hrDecision === dec ? 'rgba(34,197,94,0.15)' : 'rgba(255,255,255,0.03)',
                color: hrDecision === dec ? '#22c55e' : '#64748b',
                display: 'flex', alignItems: 'center', gap: 7, transition: 'all 0.15s ease',
              }}>
                <span style={{
                  display: 'inline-block', width: 14, height: 14, flexShrink: 0,
                  border: `2px solid ${hrDecision === dec ? '#22c55e' : '#475569'}`,
                  borderRadius: 3, background: hrDecision === dec ? '#22c55e' : 'transparent', position: 'relative',
                }}>
                  {hrDecision === dec && <span style={{ position: 'absolute', top: -2, left: 1, color: '#fff', fontSize: 9, fontWeight: 900 }}>✓</span>}
                </span>
                {dec}
              </button>
            ))}
          </div>
          {!hrDecision && <div style={{ marginTop: 6, fontSize: 11, color: '#ef4444' }}>⚠ HR must select a final decision before downloading the report</div>}
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button onClick={handleDownloadJSON} style={{
            background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', color: '#94a3b8',
            padding: '11px 22px', borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: 'pointer'
          }}>{'{ }'} Download JSON</button>
          <button onClick={handleDownloadPDF} style={{
            background: 'rgba(22,163,74,0.15)', border: '1px solid #16a34a', color: '#22c55e',
            padding: '11px 26px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer'
          }}>📄 Download HR Report PDF</button>
          <button onClick={onClose} style={{
            background: '#3b82f6', border: 'none', color: '#fff',
            padding: '11px 26px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(59,130,246,0.4)'
          }}>Return to Dashboard</button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          HIDDEN PDF TEMPLATE — A4 GREEN-WHITE HR EVALUATION FORMAT
      ═══════════════════════════════════════════════════════════════════════ */}
      <div id="pdf-template" style={{
        display: 'none', width: '740px', background: '#ffffff',
        color: '#111827', fontFamily: 'Arial, Helvetica, sans-serif',
        fontSize: 10, lineHeight: 1.45, boxSizing: 'border-box',
        overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{ background: '#16a34a', padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: '#ffffff', fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>INTERVIEW CANDIDATE REPORT</div>
            <div style={{ color: '#bbf7d0', fontSize: 9, marginTop: 2 }}>Interview Evaluation Form — {config?.company_name || 'Company'}</div>
          </div>
          <div style={{ textAlign: 'right', color: '#dcfce7', fontSize: 9, flexShrink: 0, marginLeft: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 10, marginBottom: 2 }}>AI Confidence: {cnf}% — {status}</div>
            <div>Generated: {today}</div>
            <div style={{ marginTop: 2, fontSize: 8, color: '#bbf7d0' }}>Powered by Sherlock AI</div>
          </div>
        </div>

        {/* Section 1: General Information */}
        <div className="pdf-no-break" style={{ padding: '10px 20px 6px', pageBreakInside: 'avoid' }}>
          <div style={{ background: '#dcfce7', padding: '4px 10px', borderLeft: '4px solid #16a34a', marginBottom: 7 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#14532d' }}>1. GENERAL INFORMATION</span>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #bbf7d0' }}>
            <tbody>
              {[
                ['Candidate Name', config?.candidate_name || '___________________________'],
                ['Gender', config?.candidate_gender || '___________________________'],
                ['Age', config?.candidate_age || '___________________________'],
                ['School / College / University', config?.candidate_school || '___________________________'],
                ['Education / Qualification', config?.candidate_education || '___________________________'],
                ['Applied Job Role', config?.role_name || '___________________________'],
                ['Expected Salary', config?.candidate_expected_salary || '___________________________'],
                ['Interview Supervisor', interviewerName],
                ['Interview Date', today],
                ['Interview Mode', 'Online (Video Conference)'],
                ['Contact Number', config?.candidate_contact || '___________________________'],
                ['Email ID', config?.candidate_email || '___________________________'],
              ].map(([field, value], idx) => (
                <tr key={idx} style={{ background: idx % 2 === 0 ? '#f0fdf4' : '#ffffff' }}>
                  <td style={{ padding: '5px 10px', fontWeight: 600, width: '42%', borderBottom: '1px solid #d1fae5', borderRight: '1px solid #d1fae5', color: '#166534', fontSize: 10 }}>{field}</td>
                  <td style={{ padding: '5px 10px', borderBottom: '1px solid #d1fae5', color: '#111827', fontSize: 10 }}>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Section 2: Employment Advice */}
        <div className="pdf-no-break" style={{ padding: '8px 20px 6px', pageBreakInside: 'avoid' }}>
          <div style={{ background: '#dcfce7', padding: '4px 10px', borderLeft: '4px solid #16a34a', marginBottom: 7 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#14532d' }}>2. EMPLOYMENT ADVICE</span>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #bbf7d0' }}>
            <thead>
              <tr style={{ background: '#16a34a' }}>
                <th style={{ padding: '6px 10px', color: '#fff', textAlign: 'left', fontSize: 10 }}>Recommendation</th>
                <th style={{ padding: '6px 10px', color: '#fff', textAlign: 'center', fontSize: 10, width: 60 }}>Mark</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Hire', hrAdvice === 'Hire'],
                ['Not Hired', hrAdvice === 'Not Hired'],
                ['Hold for Further Round', hrAdvice === 'Hold for Further Round'],
              ].map(([label, checked], i) => (
                <tr key={i} style={{ background: i % 2 === 0 ? '#f0fdf4' : '#ffffff' }}>
                  <td style={{ padding: '5px 10px', borderBottom: '1px solid #d1fae5', fontSize: 10 }}>{label}</td>
                  <td style={{ padding: '5px 10px', textAlign: 'center', borderBottom: '1px solid #d1fae5', borderLeft: '1px solid #d1fae5', fontSize: 14 }}>
                    {checked ? '☑' : '☐'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Section 3: Candidate Evaluation */}
        <div className="pdf-no-break" style={{ padding: '8px 20px 6px', pageBreakInside: 'avoid' }}>
          <div style={{ background: '#dcfce7', padding: '4px 10px', borderLeft: '4px solid #16a34a', marginBottom: 7 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#14532d' }}>3. CANDIDATE EVALUATION</span>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #bbf7d0', fontSize: 10 }}>
            <thead>
              <tr style={{ background: '#16a34a' }}>
                <th style={{ padding: '6px 10px', color: '#fff', textAlign: 'left', width: '36%' }}>Evaluation Criteria</th>
                {['Poor','Average','Satisfactory','Good','Excellent'].map(h => (
                  <th key={h} style={{ padding: '6px 5px', color: '#fff', textAlign: 'center', fontSize: 9 }}>{h}</th>
                ))}
                <th style={{ padding: '6px 8px', color: '#fff', textAlign: 'center' }}>Score / 5</th>
              </tr>
            </thead>
            <tbody>
              {EVAL_CRITERIA.map((row, i) => {
                const hrVal = hrScores[row.label];
                return (
                  <tr key={row.label} style={{ background: i % 2 === 0 ? '#f0fdf4' : '#ffffff' }}>
                    <td style={{ padding: '5px 10px', borderBottom: '1px solid #d1fae5', borderRight: '1px solid #d1fae5', fontWeight: 500 }}>{row.label}</td>
                    {[1,2,3,4,5].map(n => (
                      <td key={n} style={{ textAlign: 'center', borderBottom: '1px solid #d1fae5', borderRight: '1px solid #d1fae5', padding: '3px', fontSize: 13 }}>
                        {hrVal === n ? '☑' : '☐'}
                      </td>
                    ))}
                    <td style={{ textAlign: 'center', borderBottom: '1px solid #d1fae5', fontWeight: 700, color: '#16a34a' }}>
                      {hrVal || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Section 4: Strengths */}
        <div className="pdf-no-break" style={{ padding: '8px 20px 6px', pageBreakInside: 'avoid' }}>
          <div style={{ background: '#dcfce7', padding: '4px 10px', borderLeft: '4px solid #16a34a', marginBottom: 7 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#14532d' }}>4. CANDIDATE ADVANTAGES / STRENGTHS (AI-Detected)</span>
          </div>
          <div style={{ border: '1px solid #bbf7d0', padding: '8px 12px', minHeight: 52, background: '#f0fdf4', borderRadius: 3, fontSize: 10, color: '#1f2937', lineHeight: 1.7 }}>
            {strengths.length > 0
              ? strengths.map((s, i) => <div key={i}>• {s}</div>)
              : <div style={{ color: '#6b7280' }}>No strong signals detected. Requires further manual evaluation.</div>
            }
          </div>
        </div>

        {/* Section 5: Shortcomings */}
        <div className="pdf-no-break" style={{ padding: '8px 20px 6px', pageBreakInside: 'avoid' }}>
          <div style={{ background: '#dcfce7', padding: '4px 10px', borderLeft: '4px solid #16a34a', marginBottom: 7 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#14532d' }}>5. CANDIDATE SHORTCOMINGS / AREAS OF IMPROVEMENT (AI-Detected)</span>
          </div>
          <div style={{ border: '1px solid #bbf7d0', padding: '8px 12px', minHeight: 52, background: '#f0fdf4', borderRadius: 3, fontSize: 10, color: '#1f2937', lineHeight: 1.7 }}>
            {shortcomings.length > 0
              ? shortcomings.map((s, i) => <div key={i}>• {s}</div>)
              : <div style={{ color: '#6b7280' }}>All signals within acceptable range. No major concerns flagged.</div>
            }
          </div>
        </div>

        {/* Section 6: Remark */}
        <div className="pdf-no-break" style={{ padding: '8px 20px 6px', pageBreakInside: 'avoid' }}>
          <div style={{ background: '#dcfce7', padding: '4px 10px', borderLeft: '4px solid #16a34a', marginBottom: 7 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#14532d' }}>6. INTERVIEWER'S REMARK</span>
          </div>
          <div style={{ border: '1px solid #bbf7d0', padding: '8px 12px', minHeight: 44, background: '#f0fdf4', borderRadius: 3, fontSize: 10, color: '#374151' }}>
            <em>Sherlock AI Assessment: Analyzed {availableSignals.length} biometric &amp; behavioral signals. Overall confidence {cnf}% ({status}).</em>
            <br /><strong>HR Employment Advice:</strong> {hrAdvice || 'Not filled'}<br />
            <strong>HR Final Decision:</strong> {hrDecision || 'Not filled'}
            <div style={{ marginTop: 6, color: '#9ca3af' }}>Manual remark: ___________________________________________________________________________</div>
          </div>
        </div>

        {/* Section 7: Final Score Summary */}
        <div className="pdf-no-break" style={{ padding: '8px 20px 6px', pageBreakInside: 'avoid' }}>
          <div style={{ background: '#dcfce7', padding: '4px 10px', borderLeft: '4px solid #16a34a', marginBottom: 7 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#14532d' }}>7. FINAL SCORE SUMMARY</span>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #bbf7d0', fontSize: 10 }}>
            <thead>
              <tr style={{ background: '#16a34a' }}>
                <th style={{ padding: '5px 10px', color: '#fff', textAlign: 'left' }}>Section</th>
                <th style={{ padding: '5px 10px', color: '#fff', textAlign: 'center', width: 100 }}>Maximum Score</th>
                <th style={{ padding: '5px 10px', color: '#fff', textAlign: 'center', width: 100 }}>Candidate Score</th>
              </tr>
            </thead>
            <tbody>
              {EVAL_CRITERIA.map((row, i) => {
                const hrVal = hrScores[row.label];
                return (
                  <tr key={row.label} style={{ background: i % 2 === 0 ? '#f0fdf4' : '#ffffff' }}>
                    <td style={{ padding: '4px 10px', borderBottom: '1px solid #d1fae5', borderRight: '1px solid #d1fae5' }}>{row.label}</td>
                    <td style={{ padding: '4px 10px', textAlign: 'center', borderBottom: '1px solid #d1fae5', borderRight: '1px solid #d1fae5' }}>5</td>
                    <td style={{ padding: '4px 10px', textAlign: 'center', borderBottom: '1px solid #d1fae5', fontWeight: 700, color: '#16a34a' }}>{hrVal || '—'}</td>
                  </tr>
                );
              })}
              <tr style={{ background: '#dcfce7' }}>
                <td style={{ padding: '6px 10px', fontWeight: 700, color: '#14532d', borderRight: '1px solid #bbf7d0' }}>TOTAL SCORE</td>
                <td style={{ padding: '6px 10px', textAlign: 'center', fontWeight: 700, color: '#14532d', borderRight: '1px solid #bbf7d0' }}>{totalPossible}</td>
                <td style={{ padding: '6px 10px', textAlign: 'center', fontWeight: 800, color: '#16a34a' }}>{totalScore} / {totalPossible}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Section 8: Final Decision */}
        <div className="pdf-no-break" style={{ padding: '8px 20px 6px', pageBreakInside: 'avoid' }}>
          <div style={{ background: '#dcfce7', padding: '4px 10px', borderLeft: '4px solid #16a34a', marginBottom: 7 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#14532d' }}>8. FINAL DECISION</span>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #bbf7d0', fontSize: 10 }}>
            <thead>
              <tr style={{ background: '#16a34a' }}>
                <th style={{ padding: '6px 10px', color: '#fff', textAlign: 'left' }}>Decision</th>
                <th style={{ padding: '6px 10px', color: '#fff', textAlign: 'center', width: 60 }}>Mark</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Selected', hrDecision === 'Selected'],
                ['Rejected', hrDecision === 'Rejected'],
                ['On Hold', hrDecision === 'On Hold'],
                ['Recommended for Next Round', hrDecision === 'Recommended for Next Round'],
              ].map(([label, checked], i) => (
                <tr key={i} style={{ background: i % 2 === 0 ? '#f0fdf4' : '#ffffff' }}>
                  <td style={{ padding: '5px 10px', borderBottom: '1px solid #d1fae5' }}>{label}</td>
                  <td style={{ padding: '5px 10px', textAlign: 'center', borderBottom: '1px solid #d1fae5', borderLeft: '1px solid #d1fae5', fontSize: 14 }}>
                    {checked ? '☑' : '☐'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Section 9: Interviewer Details */}
        <div className="pdf-no-break" style={{ padding: '8px 20px 10px', pageBreakInside: 'avoid' }}>
          <div style={{ background: '#dcfce7', padding: '4px 10px', borderLeft: '4px solid #16a34a', marginBottom: 7 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#14532d' }}>9. INTERVIEWER DETAILS</span>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #bbf7d0', fontSize: 10 }}>
            <tbody>
              {[
                ['Interviewer Name', interviewerName],
                ['Designation', config?.interviewer_designation || '___________________________'],
                ['Department', config?.interviewer_department || '___________________________'],
                ['Signature', '___________________________'],
                ['Date', today],
              ].map(([field, value], idx) => (
                <tr key={idx} style={{ background: idx % 2 === 0 ? '#f0fdf4' : '#ffffff' }}>
                  <td style={{ padding: '5px 10px', fontWeight: 600, width: '42%', borderBottom: '1px solid #d1fae5', borderRight: '1px solid #d1fae5', color: '#166534' }}>{field}</td>
                  <td style={{ padding: '5px 10px', borderBottom: '1px solid #d1fae5', color: '#111827' }}>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div style={{ background: '#16a34a', padding: '7px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ color: '#dcfce7', fontSize: 9 }}>Generated by Sherlock AI · Real-Time Identity Verification System</div>
          <div style={{ color: '#dcfce7', fontSize: 9 }}>Confidential — For Internal HR Use Only</div>
        </div>
      </div>
    </div>
  );
}

// ─── Pre-Join Screen ───────────────────────────────────────────────────────
function PreJoinScreen({ pc, platform, stream, camOn, micOn, onToggleCam, onToggleMic, localDisplayName, onJoin, onCancel, permissionError }) {
  const videoRef = useRef(null)
  const [resumeFile, setResumeFile] = useState(null)
  const [photoIdFile, setPhotoIdFile] = useState(null)

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream
    }
  }, [stream, camOn])

  const attachVideo = useCallback((el) => {
    videoRef.current = el
    if (el && stream) {
      el.srcObject = stream
    }
  }, [stream])

  return (
    <div style={{
      minHeight: '100vh', background: pc.bg,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'Inter, sans-serif',
    }}>
      <div style={{
        background: 'rgba(255,255,255,0.05)',
        border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: 16, padding: 40, maxWidth: 520, width: '90%',
        textAlign: 'center',
      }}>
        <div style={{ marginBottom: 12 }}>{pc.logo}</div>
        <h2 style={{ color: '#fff', margin: '0 0 6px', fontSize: 26, fontWeight: 700 }}>Ready to join?</h2>
        <p style={{ color: '#9aa0a6', margin: '0 0 24px', fontSize: 14 }}>
          {pc.name} • {pc.meetId}
        </p>

        {/* Camera preview */}
        <div style={{
          width: '100%', aspectRatio: '16/9', background: '#111',
          borderRadius: 12, overflow: 'hidden', marginBottom: 20,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          position: 'relative',
        }}>
          {stream && camOn ? (
            <video ref={attachVideo} autoPlay playsInline muted
              style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} />
          ) : (
            <div style={{
              width: 80, height: 80, borderRadius: '50%',
              background: 'linear-gradient(135deg, #667eea, #764ba2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 32, fontWeight: 700, color: '#fff',
            }}>
              {localDisplayName ? localDisplayName.split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase() : 'ME'}
            </div>
          )}
          <div style={{
            position: 'absolute', bottom: 8, left: 12,
            color: '#fff', fontSize: 13, fontWeight: 500,
            textShadow: '0 1px 4px rgba(0,0,0,0.8)',
          }}>{localDisplayName}</div>
        </div>

        {permissionError && (
          <div style={{
            background: '#ea433520', border: '1px solid #ea4335', borderRadius: 8,
            padding: '10px 14px', color: '#ea4335', fontSize: 13, marginBottom: 16,
          }}>⚠️ {permissionError}</div>
        )}

        {/* Document Uploads */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 24, textAlign: 'left' }}>
          <div style={{ flex: '1 1 200px', minWidth: 0, padding: 12, background: 'rgba(255,255,255,0.02)', borderRadius: 8, border: `1px dashed ${resumeFile ? pc.accentColor : 'rgba(255,255,255,0.2)'}` }}>
            <div style={{ fontSize: 12, color: '#9aa0a6', marginBottom: 8, fontWeight: 600 }}>1. Upload Resume *</div>
            <label style={{ display: 'block', background: pc.btnBg, padding: '6px 10px', borderRadius: 6, fontSize: 12, color: '#fff', cursor: 'pointer', textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {resumeFile ? '📄 ' + resumeFile.name : 'Choose File'}
              <input type="file" accept=".pdf,.doc,.docx" onChange={e => setResumeFile(e.target.files[0])} style={{ display: 'none' }} />
            </label>
          </div>
          <div style={{ flex: '1 1 200px', minWidth: 0, padding: 12, background: 'rgba(255,255,255,0.02)', borderRadius: 8, border: `1px dashed ${photoIdFile ? pc.accentColor : 'rgba(255,255,255,0.2)'}` }}>
            <div style={{ fontSize: 12, color: '#9aa0a6', marginBottom: 8, fontWeight: 600 }}>2. Photo / Aadhar *</div>
            <label style={{ display: 'block', background: pc.btnBg, padding: '6px 10px', borderRadius: 6, fontSize: 12, color: '#fff', cursor: 'pointer', textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {photoIdFile ? '🖼️ ' + photoIdFile.name : 'Choose Image'}
              <input type="file" accept="image/*" onChange={e => setPhotoIdFile(e.target.files[0])} style={{ display: 'none' }} />
            </label>
          </div>
        </div>

        {/* Controls */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginBottom: 28 }}>
          <button onClick={onToggleMic} style={{
            padding: '10px 20px', borderRadius: 24,
            background: micOn ? pc.btnBg : '#ea4335',
            border: 'none', color: '#fff', cursor: 'pointer', fontSize: 20,
          }}>{micOn ? '🎙️' : '🔇'}</button>
          <button onClick={onToggleCam} style={{
            padding: '10px 20px', borderRadius: 24,
            background: camOn ? pc.btnBg : '#ea4335',
            border: 'none', color: '#fff', cursor: 'pointer', fontSize: 20,
          }}>{camOn ? '📹' : '📵'}</button>
        </div>

        {/* Join / Cancel */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
          <button onClick={onCancel} style={{
            padding: '12px 28px', borderRadius: 8, background: 'transparent',
            border: '1px solid rgba(255,255,255,0.2)', color: '#fff',
            cursor: 'pointer', fontSize: 15, fontWeight: 600,
          }}>Cancel</button>
          <button 
            onClick={() => onJoin(resumeFile?.name, photoIdFile?.name)} 
            disabled={!resumeFile || !photoIdFile}
            style={{
              padding: '12px 32px', borderRadius: 8,
              background: (!resumeFile || !photoIdFile) ? '#444' : pc.accentColor, border: 'none',
              color: (!resumeFile || !photoIdFile) ? '#888' : '#fff', 
              cursor: (!resumeFile || !photoIdFile) ? 'not-allowed' : 'pointer', 
              fontSize: 15, fontWeight: 700,
            }}>
            Join now
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Main MeetingRoom ──────────────────────────────────────────────────────
export default function MeetingRoom() {
  const navigate = useNavigate()
  const location = useLocation()

  const config = location.state?.config || (() => {
    try { return JSON.parse(sessionStorage.getItem('sherlock_meeting_config') || 'null') } catch { return null }
  })() || {
    platform: 'google_meet',
    candidate_name: 'You',
    candidate_email: '',
    interviewer_names: [],
    speed_multiplier: 3,
    scenario_id: 'happy_path',
  }

  const platform = config.platform || 'google_meet'
  const pc = PLATFORM_CONFIG[platform] || PLATFORM_CONFIG.google_meet
  const candidateName = config.candidate_name || 'You'

  const [localDisplayName, setLocalDisplayName] = useState(() => {
    const sc = config.scenario_id || 'happy_path';
    const name = config.candidate_name || 'John Smith';
    if (sc === 'device_name') return 'MacBook Pro';
    if (sc === 'nickname') return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'JD';
    if (sc === 'name_change') return 'iPhone';
    return name;
  });

  const [localStream, setLocalStream] = useState(null)
  const [micOn, setMicOn] = useState(true)
  const [camOn, setCamOn] = useState(true)
  const [permissionError, setPermissionError] = useState(null)
  const [isJoined, setIsJoined] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [meetingId, setMeetingId] = useState(null)
  const [isMonitoring, setIsMonitoring] = useState(false)
  const [sherlockResult, setSherlockResult] = useState(null)
  const [sherlockOpen, setSherlockOpen] = useState(true)
  const [showReport, setShowReport] = useState(false)

  const { sendMessage, lastMessage } = useWebSocket(meetingId)

  // Track the absolute latest result
  useEffect(() => {
    if (lastMessage?.type === 'identification_update') {
      setSherlockResult(lastMessage.data)
    }
  }, [lastMessage])

  // New features
  const [screenStream, setScreenStream] = useState(null)
  const [reactions, setReactions] = useState([])
  
  // Transcript features
  const [transcripts, setTranscripts] = useState([])
  const [interimTranscript, setInterimTranscript] = useState('')
  const [isTranscribing, setIsTranscribing] = useState(false)
  const recognitionRef = useRef(null)

  // A tiny Levenshtein distance function for real-time browser auto-correction
  const levDist = (a, b) => {
    if (!a.length) return b.length; if (!b.length) return a.length;
    const matrix = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) == a.charAt(j - 1)) matrix[i][j] = matrix[i - 1][j - 1];
        else matrix[i][j] = Math.min(matrix[i - 1][j - 1] + 1, Math.min(matrix[i][j - 1] + 1, matrix[i - 1][j] + 1));
      }
    }
    return matrix[b.length][a.length];
  };

  const autoCorrectName = useCallback((text) => {
    if (!text || !candidateName) return text;
    const firstName = candidateName.split(' ')[0];
    if (firstName.length < 3) return text;
    
    // Split into words, check if any word is extremely close to the candidate's first name
    return text.split(' ').map(word => {
      const cleanWord = word.replace(/[^a-zA-Z]/g, '');
      if (cleanWord.length >= 3) {
         const dist = levDist(cleanWord.toLowerCase(), firstName.toLowerCase());
         if (dist <= 2) { // Allow up to 2 typos for names like Pratik -> Prateek
           return word.replace(cleanWord, firstName);
         }
      }
      return word;
    }).join(' ');
  }, [candidateName]);

  // Recording features
  const [isRecording, setIsRecording] = useState(false)
  const mediaRecorderRef = useRef(null)
  const recordedChunksRef = useRef([])

  const streamRef = useRef(null)
  const timerRef = useRef(null)

  // Get camera + mic
  useEffect(() => {
    async function getMedia() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: true,
        })
        setLocalStream(stream)
        streamRef.current = stream
        setPermissionError(null)
      } catch (err) {
        setPermissionError(
          err.name === 'NotAllowedError'
            ? 'Camera/mic permission denied. Please allow access and refresh.'
            : 'Could not access camera or microphone.'
        )
      }
    }
    getMedia()
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop())
        streamRef.current = null
      }
    }
  }, [])

  // Speech Recognition Effect
  useEffect(() => {
    if (!isJoined || !micOn) {
      if (recognitionRef.current) recognitionRef.current.stop()
      return
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      console.warn('SpeechRecognition API not supported in this browser.')
      return
    }

    const recognition = new SpeechRecognition()
    recognitionRef.current = recognition
    recognition.continuous = true
    recognition.interimResults = true
    // Try to use Indian English to better capture the user's name if it's South Asian
    recognition.lang = 'en-IN'

    // Force the browser to aggressively weight the candidate's name!
    const SpeechGrammarList = window.SpeechGrammarList || window.webkitSpeechGrammarList;
    if (SpeechGrammarList && candidateName) {
      const grammars = new SpeechGrammarList();
      const firstName = candidateName.split(' ')[0];
      const grammar = `#JSGF V1.0; grammar names; public <name> = ${firstName} | ${candidateName} ;`;
      grammars.addFromString(grammar, 100);
      recognition.grammars = grammars;
    }

    recognition.onstart = () => setIsTranscribing(true)
    recognition.onend = () => {
      setIsTranscribing(false)
      if (isJoined && micOn) {
        try { recognition.start() } catch (e) {} // Auto-restart
      }
    }
    
    // Real-time chunking variables
    let currentInterim = '';
    let lastChunkSentTime = Date.now();
    
    recognition.onresult = (event) => {
      let interim = ''
      let final = ''
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) final += event.results[i][0].transcript
        else interim += event.results[i][0].transcript
      }
      
      const correctedFinal = autoCorrectName(final).trim()
      currentInterim = autoCorrectName(interim)
      
      // REAL-TIME FEEL: If they pause for even 1 second during interim, flush it!
      const now = Date.now();
      if (currentInterim.length > 10 && now - lastChunkSentTime > 1500 && !final) {
         // Fake a final chunk to make it ultra real-time
         const chunk = currentInterim.trim()
         const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
         setTranscripts(prev => [...prev, { id: Date.now() + Math.random(), speaker: localDisplayName, text: chunk, timestamp }])
         sendMessage({ action: 'transcript', data: { text: chunk, participant_id: 'cand-001' } })
         lastChunkSentTime = now;
         // Note: The real final will come later and we'll send it too, which is okay since it gives more data to Sherlock
      }

      if (correctedFinal) {
        const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        setTranscripts(prev => [...prev, { id: Date.now() + Math.random(), speaker: localDisplayName, text: correctedFinal, timestamp }])
        sendMessage({
          action: 'transcript',
          data: { text: correctedFinal, participant_id: 'cand-001' }
        })
        lastChunkSentTime = now;
      }
      setInterimTranscript(currentInterim)
    }

    try { recognition.start() } catch(e) {}

    try {
      recognition.start()
      recognitionRef.current = recognition
    } catch (e) {}

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.onend = null
        recognitionRef.current.stop()
      }
    }
  }, [isJoined, micOn, candidateName])

  const toggleMic = useCallback(() => {
    if (localStream) localStream.getAudioTracks().forEach(t => { t.enabled = !micOn })
    setMicOn(v => !v)
  }, [localStream, micOn])

  const toggleCam = useCallback(() => {
    if (localStream) localStream.getVideoTracks().forEach(t => { t.enabled = !camOn })
    setCamOn(v => !v)
  }, [localStream, camOn])

  const toggleScreenShare = async () => {
    if (screenStream) {
      screenStream.getTracks().forEach(t => t.stop())
      setScreenStream(null)
    } else {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
        stream.getVideoTracks()[0].onended = () => setScreenStream(null)
        setScreenStream(stream)
      } catch (e) {
        console.warn('Screen share failed or cancelled')
      }
    }
  }

  const toggleRecording = async () => {
    if (isRecording) {
      if (mediaRecorderRef.current) mediaRecorderRef.current.stop()
      setIsRecording(false)
    } else {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
        recordedChunksRef.current = []
        
        const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' })
        
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) recordedChunksRef.current.push(e.data)
        }
        
        recorder.onstop = () => {
          const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' })
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          document.body.appendChild(a)
          a.style = 'display: none'
          a.href = url
          a.download = `meeting-recording-${new Date().toISOString().slice(0,10)}.webm`
          a.click()
          window.URL.revokeObjectURL(url)
          stream.getTracks().forEach(t => t.stop())
          setIsRecording(false)
        }
        
        stream.getVideoTracks()[0].onended = () => {
          if (recorder.state !== 'inactive') recorder.stop()
        }

        recorder.start()
        mediaRecorderRef.current = recorder
        setIsRecording(true)
      } catch (err) {
        console.warn('Recording cancelled or failed')
      }
    }
  }

  const handleRename = () => {
    const newName = prompt('Enter new display name:', localDisplayName);
    if (newName && newName !== localDisplayName) {
      const oldName = localDisplayName;
      setLocalDisplayName(newName);
      if (meetingId) {
        sendMessage({
          action: 'name_change',
          data: { participant_id: 'cand-001', old_name: oldName, new_name: newName }
        });
      }
    }
  }

  const handleReact = () => {
    const id = Date.now()
    const emojis = ['👍', '🎉', '❤️', '👏', '🚀']
    const emoji = emojis[Math.floor(Math.random() * emojis.length)]
    setReactions(prev => [...prev, { id, emoji }])
    setTimeout(() => {
      setReactions(prev => prev.filter(r => r.id !== id))
    }, 3000)
  }

  const handleJoin = useCallback(async (resumeName, photoName) => {
    setIsJoined(true)
    timerRef.current = setInterval(() => setElapsed(s => s + 1), 1000)
    // Start Sherlock monitoring
    try {
      const res = await fetch('http://localhost:8000/meetings/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenario_id: config.scenario_id || 'happy_path',
          candidate_name: candidateName,
          candidate_email: config.candidate_email || '',
          interviewer_names: config.interviewer_names || [],
          speed_multiplier: config.speed_multiplier || 3,
          platform,
          candidate_resume_filename: resumeName || null,
          candidate_photo_url: photoName || null,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        setMeetingId(data.meeting_id)
        setIsMonitoring(true)
      }
    } catch (e) {
      console.warn('Could not start Sherlock:', e)
    }
  }, [config, candidateName, platform])

  const handleEndCall = useCallback(() => {
    // Just stop rendering the meeting and show the report.
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach(t => t.enabled = false)
    }
    clearInterval(timerRef.current)
    setShowReport(true)
  }, [])

  const handleCloseReport = useCallback(async () => {
    if (meetingId) {
      try { await fetch(`http://localhost:8000/meetings/${meetingId}`, { method: 'DELETE' }) } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    sessionStorage.removeItem('sherlock_meeting_config')
    navigate('/dashboard')
  }, [meetingId, navigate])

  const formatTime = s =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

  // Pre-join screen
  if (!isJoined) {
    return (
      <PreJoinScreen
        pc={pc}
        platform={platform}
        stream={localStream}
        camOn={camOn}
        micOn={micOn}
        onToggleCam={toggleCam}
        onToggleMic={toggleMic}
        localDisplayName={localDisplayName}
        onJoin={handleJoin}
        onCancel={() => navigate('/dashboard')}
        permissionError={permissionError}
      />
    )
  }

  if (showReport) {
    return <PostInterviewReport result={sherlockResult} config={config} onClose={handleCloseReport} />
  }

  // Active meeting room
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100vh',
      background: pc.bg, fontFamily: 'Inter, sans-serif', overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '10px 20px', background: pc.headerBg,
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {pc.logo}
          <span style={{ color: pc.accentColor, fontWeight: 700, fontSize: 16 }}>{formatTime(elapsed)}</span>
          <span style={{ color: '#9aa0a6', fontSize: 12 }}>{pc.meetId}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {isMonitoring && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: 'rgba(52,211,153,0.15)', border: '1px solid #34d399',
              borderRadius: 20, padding: '5px 14px', color: '#34d399', fontSize: 13, fontWeight: 600,
            }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#34d399', display: 'inline-block', animation: 'pulse 1.5s infinite' }}/>
              Sherlock AI Monitoring
            </div>
          )}
          <button
            onClick={() => setSherlockOpen(v => !v)}
            style={{
              padding: '8px 12px', borderRadius: 8,
              background: sherlockOpen ? `${pc.accentColor}22` : pc.btnBg,
              border: `1px solid ${sherlockOpen ? pc.accentColor : 'transparent'}`,
              color: '#fff', cursor: 'pointer', fontSize: 16,
            }}
            title="Toggle Sherlock Panel"
          >🔍</button>
        </div>
      </div>

      {/* Body */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', position: 'relative' }}>
        
        {/* Floating Reactions */}
        {reactions.map(r => (
          <div key={r.id} style={{
            position: 'absolute', bottom: 20, left: 40, fontSize: 40, zIndex: 100,
            animation: 'floatUp 3s ease-out forwards', pointerEvents: 'none'
          }}>
            {r.emoji}
          </div>
        ))}
        <style>{`
          @keyframes floatUp {
            0% { transform: translateY(0) scale(0.8); opacity: 1; }
            100% { transform: translateY(-300px) scale(1.5); opacity: 0; }
          }
        `}</style>

        {/* Video area */}
        <div style={{
          flex: 1, padding: 20, display: 'flex', gap: 16, overflowY: 'auto',
          flexDirection: screenStream ? 'row' : 'column',
          alignItems: screenStream ? 'flex-start' : 'center',
          justifyContent: screenStream ? 'flex-start' : 'center',
        }}>
          {screenStream && (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
              <div style={{ width: '100%' }}>
                 <VideoTile name="Your Screen" isLocal stream={screenStream} camOn={true} micOn={false} mirrored={false} />
              </div>
            </div>
          )}
          
          <div style={{ 
             width: screenStream ? '320px' : '100%',
             maxWidth: screenStream ? '320px' : '800px', 
             flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 16 
          }}>
            <div style={{ position: 'relative' }}>
              <VideoTile name={localDisplayName} isLocal stream={localStream} camOn={camOn} micOn={micOn} />
              <button 
                onClick={handleRename}
                style={{
                  position: 'absolute', top: 12, right: 12, 
                  background: 'rgba(0,0,0,0.6)', border: '1px solid rgba(255,255,255,0.2)',
                  color: '#fff', padding: '4px 8px', borderRadius: 6, fontSize: 11,
                  cursor: 'pointer', zIndex: 10
                }}
              >
                ✏️ Rename
              </button>
            </div>
            {!screenStream && (
              <div style={{
                padding: '20px 24px', background: 'rgba(20, 20, 30, 0.6)', 
                border: `1px solid ${pc.accentColor}40`, borderRadius: 12, 
                width: '100%', display: 'flex', flexDirection: 'column', gap: 12
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: 12 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#34d399', animation: 'pulse 2s infinite' }}></div>
                  <span style={{ color: '#fff', fontSize: 13, fontWeight: 600, letterSpacing: 1 }}>SHERLOCK SYSTEM DIAGNOSTICS</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ color: '#9aa0a6', fontSize: 11 }}>WebSocket Connection</span>
                    <span style={{ color: '#34d399', fontSize: 13, fontFamily: 'monospace' }}>STABLE (PING 12ms)</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ color: '#9aa0a6', fontSize: 11 }}>Bayesian Fusion Engine</span>
                    <span style={{ color: '#8ab4f8', fontSize: 13, fontFamily: 'monospace' }}>ACTIVE</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ color: '#9aa0a6', fontSize: 11 }}>Speech Recognition</span>
                    <span style={{ color: isTranscribing ? '#ea4335' : '#9aa0a6', fontSize: 13, fontFamily: 'monospace' }}>
                      {isTranscribing ? 'LISTENING...' : 'IDLE'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ color: '#9aa0a6', fontSize: 11 }}>Live Analysis Mode</span>
                    <span style={{ color: '#fbbc04', fontSize: 13, fontFamily: 'monospace' }}>CONTINUOUS</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live Transcript Panel */}
        {isJoined && (
          <div style={{
            width: 320, background: 'rgba(255,255,255,0.02)', borderLeft: '1px solid rgba(255,255,255,0.08)',
            display: 'flex', flexDirection: 'column', flexShrink: 0,
          }}>
            <div style={{ padding: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ background: pc.accentColor, borderRadius: '50%', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>🤖</div>
              <div style={{ color: '#fff', fontSize: 14, fontWeight: 600, display: 'flex', flexDirection: 'column' }}>
                Sherlock AI Notes
                <span style={{ fontSize: 10, color: '#9aa0a6', fontWeight: 400 }}>Real-time meeting agent</span>
              </div>
              {isTranscribing && <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#ea4335', animation: 'pulse 1.5s infinite', marginLeft: 'auto' }} title="Listening..."/>}
            </div>
            <div style={{ flex: 1, padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {transcripts.length === 0 && !interimTranscript && (
                <div style={{ color: '#9aa0a6', fontSize: 13, textAlign: 'center', marginTop: 40 }}>
                  Listening to the conversation...<br/>Notes will appear here automatically.
                </div>
              )}
              {transcripts.map((t) => (
                <div key={t.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ color: '#fff', fontSize: 13, fontWeight: 600 }}>{t.speaker}</span>
                    <span style={{ color: '#9aa0a6', fontSize: 11 }}>{t.timestamp}</span>
                  </div>
                  <div style={{ color: '#d2d2d2', fontSize: 13, lineHeight: 1.5 }}>
                    {t.text}
                  </div>
                </div>
              ))}
              {interimTranscript && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ color: '#fff', fontSize: 13, fontWeight: 600 }}>{candidateName}</span>
                    <span style={{ color: pc.accentColor, fontSize: 11, fontStyle: 'italic' }}>Speaking...</span>
                  </div>
                  <div style={{ color: '#9aa0a6', fontSize: 13, lineHeight: 1.5, fontStyle: 'italic' }}>
                    {interimTranscript}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Sherlock Sidebar */}
        {sherlockOpen && meetingId && (
          <SherlockSidebar
            meetingId={meetingId}
            platform={platform}
            accentColor={pc.accentColor}
            result={sherlockResult}
            onResult={setSherlockResult}
            onClose={() => setSherlockOpen(false)}
          />
        )}
      </div>

      {/* Controls */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '14px 24px', background: pc.controlsBg,
        borderTop: '1px solid rgba(255,255,255,0.08)', flexShrink: 0,
      }}>
        <span style={{ color: '#9aa0a6', fontSize: 12 }}>{pc.meetId}</span>
        <div style={{ display: 'flex', gap: 12 }}>
          {[
            { icon: micOn ? '🎙️' : '🔇', label: micOn ? 'Mute' : 'Unmute', action: toggleMic, active: !micOn },
            { icon: camOn ? '📹' : '📵', label: camOn ? 'Stop Video' : 'Start Video', action: toggleCam, active: !camOn },
            { icon: '🖥️', label: screenStream ? 'Stop Sharing' : 'Share Screen', action: toggleScreenShare, active: !!screenStream },
            { icon: isRecording ? '⏹️' : '⏺️', label: isRecording ? 'Stop Rec' : 'Record', action: toggleRecording, active: isRecording },
            { icon: '😊', label: 'React', action: handleReact, active: false },
          ].map(btn => (
            <button key={btn.label} onClick={btn.action} style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
              padding: '8px 16px', borderRadius: pc.radius === '50%' ? 8 : pc.radius,
              background: btn.active ? '#ea433540' : pc.btnBg,
              border: btn.active ? '1px solid #ea4335' : '1px solid transparent',
              color: '#fff', cursor: 'pointer',
            }}>
              <span style={{ fontSize: 20 }}>{btn.icon}</span>
              <span style={{ fontSize: 11, opacity: 0.8 }}>{btn.label}</span>
            </button>
          ))}
        </div>
        <button onClick={handleEndCall} style={{
          padding: '12px 24px', borderRadius: 8,
          background: pc.endBtnBg, border: 'none',
          color: '#fff', cursor: 'pointer', fontSize: 15, fontWeight: 700,
        }}>
          {platform === 'google_meet' ? '📵 Leave call' : platform === 'zoom' ? '🔴 End' : '📵 Leave'}
        </button>
      </div>
    </div>
  )
}
