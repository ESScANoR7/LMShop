import os
import json
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from datetime import datetime, timedelta
from jose import JWTError, jwt
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import HTTPBearer
from sqlalchemy.orm import Session
from dotenv import load_dotenv

from database import get_db
import models

# Завантажуємо змінні середовища
load_dotenv()

SECRET_KEY = os.getenv("JWT_SECRET_KEY")
if not SECRET_KEY:
    raise ValueError("JWT_SECRET_KEY must be set in .env file")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", 1440))
FRONTEND_URL = os.getenv("VITE_FRONTEND_URL", "http://localhost:5173")
COOKIE_SECURE = FRONTEND_URL.startswith("https://")
COOKIE_SAMESITE = "none" if COOKIE_SECURE else "lax"

from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)
security_scheme = HTTPBearer()

# ==========================================
# ⚙️ РОБОТА З КОНФІГОМ МАГАЗИНУ (ОФЛАЙН РЕЖИМ)
# ==========================================
STORE_CONFIG_FILE = "store_config.json"

DEFAULT_STORE_CONFIG = {
    "is_offline": False,
    "offline_categories": ["resources", "gems", "account", "other", "topup"],
    "offline_message": "🌙 Магазин зараз в офлайн-режимі. Оператор відпочиває. Створення замовлень тимчасово призупинено, але ви можете вільно переглядати каталог товарів!",
    "offline_message_tg": "🌙 Оператор зараз офлайн (відпочиває). Оформлення замовлень тимчасово призупинено. Спробуйте пізніше або залиште повідомлення у підтримку!",
    "block_orders": True,
    "usd_to_uah_rate": 41.5,
    "allow_auto_rss_offline": True,
    "auto_rss_dry_run": False,
    "admin_session_version": 1,
    "home_hero_account_id": None,
    "home_featured_account_ids": []
}

PUBLIC_STORE_CONFIG_KEYS = (
    "is_offline",
    "offline_categories",
    "offline_message",
    "offline_message_tg",
    "block_orders",
    "usd_to_uah_rate",
    "allow_auto_rss_offline",
    "home_hero_account_id",
    "home_featured_account_ids",
)

def get_store_config():
    if not os.path.exists(STORE_CONFIG_FILE):
        return DEFAULT_STORE_CONFIG.copy()
    try:
        with open(STORE_CONFIG_FILE, "r", encoding="utf-8") as f:
            cfg = json.load(f)
            merged = DEFAULT_STORE_CONFIG.copy()
            merged.update(cfg)
            return merged
    except Exception:
        return DEFAULT_STORE_CONFIG.copy()

def get_public_store_config():
    cfg = get_store_config()
    return {k: cfg.get(k, DEFAULT_STORE_CONFIG.get(k)) for k in PUBLIC_STORE_CONFIG_KEYS}

def save_store_config(config):
    existing = get_store_config()
    existing.update(config)
    with open(STORE_CONFIG_FILE, "w", encoding="utf-8") as f:
        json.dump(existing, f, ensure_ascii=False, indent=4)

