"""
Core orchestration service for 24/7 Automatic Resource Delivery.

Responsibilities:
  - Live stock calculation per resource pack (sum of remaining_uses of active keys)
  - Read-only key allocation planner (for Dry-Run simulator and checkout checks)
  - Background sequential delivery with 10-second delay between banks
  - Automatic multi-key rollover (e.g. 2 from Key #1 + 3 from Key #2)
  - Partial-failure protection (never re-sends already accepted banks)
  - Admin Telegram alerts (low stock <= 3, out of stock == 0, delivery failure)
  - Privacy-preserving client ticket updates & WebSocket broadcasts (ZERO provider/key leak)
"""

import json
import os
import time
import threading
from datetime import datetime
from typing import Dict, Any, List, Optional, Tuple
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import SessionLocal
import models
from utils import (
    get_store_config,
    tg_session,
    safe_tg_post,
    escape_html,
)
from ws_manager import ticket_ws_manager
from services.auto_rss_parser import parse_rss_target
from services.auto_rss_providers import get_provider, mask_key

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")
TELEGRAM_FORUM_CHAT_ID = os.getenv("TELEGRAM_FORUM_CHAT_ID")
ADMIN_OWNER_TG_ID = os.getenv("ADMIN_OWNER_TG_ID", "921822571").strip()

BANK_DELAY_SECONDS = 10
DRY_RUN_DELAY_SECONDS = 0.4
LOW_STOCK_THRESHOLD = 3

# Prevent concurrent duplicate delivery runs for the same order_id
_ACTIVE_ORDER_LOCKS: Dict[int, threading.Lock] = {}
_LOCK_REGISTRY_MUTEX = threading.Lock()


def _get_order_lock(order_id: int) -> threading.Lock:
    with _LOCK_REGISTRY_MUTEX:
        if order_id not in _ACTIVE_ORDER_LOCKS:
            _ACTIVE_ORDER_LOCKS[order_id] = threading.Lock()
        return _ACTIVE_ORDER_LOCKS[order_id]


def _invalidate_resources_cache():
    try:
        from routers.products import invalidate_cache
        invalidate_cache("resources")
    except Exception:
        pass


def notify_admin_owner(text: str):
    """Send direct Telegram notification to store owner (ADMIN_OWNER_TG_ID)."""
    token = os.getenv("TELEGRAM_BOT_TOKEN") or TELEGRAM_BOT_TOKEN
    owner_id = (os.getenv("ADMIN_OWNER_TG_ID") or ADMIN_OWNER_TG_ID or "").strip()
    if not token or not owner_id:
        return
    try:
        safe_tg_post(
            f"https://api.telegram.org/bot{token}/sendMessage",
            json={
                "chat_id": owner_id,
                "text": text,
                "parse_mode": "HTML",
            },
            timeout=6,
        )
    except Exception as e:
        print(f"[auto_rss] Failed to notify admin owner: {e}")


def get_resource_auto_stock(db: Session, resource_id: int) -> int:
    """Total remaining uses across all active keys assigned to resource_id."""
    if not resource_id:
        return 0
    total = (
        db.query(func.coalesce(func.sum(models.AutoRssKeyDB.remaining_uses), 0))
        .filter(
            models.AutoRssKeyDB.resource_id == int(resource_id),
            models.AutoRssKeyDB.is_active == True,
            models.AutoRssKeyDB.remaining_uses > 0,
        )
        .scalar()
    )
    return max(0, int(total or 0))


def get_all_resources_auto_stock(db: Session) -> Dict[int, int]:
    """Return {resource_id: total_remaining_uses} in a single grouped query."""
    rows = (
        db.query(
            models.AutoRssKeyDB.resource_id,
            func.coalesce(func.sum(models.AutoRssKeyDB.remaining_uses), 0),
        )
        .filter(
            models.AutoRssKeyDB.resource_id.isnot(None),
            models.AutoRssKeyDB.is_active == True,
            models.AutoRssKeyDB.remaining_uses > 0,
        )
        .group_by(models.AutoRssKeyDB.resource_id)
        .all()
    )
    return {int(rid): max(0, int(cnt or 0)) for rid, cnt in rows if rid is not None}


