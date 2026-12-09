"""Conservative tracked-source credential check; prints locations, never values.

Not a history scan, entropy detector or credential-rotation guarantee.
"""
from pathlib import Path
import re
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
files = subprocess.check_output(["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"], cwd=root).decode().split("\0")
patterns = [
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
    re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b"),
    re.compile(r"\bAKIA[A-Z0-9]{16}\b"),
    re.compile(r"\bAIza[A-Za-z0-9_-]{30,}\b"),
]
failures = []
for name in files:
    path = root / name
    if not name or name.startswith(".vscode/") or not path.is_file():
        continue
    try:
        text = path.read_text(encoding="utf-8")
    except (UnicodeError, OSError):
        continue
    for line_number, line in enumerate(text.splitlines(), 1):
        if any(pattern.search(line) for pattern in patterns):
            failures.append(f"{name}:{line_number}: credential-shaped content requires review")
        if name.endswith((".properties", ".env.example")) and not line.lstrip().startswith("#"):
            match = re.match(r"\s*([^=]*(?:password|secret|token)[^=]*)=(.*)", line, re.I)
            if match:
                value = match[2].strip()
                if value and not value.startswith(("${", "REPLACE_")) and "/src/test/" not in name:
                    failures.append(f"{name}:{line_number}: literal sensitive configuration requires review")
for failure in failures:
    print(failure)
print(f"Scanned {len([f for f in files if f])} tracked/pending project paths; {len(failures)} credential-pattern findings.")
sys.exit(bool(failures))
