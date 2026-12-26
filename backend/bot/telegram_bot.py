import os
import requests

API_BASE = os.environ.get("FILEMASTER_API_URL", "http://localhost:3000")
BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "")
WEBHOOK_SECRET = os.environ.get("TELEGRAM_WEBHOOK_SECRET", "")


def link_user_with_code(telegram_user_id: int, username: str | None, code: str) -> dict:
    """Forwards a one-time linking code from Telegram to the unified FileMaster backend."""
    resp = requests.post(
        f"{API_BASE}/api/telegram/link/verify",
        headers={"X-Telegram-Bot-Api-Secret-Token": WEBHOOK_SECRET},
        json={
            "code": code.strip().upper(),
            "telegramUserId": str(telegram_user_id),
            "telegramUsername": username or "",
        },
        timeout=15,
    )
    return resp.json()


def upload_and_convert(file_bytes: bytes, filename: str, target_format: str, auth_token: str | None = None) -> dict:
    """Uses the exact same /api/files/upload and /api/conversions endpoints as the website."""
    headers = {"X-File-Name": filename}
    if auth_token:
        headers["Authorization"] = f"Bearer {auth_token}"

    up = requests.post(f"{API_BASE}/api/files/upload", headers=headers, data=file_bytes, timeout=60)
    up.raise_for_status()
    file_id = up.json()["id"]

    conv_headers = {"Content-Type": "application/json"}
    if auth_token:
        conv_headers["Authorization"] = f"Bearer {auth_token}"

    conv = requests.post(
        f"{API_BASE}/api/conversions",
        headers=conv_headers,
        json={"fileId": file_id, "targetFormat": target_format, "source": "telegram"},
        timeout=30,
    )
    conv.raise_for_status()
    return conv.json()


if __name__ == "__main__":
    if not BOT_TOKEN:
        raise SystemExit("Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET before starting the bot.")
    print("FileMaster Telegram Bot adapter ready — connected to:", API_BASE)
