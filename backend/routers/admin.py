from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy import func, desc
import requests
import os
import re
import time
import hmac
import hashlib
import secrets
import bcrypt
from datetime import datetime, timedelta
from jose import JWTError, jwt

from database import get_db
import models
import schemas
from utils import (
    get_current_admin, limiter, COOKIE_SECURE, COOKIE_SAMESITE, tg_session,
    SECRET_KEY, ALGORITHM, get_store_config, save_store_config, escape_html
)

# Завантажуємо токен для розсилки повідомлень
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")

# Одноразові Telegram OTP коди для входу в адмінку (у пам'яті, хешовані, TTL 5 хв)
ADMIN_OTP_STORE = {}
ADMIN_DEVICE_COOKIE = "admin_device_token"
ADMIN_DEVICE_TTL_DAYS = 30
ADMIN_OTP_TTL_SECONDS = 300
ADMIN_OTP_MAX_ATTEMPTS = 5


def _get_admin_owner_tg_id(current_admin: models.UserDB) -> str:
    env_tg = (os.getenv("ADMIN_OWNER_TG_ID") or "").strip()
    if env_tg:
        return env_tg
    return str(getattr(current_admin, "telegram_chat_id", "") or "").strip()


def _parse_device_hint(user_agent: str) -> str:
    ua = (user_agent or "").lower()
    if "iphone" in ua:
        os_name = "iPhone"
    elif "ipad" in ua:
        os_name = "iPad"
    elif "android" in ua:
        os_name = "Android"
    elif "windows" in ua:
        os_name = "Windows"
    elif "mac os" in ua or "macintosh" in ua:
        os_name = "macOS"
    elif "linux" in ua:
        os_name = "Linux"
    else:
        os_name = "Browser"

    if "edg/" in ua:
        br = "Edge"
    elif "opr/" in ua or "opera" in ua:
        br = "Opera"
    elif "firefox/" in ua:
        br = "Firefox"
    elif "chrome/" in ua or "crios/" in ua:
        br = "Chrome"
    elif "safari/" in ua:
        br = "Safari"
    else:
        br = "Web"
    return f"{os_name} / {br}"


def _is_trusted_admin_device(request: Request, current_admin: models.UserDB) -> bool:
    token = request.cookies.get(ADMIN_DEVICE_COOKIE)
    if not token:
        return False
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("type") != "admin_device":
            return False
        if payload.get("uid") != current_admin.id:
            return False
        if str(payload.get("sub", "")).lower() != str(current_admin.username or "").lower():
            return False
        cfg_ver = int(get_store_config().get("admin_session_version", 1) or 1)
        if int(payload.get("ver", 0) or 0) != cfg_ver:
            return False
        return True
    except JWTError:
        return False


def _bump_admin_session_version() -> int:
    cfg = get_store_config()
    new_ver = int(cfg.get("admin_session_version", 1) or 1) + 1
    save_store_config({"admin_session_version": new_ver})
    return new_ver


# Створюємо роутер
router = APIRouter(tags=["Admin"])


# ==========================================
# 🔐 БЕЗПЕЧНИЙ ВХІД В АДМІНКУ (TELEGRAM OTP + ДОВІРЕНИЙ ПРИСТРІЙ)
# ==========================================

@router.get("/api/admin/auth/status")
def admin_auth_status(request: Request, current_admin: models.UserDB = Depends(get_current_admin)):
    trusted = _is_trusted_admin_device(request, current_admin)
    tg_id = _get_admin_owner_tg_id(current_admin)
    masked = f"***{tg_id[-4:]}" if len(tg_id) >= 4 else ("***" if tg_id else "")
    pending = ADMIN_OTP_STORE.get(current_admin.id)
    has_pending = bool(pending and pending.get("expires_at", 0) > time.time())
    return {
        "authenticated": trusted,
        "has_telegram": bool(tg_id and TELEGRAM_BOT_TOKEN),
        "masked_chat_id": masked,
        "otp_pending": has_pending,
        "remember_days": ADMIN_DEVICE_TTL_DAYS,
    }


