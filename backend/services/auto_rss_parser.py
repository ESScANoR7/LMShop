"""
Smart parser & validator for Lords Mobile RSS delivery target lines.

Handles real-world formats players type:
  - [R4x]BulldogUA K:1098 X:206 Y:550
  - R4x]BulldogUA K:1098 X:206 Y:550      (missing opening bracket '[')
  - [R4x] BulldogUA k:1098 x:206 y:550    (extra spaces, lowercase k/x/y)
  - [R4x]Bulldog UA K 1098 X 206 Y 550    (spaces inside name or after K/X/Y)
  - Банк #1: [R4x]BulldogUA K:1098 X:206 Y:550  (multi-bank prefix from web cart)
"""

import re
from typing import Dict, Any, List, Optional


# Prefix like "Банк #1:" or "Bank #2:" added by OrderModal for multi-bank carts
_BANK_PREFIX_RE = re.compile(r"^\s*(?:банк|bank)\s*#?\s*\d+\s*[:\-–—]\s*", re.IGNORECASE)

# Coordinates: K:1098 X:206 Y:550 (with optional :, =, space, comma, slash)
_COORD_K_RE = re.compile(r"(?:^|[\s,;/|])K\s*[:=]?\s*(\d{1,5})(?=$|[\s,;/|])", re.IGNORECASE)
_COORD_X_RE = re.compile(r"(?:^|[\s,;/|])X\s*[:=]?\s*(\d{1,5})(?=$|[\s,;/|])", re.IGNORECASE)
_COORD_Y_RE = re.compile(r"(?:^|[\s,;/|])Y\s*[:=]?\s*(\d{1,5})(?=$|[\s,;/|])", re.IGNORECASE)

# Player name validation matching provider constraints
_PLAYER_ALLOWED_RE = re.compile(r"^[A-Za-z0-9 ]+$")


