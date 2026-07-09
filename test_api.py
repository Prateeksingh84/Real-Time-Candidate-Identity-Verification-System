# -*- coding: utf-8 -*-
"""Test script to verify the full simulation pipeline via API."""
import sys
import os
import urllib.request
import json
import time

# Force UTF-8 output on Windows
if sys.platform == "win32":
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

BASE_URL = "http://localhost:8000"

def pr(msg):
    print(msg, flush=True)

pr("=" * 60)
pr("  SHERLOCK API INTEGRATION TEST")
pr("=" * 60)

# 1. Health check
pr("\n[1] Health check...")
req = urllib.request.urlopen(f"{BASE_URL}/health")
health = json.loads(req.read())
pr(f"    OK  Status: {health['status']}")
pr(f"    OK  OpenAI: {'configured' if health['openai_configured'] else 'not configured (rule-based only)'}")

# 2. List scenarios
pr("\n[2] Listing scenarios...")
req = urllib.request.urlopen(f"{BASE_URL}/scenarios")
scenarios = json.loads(req.read())
for s in scenarios['scenarios']:
    pr(f"    >> {s['title']}")

# 3. Start meeting
pr("\n[3] Starting Happy Path simulation at 10x speed...")
payload = json.dumps({
    "scenario_id": "happy_path",
    "candidate_name": "John Smith",
    "interviewer_names": ["Sarah Connor", "Mike Johnson"],
    "speed_multiplier": 10.0
}).encode()
req = urllib.request.Request(
    f"{BASE_URL}/meetings/start",
    data=payload,
    headers={"Content-Type": "application/json"}
)
res = urllib.request.urlopen(req)
meeting = json.loads(res.read())
meeting_id = meeting["meeting_id"]
pr(f"    OK  Meeting ID: {meeting_id[:16]}...")

# 4. Wait for simulation to run
pr("\n[4] Waiting for simulation to process (3 seconds)...")
time.sleep(3)

# 5. Check result
pr("\n[5] Checking identification result...")
req = urllib.request.urlopen(f"{BASE_URL}/meetings/{meeting_id}/state")
state = json.loads(req.read())
result = state.get("latest_result")
if result:
    top = result.get("top_candidate")
    if top:
        pr(f"    RESULT: Top Candidate = {top['display_name']}")
        pr(f"            Confidence   = {top['overall_confidence']:.1%}")
        pr(f"            Level        = {top['confidence_level'].upper()}")
        sigs = top.get('signal_scores', [])
        pr(f"            Signals      = {len(sigs)} computed")
        pr(f"    STATUS: {result.get('system_status', 'unknown').upper()}")
        for sig in sigs:
            avail = "OK" if sig.get("is_available") else "N/A"
            pr(f"            [{avail}] {sig['signal_name']:30s} = {sig['score']:.0%}")
    else:
        pr("    Still analyzing (try running at lower speed)...")
else:
    pr("    No result available yet")

# 6. Stop meeting
pr("\n[6] Stopping meeting...")
req = urllib.request.Request(f"{BASE_URL}/meetings/{meeting_id}", method="DELETE")
res = urllib.request.urlopen(req)
stop = json.loads(res.read())
pr(f"    OK  {stop['status']}")

pr("\n" + "=" * 60)
pr("  FULL API PIPELINE TEST COMPLETE!")
pr("  Open http://localhost:5174 in your browser to use the UI")
pr("=" * 60)