@router.post("/api/admin/auth/request-otp")
@limiter.limit("5/10minute")
def admin_request_otp(request: Request, current_admin: models.UserDB = Depends(get_current_admin)):
    tg_id = _get_admin_owner_tg_id(current_admin)
    if not TELEGRAM_BOT_TOKEN or not tg_id:
        raise HTTPException(
            status_code=400,
            detail="До адмін-акаунта не прив'язано особистий Telegram. Прив'яжіть його у профілі."
        )

    # Видаляємо попередній код у Telegram, якщо адмін натиснув "Надіслати ще раз"
    prev = ADMIN_OTP_STORE.get(current_admin.id)
    if prev and prev.get("tg_msg_id") and prev.get("tg_chat_id"):
        try:
            tg_session.post(
                f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/deleteMessage",
                json={"chat_id": prev["tg_chat_id"], "message_id": prev["tg_msg_id"]},
                timeout=4
            )
        except Exception:
            pass

    code = f"{secrets.randbelow(1000000):06d}"
    code_hash = hashlib.sha256(f"{SECRET_KEY}:{current_admin.id}:{code}".encode("utf-8")).hexdigest()

    client_ip = (
        request.headers.get("x-real-ip")
        or request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        or (request.client.host if request.client else "unknown")
    )
    device_hint = _parse_device_hint(request.headers.get("user-agent", ""))

    msg_text = (
        f"🔐 <b>Одноразовий PIN для входу в адмінку</b>\n\n"
        f"Код: <code>{code}</code>\n"
        f"⏱ Дійсний <b>5 хвилин</b> (одноразовий).\n"
        f"📱 Пристрій: <code>{escape_html(device_hint)}</code>\n"
        f"🌐 IP: <code>{escape_html(client_ip)}</code>\n\n"
        f"<i>Якщо це були не ви — проігноруйте повідомлення та змініть пароль у розділі «Безпека».</i>"
    )

    try:
        res = tg_session.post(
            f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage",
            json={"chat_id": tg_id, "text": msg_text, "parse_mode": "HTML"},
            timeout=10
        ).json()
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Не вдалося зв'язатися з Telegram: {str(e)}")

    if not res.get("ok"):
        raise HTTPException(
            status_code=502,
            detail="Бот не зміг надіслати код у ваш Telegram. Переконайтесь, що ви відкривали діалог з ботом (/start)."
        )

    ADMIN_OTP_STORE[current_admin.id] = {
        "code_hash": code_hash,
        "expires_at": time.time() + ADMIN_OTP_TTL_SECONDS,
        "attempts": 0,
        "tg_chat_id": tg_id,
        "tg_msg_id": res.get("result", {}).get("message_id"),
    }

    masked = f"***{tg_id[-4:]}" if len(tg_id) >= 4 else "***"
    return {"status": "sent", "expires_in": ADMIN_OTP_TTL_SECONDS, "masked_chat_id": masked}