def plan_key_allocation(db: Session, resource_id: int, bank_count: int) -> Dict[str, Any]:
    """
    Read-only simulation of how `bank_count` banks will be allocated across active keys.
    NEVER mutates DB and NEVER spends any key.
    """
    bank_count = max(1, int(bank_count or 1))
    keys = (
        db.query(models.AutoRssKeyDB)
        .filter(
            models.AutoRssKeyDB.resource_id == int(resource_id),
            models.AutoRssKeyDB.is_active == True,
            models.AutoRssKeyDB.remaining_uses > 0,
        )
        .order_by(models.AutoRssKeyDB.id.asc())
        .all()
    )
    total_available = sum(int(k.remaining_uses or 0) for k in keys)
    allocations = []
    remaining_needed = bank_count
    for k in keys:
        if remaining_needed <= 0:
            break
        take = min(int(k.remaining_uses or 0), remaining_needed)
        if take > 0:
            allocations.append({
                "key_id": k.id,
                "masked_code": mask_key(k.code),
                "pack_code": k.pack_code or "",
                "take_uses": take,
                "remaining_before": int(k.remaining_uses or 0),
                "remaining_after": int(k.remaining_uses or 0) - take,
            })
            remaining_needed -= take

    return {
        "sufficient": remaining_needed == 0,
        "requested": bank_count,
        "total_available": total_available,
        "shortfall": max(0, remaining_needed),
        "allocations": allocations,
    }


def extract_order_auto_rss_tasks(db: Session, order: models.OrderDB) -> List[Dict[str, Any]]:
    """
    Inspect order.cart_data and return normalized list of auto-delivery banks:
      [{
        "bank_index": 1,
        "resource_id": 29,
        "resource_name": "44444",
        "provider": "winkyshop",
        "target_raw": "[R4x]BulldogUA K:1098 X:206 Y:550",
        "parsed": {...} or None,
        "parse_error": None or "..."
      }, ...]
    Works seamlessly for both Website cart orders and Telegram fast-buy orders.
    """
    try:
        cart = json.loads(order.cart_data) if order.cart_data else []
    except Exception:
        cart = []

    if not isinstance(cart, list):
        return []

    # Cache ResourceDB lookups
    res_map = {r.id: r for r in db.query(models.ResourceDB).all()}
    tasks: List[Dict[str, Any]] = []
    bank_idx = 0

    for item in cart:
        if not isinstance(item, dict) or item.get("_meta_promo") or item.get("_meta_cashback") or item.get("_tg_referred_by"):
            continue
        itype = str(item.get("type") or "").strip().lower()
        igroup = str(item.get("item_group") or "").strip().lower()
        is_rss = itype in ("rss", "resources", "resource") or (itype == "telegram_fast_buy" and igroup in ("res", "rss", "resources"))
        if not is_rss:
            continue

        prod = item.get("product") if isinstance(item.get("product"), dict) else {}
        raw_rid = item.get("id") or prod.get("id")
        try:
            rid = int(raw_rid) if raw_rid is not None else None
        except (ValueError, TypeError):
            rid = None

        res_db = res_map.get(rid) if rid else None
        if not res_db or not bool(getattr(res_db, "auto_delivery_enabled", False)):
            continue

        provider_name = getattr(res_db, "auto_provider", None) or "winkyshop"
        user_data = item.get("userData") if isinstance(item.get("userData"), dict) else {}

        # Case 1: Telegram auto-RSS order with explicit list of targets
        tg_targets = item.get("_auto_rss_targets")
        if isinstance(tg_targets, list) and len(tg_targets) > 0:
            for t_entry in tg_targets:
                bank_idx += 1
                raw_str = str(t_entry.get("raw") or t_entry.get("formatted") or "")
                parsed_obj = t_entry.get("parsed")
                if not parsed_obj:
                    p_res = parse_rss_target(raw_str)
                    parsed_obj = p_res["data"] if p_res["ok"] else None
                    p_err = None if p_res["ok"] else p_res.get("error_uk")
                else:
                    p_err = None
                tasks.append({
                    "bank_index": bank_idx,
                    "resource_id": res_db.id,
                    "resource_name": res_db.name,
                    "provider": provider_name,
                    "target_raw": raw_str,
                    "parsed": parsed_obj,
                    "parse_error": p_err,
                })
            continue

        # Case 2: Website cart item (1 item per bank) or fallback TG item
        qty = max(1, int(item.get("quantity", 1) or 1)) if itype == "telegram_fast_buy" else 1
        raw_target = str(user_data.get("rssData") or user_data.get("details") or "").strip()
        p_res = parse_rss_target(raw_target)
        for _ in range(qty):
            bank_idx += 1
            tasks.append({
                "bank_index": bank_idx,
                "resource_id": res_db.id,
                "resource_name": res_db.name,
                "provider": provider_name,
                "target_raw": raw_target,
                "parsed": p_res["data"] if p_res["ok"] else None,
                "parse_error": None if p_res["ok"] else p_res.get("error_uk"),
            })

    return tasks


