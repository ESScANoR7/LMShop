"""
Modular provider layer for 24/7 Automatic Resource Delivery.
Currently implements WinkyShopProvider (HTTPS API with key verification).

PRIVACY GUARANTEE:
External provider URLs, brand names, raw keys, and provider order numbers
(which may contain the raw key) MUST NEVER be returned to client-facing endpoints or chats.
"""

import abc
import re
from typing import Dict, Any, List, Optional
from urllib.parse import urlparse, parse_qs
import requests


_CODE_TOKEN_RE = re.compile(r"\b([A-Z0-9]{2,8}(?:-[A-Z0-9]{3,8}){1,4})\b", re.IGNORECASE)


def mask_key(code: str) -> str:
    """Mask an API/redeem key for safe admin display, e.g. QT-JKG9-WB9F -> QT-****-WB9F."""
    c = (code or "").strip()
    if not c:
        return "****"
    parts = c.split("-")
    if len(parts) >= 3:
        return f"{parts[0]}-{'*' * len(parts[1])}-{'-'.join(parts[2:])}"
    if len(c) <= 6:
        return f"{c[:2]}****"
    return f"{c[:3]}****{c[-3:]}"


def extract_codes_from_text(raw_text: str) -> List[str]:
    """
    Extract redeem codes from mixed input:
      - Full URLs: https://winkyshoprssauto.com/?code=QT-JKG9-WB9F
      - Bare codes: QT-JKG9-WB9F
      - Multi-line / comma / space-separated lists
    Preserves order and deduplicates case-insensitively.
    """
    seen = set()
    result: List[str] = []

    for line in str(raw_text or "").splitlines():
        line = line.strip()
        if not line:
            continue
        # First check URLs with ?code=...
        found_in_line = False
        for token in re.split(r"[\s,;]+", line):
            token = token.strip()
            if not token:
                continue
            if "://" in token or "code=" in token.lower():
                try:
                    parsed = urlparse(token if "://" in token else f"https://{token}")
                    qs = parse_qs(parsed.query)
                    code_vals = qs.get("code") or qs.get("Code") or qs.get("CODE") or []
                    for cv in code_vals:
                        clean = cv.strip().upper()
                        if clean and clean not in seen:
                            seen.add(clean)
                            result.append(clean)
                            found_in_line = True
                except Exception:
                    pass
        if found_in_line:
            continue

        # Fallback: match bare key tokens (e.g., QT-JKG9-WB9F)
        matches = _CODE_TOKEN_RE.findall(line)
        if matches:
            for m in matches:
                clean = m.strip().upper()
                if clean and clean not in seen:
                    seen.add(clean)
                    result.append(clean)
        else:
            # Bare single alphanumeric code without dashes if reasonably shaped
            clean = line.strip().upper()
            if re.match(r"^[A-Z0-9\-_]{6,64}$", clean) and clean not in seen:
                seen.add(clean)
                result.append(clean)

    return result