def _err(code: str, uk: str, en: str, de: str, partial: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    return {
        "ok": False,
        "error_code": code,
        "error_uk": uk,
        "error_en": en,
        "error_de": de,
        "data": partial or {},
    }


def strip_bank_prefix(raw: str) -> str:
    if not raw:
        return ""
    return _BANK_PREFIX_RE.sub("", str(raw).strip()).strip()


def parse_rss_target(raw_input: str) -> Dict[str, Any]:
    """
    Parse and strictly validate a single Lords Mobile RSS target string.
    Returns:
      {
        "ok": True,
        "data": {
          "guildTag": "R4x",
          "player": "BulldogUA",
          "kingdom": 1098,
          "x": 206,
          "y": 550,
          "formatted": "[R4x]BulldogUA K:1098 X:206 Y:550"
        },
        "warnings": [...]
      }
    or { "ok": False, "error_code": ..., "error_uk": ..., "error_en": ..., "error_de": ..., "data": ... }
    """
    cleaned = strip_bank_prefix(raw_input)
    if not cleaned:
        return _err(
            "empty",
            "Поле порожнє. Введіть дані у форматі [Тег]Нік K:1098 X:206 Y:550",
            "Input is empty. Use format [Tag]Nickname K:1098 X:206 Y:550",
            "Eingabe ist leer. Format: [Tag]Name K:1098 X:206 Y:550",
        )

    # Normalize weird whitespace & full-width/curly brackets
    cleaned = cleaned.replace("\t", " ").replace("（", "[").replace("）", "]")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()

    # 1. Extract K, X, Y coordinates
    m_k = _COORD_K_RE.search(cleaned)
    m_x = _COORD_X_RE.search(cleaned)
    m_y = _COORD_Y_RE.search(cleaned)

    missing_coords = []
    if not m_k:
        missing_coords.append("K")
    if not m_x:
        missing_coords.append("X")
    if not m_y:
        missing_coords.append("Y")

    if missing_coords:
        missing_str = ", ".join(missing_coords)
        return _err(
            "missing_coords",
            f"Не знайдено координати: {missing_str}. Приклад: [R4x]BulldogUA K:1098 X:206 Y:550",
            f"Missing coordinates: {missing_str}. Example: [R4x]BulldogUA K:1098 X:206 Y:550",
            f"Fehlende Koordinaten: {missing_str}. Beispiel: [R4x]BulldogUA K:1098 X:206 Y:550",
        )

    kingdom = int(m_k.group(1))
    x_coord = int(m_x.group(1))
    y_coord = int(m_y.group(1))

    # 2. Extract the left side (guild tag + player name) before the first coordinate token
    first_coord_start = min(m_k.start(), m_x.start(), m_y.start())
    left_part = cleaned[:first_coord_start].strip(" ,;/|-")

    # If coords were placed at the beginning, take whatever remains after removing K/X/Y
    if not left_part:
        temp = _COORD_K_RE.sub(" ", cleaned, count=1)
        temp = _COORD_X_RE.sub(" ", temp, count=1)
        temp = _COORD_Y_RE.sub(" ", temp, count=1)
        left_part = re.sub(r"\s+", " ", temp).strip(" ,;/|-")

    warnings: List[str] = []
    guild_tag = ""
    player = ""

    # Pattern A: [Tag]Player (with optional space after ])
    m_full = re.match(r"^\[\s*([^\[\]]+?)\s*\]\s*(.+)$", left_part)
    # Pattern B: Tag]Player (missing opening '[', very common from in-game copy)
    m_no_open = re.match(r"^([^\[\]\s]+)\s*\]\s*(.+)$", left_part)
    # Pattern C: [Tag Player (missing closing ']')
    m_no_close = re.match(r"^\[\s*([^\[\]\s]+)\s+(.+)$", left_part)

    if m_full:
        guild_tag = m_full.group(1).strip()
        player = m_full.group(2).strip()
    elif m_no_open:
        guild_tag = m_no_open.group(1).strip()
        player = m_no_open.group(2).strip()
        warnings.append("auto_fixed_open_bracket")
    elif m_no_close:
        guild_tag = m_no_close.group(1).strip()
        player = m_no_close.group(2).strip()
        warnings.append("auto_fixed_close_bracket")
    else:
        return _err(
            "missing_guild_tag",
            "Не вдалося розпізнати тег гільдії та нік. Вкажіть у форматі [Тег]Нікнейм (наприклад: [R4x]BulldogUA K:1098 X:206 Y:550)",
            "Could not parse guild tag and castle name. Use [Tag]Nickname format (e.g. [R4x]BulldogUA K:1098 X:206 Y:550)",
            "Gildentag und Name nicht erkannt. Format: [Tag]Name (z. B. [R4x]BulldogUA K:1098 X:206 Y:550)",
            partial={"kingdom": kingdom, "x": x_coord, "y": y_coord},
        )

    guild_tag = guild_tag.strip("[] ")
    player = re.sub(r"\s+", " ", player).strip()

    partial_data = {
        "guildTag": guild_tag,
        "player": player,
        "kingdom": kingdom,
        "x": x_coord,
        "y": y_coord,
    }

    # 3. Validate ranges & lengths
    if not guild_tag:
        return _err(
            "empty_guild_tag",
            "Тег гільдії не може бути порожнім (наприклад: [R4x])",
            "Guild tag cannot be empty (e.g. [R4x])",
            "Gildentag darf nicht leer sein (z. B. [R4x])",
            partial=partial_data,
        )
    if len(guild_tag) > 8:
        return _err(
            "guild_tag_too_long",
            f"Тег гільдії «{guild_tag}» занадто довгий (максимум 8 символів)",
            f"Guild tag '{guild_tag}' is too long (maximum 8 characters)",
            f"Gildentag '{guild_tag}' ist zu lang (maximal 8 Zeichen)",
            partial=partial_data,
        )

    if not player:
        return _err(
            "empty_player",
            "Не вказано нікнейм замку після тегу гільдії",
            "Castle name is missing after the guild tag",
            "Schlossname fehlt nach dem Gildentag",
            partial=partial_data,
        )
    if len(player) > 20:
        return _err(
            "player_too_long",
            f"Нікнейм «{player}» занадто довгий (максимум 20 символів)",
            f"Castle name '{player}' is too long (maximum 20 characters)",
            f"Schlossname '{player}' ist zu lang (maximal 20 Zeichen)",
            partial=partial_data,
        )
    if not _PLAYER_ALLOWED_RE.match(player) or not re.search(r"[A-Za-z0-9]", player):
        return _err(
            "player_invalid_chars",
            f"Нікнейм «{player}» має містити лише латинські літери, цифри та пробіли (без кирилиці й спецсимволів)",
            f"Castle name '{player}' must contain only Latin letters, digits, and spaces",
            f"Schlossname '{player}' darf nur lateinische Buchstaben, Ziffern und Leerzeichen enthalten",
            partial=partial_data,
        )
    letter_count = len(re.findall(r"[A-Za-z]", player))
    if letter_count > 12:
        return _err(
            "player_too_many_letters",
            f"Нікнейм «{player}» містить забагато літер ({letter_count}, максимум 12)",
            f"Castle name '{player}' has too many letters ({letter_count}, maximum 12)",
            f"Schlossname '{player}' hat zu viele Buchstaben ({letter_count}, maximal 12)",
            partial=partial_data,
        )

    if not (1 <= kingdom <= 1990):
        return _err(
            "invalid_kingdom",
            f"Королівство K:{kingdom} поза допустимим діапазоном (1–1990)",
            f"Kingdom K:{kingdom} is out of valid range (1–1990)",
            f"Königreich K:{kingdom} liegt außerhalb des Bereichs (1–1990)",
            partial=partial_data,
        )
    if not (0 <= x_coord <= 511):
        return _err(
            "invalid_x",
            f"Координата X:{x_coord} поза допустимим діапазоном (0–511)",
            f"Coordinate X:{x_coord} is out of valid range (0–511)",
            f"Koordinate X:{x_coord} liegt außerhalb des Bereichs (0–511)",
            partial=partial_data,
        )
    if not (0 <= y_coord <= 1023):
        return _err(
            "invalid_y",
            f"Координата Y:{y_coord} поза допустимим діапазоном (0–1023)",
            f"Coordinate Y:{y_coord} is out of valid range (0–1023)",
            f"Koordinate Y:{y_coord} liegt außerhalb des Bereichs (0–1023)",
            partial=partial_data,
        )

    formatted = f"[{guild_tag}]{player} K:{kingdom} X:{x_coord} Y:{y_coord}"
    return {
        "ok": True,
        "data": {
            "guildTag": guild_tag,
            "player": player,
            "kingdom": kingdom,
            "x": x_coord,
            "y": y_coord,
            "formatted": formatted,
        },
        "warnings": warnings,
    }


def parse_multi_rss_targets(raw_text: str, expected_qty: int = 1) -> Dict[str, Any]:
    """
    Parse one or multiple lines (for Telegram orders with qty >= 1).
    Rules:
      - If user enters 1 valid line and expected_qty > 1, repeat that target for all expected_qty banks.
      - If user enters expected_qty lines, validate each individually.
      - If line count is neither 1 nor expected_qty, return a clear count-mismatch error.
    """
    lines = [ln.strip() for ln in str(raw_text or "").splitlines() if ln.strip()]
    if not lines:
        return _err(
            "empty",
            "Надішліть дані замку у форматі: [Тег]Нік K:1098 X:206 Y:550",
            "Please send castle details in format: [Tag]Nickname K:1098 X:206 Y:550",
            "Bitte senden Sie die Daten im Format: [Tag]Name K:1098 X:206 Y:550",
        )

    expected_qty = max(1, int(expected_qty or 1))
    if len(lines) != 1 and len(lines) != expected_qty:
        return _err(
            "line_count_mismatch",
            f"Ви замовили {expected_qty} шт., але надіслали {len(lines)} рядків. Надішліть 1 рядок (якщо всі {expected_qty} банки на один замок) або {expected_qty} рядків (по одному на кожен банк).",
            f"You ordered {expected_qty} banks, but sent {len(lines)} lines. Send 1 line (if all {expected_qty} banks go to the same castle) or {expected_qty} lines (one per bank).",
            f"Sie haben {expected_qty} Banken bestellt, aber {len(lines)} Zeilen gesendet. Senden Sie 1 Zeile oder {expected_qty} Zeilen.",
        )

    parsed_list = []
    for idx, line in enumerate(lines, 1):
        res = parse_rss_target(line)
        if not res["ok"]:
            prefix_uk = f"Рядок #{idx}: " if len(lines) > 1 else ""
            prefix_en = f"Line #{idx}: " if len(lines) > 1 else ""
            prefix_de = f"Zeile #{idx}: " if len(lines) > 1 else ""
            return _err(
                res["error_code"],
                f"{prefix_uk}{res['error_uk']}",
                f"{prefix_en}{res['error_en']}",
                f"{prefix_de}{res['error_de']}",
                partial=res.get("data"),
            )
        parsed_list.append({"raw": line, "parsed": res["data"], "warnings": res.get("warnings", [])})

    if len(parsed_list) == 1 and expected_qty > 1:
        single = parsed_list[0]
        parsed_list = [dict(single) for _ in range(expected_qty)]

    return {"ok": True, "targets": parsed_list}
