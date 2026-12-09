"""Export test names/statuses only. Never export Playwright errors or request data."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
report = root / "frontend/test-results/results.json"
if report.exists():
    data = json.loads(report.read_text(encoding="utf-8"))
    rows = []

    def visit(suites):
        for suite in suites:
            for spec in suite.get("specs", []):
                for test in spec.get("tests", []):
                    rows.append({"name": spec["title"], "status": test.get("status"),
                                 "attempts": [r.get("status") for r in test.get("results", [])]})
            visit(suite.get("suites", []))

    visit(data.get("suites", []))
    report.with_name("summary.json").write_text(json.dumps(rows, indent=2) + "\n", encoding="utf-8")

    print(json.dumps(rows, indent=2))
else:
    print("No completed local Playwright report exists.")
