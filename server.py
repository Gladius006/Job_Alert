"""Local server for the Job & Placement Command Center website.

Serves static files from ./website and provides:
  - GET  /api/data   -> returns cached website/data.json
  - POST /api/sync   -> pulls fresh rows from Google Sheets via `gsheets` CLI
  - POST /api/notify -> sends a push notification via notify.py (ntfy.sh)
"""

import json
import subprocess
import sys
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
WEBSITE_DIR = ROOT_DIR / "website"
DATA_FILE = WEBSITE_DIR / "data.json"
SPREADSHEET_ID = "1klockYUz3i-FNlEX0WYBCOGZarrZTSItbTTN2csoud0"
SHEET_URL = f"https://docs.google.com/spreadsheets/d/{SPREADSHEET_ID}/edit"

SECTION_MAP = {
    "Campus Placement": "campusPlacement",
    "Off-Campus Placements": "offCampusPlacements",
    "Internships": "internships",
    "Permanent Jobs": "permanentJobs",
    "Useful Documents": "usefulDocuments",
}


def parse_gsheets_read_all(raw_text: str) -> dict:
    """Parse `gsheets readonly read-all` tab-separated output into structured JSON."""
    sections: dict[str, list[list[str]]] = {}
    current_section: str | None = None

    for line in raw_text.splitlines():
        stripped = line.strip()
        if stripped.startswith("--- ") and stripped.endswith(" ---"):
            current_section = stripped[4:-4].strip()
            sections[current_section] = []
        elif current_section and stripped:
            sections[current_section].append(line.split("\t"))

    def rows_to_objects(rows: list[list[str]], mapper) -> list[dict]:
        if len(rows) < 2:
            return []
        return [mapper(r) for r in rows[1:] if any(cell.strip() for cell in r)]

    def col(row: list[str], idx: int) -> str:
        return row[idx].strip() if idx < len(row) else ""

    result = {
        "sheetUrl": SHEET_URL,
        "spreadsheetId": SPREADSHEET_ID,
        "lastSynced": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "campusPlacement": rows_to_objects(
            sections.get("Campus Placement", []),
            lambda r: {
                "company": col(r, 0),
                "role": col(r, 1),
                "eligibility": col(r, 2),
                "compensation": col(r, 3),
                "deadline": col(r, 4),
                "status": col(r, 5),
                "emailAccount": col(r, 6),
                "portalLink": col(r, 7),
                "recommendedResume": col(r, 8),
                "notes": col(r, 9),
                "shortlisted": col(r, 10),
            },
        ),
        "offCampusPlacements": rows_to_objects(
            sections.get("Off-Campus Placements", []),
            lambda r: {
                "company": col(r, 0),
                "role": col(r, 1),
                "type": col(r, 2),
                "compensation": col(r, 3),
                "deadline": col(r, 4),
                "status": col(r, 5),
                "emailAccount": col(r, 6),
                "portalLink": col(r, 7),
                "recommendedResume": col(r, 8),
                "notes": col(r, 9),
                "shortlisted": col(r, 10),
            },
        ),
        "internships": rows_to_objects(
            sections.get("Internships", []),
            lambda r: {
                "company": col(r, 0),
                "role": col(r, 1),
                "domain": col(r, 2),
                "compensation": col(r, 3),
                "durationLocation": col(r, 4),
                "deadline": col(r, 5),
                "status": col(r, 6),
                "emailAccount": col(r, 7),
                "portalLink": col(r, 8),
                "recommendedResume": col(r, 9),
                "notes": col(r, 10),
                "shortlisted": col(r, 11),
            },
        ),
        "permanentJobs": rows_to_objects(
            sections.get("Permanent Jobs", []),
            lambda r: {
                "company": col(r, 0),
                "role": col(r, 1),
                "domain": col(r, 2),
                "compensation": col(r, 3),
                "location": col(r, 4),
                "eligibility": col(r, 5),
                "deadline": col(r, 6),
                "status": col(r, 7),
                "emailAccount": col(r, 8),
                "portalLink": col(r, 9),
                "recommendedResume": col(r, 10),
                "notes": col(r, 11),
                "shortlisted": col(r, 12),
            },
        ),
        "usefulDocuments": rows_to_objects(
            sections.get("Useful Documents", []),
            lambda r: {
                "category": col(r, 0),
                "name": col(r, 1),
                "link": col(r, 2),
                "source": col(r, 3),
                "whenToUse": col(r, 4),
            },
        ),
    }
    return result


class CommandCenterHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEBSITE_DIR), **kwargs)

    def _send_json(self, payload: dict, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?")[0] == "/api/data":
            if DATA_FILE.exists():
                self._send_json(json.loads(DATA_FILE.read_text(encoding="utf-8")))
            else:
                self._send_json({"error": "data.json not found"}, status=404)
            return
        super().do_GET()

    def do_POST(self):
        path = self.path.split("?")[0]
        if path == "/api/sync":
            try:
                proc = subprocess.run(
                    ["gsheets", "readonly", "read-all", SPREADSHEET_ID],
                    capture_output=True,
                    text=True,
                    timeout=30,
                    check=True,
                )
                parsed = parse_gsheets_read_all(proc.stdout)
                DATA_FILE.write_text(json.dumps(parsed, indent=2, ensure_ascii=False), encoding="utf-8")
                self._send_json({"ok": True, "data": parsed})
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)}, status=500)
            return

        if path == "/api/notify":
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length > 0 else b"{}"
            try:
                body = json.loads(raw.decode("utf-8"))
            except json.JSONDecodeError:
                body = {}
            title = body.get("title", "Job Command Center")
            message = body.get("message", "Test alert from your Job & Placement Command Center.")
            priority = body.get("priority", "default")
            try:
                subprocess.run(
                    [
                        sys.executable,
                        str(ROOT_DIR / "notify.py"),
                        "--title",
                        title,
                        "--message",
                        message,
                        "--priority",
                        priority,
                    ],
                    capture_output=True,
                    text=True,
                    timeout=20,
                    check=True,
                )
                self._send_json({"ok": True})
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)}, status=500)
            return

        self._send_json({"error": "Not found"}, status=404)


def main():
    port = 8080
    server = ThreadingHTTPServer(("127.0.0.1", port), CommandCenterHandler)
    print(f"Job Command Center running at http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down.")


if __name__ == "__main__":
    main()
