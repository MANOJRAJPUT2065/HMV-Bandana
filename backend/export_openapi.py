"""Write openapi.json next to this file: python export_openapi.py"""
import json
import os
from pathlib import Path

os.environ.setdefault("SCHEDULER_ENABLED", "false")
from app.main import app  # noqa: E402

out = Path(__file__).parent / "openapi.json"
out.write_text(json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"Wrote {out} ({len(app.openapi()['paths'])} paths)")