def order_has_auto_rss(db: Session, order: models.OrderDB) -> bool:
    return len(extract_order_auto_rss_tasks(db, order)) > 0


def _detect_order_client_lang_and_tg(db: Session, order: models.OrderDB) -> Tuple[str, Optional[str]]:
    lang = "uk"
    target_chat_id = None
    try:
        cart = json.loads(order.cart_data) if order.cart_data else []
        if cart and isinstance(cart[0], dict):
            raw_lang = str(cart[0].get("_lang") or "").strip().lower()
            if raw_lang.startswith("de"):
                lang = "de"
            elif raw_lang.startswith("en"):
                lang = "en"
            elif raw_lang.startswith("uk") or raw_lang.startswith("ua"):
                lang = "uk"
        for it in cart:
            if isinstance(it, dict) and it.get("_tg_chat_id"):
                target_chat_id = str(it["_tg_chat_id"])
                break
    except Exception:
        pass

    if order.user_id:
        buyer = db.query(models.UserDB).filter(models.UserDB.id == order.user_id).first()
        if buyer:
            if buyer.telegram_chat_id:
                target_chat_id = str(buyer.telegram_chat_id)
            if getattr(buyer, "language", None):
                bl = str(buyer.language).lower()
                if bl.startswith("uk") or bl.startswith("ua"):
                    lang = "uk"
                elif bl.startswith("de"):
                    lang = "de"
                elif bl.startswith("en"):
                    lang = "en"
    return lang, target_chat_id


def _post_client_ticket_message(db: Session, order_id: int, text: str, tg_chat_id: Optional[str] = None):
    """
    Save a clean branded system/admin message in TicketMessageDB, push via WebSocket,
    and optionally send to client's Telegram. NEVER include provider names, keys, or provider orderNo!
    """
    tm = models.TicketMessageDB(
        order_id=order_id,
        sender="system",
        text=text,
        is_secret=False,
    )
    db.add(tm)
    db.commit()
    db.refresh(tm)

    ticket_ws_manager.broadcast_from_sync(order_id, {
        "type": "new_message",
        "order_id": order_id,
        "message": {
            "id": tm.id,
            "sender": tm.sender,
            "text": tm.text,
            "is_secret": False,
            "created_at": tm.created_at.isoformat() if tm.created_at else "",
        },
    })

    token = os.getenv("TELEGRAM_BOT_TOKEN") or TELEGRAM_BOT_TOKEN
    if tg_chat_id and token:
        try:
            safe_tg_post(
                f"https://api.telegram.org/bot{token}/sendMessage",
                json={
                    "chat_id": tg_chat_id,
                    "text": text,
                    "parse_mode": "HTML",
                },
                timeout=6,
            )
        except Exception as e:
            print(f"[auto_rss] Failed to send client TG message: {e}")


