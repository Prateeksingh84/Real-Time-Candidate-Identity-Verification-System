# 🔍 Sherlock — AI Interview Candidate Identification System

> Real-time AI system that automatically identifies the interview candidate among all meeting participants, using multi-signal Bayesian fusion and LLM reasoning.

---

## 🎯 Problem

In live video interviews (Google Meet, Teams, Zoom), Sherlock's fraud detectors must analyze the **candidate's** audio and video — not the interviewer or observers. But candidate identification is non-trivial:

- Candidate joins as "MacBook Pro"
- Candidate uses a nickname
- Interviewer entered the wrong name
- Multiple interviewers and silent observers are present
- Candidate changes their display name mid-interview

This system solves that.

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                     SHERLOCK SYSTEM                          │
│                                                              │
│  Meeting Events ──► Signal Intelligence Engine              │
│  (Simulator/       ┌────────────────────────────────────┐   │
│   Real Webhook)    │  8 Parallel Signal Analyzers       │   │
│                    │  • Name Matcher (fuzzy + phonetic)  │   │
│                    │  • Join Order Heuristic             │   │
│                    │  • Speaking Time Analyzer           │   │
│                    │  • Behavioral (cam/screen)          │   │
│                    │  • Role Exclusion (interviewers)    │   │
│                    │  • Transcript Mention               │   │
│                    │  • Display Name Semantic            │   │
│                    │  • LLM Reasoner (GPT-4o-mini) ◄──── OpenAI
│                    └────────────────┬───────────────────┘   │
│                                     │                        │
│                    ┌────────────────▼───────────────────┐   │
│                    │    Bayesian Log-Odds Fusion Engine  │   │
│                    │  • Per-participant score fusion     │   │
│                    │  • Continuous Bayesian updating     │   │
│                    │  • Normalization + ranking          │   │
│                    └────────────────┬───────────────────┘   │
│                                     │                        │
│               ┌─────────────────────▼──────────────────┐    │
│               │   FastAPI + WebSocket Server            │    │
│               └─────────────────────┬──────────────────┘    │
│                                     │                        │
│               ┌─────────────────────▼──────────────────┐    │
│               │   React Real-Time Dashboard             │    │
│               │  • Live confidence bars per participant │    │
│               │  • Signal breakdown radar chart         │    │
│               │  • LLM reasoning explanation            │    │
│               │  • Event timeline / audit log           │    │
│               └────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start

### Prerequisites
- Python 3.11+
- Node.js 18+
- OpenAI API key

### 1. Clone & Setup

```bash
git clone https://github.com/your-username/sherlock-candidate-id
cd sherlock-candidate-id
```

### 2. Backend Setup

```bash
cd backend
pip install -r requirements.txt

# Set your OpenAI API key
echo "OPENAI_API_KEY=sk-your-key-here" > .env

# Start the backend
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

### 4. Open the Dashboard

Navigate to **http://localhost:5173**

### 5. Run a Demo

1. Select a scenario from the left panel (e.g., "Device Name Join")
2. Enter the candidate's expected name and interviewer names
3. Click **▶ Start Simulation**
4. Watch confidence scores update in real time!

---

## 🔑 Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `OPENAI_API_KEY` | ✅ Yes | — | GPT-4o-mini for LLM reasoning |
| `OPENAI_MODEL` | No | `gpt-4o-mini` | OpenAI model to use |
| `HOST` | No | `0.0.0.0` | Server bind host |
| `PORT` | No | `8000` | Server port |

Copy `.env.example` to `backend/.env` and fill in your key.

---

## 🎬 Demo Scenarios

| Scenario | Challenge | Expected Outcome |
|----------|-----------|-----------------|
| ✅ Happy Path | Candidate joins with correct name | HIGH confidence in ~30s |
| 💻 Device Name | Joins as "MacBook Pro" | Other signals compensate |
| 🎭 Nickname | Joins as initials ("JS") | LLM disambiguates |
| 👥 Multiple Observers | 5 participants, 2 silent observers | Behavioral isolation |
| ✏️ Name Change | Joins as "iPhone", renames mid-call | Name history tracking |

---

## 🧠 Signal System

Each participant receives scores (0–1) from 8 independent signals:

| Signal | Weight | Method |
|--------|--------|--------|
| **Name Match** | 30% | RapidFuzz WRatio + Jaro-Winkler + Metaphone + Soundex |
| **Join Order** | 15% | Position-based heuristic (2nd joiner = most likely) |
| **Speaking Time** | 15% | Curve-mapped fraction (20–55% range = candidate) |
| **Role Exclusion** | 15% | Fuzzy match against known interviewer names |
| **Behavioral** | 7% | Camera on, no screenshare, active participation |
| **Display Name** | 8% | Real name vs device vs nickname vs email classification |
| **Transcript Mention** | 5% | Name mentioned in transcript near this participant |
| **LLM Reasoning** | 5% | GPT-4o-mini holistic analysis with JSON output |

### Why Bayesian, not a weighted average?

A simple weighted average has problems:
- Missing signals pull toward 0 incorrectly
- Extreme scores don't interact correctly

Bayesian log-odds fusion correctly handles:
- **Missing signals** → contribute zero evidence (skipped)
- **Conflicting signals** → appropriately reduce confidence
- **Strong signals** → dominate with correct magnitude
- **Calibrated probabilities** → not arbitrary weighted numbers

---

## 📁 Project Structure

```
sherlock-candidate-id/
├── README.md
├── docker-compose.yml
├── .env.example
│
├── backend/
│   ├── main.py              # FastAPI app + WebSocket server
│   ├── config.py            # Settings via pydantic-settings
│   ├── models/
│   │   └── meeting.py       # All Pydantic domain models
│   ├── signals/
│   │   ├── base.py          # Abstract BaseSignalAnalyzer
│   │   ├── name_matcher.py  # Fuzzy + phonetic name matching
│   │   ├── join_order.py    # Join position heuristic
│   │   ├── speaking.py      # Speaking time analysis
│   │   ├── behavioral.py    # Camera/screenshare behavior
│   │   ├── role_exclusion.py# Interviewer exclusion
│   │   ├── transcript.py    # Transcript mention detection
│   │   ├── display_name_semantic.py  # Name format classification
│   │   └── llm_reasoner.py  # GPT-4o-mini reasoning agent
│   ├── engine/
│   │   ├── fusion.py        # Bayesian log-odds fusion engine
│   │   └── orchestrator.py  # Full pipeline orchestration
│   └── simulator/
│       ├── meeting_sim.py   # Async meeting event simulator
│       └── scenarios.py     # 5 pre-built edge-case scenarios
│
├── frontend/
│   └── src/
│       ├── App.jsx          # Main application
│       ├── index.css        # Premium dark theme design system
│       ├── components/
│       │   ├── ScenarioSelector.jsx  # Demo scenario picker
│       │   ├── ParticipantCard.jsx   # Per-participant confidence card
│       │   ├── SignalBreakdown.jsx   # Signal score bars
│       │   ├── ReasoningPanel.jsx    # LLM explanation + radar chart
│       │   └── EventTimeline.jsx     # Live event feed
│       └── hooks/
│           └── useWebSocket.js       # WS hook with auto-reconnect
│
└── tests/
    ├── conftest.py
    └── test_sherlock.py     # 20+ test cases