class AutoRssProvider(abc.ABC):
    name: str = "base"

    @abc.abstractmethod
    def verify_key(self, code: str) -> Dict[str, Any]:
        """Read-only verification of key balance/status. Must NEVER spend a use."""

    @abc.abstractmethod
    def redeem(self, code: str, details: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
        """Submit 1 bank delivery. When dry_run=True, MUST NOT call external redeem endpoint."""

    @abc.abstractmethod
    def check_order(self, provider_order_no: str) -> Dict[str, Any]:
        """Read-only status check for admin monitoring."""


class WinkyShopProvider(AutoRssProvider):
    name = "winkyshop"
    BASE_URL = "https://winkyshoprssauto.com"

    def __init__(self, timeout: int = 20):
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers.update({
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Origin": self.BASE_URL,
            "Referer": f"{self.BASE_URL}/",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        })

    def verify_key(self, code: str) -> Dict[str, Any]:
        clean_code = (code or "").strip().upper()
        if not clean_code:
            return {"ok": False, "error": "Порожній код ключа"}
        try:
            resp = self.session.post(
                f"{self.BASE_URL}/api/keys/",
                json={"action": "verify", "code": clean_code},
                timeout=self.timeout,
            )
            try:
                data = resp.json()
            except Exception:
                return {"ok": False, "error": f"HTTP {resp.status_code}: некоректна відповідь сервера"}

            if resp.status_code != 200 or not data.get("found"):
                err_msg = data.get("error") or data.get("message") or f"Ключ не знайдено (HTTP {resp.status_code})"
                return {"ok": False, "error": str(err_msg), "raw": data}

            key_obj = data.get("key") or {}
            max_uses = int(data.get("maxUses", key_obj.get("maxUses", 0)) or 0)
            used_count = int(key_obj.get("usedCount", 0) or 0)
            remaining_uses = int(data.get("remainingUses", max(0, max_uses - used_count)) or 0)
            is_expired = bool(data.get("isExpired", False))

            return {
                "ok": True,
                "code": clean_code,
                "pack_code": str(key_obj.get("packId") or ""),
                "max_uses": max_uses,
                "used_count": used_count,
                "remaining_uses": 0 if is_expired else max(0, remaining_uses),
                "is_expired": is_expired,
                "expires_at": key_obj.get("expiresAt"),
                "status": key_obj.get("status", ""),
                "raw": data,
            }
        except requests.Timeout:
            return {"ok": False, "error": "Таймаут підключення до провайдера"}
        except Exception as e:
            return {"ok": False, "error": f"Помилка з'єднання: {str(e)}"}

    def redeem(self, code: str, details: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
        clean_code = (code or "").strip().upper()
        payload = {
            "code": clean_code,
            "details": {
                "player": str(details.get("player", "")).strip(),
                "guildTag": str(details.get("guildTag", "")).strip(),
                "contact": "",
                "kingdom": str(details.get("kingdom", "")).strip(),
                "x": str(details.get("x", "")).strip(),
                "y": str(details.get("y", "")).strip(),
                "note": "",
            },
        }

        # SAFE DRY-RUN: zero external HTTP calls, zero keys spent!
        if dry_run:
            return {
                "ok": True,
                "dry_run": True,
                "provider_order_no": f"DRYRUN-{mask_key(clean_code)}",
                "engine_message": f"Dry-run OK for [{payload['details']['guildTag']}]{payload['details']['player']} K:{payload['details']['kingdom']} X:{payload['details']['x']} Y:{payload['details']['y']}",
                "remaining_uses": None,
                "used_count": None,
                "max_uses": None,
                "raw": {"dry_run": True, "payload_preview": payload["details"]},
            }

        try:
            resp = self.session.post(
                f"{self.BASE_URL}/api/orders/redeem/",
                json=payload,
                timeout=max(self.timeout, 30),
            )
            try:
                data = resp.json()
            except Exception:
                return {
                    "ok": False,
                    "error": f"HTTP {resp.status_code}: некоректна відповідь",
                    "key_exhausted": False,
                }

            if resp.status_code == 200 and data.get("ok"):
                order_obj = data.get("order") or {}
                key_obj = data.get("key") or {}
                return {
                    "ok": True,
                    "dry_run": False,
                    "provider_order_no": str(order_obj.get("orderNo") or order_obj.get("id") or ""),
                    "engine_message": str(data.get("engineMessage") or "Delivery started"),
                    "remaining_uses": data.get("remainingUses"),
                    "used_count": key_obj.get("usedCount"),
                    "max_uses": data.get("maxUses", key_obj.get("maxUses")),
                    "raw": data,
                }

            err_text = str(data.get("error") or data.get("message") or f"HTTP {resp.status_code}")
            err_lower = err_text.lower()
            key_exhausted = any(
                kw in err_lower
                for kw in ("exhausted", "no remaining", "0 uses", "used up", "expired", "invalid key", "not found")
            )
            return {
                "ok": False,
                "error": err_text,
                "key_exhausted": key_exhausted,
                "raw": data,
            }
        except requests.Timeout:
            return {"ok": False, "error": "Таймаут відправки запиту доставки", "key_exhausted": False}
        except Exception as e:
            return {"ok": False, "error": f"Помилка з'єднання: {str(e)}", "key_exhausted": False}

    def check_order(self, provider_order_no: str) -> Dict[str, Any]:
        if not provider_order_no or str(provider_order_no).startswith("DRYRUN-"):
            return {"ok": True, "tasks": [], "status": "dry_run"}
        try:
            resp = self.session.get(
                f"{self.BASE_URL}/api/bots/orders/",
                params={"orderNo": provider_order_no},
                timeout=12,
            )
            data = resp.json()
            tasks = data.get("tasks") or []
            return {
                "ok": resp.status_code == 200,
                "total_tasks": data.get("totalTasks", len(tasks)),
                "active_tasks": data.get("activeTasks", 0),
                "tasks": [
                    {
                        "status": t.get("status"),
                        "percentComplete": t.get("percentComplete"),
                        "player": t.get("player"),
                    }
                    for t in tasks
                ],
            }
        except Exception as e:
            return {"ok": False, "error": str(e)}


def get_provider(provider_name: str = "winkyshop") -> AutoRssProvider:
    name = (provider_name or "winkyshop").strip().lower()
    if name == "winkyshop":
        return WinkyShopProvider()
    return WinkyShopProvider()