@router.post("/api/admin/auth/verify-otp")
@limiter.limit("10/10minute")
def admin_verify_otp(
    request: Request,
    data: schemas.AdminOtpVerify,
    current_admin: models.UserDB = Depends(get_current_admin)
):
    clean_code = re.sub(r"\D", "", data.code or "")
    if len(clean_code) != 6:
        raise HTTPException(status_code=400, detail="Введіть 6-значний код із Telegram.")

    entry = ADMIN_OTP_STORE.get(current_admin.id)
    if not entry or entry.get("expires_at", 0) < time.time():
        ADMIN_OTP_STORE.pop(current_admin.id, None)
        raise HTTPException(status_code=400, detail="Термін дії коду закінчився. Запитайте новий код.")

    if entry.get("attempts", 0) >= ADMIN_OTP_MAX_ATTEMPTS:
        ADMIN_OTP_STORE.pop(current_admin.id, None)
        raise HTTPException(status_code=429, detail="Забагато невірних спроб. Запитайте новий код.")

    provided_hash = hashlib.sha256(f"{SECRET_KEY}:{current_admin.id}:{clean_code}".encode("utf-8")).hexdigest()
    if not hmac.compare_digest(provided_hash, entry["code_hash"]):
        entry["attempts"] = entry.get("attempts", 0) + 1
        left = max(0, ADMIN_OTP_MAX_ATTEMPTS - entry["attempts"])
        if left == 0:
            ADMIN_OTP_STORE.pop(current_admin.id, None)
            raise HTTPException(status_code=429, detail="Код анульовано через 5 помилок. Запитайте новий код.")
        raise HTTPException(status_code=401, detail=f"Невірний код! Залишилось спроб: {left}")

    # Успішна перевірка — миттєво видаляємо одноразовий код із пам'яті та з чату Telegram
    ADMIN_OTP_STORE.pop(current_admin.id, None)
    if TELEGRAM_BOT_TOKEN and entry.get("tg_msg_id") and entry.get("tg_chat_id"):
        try:
            tg_session.post(
                f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/deleteMessage",
                json={"chat_id": entry["tg_chat_id"], "message_id": entry["tg_msg_id"]},
                timeout=4
            )
        except Exception:
            pass

    cfg_ver = int(get_store_config().get("admin_session_version", 1) or 1)
    ttl = timedelta(days=ADMIN_DEVICE_TTL_DAYS) if data.remember_device else timedelta(hours=12)
    exp = datetime.utcnow() + ttl
    device_token = jwt.encode(
        {
            "type": "admin_device",
            "sub": current_admin.username,
            "uid": current_admin.id,
            "ver": cfg_ver,
            "exp": exp,
        },
        SECRET_KEY,
        algorithm=ALGORITHM
    )

    response = JSONResponse({
        "status": "authenticated",
        "remembered": bool(data.remember_device),
        "expires_at": exp.isoformat(),
    })
    cookie_kwargs = {
        "key": ADMIN_DEVICE_COOKIE,
        "value": device_token,
        "httponly": True,
        "secure": COOKIE_SECURE,
        "samesite": COOKIE_SAMESITE,
        "path": "/",
    }
    if data.remember_device:
        cookie_kwargs["max_age"] = ADMIN_DEVICE_TTL_DAYS * 24 * 3600
    response.set_cookie(**cookie_kwargs)
    return response


@router.post("/api/admin/auth/logout-device")
def admin_logout_device(current_admin: models.UserDB = Depends(get_current_admin)):
    response = JSONResponse({"status": "success", "message": "Доступ адмінки на цьому пристрої завершено."})
    response.delete_cookie(ADMIN_DEVICE_COOKIE, samesite=COOKIE_SAMESITE, secure=COOKIE_SECURE, path="/")
    return response


@router.post("/api/admin/auth/revoke-devices")
def admin_revoke_all_devices(current_admin: models.UserDB = Depends(get_current_admin)):
    _bump_admin_session_version()
    ADMIN_OTP_STORE.pop(current_admin.id, None)
    response = JSONResponse({"status": "success", "message": "Усі довірені пристрої скинуто. Потрібен повторний вхід через Telegram PIN."})
    response.delete_cookie(ADMIN_DEVICE_COOKIE, samesite=COOKIE_SAMESITE, secure=COOKIE_SECURE, path="/")
    return response


# ==========================================
# 👥 УПРАВЛІННЯ КОРИСТУВАЧАМИ
# ==========================================

@router.get("/api/admin/users")
def admin_get_all_users(db: Session = Depends(get_db), current_admin: models.UserDB = Depends(get_current_admin)):
    users = db.query(models.UserDB).order_by(models.UserDB.id.desc()).all()
    return [{"id": u.id, "username": u.username, "email": u.email, "balance": u.balance, "is_banned": u.is_banned,
             "ban_reason": u.ban_reason, "ip": u.registered_ip or "Невідомо", "referred_by": u.referred_by or "Ніхто",
             "referral_count": u.referral_count, "referral_earnings": u.referral_earnings} for u in users]


