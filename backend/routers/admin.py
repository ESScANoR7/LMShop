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
# 📊 СТАТИСТИКА ДАШБОРДУ (DASHBOARD)
# ==========================================

@router.get("/api/admin/dashboard/stats")
def admin_get_dashboard_stats(db: Session = Depends(get_db), current_admin: models.UserDB = Depends(get_current_admin)):
    """Повна статистика для дашборду адміна."""
    now = datetime.utcnow()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=6)

    # --- Загальні метрики ---
    all_orders = db.query(models.OrderDB).all()
    completed_orders = [o for o in all_orders if o.status == "completed"]
    new_orders = [o for o in all_orders if o.status == "new"]
    processing_orders = [o for o in all_orders if o.status == "processing"]

    total_revenue = sum(float(o.total or 0) for o in completed_orders)
    total_profit = sum(float(o.profit or 0) for o in completed_orders)

    # --- Метрики за сьогодні ---
    today_orders = [o for o in completed_orders if o.created_at and o.created_at >= today_start]
    today_revenue = sum(float(o.total or 0) for o in today_orders)
    today_profit = sum(float(o.profit or 0) for o in today_orders)

    # --- Нові замовлення за сьогодні (всі статуси) ---
    today_all_orders = [o for o in all_orders if o.created_at and o.created_at >= today_start]

    # --- Користувачі ---
    total_users = db.query(models.UserDB).count()
    today_users = db.query(models.UserDB).count()  # спрощено, якщо немає created_at у UserDB

    # --- Графік продажів за останні 7 днів ---
    daily_revenue = []
    for i in range(6, -1, -1):
        day_start = today_start - timedelta(days=i)
        day_end = day_start + timedelta(days=1)
        day_orders = [o for o in completed_orders if o.created_at and day_start <= o.created_at < day_end]
        day_rev = sum(float(o.total or 0) for o in day_orders)
        day_prof = sum(float(o.profit or 0) for o in day_orders)
        daily_revenue.append({
            "date": day_start.strftime("%d.%m"),
            "day": day_start.strftime("%a"),
            "revenue": round(day_rev, 2),
            "profit": round(day_prof, 2),
            "orders": len(day_orders)
        })

    # --- Топ товарів (аналіз cart_data) ---
    import json
    product_counts = {}
    for order in completed_orders:
        try:
            items = json.loads(order.cart_data or "[]")
            for item in items:
                if isinstance(item, dict):
                    name = item.get("product", {}).get("name") or item.get("product", {}).get("title")
                    if name and not name.startswith("🎁") and not name.startswith("🏷️"):
                        product_counts[name] = product_counts.get(name, 0) + 1
        except Exception:
            pass

    top_products = sorted(product_counts.items(), key=lambda x: x[1], reverse=True)[:5]

    # --- Промокоди ---
    promo_list = db.query(models.PromoCodeDB).all()
    total_promo_uses = sum(p.current_uses or 0 for p in promo_list)
    active_promos = sum(1 for p in promo_list if p.is_active)

    return {
        "overview": {
            "total_revenue": round(total_revenue, 2),
            "total_profit": round(total_profit, 2),
            "total_orders": len(all_orders),
            "completed_orders": len(completed_orders),
            "new_orders": len(new_orders),
            "processing_orders": len(processing_orders),
            "total_users": total_users,
            "total_promo_uses": total_promo_uses,
            "active_promos": active_promos,
        },
        "today": {
            "revenue": round(today_revenue, 2),
            "profit": round(today_profit, 2),
            "orders": len(today_all_orders),
            "completed": len(today_orders),
        },
        "daily_chart": daily_revenue,
        "top_products": [{"name": name, "count": count} for name, count in top_products],
        "recent_orders": [
            {
                "id": o.id,
                "total": o.total,
                "profit": o.profit,
                "status": o.status,
                "payment_method": o.payment_method,
                "created_at": o.created_at.strftime("%d.%m %H:%M") if o.created_at else "—",
            }
            for o in sorted(all_orders, key=lambda x: x.id, reverse=True)[:8]
        ],
    }