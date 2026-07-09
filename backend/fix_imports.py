"""Fix all relative imports in backend Python files to be absolute."""
import os
import re

backend_dir = os.path.dirname(os.path.abspath(__file__))

replacements = [
    (r'from \.\.models', 'from models'),
    (r'from \.\.config', 'from config'),
    (r'from \.\.signals', 'from signals'),
    (r'from \.\.engine', 'from engine'),
    (r'from \.\.simulator', 'from simulator'),
    (r'from \.models', 'from models'),
    (r'from \.config', 'from config'),
    (r'from \.signals', 'from signals'),
    (r'from \.engine', 'from engine'),
    (r'from \.simulator', 'from simulator'),
]

for root, dirs, files in os.walk(backend_dir):
    for fname in files:
        if not fname.endswith('.py'):
            continue
        fpath = os.path.join(root, fname)
        with open(fpath, 'r', encoding='utf-8') as f:
            content = f.read()
        original = content
        for pattern, replacement in replacements:
            content = re.sub(pattern, replacement, content)
        if content != original:
            with open(fpath, 'w', encoding='utf-8') as f:
                f.write(content)
            print(f"Fixed: {fpath}")

print("Done!")