```

---

## 🧪 Running Tests

```bash
cd sherlock-candidate-id
pip install pytest
pytest tests/ -v
```

Test coverage:
- Name matching (8 cases): exact, device, phonetic, case-insensitive, etc.
- Join order heuristic
- Role exclusion (interviewer detection)
- Bayesian fusion correctness
- All 5 scenarios load correctly
- Display name classification

---

## 🌐 API Reference

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check + active sessions |
| `/scenarios` | GET | List all demo scenarios |
| `/meetings/start` | POST | Start a meeting simulation |
| `/meetings/{id}/state` | GET | Get current meeting state |
| `/meetings/{id}` | DELETE | Stop a meeting |
| `/meetings/{id}/trigger-llm` | POST | Force LLM re-evaluation |
| `/ws/{meeting_id}` | WS | WebSocket for real-time updates |

---

## 🏭 Production Considerations

### Real Meeting Integration
To replace the simulator with real data, implement webhook handlers for:
- **Google Meet**: Cloud Pub/Sub webhooks for participant events
- **Microsoft Teams**: Graph API Change Notifications
- **Zoom**: Webhook events via Apps Marketplace

The `MeetingState` model directly maps to what these APIs provide.

### Scaling
- Replace in-memory session store with **Redis** for horizontal scaling
- Use **Redis Pub/Sub** for WebSocket fan-out
- Add **PostgreSQL** for meeting history and learning

### Continuous Learning
- Log identified candidates with ground truth feedback
- Fine-tune signal weights using historical data
- Use embeddings-based speaker verification for voice matching

---

## ⚠️ Assumptions

1. The system has access to separate participant event streams (not a single merged stream)
2. Calendar metadata (candidate name, interviewer names) is available at session start
3. Transcript is speaker-attributed (each segment knows which participant spoke)
4. The prototype uses a simulator; real deployment requires platform-specific SDKs

---

## 📊 Evaluation

See [`docs/evaluation.md`](docs/evaluation.md) for full accuracy analysis and edge case documentation.

---

## 🔮 What I'd Improve Next

1. **Speaker Verification**: Add voice embedding similarity (SpeechBrain/Resemblyzer) for audio-based identity confirmation
2. **Face Recognition**: Computer vision to match webcam frames against LinkedIn/resume photo
3. **Deepfake Detection Integration**: Feed identified candidate stream directly to fraud detectors
4. **Feedback Loop**: Allow interviewers to confirm/deny identification → improve future accuracy
5. **Real Platform SDKs**: Google Meet / Teams / Zoom native integrations
6. **Signal Weight Learning**: Use Bayesian optimization to tune weights based on historical data

---

Built for Sherlock's technical challenge. Questions? Reach out at priya@sherlock.sh