def _post_forum_report(db: Session, order_id: int, text: str, keyboard: Optional[dict] = None):
    token = os.getenv("TELEGRAM_BOT_TOKEN") or TELEGRAM_BOT_TOKEN
    forum_id = os.getenv("TELEGRAM_FORUM_CHAT_ID") or TELEGRAM_FORUM_CHAT_ID
    if not token or not forum_id:
        return
    # Wait briefly if forum topic is still being created in parallel background task
    topic = None
    for _ in range(8):
        topic = db.query(models.OrderTopicDB).filter(models.OrderTopicDB.order_id == order_id).first()
        if topic:
            break
        time.sleep(0.5)
        db.expire_all()

    if not topic:
        # Fallback: send directly to owner if no forum topic exists
        notify_admin_owner(f"📋 <b>Звіт автодоставки #{order_id} (без теми):</b>\n{text}")
        return

    payload = {
        "chat_id": forum_id,
        "message_thread_id": topic.topic_id,
        "text": text,
        "parse_mode": "HTML",
    }
    if keyboard:
        payload["reply_markup"] = keyboard
    try:
        safe_tg_post(f"https://api.telegram.org/bot{token}/sendMessage", json=payload, timeout=8)
    except Exception as e:
        print(f"[auto_rss] Failed to post forum report for order #{order_id}: {e}")


def _reserve_next_key(db: Session, resource_id: int, exclude_ids: List[int]) -> Optional[models.AutoRssKeyDB]:
    """
    Atomically reserve 1 use from the earliest active key with remaining_uses > 0.
    Automatically rolls over from Key #1 -> Key #2.
    """
    candidates = (
        db.query(models.AutoRssKeyDB)
        .filter(
            models.AutoRssKeyDB.resource_id == int(resource_id),
            models.AutoRssKeyDB.is_active == True,
            models.AutoRssKeyDB.remaining_uses > 0,
        )
        .order_by(models.AutoRssKeyDB.id.asc())
        .all()
    )
    for k in candidates:
        if k.id in exclude_ids:
            continue
        affected = (
            db.query(models.AutoRssKeyDB)
            .filter(
                models.AutoRssKeyDB.id == k.id,
                models.AutoRssKeyDB.is_active == True,
                models.AutoRssKeyDB.remaining_uses > 0,
            )
            .update(
                {
                    "remaining_uses": models.AutoRssKeyDB.remaining_uses - 1,
                    "used_count": models.AutoRssKeyDB.used_count + 1,
                },
                synchronize_session=False,
            )
        )
        db.commit()
        if affected > 0:
            db.expire(k)
            return db.query(models.AutoRssKeyDB).filter(models.AutoRssKeyDB.id == k.id).first()
    return None


def _refund_reserved_key(db: Session, key_id: int):
    if not key_id:
        return
    db.query(models.AutoRssKeyDB).filter(models.AutoRssKeyDB.id == key_id).update(
        {
            "remaining_uses": models.AutoRssKeyDB.remaining_uses + 1,
            "used_count": func.greatest(0, models.AutoRssKeyDB.used_count - 1),
        },
        synchronize_session=False,
    )
    db.commit()


def _check_and_alert_stock(db: Session, resource_id: int, resource_name: str):
    stock = get_resource_auto_stock(db, resource_id)
    if stock <= 0:
        notify_admin_owner(
            f"🚨 <b>КЛЮЧІ ЗАКІНЧИЛИСЬ!</b>\n\n"
            f"Пак: <b>{escape_html(resource_name)}</b> (#{resource_id})\n"
            f"Залишок використань: <b>0</b>\n\n"
            f"🔒 Автодоставку для цього паку тимчасово закрито на сайті та в боті, поки ви не додасте нові ключі в адмінці."
        )
    elif stock <= LOW_STOCK_THRESHOLD:
        notify_admin_owner(
            f"⚠️ <b>МАЛО КЛЮЧІВ АВТОДОСТАВКИ</b>\n\n"
            f"Пак: <b>{escape_html(resource_name)}</b> (#{resource_id})\n"
            f"Залишилось використань: <b>{stock}</b>\n"
            f"Поповніть пул ключів в адмінці, щоб доставка не зупинилась."
        )