def check_cart_blocked_by_offline(cart_items, payment_method: str = None, db: Session = None):
    """
    Перевіряє чи кошик містить товари з категорій, що зараз в офлайні.
    Якщо увімкнено allow_auto_rss_offline і оплата йде з балансу (монетами) за авто-ресурси,
    які мають активні ключі — такі товари працюють 24/7 навіть в офлайн-режимі!
    Повертає (is_blocked: bool, reason: str)
    """
    cfg = get_store_config()
    if not cfg.get("is_offline"):
        return False, ""

    if not cfg.get("block_orders", True):
        return False, ""

    offline_cats = cfg.get("offline_categories", [])
    msg = cfg.get("offline_message") or "🌙 Замовлення тимчасово призупинено. Оператор офлайн."

    allow_auto_offline = bool(cfg.get("allow_auto_rss_offline", True))
    pm_lower = str(payment_method or "").strip().lower()
    is_balance_pay = any(
        w in pm_lower for w in ["balance", "wallet", "з балансу", "from balance", "гаманець", "coins", "баланс"]
    )

    # Ледачий кеш авто-паків, якщо передано db
    auto_rss_available_ids = set()
    if allow_auto_offline and is_balance_pay and db is not None:
        try:
            from sqlalchemy import func as _sa_func
            stock_rows = (
                db.query(
                    models.AutoRssKeyDB.resource_id,
                    _sa_func.coalesce(_sa_func.sum(models.AutoRssKeyDB.remaining_uses), 0),
                )
                .filter(
                    models.AutoRssKeyDB.resource_id.isnot(None),
                    models.AutoRssKeyDB.is_active == True,
                    models.AutoRssKeyDB.remaining_uses > 0,
                )
                .group_by(models.AutoRssKeyDB.resource_id)
                .all()
            )
            stock_map = {int(rid): int(cnt or 0) for rid, cnt in stock_rows if rid is not None}
            for r in db.query(models.ResourceDB).filter(models.ResourceDB.auto_delivery_enabled == True).all():
                if stock_map.get(r.id, 0) > 0:
                    auto_rss_available_ids.add(r.id)
        except Exception:
            pass

    cat_map = {
        "rss": "resources",
        "resources": "resources",
        "gem": "gems",
        "gems": "gems",
        "account": "account",
        "acc": "account",
        "special": "other",
        "other": "other",
        "oth": "other",
        "topup": "topup",
        "balance": "topup",
        "coins": "topup"
    }

    cat_names_ua = {
        "resources": "Ресурси",
        "gems": "Сапфіри (Gems)",
        "account": "Акаунти",
        "other": "Інші товари та послуги",
        "topup": "Поповнення балансу"
    }

    for item in cart_items:
        raw_type = ""
        prod_obj = {}
        item_id = None
        if isinstance(item, dict):
            raw_type = item.get("type", "")
            prod_obj = item.get("product") if isinstance(item.get("product"), dict) else {}
            item_id = item.get("id") or prod_obj.get("id")
        elif hasattr(item, "type"):
            raw_type = getattr(item, "type", "")

        mapped_cat = cat_map.get(raw_type, "other")

        # 24/7 автодоставка ресурсів за монети працює навіть коли магазин в офлайні
        if mapped_cat == "resources" and allow_auto_offline and is_balance_pay:
            try:
                rid_int = int(item_id) if item_id is not None else None
            except (ValueError, TypeError):
                rid_int = None
            if rid_int and rid_int in auto_rss_available_ids:
                continue

        if not offline_cats:
            return True, msg

        if mapped_cat in offline_cats:
            cat_name = cat_names_ua.get(mapped_cat, mapped_cat)
            return True, f"{msg}\n(Категорія «{cat_name}» зараз офлайн)"

    return False, ""

def check_telegram_offline(item_group: str = None, is_uk: bool = True):
    """
    Перевіряє чи замовлення через Telegram дозволено зараз.
    item_group: 'acc', 'gem', 'res', 'oth', 'topup', 'coins' тощо.
    Повертає (is_blocked: bool, message: str)
    """
    cfg = get_store_config()
    if not cfg.get("is_offline"):
        return False, ""

    if not cfg.get("block_orders", True):
        return False, ""

    offline_cats = cfg.get("offline_categories", [])
    msg = cfg.get("offline_message_tg") or cfg.get("offline_message") or (
        "🌙 Оператор зараз офлайн. Оформлення замовлень тимчасово призупинено. Спробуйте пізніше!"
        if is_uk else
        "🌙 The operator is currently offline. Order placement is temporarily paused. Please try again later!"
    )

    if not offline_cats:
        return True, msg

    group_map = {
        "res": "resources",
        "resources": "resources",
        "gem": "gems",
        "gems": "gems",
        "acc": "account",
        "account": "account",
        "oth": "other",
        "other": "other",
        "coins": "topup",
        "topup": "topup"
    }

    mapped = group_map.get(item_group, "other")
    if mapped in offline_cats or item_group is None:
        return True, msg

    return False, ""


