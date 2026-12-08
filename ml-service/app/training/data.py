import json
from collections import Counter
from pathlib import Path

from app.text import LABELS, normalize, tokens

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "maintenance.jsonl"


def load_data(path: Path = DATA) -> list[dict]:
    rows = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
    if set(r["categoryCode"] for r in rows) != set(LABELS):
        raise ValueError("Dataset must contain exactly seven supported labels")
    if len({r["id"] for r in rows}) != len(rows):
        raise ValueError("Duplicate sample IDs")
    seen = set()
    for row in rows:
        text = normalize(row["description"])
        if not 10 <= len(text) <= 10000 or not row["incidentGroup"]:
            raise ValueError("Invalid dataset record")
        if text in seen:
            raise ValueError("Exact duplicate description; deduplicate before training")
        seen.add(text)
    return rows


def leakage_groups(rows: list[dict]) -> list[str]:
    """Union authored incident groups AND lexical near-duplicates before any split."""
    parent = list(range(len(rows)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    terms = [tokens(row["description"]) for row in rows]
    for i, row in enumerate(rows):
        for j in range(i):
            similar = len(terms[i] & terms[j]) / max(1, len(terms[i] | terms[j])) >= 0.7
            if row["incidentGroup"] == rows[j]["incidentGroup"] or similar:
                if row["categoryCode"] != rows[j]["categoryCode"]:
                    raise ValueError("Near-duplicate/group has contradictory labels")
                parent[find(i)] = find(j)
    return [rows[find(i)]["id"] for i in range(len(rows))]


if __name__ == "__main__":
    records = load_data()
    groups = leakage_groups(records)
    print(json.dumps({"samples": len(records), "groups": len(set(groups)), "classes": Counter(r["categoryCode"] for r in records)}, indent=2))