def execute_order_auto_delivery(
    order_id: int,
    only_failed: bool = False,
    force_dry_run: Optional[bool] = None,
    triggered_by: str = "auto",
) -> Dict[str, Any]:
    """
    Execute automatic resource delivery for an order.
    Safe to run in FastAPI BackgroundTasks or a daemon thread.
    """
    lock = _get_order_lock(order_id)
    if not lock.acquire(blocking=False):
        return {"ok": False, "error": "Доставка для цього замовлення вже виконується"}

    db = SessionLocal()
    try:
        order = db.query(models.OrderDB).filter(models.OrderDB.id == order_id).first()
        if not order:
            return {"ok": False, "error": "Замовлення не знайдено"}

        tasks = extract_order_auto_rss_tasks(db, order)
        if not tasks:
            return {"ok": False, "error": "У замовленні немає товарів з увімкненою автодоставкою"}

        cfg = get_store_config()
        dry_run = bool(force_dry_run) if force_dry_run is not None else bool(cfg.get("auto_rss_dry_run", False))
        lang, client_tg_id = _detect_order_client_lang_and_tg(db, order)

        # Load existing delivery rows for this order (idempotency & partial retry safety)
        existing_rows = (
            db.query(models.AutoRssDeliveryDB)
            .filter(models.AutoRssDeliveryDB.order_id == order_id)
            .all()
        )
        existing_by_idx = {r.bank_index: r for r in existing_rows}

        # Determine which banks need processing
        banks_to_run = []
        for t in tasks:
            ex = existing_by_idx.get(t["bank_index"])
            if ex and ex.status in ("accepted", "dry_run") and not (dry_run and ex.status == "dry_run" and not only_failed):
                # NEVER double-spend an already accepted bank!
                if ex.status == "accepted":
                    continue
            if only_failed and ex and ex.status in ("accepted", "dry_run"):
                continue
            banks_to_run.append(t)

        if not banks_to_run:
            return {"ok": True, "message": "Усі банки цього замовлення вже успішно відправлено", "sent": 0, "failed": 0}

        # Notify client that automated delivery has started (clean branded message, zero provider mention!)
        total_banks = len(tasks)
        if not only_failed:
            if lang == "uk":
                start_msg = (
                    f"⚡ Автодоставка запущена ({total_banks} шт.). Ресурси надсилаються на ваш замок по черзі — очікуйте підтвердження в цьому чаті."
                    if total_banks > 1 else
                    "⚡ Автодоставка запущена. Ресурси надсилаються на ваш замок — очікуйте підтвердження в цьому чаті."
                )
            elif lang == "de":
                start_msg = (
                    f"⚡ Automatische Lieferung gestartet ({total_banks} Stk.). Die Ressourcen werden nacheinander an Ihr Schloss gesendet."
                    if total_banks > 1 else
                    "⚡ Automatische Lieferung gestartet. Die Ressourcen werden jetzt an Ihr Schloss gesendet."
                )
            else:
                start_msg = (
                    f"⚡ Automated delivery started ({total_banks} banks). Resources are being dispatched sequentially — confirmation will appear here shortly."
                    if total_banks > 1 else
                    "⚡ Automated delivery started. Resources are being dispatched to your castle — confirmation will appear here shortly."
                )
            if dry_run:
                start_msg = f"[TEST MODE] {start_msg}"
            _post_client_ticket_message(db, order_id, start_msg, tg_chat_id=client_tg_id)

        sent_in_run = 0
        failed_in_run = 0
        affected_resources: Dict[int, str] = {}
        report_lines: List[str] = []

        for run_pos, t in enumerate(banks_to_run):
            # 10-second delay between banks (user requirement for multi-bank safety)
            if run_pos > 0:
                time.sleep(DRY_RUN_DELAY_SECONDS if dry_run else BANK_DELAY_SECONDS)

            b_idx = t["bank_index"]
            rid = t["resource_id"]
            rname = t["resource_name"]
            affected_resources[rid] = rname

            row = existing_by_idx.get(b_idx)
            if not row:
                row = models.AutoRssDeliveryDB(
                    order_id=order_id,
                    resource_id=rid,
                    bank_index=b_idx,
                    provider=t["provider"],
                    target_raw=t["target_raw"],
                    target_json=json.dumps(t["parsed"] or {}, ensure_ascii=False),
                    status="sending",
                )
                db.add(row)
                db.commit()
                db.refresh(row)
                existing_by_idx[b_idx] = row
            else:
                row.status = "sending"
                row.error_message = None
                row.updated_at = datetime.utcnow()
                db.commit()

            # Check parsed target validity
            if not t["parsed"]:
                row.status = "failed"
                row.error_message = t.get("parse_error") or "Некоректні координати"
                row.updated_at = datetime.utcnow()
                db.commit()
                failed_in_run += 1
                report_lines.append(f"❌ Банк #{b_idx}: помилка формату ({escape_html(row.error_message)})")
                continue

            provider = get_provider(t["provider"])
            target_fmt = t["parsed"].get("formatted") or t["target_raw"]

            if dry_run:
                # Read-only key lookup for dry-run preview (ZERO spend!)
                sim_key = (
                    db.query(models.AutoRssKeyDB)
                    .filter(
                        models.AutoRssKeyDB.resource_id == rid,
                        models.AutoRssKeyDB.is_active == True,
                        models.AutoRssKeyDB.remaining_uses > 0,
                    )
                    .order_by(models.AutoRssKeyDB.id.asc())
                    .first()
                )
                code_for_sim = sim_key.code if sim_key else "DRYRUN-NOKEY"
                res = provider.redeem(code_for_sim, t["parsed"], dry_run=True)
                row.key_id = sim_key.id if sim_key else None
                row.provider_order_no = res.get("provider_order_no")
                row.engine_message = res.get("engine_message")
                row.raw_response = json.dumps(res.get("raw") or {}, ensure_ascii=False)
                row.status = "dry_run"
                row.updated_at = datetime.utcnow()
                db.commit()
                sent_in_run += 1
                report_lines.append(
                    f"🧪 Банк #{b_idx}: <b>DRY-RUN OK</b> → <code>{escape_html(target_fmt)}</code> "
                    f"(ключ: <code>{mask_key(code_for_sim)}</code> — НЕ списано)"
                )
                continue

            # REAL DELIVERY: atomic key reservation with automatic rollover if provider says key exhausted
            exclude_key_ids: List[int] = []
            redeem_ok = False
            last_error = "Немає доступних ключів для цього паку"
            used_key_masked = "—"
            prov_order_no = ""

            for _attempt in range(5):
                key_row = _reserve_next_key(db, rid, exclude_key_ids)
                if not key_row:
                    last_error = "Закінчились ключі для цього паку (0 доступних використань)"
                    break

                exclude_key_ids.append(key_row.id)
                used_key_masked = mask_key(key_row.code)
                res = provider.redeem(key_row.code, t["parsed"], dry_run=False)

                if res.get("ok"):
                    redeem_ok = True
                    prov_order_no = str(res.get("provider_order_no") or "")
                    # Sync authoritative counts from provider response
                    if res.get("remaining_uses") is not None:
                        key_row.remaining_uses = max(0, int(res["remaining_uses"]))
                    if res.get("used_count") is not None:
                        key_row.used_count = max(0, int(res["used_count"]))
                    if res.get("max_uses") is not None:
                        key_row.max_uses = max(0, int(res["max_uses"]))
                    key_row.last_checked_at = datetime.utcnow()

                    row.key_id = key_row.id
                    row.provider_order_no = prov_order_no
                    row.engine_message = str(res.get("engine_message") or "")
                    row.raw_response = json.dumps(res.get("raw") or {}, ensure_ascii=False)[:4000]
                    row.status = "accepted"
                    row.error_message = None
                    row.updated_at = datetime.utcnow()
                    db.commit()
                    _invalidate_resources_cache()
                    break
                else:
                    last_error = str(res.get("error") or "Помилка провайдера")
                    if res.get("key_exhausted"):
                        # Mark exhausted key to 0 so we don't try it again and roll over immediately
                        key_row.remaining_uses = 0
                        key_row.last_checked_at = datetime.utcnow()
                        db.commit()
                        _invalidate_resources_cache()
                        continue
                    else:
                        # Transient or castle-specific error -> refund reserved use in DB and stop retrying this bank
                        _refund_reserved_key(db, key_row.id)
                        row.key_id = key_row.id
                        row.raw_response = json.dumps(res.get("raw") or {}, ensure_ascii=False)[:4000]
                        break

            if redeem_ok:
                sent_in_run += 1
                report_lines.append(
                    f"✅ Банк #{b_idx}: <b>Прийнято</b> → <code>{escape_html(target_fmt)}</code> "
                    f"(ключ: <code>{used_key_masked}</code>, ID: <code>{escape_html(prov_order_no)}</code>)"
                )
            else:
                failed_in_run += 1
                row.status = "failed"
                row.error_message = last_error[:1000]
                row.updated_at = datetime.utcnow()
                db.commit()
                report_lines.append(
                    f"❌ Банк #{b_idx}: <b>ПОМИЛКА</b> → <code>{escape_html(target_fmt)}</code>\n"
                    f"   Причина: <i>{escape_html(last_error)}</i>"
                )

        # Re-evaluate overall order delivery state
        all_rows = (
            db.query(models.AutoRssDeliveryDB)
            .filter(models.AutoRssDeliveryDB.order_id == order_id)
            .all()
        )
        ok_statuses = ("accepted", "dry_run")
        total_ok = sum(1 for r in all_rows if r.status in ok_statuses)
        total_failed = sum(1 for r in all_rows if r.status == "failed")
        all_succeeded = (total_ok >= total_banks and total_failed == 0)

        # Post detailed ADMIN-ONLY report in Telegram Forum topic
        mode_tag = "🧪 [TEST DRY-RUN]" if dry_run else "⚡ [АВТОДОСТАВКА]"
        admin_header = (
            f"{mode_tag} <b>Звіт по замовленню #{order_id}</b>\n"
            f"Успішно: <b>{total_ok}/{total_banks}</b>"
            + (f" | Помилок: <b>{total_failed}</b>" if total_failed else "")
            + "\n\n"
        )
        admin_report = admin_header + "\n".join(report_lines)
        admin_kb = None
        if total_failed > 0:
            admin_kb = {
                "inline_keyboard": [
                    [{"text": "🔁 Повторити невідправлені банки", "callback_data": f"admin_auto_retry_{order_id}"}],
                    [{"text": "🚚 Позначити як видано вручну", "callback_data": f"admin_delivered_{order_id}"}],
                ]
            }
        _post_forum_report(db, order_id, admin_report, keyboard=admin_kb)

        # Check stock levels & notify admin owner if low/empty (real mode only)
        if not dry_run:
            for rid, rname in affected_resources.items():
                _check_and_alert_stock(db, rid, rname)

        # Update client & order status
        if all_succeeded:
            if lang == "uk":
                done_msg = (
                    f"✅ Доставку запущено для всіх {total_banks} банків! Ресурси вже в дорозі до вашого замку.\n"
                    "Після отримання ресурсів у грі натисніть кнопку «Підтвердити отримання»."
                    if total_banks > 1 else
                    "✅ Доставку запущено! Ресурси вже в дорозі до вашого замку.\n"
                    "Після отримання ресурсів у грі натисніть кнопку «Підтвердити отримання»."
                )
            elif lang == "de":
                done_msg = (
                    f"✅ Lieferung für alle {total_banks} Banken gestartet! Die Ressourcen sind unterwegs.\n"
                    "Bitte bestätigen Sie den Empfang, sobald die Ressourcen angekommen sind."
                    if total_banks > 1 else
                    "✅ Lieferung gestartet! Die Ressourcen sind unterwegs zu Ihrem Schloss.\n"
                    "Bitte bestätigen Sie den Empfang, sobald die Ressourcen angekommen sind."
                )
            else:
                done_msg = (
                    f"✅ Delivery dispatched for all {total_banks} banks! Resources are marching to your castle.\n"
                    "Once received in-game, please click «Confirm receipt»."
                    if total_banks > 1 else
                    "✅ Delivery dispatched! Resources are marching to your castle.\n"
                    "Once received in-game, please click «Confirm receipt»."
                )
            if dry_run:
                done_msg = f"[TEST MODE — ключ не списано] {done_msg}"

            _post_client_ticket_message(db, order_id, done_msg, tg_chat_id=None)  # status change sends TG msg with Confirm button!

            # Transition order to 'delivered' so client gets the Confirm receipt button
            from routers.orders import _process_order_status_change
            _process_order_status_change(db, order_id, "delivered")
        else:
            # Partial or full failure -> alert admin owner & reassure client politely without leaking provider details
            notify_admin_owner(
                f"⚠️ <b>Помилка автодоставки замовлення #{order_id}</b>\n"
                f"Успішно: {total_ok}/{total_banks}, Помилок: {total_failed}.\n"
                f"Перевірте тему замовлення #{order_id} у форумі."
            )
            if lang == "uk":
                fail_client_msg = (
                    f"⚠️ Під час автоматичної доставки виникла затримка ({total_ok} з {total_banks} відправлено). "
                    "Адміністратор вже отримав сповіщення та завершить доставку або зв'яжеться з вами у цьому чаті."
                )
            elif lang == "de":
                fail_client_msg = (
                    f"⚠️ Bei der automatischen Lieferung gab es eine Verzögerung ({total_ok} von {total_banks} gesendet). "
                    "Der Administrator wurde benachrichtigt und hilft Ihnen hier im Chat weiter."
                )
            else:
                fail_client_msg = (
                    f"⚠️ Automated delivery encountered a delay ({total_ok} of {total_banks} dispatched). "
                    "An administrator has been notified and will assist you in this chat."
                )
            _post_client_ticket_message(db, order_id, fail_client_msg, tg_chat_id=client_tg_id)

        return {
            "ok": all_succeeded,
            "dry_run": dry_run,
            "sent": sent_in_run,
            "failed": failed_in_run,
            "total_ok": total_ok,
            "total_banks": total_banks,
        }
    except Exception as e:
        print(f"[auto_rss] Unexpected error for order #{order_id}: {e}")
        notify_admin_owner(f"❌ Критична помилка автодоставки замовлення #{order_id}: {escape_html(str(e))}")
        return {"ok": False, "error": str(e)}
    finally:
        db.close()
        lock.release()


def trigger_order_auto_delivery_async(
    order_id: int,
    only_failed: bool = False,
    force_dry_run: Optional[bool] = None,
    triggered_by: str = "auto",
):
    """Fire-and-forget daemon thread launcher for auto delivery."""
    t = threading.Thread(
        target=execute_order_auto_delivery,
        kwargs={
            "order_id": order_id,
            "only_failed": only_failed,
            "force_dry_run": force_dry_run,
            "triggered_by": triggered_by,
        },
        daemon=True,
    )
    t.start()