# ==========================================
# 🔐 СИСТЕМА JWT ТОКЕНІВ ТА АВТОРИЗАЦІЯ
# ==========================================
def create_access_token(data: dict, expires_delta: timedelta = None):
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta if expires_delta else timedelta(minutes=15))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def create_refresh_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(days=7)
    to_encode.update({"exp": expire, "type": "refresh"})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def create_reset_token(email: str, password_hash: str):
    expire = datetime.utcnow() + timedelta(minutes=30)
    to_encode = {"sub": email, "exp": expire, "type": "reset", "secret": password_hash[-10:]}
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def send_reset_email(to_email: str, reset_link: str):
    smtp_server = os.getenv("SMTP_SERVER", "smtp.gmail.com")
    smtp_port = int(os.getenv("SMTP_PORT", 465))
    smtp_user = os.getenv("SMTP_USER")
    smtp_password = os.getenv("SMTP_PASSWORD")

    if not smtp_user or not smtp_password:
        print("ПОМИЛКА: Не налаштовано SMTP_USER або SMTP_PASSWORD в .env")
        return

    msg = MIMEMultipart("alternative")
    msg["Subject"] = "Password Reset - LORDS SHOP"
    msg["From"] = f"LORDS SHOP <{smtp_user}>"
    msg["To"] = to_email

    html_content = f"""
    <html>
      <body style="font-family: Arial, sans-serif; background-color: #09090b; color: #fff; padding: 20px;">
        <div style="max-width: 500px; margin: 0 auto; background-color: #18181b; padding: 30px; border-radius: 15px; border: 1px solid #7f1d1d;">
          <h2 style="color: #ef4444; text-align: center;">Password Reset / Відновлення пароля</h2>
          <p style="color: #d4d4d8;">You received this email because of a password reset request.</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="{reset_link}" style="background-color: #dc2626; color: white; padding: 14px 30px; text-decoration: none; border-radius: 10px; font-weight: bold; font-size: 16px; border: 1px solid #f87171;">Reset Password</a>
          </div>
          <p style="color: #71717a; font-size: 12px; text-align: center;">Valid for 30 minutes.</p>
        </div>
      </body>
    </html>
    """
    msg.attach(MIMEText(html_content, "html"))

    try:
        with smtplib.SMTP_SSL(smtp_server, smtp_port) as server:
            server.login(smtp_user, smtp_password)
            server.sendmail(smtp_user, to_email, msg.as_string())
    except Exception as e:
        print(f"Помилка відправки листа: {e}")

def escape_html(text: str) -> str:
    if not text:
        return ""
    return str(text).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def format_tg_price(amount_usd, include_sign: bool = False) -> str:
    """
    Форматує ціну одночасно в USD та UAH за актуальним курсом usd_to_uah_rate з налаштувань магазину.
    Наприклад: "$10.00 / 415 ₴" або "+$1.50 / 62.25 ₴"
    """
    try:
        val = float(amount_usd or 0.0)
    except (ValueError, TypeError):
        val = 0.0

    cfg = get_store_config()
    try:
        rate = float(cfg.get("usd_to_uah_rate") or 41.5)
        if rate <= 0:
            rate = 41.5
    except (ValueError, TypeError):
        rate = 41.5

    sign = "+" if (include_sign and val > 0) else ("-" if val < 0 else "")
    abs_val = abs(val)
    uah_val = round(abs_val * rate, 2)
    if uah_val == int(uah_val):
        uah_str = f"{int(uah_val):,}".replace(",", " ")
    else:
        uah_str = f"{uah_val:,.2f}".replace(",", " ")
    return f"{sign}${abs_val:.2f} / {uah_str} ₴"

