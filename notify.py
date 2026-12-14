"""Send phone push notifications for job and deadline alerts via ntfy.sh."""

import argparse
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

CONFIG_PATH = Path(__file__).resolve().parent / "ntfy_config.json"


def load_config() -> dict:
    """Load ntfy server, topic, and default sheet URL from ntfy_config.json."""
    if not CONFIG_PATH.exists():
        raise FileNotFoundError(f"Missing config file: {CONFIG_PATH}")
    return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))


def send_notification(
    title: str,
    message: str,
    priority: str = "default",
    tags: str = "briefcase,bell",
    click_url: str | None = None,
) -> int:
    """Post a push notification to the configured ntfy topic and return HTTP status."""
    cfg = load_config()
    server = cfg.get("ntfy_server", "https://ntfy.sh").rstrip("/")
    topic = cfg["topic"]
    url = f"{server}/{topic}"

    headers = {
        "Title": title,
        "Priority": priority,
        "Tags": tags,
    }
    target_click = click_url or cfg.get("sheet_url")
    if target_click:
        headers["Click"] = target_click

    req = urllib.request.Request(
        url,
        data=message.encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return resp.status


def main() -> int:
    parser = argparse.ArgumentParser(description="Send a phone push notification via ntfy.")
    parser.add_argument("--title", required=True, help="Notification title")
    parser.add_argument("--message", required=True, help="Notification body text")
    parser.add_argument(
        "--priority",
        default="default",
        choices=["min", "low", "default", "high", "urgent"],
        help="Notification priority",
    )
    parser.add_argument("--tags", default="briefcase,bell", help="Comma-separated ntfy tags")
    parser.add_argument("--click", default=None, help="URL to open when tapped")
    args = parser.parse_args()

    try:
        status = send_notification(
            title=args.title,
            message=args.message,
            priority=args.priority,
            tags=args.tags,
            click_url=args.click,
        )
        print(f"Notification sent (HTTP {status}).")
        return 0
    except urllib.error.URLError as exc:
        print(f"Failed to send notification: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
