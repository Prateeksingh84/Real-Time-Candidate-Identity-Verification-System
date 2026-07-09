import re

def update_scenarios():
    with open('backend/simulator/scenarios.py', 'r', encoding='utf-8') as f:
        content = f.read()

    # Add realistic dialogue to Device Name scenario
    device_name_addition = """
            _make_event(EventType.SPEAKING_STOP, "cand-001", {}, 235),
            _make_event(EventType.TRANSCRIPT_UPDATE, "cand-001", {
                "text": "Sorry about my display name, I'm joining from my new work laptop.",
                "participant_id": "cand-001"
            }, 120),
            _make_event(EventType.TRANSCRIPT_UPDATE, "host-001", {
                "text": "No worries John, we can hear you perfectly.",
                "participant_id": "host-001"
            }, 165),
"""
    content = content.replace('_make_event(EventType.SPEAKING_STOP, "cand-001", {}, 235),', device_name_addition)

    # Add realistic dialogue to Nickname scenario
    nickname_addition = """
            _make_event(EventType.SPEAKING_STOP, "cand-001", {}, 235),
            _make_event(EventType.TRANSCRIPT_UPDATE, "host-001", {
                "text": "Is this John?",
                "participant_id": "host-001"
            }, 165),
            _make_event(EventType.TRANSCRIPT_UPDATE, "cand-001", {
                "text": "Yes, I usually go by Johnny or J in meetings.",
                "participant_id": "cand-001"
            }, 180),
"""
    content = content.replace('_make_event(EventType.SPEAKING_STOP, "cand-001", {}, 235),', nickname_addition, 1)

    # Add realistic dialogue to Name Change scenario
    name_change_addition = """
            _make_event(EventType.SPEAKING_STOP, "cand-001", {}, 235),
            _make_event(EventType.TRANSCRIPT_UPDATE, "cand-001", {
                "text": "Whoops, joined from my wife's phone, let me fix my name to John.",
                "participant_id": "cand-001"
            }, 120),
"""
    content = content.replace('_make_event(EventType.SPEAKING_STOP, "cand-001", {}, 235),', name_change_addition, 1)

    with open('backend/simulator/scenarios.py', 'w', encoding='utf-8') as f:
        f.write(content)

if __name__ == '__main__':
    update_scenarios()
    print("Scenarios updated")