def check_is_admin(username: str) -> bool:
    allowed_admins = [name.strip().lower() for name in os.getenv("VITE_ADMIN_USERNAMES", "admin").split(',')]
    return username.lower() in allowed_admins

def get_current_admin(request: Request, db: Session = Depends(get_db)):
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("authorization") or request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header.split(" ")[1]

    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Токен доступу відсутній")

    credentials_exception = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Не вдалося валідувати токен")

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("username")
        user_id: str = payload.get("sub")
        if username is None or user_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    if not check_is_admin(username):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Ви не адмін")

    db_user = db.query(models.UserDB).filter(models.UserDB.id == int(user_id)).first()
    if not db_user or db_user.is_banned:
        raise HTTPException(status_code=403, detail="Доступ заблоковано.")
    return db_user

def get_current_user(request: Request, db: Session = Depends(get_db)):
    credentials_exception = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                                          detail="Не вдалося валідувати токен", headers={"WWW-Authenticate": "Bearer"})
    token = request.cookies.get("access_token")

    if not token:
        auth_header = request.headers.get("authorization") or request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header[7:]
        else:
            raise credentials_exception

    if not token:
        raise credentials_exception

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    db_user = db.query(models.UserDB).filter(models.UserDB.id == int(user_id)).first()
    if not db_user or db_user.is_banned:
        raise HTTPException(status_code=401, detail="Користувача не знайдено або заблоковано")
    return db_user


def get_current_user_optional(request: Request, db: Session = Depends(get_db)):
    """Те саме що get_current_user, але повертає None якщо токен відсутній/невалідний (для гостей)."""
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("authorization") or request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        return None
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            return None
    except JWTError:
        return None
    db_user = db.query(models.UserDB).filter(models.UserDB.id == int(user_id)).first()
    if not db_user or db_user.is_banned:
        return None
    return db_user


# ==========================================
# 🚀 ГЕНЕРАТОРИ КРАСИВИХ ПОВІДОМЛЕНЬ TELEGRAM
# ==========================================
def format_item_details(item):
    msg = ""
    account_id = item.get("product", {}).get("id") if item.get("type") == "account" else None
    if account_id:
        msg += f"   🆔 <b>ID Акаунта:</b> <code>#{escape_html(str(account_id))}</code>\n"

    if "userData" in item:
        for k, v in item["userData"].items():
            if v is None or str(v).strip() == "":
                continue
            if k == 'amount' and item.get('type') != 'gems':
                continue
            key_name = {"rssData": "Дані (Гільдія/Нік/Координати)", "nickname": "Нікнейм", "guild": "Гільдія", "coords": "Координати", "coordinates": "Координати",
                        "might": "Міць", "amount": "Кількість", "itemToBuy": "Товари", "details": "Додатково"}.get(k, k.capitalize())

            if isinstance(v, list):
                if not v: continue
                msg += f"   🔸 {key_name}:\n"
                for li in v:
                    msg += f"      🔹 {escape_html(str(li))}\n"
            else:
                msg += f"   🔸 {key_name}: <code>{escape_html(str(v))}</code>\n"
    return msg

def generate_filtered_order_text(db, db_order, status="new", filter_type="general"):
    try:
        cart = json.loads(db_order.cart_data)
    except Exception:
        cart = []

    if filter_type == "accounts":
        filtered_cart = [item for item in cart if item.get("type") == "account"]
    else:
        filtered_cart = [item for item in cart if
                         item.get("type") != "account" and item.get("type") != "topup" and not item.get("_meta_promo")]

    if not filtered_cart:
        return None

    user_model = db.query(models.UserDB).filter(models.UserDB.id == db_order.user_id).first() if db_order.user_id else None
    buyer_name = escape_html(user_model.username) if user_model else 'Гість'

    if status == "awaiting_payment":
        msg = f"<b>ОЧІКУЄ ОПЛАТИ #{db_order.id}</b>\n\n"
    else:
        msg = f"<b>НОВЕ ЗАМОВЛЕННЯ #{db_order.id}</b>\n\n"

    msg += f"💳 <b>Оплата:</b> {'З БАЛАНСУ' if db_order.payment_method == 'balance' else escape_html(db_order.payment_method).upper()}\n"
    msg += f"👤 <b>Покупець:</b> {buyer_name}\n\n🛒 <b>Частина кошика для обробки:</b>\n"

    for index, item in enumerate(filtered_cart, 1):
        product_name = escape_html(item.get("product", {}).get("name") or item.get("product", {}).get("title"))
        msg += f"<b>{index}. {product_name}</b>\n"
        msg += format_item_details(item)
        msg += "\n"
    return msg