@router.post("/api/admin/users/{user_id}/balance")
def admin_update_user_balance(user_id: int, data: schemas.UserBalanceUpdate, db: Session = Depends(get_db),
                              current_admin: models.UserDB = Depends(get_current_admin)):
    user = db.query(models.UserDB).filter(models.UserDB.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Користувача не знайдено")

    old_balance = user.balance
    if data.action == "add":
        new_balance = float(user.balance) + float(data.amount)
        db.query(models.UserDB).filter(models.UserDB.id == user.id).update({"balance": new_balance},
                                                                           synchronize_session=False)
    elif data.action == "set":
        db.query(models.UserDB).filter(models.UserDB.id == user.id).update({"balance": float(data.amount)},
                                                                           synchronize_session=False)
    elif data.action == "reset":
        db.query(models.UserDB).filter(models.UserDB.id == user.id).update({"balance": 0.0}, synchronize_session=False)
    else:
        raise HTTPException(status_code=400, detail="Невідома дія")

    db.commit()

    user.balance = float(db.query(models.UserDB).filter(models.UserDB.id == user_id).first().balance)

    msg = f"Ваш баланс було оновлено адміністратором. Поточний баланс: ${user.balance:.2f}"
    db.add(models.NotificationDB(user_id=user.id, title="💳 Оновлення балансу", message=msg, type="info"))
    db.commit()
    return {"status": "success", "new_balance": user.balance, "old_balance": old_balance}


@router.post("/api/admin/users/{user_id}/ban")
def admin_ban_user(user_id: int, data: schemas.BanActionRequest, db: Session = Depends(get_db),
                   current_admin: models.UserDB = Depends(get_current_admin)):
    user = db.query(models.UserDB).filter(models.UserDB.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404)
    if user.id == current_admin.id:
        raise HTTPException(status_code=400, detail="Ви не можете забанити самого себе.")
    user.is_banned = True
    user.ban_reason = data.reason
    db.commit()
    return {"status": "success"}


@router.post("/api/admin/users/{user_id}/unban")
def admin_unban_user(user_id: int, db: Session = Depends(get_db),
                     current_admin: models.UserDB = Depends(get_current_admin)):
    user = db.query(models.UserDB).filter(models.UserDB.id == user_id).first()
    user.is_banned = False
    user.ban_reason = None
    db.commit()
    return {"status": "success"}


# ==========================================
# 🔔 СПОВІЩЕННЯ
# ==========================================

@router.post("/api/admin/notifications/send")
def admin_send_notification(data: schemas.AdminNotificationSend, db: Session = Depends(get_db),
                            current_admin: models.UserDB = Depends(get_current_admin)):
    if data.user_id:
        user = db.query(models.UserDB).filter(models.UserDB.id == data.user_id).first()
        if not user:
            raise HTTPException(status_code=404)
        db.add(models.NotificationDB(user_id=user.id, title=data.title, message=data.message, type=data.type))
        if user.telegram_chat_id and TELEGRAM_BOT_TOKEN:
            try:
                tg_session.post(f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage",
                              json={"chat_id": user.telegram_chat_id,
                                    "text": f"🔔 <b>{data.title}</b>\n\n{data.message}", "parse_mode": "HTML"})
            except Exception:
                pass
    else:
        users = db.query(models.UserDB).all()
        for u in users:
            db.add(models.NotificationDB(user_id=u.id, title=data.title, message=data.message, type=data.type))
            if u.telegram_chat_id and TELEGRAM_BOT_TOKEN:
                try:
                    tg_session.post(f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage",
                                  json={"chat_id": u.telegram_chat_id,
                                        "text": f"📢 <b>{data.title}</b>\n\n{data.message}", "parse_mode": "HTML"})
                except Exception:
                    pass
    db.commit()
    return {"status": "success"}


# ==========================================
# 💰 ЗАРПЛАТИ ВОРКЕРІВ
# ==========================================

@router.get("/api/admin/workers/accounting")
def get_workers_accounting(db: Session = Depends(get_db), current_admin: models.UserDB = Depends(get_current_admin)):
    workers = db.query(models.WorkerAccountingDB).all()
    return [{"worker_name": w.worker_name, "current_unpaid": w.current_unpaid, "total_paid": w.total_paid} for w in
            workers]


@router.post("/api/admin/workers/pay_all")
def pay_worker_all(data: schemas.WorkerPayRequest, db: Session = Depends(get_db),
                   current_admin: models.UserDB = Depends(get_current_admin)):
    worker_acc = db.query(models.WorkerAccountingDB).filter(models.WorkerAccountingDB.worker_name == data.worker_name).first()
    if not worker_acc:
        raise HTTPException(status_code=404, detail="Адміна не знайдено")
    worker_acc.total_paid += worker_acc.current_unpaid
    worker_acc.current_unpaid = 0.0
    db.commit()
    return {"status": "success", "message": f"Виплату для {data.worker_name} успішно зафіксовано!"}


# ==========================================
# 🔐 БЕЗПЕКА АДМІНА: ЗМІНА ПАРОЛЯ
# ==========================================

@router.post("/api/admin/change-password")
@limiter.limit("3/hour")  # ← максимум 3 спроби на годину
def admin_change_password(
    request: Request,
    data: schemas.AdminChangePassword,
    db: Session = Depends(get_db),
    current_admin: models.UserDB = Depends(get_current_admin)
):
    # 1. Перевірка що паролі збігаються
    if data.new_password != data.confirm_password:
        raise HTTPException(status_code=400, detail="Новий пароль та підтвердження не збігаються")

    # 2. Мінімальна довжина для адміна — 12 символів
    if len(data.new_password) < 12:
        raise HTTPException(status_code=400, detail="Пароль адміна має бути мінімум 12 символів")

    # 3. Верифікація старого пароля
    if not bcrypt.checkpw(data.old_password.encode('utf-8'), current_admin.password_hash.encode('utf-8')):
        raise HTTPException(status_code=401, detail="Невірний поточний пароль")

    # 4. Хешуємо та зберігаємо новий пароль + скидаємо всі довірені адмін-пристрої
    new_hash = bcrypt.hashpw(data.new_password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    current_admin.password_hash = new_hash
    db.commit()
    _bump_admin_session_version()

    # 5. Відповідь — фронтенд повинен виконати logout
    response = JSONResponse({"status": "success", "message": "Пароль успішно змінено! Виконується вихід з усіх пристроїв."})
    # Інвалідуємо поточні cookies (logout з усіх пристроїв)
    response.delete_cookie("access_token", samesite=COOKIE_SAMESITE, secure=COOKIE_SECURE)
    response.delete_cookie("refresh_token", samesite=COOKIE_SAMESITE, secure=COOKIE_SECURE)
    response.delete_cookie(ADMIN_DEVICE_COOKIE, samesite=COOKIE_SAMESITE, secure=COOKIE_SECURE, path="/")
    return response


# ==========================================
# 📊 ЧЕСНА ФІНАНСОВА СТАТИСТИКА ТА P&L (DASHBOARD)
# ==========================================

def _is_balance_payment_method(pm: str) -> bool:
    pm_lower = str(pm or "").lower()
    return any(w in pm_lower for w in ["balance", "wallet", "з балансу", "from balance", "гаманець", "coins", "баланс"])


def _classify_order(order: models.OrderDB, ref_by_order: dict, cb_settings, default_tiers):
    import json
    from routers.orders import calculate_order_reward

    try:
        items = json.loads(order.cart_data or "[]")
        if not isinstance(items, list):
            items = []
    except Exception:
        items = []

    is_topup = any(isinstance(i, dict) and i.get("type") == "topup" for i in items)
    is_telegram = any(
        isinstance(i, dict) and (i.get("type") == "telegram_fast_buy" or i.get("_tg_chat_id"))
        for i in items
    )
    channel = "telegram" if is_telegram else "website"

    # Визначення категорії товару
    category = "other"
    if is_topup:
        category = "topup"
    else:
        for it in items:
            if not isinstance(it, dict):
                continue
            if it.get("_meta_promo") or it.get("_meta_cashback") or it.get("_tg_referred_by"):
                continue
            t = str(it.get("type") or "").lower()
            ig = str(it.get("item_group") or "").lower()
            if t in ["account", "acc"] or ig == "acc":
                category = "account"
                break
            if t in ["rss", "resources"] or ig == "res":
                category = "resources"
                break
            if t in ["gems", "gem"] or ig == "gem":
                category = "gems"
                break
            if t in ["special", "other", "oth"] or ig == "oth":
                category = "other"
                break

    total_val = float(order.total or 0)
    gross_profit_val = float(order.profit or 0) if not is_topup else 0.0
    ref_cost = float(ref_by_order.get(order.id, 0.0))

    # Кешбек: беремо точне записане значення (_meta_cashback), або оцінюємо для історичних замовлень з балансу
    cb_cost = 0.0
    recorded_cb = [
        float(i.get("amount", 0) or 0)
        for i in items
        if isinstance(i, dict) and i.get("_meta_cashback")
    ]
    if recorded_cb:
        cb_cost = sum(recorded_cb)
    elif (
        order.status == "completed"
        and not is_topup
        and getattr(order, "is_reward_credited", False)
        and _is_balance_payment_method(order.payment_method)
    ):
        has_guild_promo = any(
            isinstance(i, dict) and i.get("_meta_promo") and "guild" in str(i.get("promo_code", "")).lower()
            for i in items
        )
        if not has_guild_promo:
            try:
                base_tier = default_tiers[0] if default_tiers else {}
                tier_pcts = {
                    "rss": base_tier.get("rss"),
                    "gems": base_tier.get("gems"),
                    "other": base_tier.get("other"),
                    "account": base_tier.get("account"),
                }
                cb_cost = float(calculate_order_reward(
                    items, total_val, cb_settings,
                    default_pct=0.0, override_category_percents=tier_pcts
                ) or 0.0)
            except Exception:
                cb_cost = 0.0

    net_profit_val = round(gross_profit_val - cb_cost - ref_cost, 2) if not is_topup else 0.0

    # Список товарних назв для топу продажів
    product_names = []
    if not is_topup:
        for it in items:
            if not isinstance(it, dict):
                continue
            if it.get("_meta_promo") or it.get("_meta_cashback") or it.get("_tg_referred_by"):
                continue
            name = (it.get("product") or {}).get("name") or (it.get("product") or {}).get("title")
            if name and not str(name).startswith("🎁") and not str(name).startswith("🏷️") and not str(name).startswith("💳"):
                qty = max(1, int(it.get("quantity", 1) or 1))
                product_names.append((str(name), qty))

    return {
        "order": order,
        "is_topup": is_topup,
        "channel": channel,
        "category": category,
        "total": total_val,
        "gross_profit": gross_profit_val,
        "cashback_cost": round(cb_cost, 2),
        "referral_cost": round(ref_cost, 2),
        "net_profit": net_profit_val,
        "products": product_names,
    }


def _pct_delta(curr: float, prev: float):
    if prev <= 0:
        return 100.0 if curr > 0 else 0.0
    return round(((curr - prev) / prev) * 100.0, 1)


@router.get("/api/admin/margin-audit")
def admin_get_margin_audit(db: Session = Depends(get_db), current_admin: models.UserDB = Depends(get_current_admin)):
    """Аудит маржі та беззбитковості кожного товару з урахуванням усіх рангів кешбеку та рефералки."""
    from services.margin_audit import compute_margin_audit
    return compute_margin_audit(db)


@router.get("/api/admin/dashboard/stats")
def admin_get_dashboard_stats(
    period: str = "7d",
    db: Session = Depends(get_db),
    current_admin: models.UserDB = Depends(get_current_admin)
):
    """Чесна P&L статистика для дашборду адміна без подвійного обліку topup."""
    import json
    from routers.products import DEFAULT_CASHBACK_TIERS

    now = datetime.utcnow()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

    period_key = (period or "7d").lower()
    if period_key == "today":
        period_start = today_start
        prev_start = today_start - timedelta(days=1)
        prev_end = today_start
        chart_days = 7
    elif period_key == "30d":
        period_start = today_start - timedelta(days=29)
        prev_start = period_start - timedelta(days=30)
        prev_end = period_start
        chart_days = 30
    elif period_key == "month":
        period_start = today_start.replace(day=1)
        prev_end = period_start
        prev_month_last = period_start - timedelta(days=1)
        prev_start = prev_month_last.replace(day=1)
        chart_days = max(1, (today_start - period_start).days + 1)
    elif period_key == "all":
        period_start = None
        prev_start = None
        prev_end = None
        chart_days = 14
    else:
        period_key = "7d"
        period_start = today_start - timedelta(days=6)
        prev_start = period_start - timedelta(days=7)
        prev_end = period_start
        chart_days = 7

    all_orders = db.query(models.OrderDB).all()
    all_users = db.query(models.UserDB).all()
    ref_rewards = db.query(models.ReferralRewardDB).all()
    cb_settings = db.query(models.CashbackSettingsDB).first()

    tiers = DEFAULT_CASHBACK_TIERS
    if cb_settings and cb_settings.tiers:
        try:
            parsed_tiers = json.loads(cb_settings.tiers)
            if isinstance(parsed_tiers, list) and parsed_tiers:
                tiers = parsed_tiers
        except Exception:
            pass

    ref_by_order = {}
    for rr in ref_rewards:
        if rr.order_id:
            ref_by_order[rr.order_id] = ref_by_order.get(rr.order_id, 0.0) + float(rr.amount or 0)

    classified_all = [_classify_order(o, ref_by_order, cb_settings, tiers) for o in all_orders]
    completed_all = [c for c in classified_all if c["order"].status == "completed"]
    sales_completed_all = [c for c in completed_all if not c["is_topup"]]
    topups_completed_all = [c for c in completed_all if c["is_topup"]]

    def _in_range(c, start_dt, end_dt=None):
        dt = c["order"].created_at
        if not dt:
            return start_dt is None
        if start_dt is not None and dt < start_dt:
            return False
        if end_dt is not None and dt >= end_dt:
            return False
        return True

    def _aggregate_pnl(rows_completed):
        sales = [c for c in rows_completed if not c["is_topup"]]
        topups = [c for c in rows_completed if c["is_topup"]]
        gross_sales = round(sum(c["total"] for c in sales), 2)
        topup_inflow = round(sum(c["total"] for c in topups), 2)
        gross_profit = round(sum(c["gross_profit"] for c in sales), 2)
        cashback_cost = round(sum(c["cashback_cost"] for c in sales), 2)
        referral_cost = round(sum(c["referral_cost"] for c in sales), 2)
        net_profit = round(gross_profit - cashback_cost - referral_cost, 2)
        margin_pct = round((net_profit / gross_sales) * 100.0, 1) if gross_sales > 0 else 0.0
        aov = round(gross_sales / len(sales), 2) if sales else 0.0
        return {
            "gross_sales": gross_sales,
            "topup_inflow": topup_inflow,
            "gross_profit": gross_profit,
            "cashback_cost": cashback_cost,
            "referral_cost": referral_cost,
            "net_profit": net_profit,
            "margin_pct": margin_pct,
            "avg_order_value": aov,
            "sales_orders": len(sales),
            "topup_orders": len(topups),
        }

    period_completed = [c for c in completed_all if _in_range(c, period_start)]
    pnl_period = _aggregate_pnl(period_completed)
    pnl_all = _aggregate_pnl(completed_all)
    today_completed = [c for c in completed_all if _in_range(c, today_start)]
    pnl_today = _aggregate_pnl(today_completed)

    deltas = None
    if prev_start is not None:
        prev_completed = [c for c in completed_all if _in_range(c, prev_start, prev_end)]
        pnl_prev = _aggregate_pnl(prev_completed)
        deltas = {
            "sales_pct": _pct_delta(pnl_period["gross_sales"], pnl_prev["gross_sales"]),
            "net_profit_pct": _pct_delta(pnl_period["net_profit"], pnl_prev["net_profit"]),
            "orders_pct": _pct_delta(pnl_period["sales_orders"], pnl_prev["sales_orders"]),
            "topup_pct": _pct_delta(pnl_period["topup_inflow"], pnl_prev["topup_inflow"]),
        }

    # --- Денний графік для обраного періоду ---
    daily_chart = []
    for i in range(chart_days - 1, -1, -1):
        d_start = today_start - timedelta(days=i)
        d_end = d_start + timedelta(days=1)
        day_rows = [c for c in completed_all if _in_range(c, d_start, d_end)]
        day_pnl = _aggregate_pnl(day_rows)
        daily_chart.append({
            "date": d_start.strftime("%d.%m"),
            "iso_date": d_start.strftime("%Y-%m-%d"),
            "day": d_start.strftime("%a"),
            "revenue": day_pnl["gross_sales"],
            "profit": day_pnl["net_profit"],
            "gross_profit": day_pnl["gross_profit"],
            "topups": day_pnl["topup_inflow"],
            "cashback": day_pnl["cashback_cost"],
            "referrals": day_pnl["referral_cost"],
            "orders": day_pnl["sales_orders"],
        })

    # --- Розбивка по категоріях (за обраний період, без topup) ---
    cat_labels = {
        "resources": "Ресурси (RSS)",
        "gems": "Сапфіри (Gems)",
        "account": "Акаунти",
        "other": "Інші послуги",
    }
    by_category_map = {k: {"key": k, "label": lbl, "revenue": 0.0, "net_profit": 0.0, "orders": 0} for k, lbl in cat_labels.items()}
    by_channel = {
        "website": {"label": "Сайт / WebApp", "revenue": 0.0, "net_profit": 0.0, "orders": 0},
        "telegram": {"label": "Telegram Бот", "revenue": 0.0, "net_profit": 0.0, "orders": 0},
    }
    product_counts = {}

    for c in period_completed:
        if c["is_topup"]:
            continue
        cat_k = c["category"] if c["category"] in by_category_map else "other"
        by_category_map[cat_k]["revenue"] = round(by_category_map[cat_k]["revenue"] + c["total"], 2)
        by_category_map[cat_k]["net_profit"] = round(by_category_map[cat_k]["net_profit"] + c["net_profit"], 2)
        by_category_map[cat_k]["orders"] += 1

        ch_k = c["channel"]
        by_channel[ch_k]["revenue"] = round(by_channel[ch_k]["revenue"] + c["total"], 2)
        by_channel[ch_k]["net_profit"] = round(by_channel[ch_k]["net_profit"] + c["net_profit"], 2)
        by_channel[ch_k]["orders"] += 1

        for pname, qty in c["products"]:
            product_counts[pname] = product_counts.get(pname, 0) + qty

    by_category = sorted(by_category_map.values(), key=lambda x: x["revenue"], reverse=True)
    top_products = sorted(product_counts.items(), key=lambda x: x[1], reverse=True)[:5]

    # --- Операційні показники ---
    active_statuses = {"new", "awaiting_payment", "paid_processing", "processing", "delivered"}
    active_orders_count = sum(1 for o in all_orders if o.status in active_statuses)
    new_orders_count = sum(1 for o in all_orders if o.status in {"new", "awaiting_payment"})
    processing_orders_count = sum(1 for o in all_orders if o.status in {"paid_processing", "processing", "delivered"})
    today_all_orders = sum(1 for o in all_orders if o.created_at and o.created_at >= today_start)

    client_balance_liability = round(sum(float(u.balance or 0) for u in all_users), 2)

    promo_list = db.query(models.PromoCodeDB).all()
    total_promo_uses = sum(p.current_uses or 0 for p in promo_list)
    active_promos = sum(1 for p in promo_list if p.is_active)

    recent_classified = sorted(classified_all, key=lambda c: c["order"].id, reverse=True)[:8]

    return {
        "period": period_key,
        "pnl": pnl_period,
        "deltas": deltas,
        "all_time_pnl": pnl_all,
        "client_balance_liability": client_balance_liability,
        "by_category": by_category,
        "by_channel": by_channel,
        "overview": {
            "total_revenue": pnl_all["gross_sales"],
            "total_profit": pnl_all["net_profit"],
            "gross_profit": pnl_all["gross_profit"],
            "topup_inflow": pnl_all["topup_inflow"],
            "total_orders": len(all_orders),
            "completed_orders": len(sales_completed_all),
            "completed_topups": len(topups_completed_all),
            "active_orders": active_orders_count,
            "new_orders": new_orders_count,
            "processing_orders": processing_orders_count,
            "total_users": len(all_users),
            "total_promo_uses": total_promo_uses,
            "active_promos": active_promos,
        },
        "today": {
            "revenue": pnl_today["gross_sales"],
            "profit": pnl_today["net_profit"],
            "topups": pnl_today["topup_inflow"],
            "orders": today_all_orders,
            "completed": pnl_today["sales_orders"],
        },
        "daily_chart": daily_chart,
        "top_products": [{"name": name, "count": count} for name, count in top_products],
        "recent_orders": [
            {
                "id": c["order"].id,
                "total": c["order"].total,
                "profit": f"{c['net_profit']:.2f}" if not c["is_topup"] else "0.00",
                "status": c["order"].status,
                "payment_method": c["order"].payment_method,
                "is_topup": c["is_topup"],
                "channel": c["channel"],
                "created_at": c["order"].created_at.strftime("%d.%m %H:%M") if c["order"].created_at else "—",
            }
            for c in recent_classified
        ],
    }