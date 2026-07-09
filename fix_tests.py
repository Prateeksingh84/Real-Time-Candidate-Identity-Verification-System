import re

with open('tests/test_sherlock.py', 'r') as f:
    content = f.read()

content = content.replace('from backend.', 'from ')

with open('tests/test_sherlock.py', 'w') as f:
    f.write(content)

print('Done! Test imports fixed.')