def generate_full_order_text(db, db_order, status="new", hide_finance=False):
    try:
        cart = json.loads(db_order.cart_data)
    except Exception:
        cart = []

    visible_cart = [i for i in cart if not i.get("_meta_promo")]
    is_topup = any(item.get("type") == "topup" for item in visible_cart)

    user_model = db.query(models.UserDB).filter(models.UserDB.id == db_order.user_id).first() if db_order.user_id else None
    buyer_name = escape_html(user_model.username) if user_model else 'Гість'

    if status == "awaiting_payment":
        msg = f"<b>ОЧІКУЄ ОПЛАТИ #{db_order.id}</b>\n\n"
    else:
        msg = f"<b>НОВЕ ЗАМОВЛЕННЯ #{db_order.id}</b>\n\n"

    if not hide_finance:
        msg += f"💳 <b>Оплата:</b> {'З БАЛАНСУ' if db_order.payment_method == 'balance' else escape_html(db_order.payment_method).upper()}\n💰 <b>Сума:</b> {format_tg_price(db_order.total)}\n"
        if not is_topup:
            msg += f"📈 <b>Чистий прибуток:</b> {format_tg_price(db_order.profit)}\n"
        else:
            msg += f"⚡️ <b>Тип:</b> ПОПОВНЕННЯ БАЛАНСУ\n"

    msg += f"👤 <b>Покупець:</b> {buyer_name}\n\n🛒 <b>Кошик:</b>\n"

    for index, item in enumerate(visible_cart, 1):
        product_name = escape_html(item.get("product", {}).get("name") or item.get("product", {}).get("title"))
        if hide_finance:
            msg += f"<b>{index}. {product_name}</b>\n"
        else:
            msg += f"<b>{index}. {product_name}</b> | {format_tg_price(item.get('price'))}\n"
        msg += format_item_details(item)
        msg += "\n"
    return msg

def generate_receipt_text(db_order, is_uk=False):
    try:
        c_items = json.loads(db_order.cart_data)
        receipt_items = "\n".join([
            f"🔸 {escape_html(i.get('product', {}).get('name', i.get('product', {}).get('title', 'Item')))} | {format_tg_price(i.get('price', 0))}"
            for i in c_items if not i.get("_meta_promo")])
    except Exception:
        receipt_items = "🔸 Товари" if is_uk else "🔸 Items"

    if is_uk:
        return f"🎉 <b>Ваше замовлення успішно завершено!</b>\n\n🧾 <b>ЧЕК ЗАМОВЛЕННЯ #{db_order.id}:</b>\n{receipt_items}\n\n💰 <b>Загальна сума:</b> {format_tg_price(db_order.total)}\n💳 <b>Оплата:</b> {db_order.payment_method}\n\n💖 Дякуємо, що обираєте нас!"
    else:
        return f"🎉 <b>Your order has been successfully completed!</b>\n\n🧾 <b>ORDER RECEIPT #{db_order.id}:</b>\n{receipt_items}\n\n💰 <b>Total sum:</b> {format_tg_price(db_order.total)}\n💳 <b>Payment:</b> {db_order.payment_method}\n\n💖 Thank you for choosing us!"

def generate_short_status_message(db_order, status, worker_name="", is_uk=False):
    try:
        cart = json.loads(db_order.cart_data)
    except Exception:
        cart = []

    visible_cart = [i for i in cart if not i.get("_meta_promo")]

    if status == "completed":
        msg = f"✅ Замовлення #{db_order.id} <b>ВИКОНАНО</b>\n" if is_uk else f"✅ Order #{db_order.id} <b>COMPLETED</b>\n"
        if worker_name: msg += f"🧑‍💻 <b>Виконав:</b> {worker_name}\n" if is_uk else f"🧑‍💻 <b>Worker:</b> {worker_name}\n"
    elif status == "delivered":
        msg = f"🚚 Замовлення #{db_order.id} <b>ДОСТАВЛЕНО</b>\nОчікуємо підтвердження клієнта...\n" if is_uk else f"🚚 Order #{db_order.id} <b>DELIVERED</b>\nAwaiting client confirmation...\n"
        if worker_name: msg += f"🧑‍💻 <b>Доставив:</b> {worker_name}\n" if is_uk else f"🧑‍💻 <b>Delivered by:</b> {worker_name}\n"
    elif status == "paid_processing":
        msg = f"🟢 Замовлення #{db_order.id} <b>В РОБОТІ (Оплачено)</b>\n" if is_uk else f"🟢 Order #{db_order.id} <b>IN PROGRESS (Paid)</b>\n"
        if worker_name: msg += f"🧑‍💻 <b>Прийняв:</b> {worker_name}\n" if is_uk else f"🧑‍💻 <b>Accepted by:</b> {worker_name}\n"
    else:
        refund_txt = '(кошти повернуто)' if db_order.payment_method == 'balance' else ''
        refund_txt_en = '(refunded)' if db_order.payment_method == 'From balance' else ''
        msg = f"❌ Замовлення #{db_order.id} <b>СКАСОВАНО</b> {refund_txt}\n" if is_uk else f"❌ Order #{db_order.id} <b>CANCELLED</b> {refund_txt_en}\n"

    msg += "🛒 <b>Товари:</b>\n" if is_uk else "🛒 <b>Items:</b>\n"
    for index, item in enumerate(visible_cart, 1):
        product_name = escape_html(item.get("product", {}).get("name") or item.get("product", {}).get("title"))
        msg += f" 🔸 {product_name}\n"
    return msg


# ==========================================
# 🚀 ВИСОКОПРОДУКТИВНА СЕСІЯ ДЛЯ TELEGRAM API (KEEP-ALIVE + RETRY ВСІХ МЕТОДІВ)
# ==========================================
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

tg_session = requests.Session()
_adapter = HTTPAdapter(
    pool_connections=25,
    pool_maxsize=25,
    max_retries=Retry(
        total=3,
        connect=3,
        read=2,
        backoff_factor=0.3,
        status_forcelist=[500, 502, 503, 504],
        allowed_methods=['GET', 'POST', 'PUT', 'DELETE', 'HEAD', 'OPTIONS']
    )
)
tg_session.mount("https://", _adapter)
tg_session.mount("http://", _adapter)


def safe_tg_post(url: str, json: dict = None, timeout: int = 8, **kwargs):
    """
    Безпечний POST-запит до Telegram API з автоповтором прямим з'єднанням при необхідності.
    Ніколи не викидає необроблених винятків.
    """
    try:
        res = tg_session.post(url, json=json, timeout=timeout, **kwargs)
        try:
            return res.json()
        except Exception:
            return {"ok": res.ok, "status_code": res.status_code}
    except Exception as e:
        try:
            res_direct = requests.post(url, json=json, timeout=timeout, **kwargs)
            try:
                return res_direct.json()
            except Exception:
                return {"ok": res_direct.ok, "status_code": res_direct.status_code}
        except Exception as e_direct:
            print(f"⚠️ safe_tg_post failed for {url.split('/')[-1]}: {e_direct}")
            return {"ok": False, "error": str(e_direct)}

