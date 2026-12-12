import json
import math
from sqlalchemy.orm import Session
import models


CATEGORY_LABELS = {
    "rss": "Ресурси (RSS)",
    "gems": "Сапфіри (Gems)",
    "other": "Інші товари",
    "account": "Акаунти",
}

CATEGORY_TABS = {
    "rss": "resources",
    "gems": "resources",
    "other": "other",
    "account": "accounts",
}


def _safe_float(val, default=0.0) -> float:
    try:
        if val is None or str(val).strip() == "":
            return default
        return float(val)
    except (ValueError, TypeError):
        return default


def _ceil_cents(val: float) -> float:
    if val <= 0:
        return 0.0
    return math.ceil(val * 100.0 - 1e-9) / 100.0


def _breakeven_price(cost: float, total_pct: float) -> float:
    if cost <= 0:
        return 0.0
    if total_pct >= 99.0:
        return round(cost * 100.0, 2)
    return _ceil_cents(cost / (1.0 - total_pct / 100.0))


def _load_loyalty_rates(db: Session):
    from routers.products import DEFAULT_CASHBACK_TIERS

    cb_settings = db.query(models.CashbackSettingsDB).first()
    ref_settings = db.query(models.ReferralSettingsDB).first()

    tiers = DEFAULT_CASHBACK_TIERS
    if cb_settings and cb_settings.tiers:
        try:
            parsed = json.loads(cb_settings.tiers)
            if isinstance(parsed, list) and len(parsed) > 0:
                tiers = parsed
        except Exception:
            pass

    tiers = sorted(tiers, key=lambda t: _safe_float(t.get("threshold"), 0.0))

    # Відсотки реферальної системи по категоріях
    ref_active = bool(ref_settings.is_active) if ref_settings else True
    ref_base = _safe_float(ref_settings.percent, 0.0) if (ref_settings and ref_active) else 0.0
    ref_cats_raw = {}
    if ref_settings and ref_active and ref_settings.category_percents:
        try:
            parsed_r = json.loads(ref_settings.category_percents) if isinstance(ref_settings.category_percents, str) else ref_settings.category_percents
            if isinstance(parsed_r, dict):
                ref_cats_raw = parsed_r
        except Exception:
            pass

    referral_by_cat = {}
    for cat in ("rss", "gems", "other", "account"):
        if not ref_active:
            referral_by_cat[cat] = 0.0
        elif cat in ref_cats_raw and ref_cats_raw[cat] is not None and str(ref_cats_raw[cat]).strip() != "":
            referral_by_cat[cat] = _safe_float(ref_cats_raw[cat], ref_base)
        else:
            referral_by_cat[cat] = ref_base

    max_cb_by_cat = {}
    base_cb_by_cat = {}
    for cat in ("rss", "gems", "other", "account"):
        cat_vals = [_safe_float(t.get(cat), 0.0) for t in tiers]
        max_cb_by_cat[cat] = max(cat_vals) if cat_vals else 0.0
        base_cb_by_cat[cat] = cat_vals[0] if cat_vals else 0.0

    return {
        "tiers": tiers,
        "max_cashback_by_cat": max_cb_by_cat,
        "base_cashback_by_cat": base_cb_by_cat,
        "referral_by_cat": referral_by_cat,
        "referral_active": ref_active,
    }


def _evaluate_item(
    item_id: int,
    name: str,
    category: str,
    price: float,
    cost: float,
    rates: dict,
    is_bulk: bool = False,
    bulk_min_qty: int = 0,
):
    tiers = rates["tiers"]
    max_cb_pct = rates["max_cashback_by_cat"].get(category, 0.0)
    ref_pct = rates["referral_by_cat"].get(category, 0.0)

    gross_profit = round(price - cost, 3)
    gross_margin_pct = round((gross_profit / price) * 100.0, 1) if price > 0 else 0.0

    first_loss_tier_cb = None
    first_loss_tier_full = None
    tier_breakdown = []

    for t in tiers:
        t_name = str(t.get("name") or t.get("id") or "Tier")
        t_pct = _safe_float(t.get(category), 0.0)
        cb_cost = price * (t_pct / 100.0)
        ref_cost = price * (ref_pct / 100.0)
        prof_cb = round(price - cost - cb_cost, 3)
        prof_full = round(price - cost - cb_cost - ref_cost, 3)
        tier_breakdown.append({
            "tier": t_name,
            "cb_pct": t_pct,
            "profit_cb": prof_cb,
            "profit_full": prof_full,
        })
        if first_loss_tier_cb is None and prof_cb < -1e-6:
            first_loss_tier_cb = f"{t_name} ({t_pct:g}%)"
        if first_loss_tier_full is None and prof_full < -1e-6:
            first_loss_tier_full = f"{t_name} ({t_pct:g}% + {ref_pct:g}% реф.)"

    worst_profit_cb = round(price - cost - price * (max_cb_pct / 100.0), 3)
    worst_profit_full = round(price - cost - price * ((max_cb_pct + ref_pct) / 100.0), 3)

    min_price_cb = _breakeven_price(cost, max_cb_pct)
    min_price_full = _breakeven_price(cost, max_cb_pct + ref_pct)

    # Класифікація ризику
    if cost <= 0:
        status = "ok"
    elif gross_profit <= 0 or worst_profit_cb < -1e-6:
        status = "critical"
    elif worst_profit_full < -1e-6 or (price > 0 and (worst_profit_full / price) < 0.03):
        status = "warning"
    else:
        status = "ok"

    return {
        "id": item_id,
        "name": name,
        "category": category,
        "category_label": CATEGORY_LABELS.get(category, category),
        "edit_tab": CATEGORY_TABS.get(category, "resources"),
        "is_bulk": is_bulk,
        "bulk_min_qty": bulk_min_qty,
        "cost": round(cost, 2),
        "price": round(price, 2),
        "gross_profit": round(gross_profit, 2),
        "gross_margin_pct": gross_margin_pct,
        "max_cb_pct": max_cb_pct,
        "ref_pct": ref_pct,
        "worst_profit_cb": round(worst_profit_cb, 3),
        "worst_profit_full": round(worst_profit_full, 3),
        "first_loss_tier_cb": first_loss_tier_cb,
        "first_loss_tier_full": first_loss_tier_full,
        "min_price_cb": min_price_cb,
        "min_price_full": min_price_full,
        "status": status,
        "tier_breakdown": tier_breakdown,
    }


def compute_margin_audit(db: Session) -> dict:
    """
    Повний аудит маржинальності каталогу: перевіряє кожен товар (у т.ч. оптові ціни ресурсів)
    проти всіх 5 рангів кешбеку та реферального відсотка.
    """
    rates = _load_loyalty_rates(db)
    evaluated = []

    # 1. Ресурси (роздріб + опт)
    for r in db.query(models.ResourceDB).all():
        cost = _safe_float(r.base_price, 0.0)
        price = _safe_float(r.price, 0.0)
        evaluated.append(_evaluate_item(r.id, r.name, "rss", price, cost, rates, is_bulk=False))

        bmin = int(getattr(r, "bulk_min_qty", 0) or 0)
        bprice = _safe_float(getattr(r, "bulk_price", ""), 0.0)
        if bmin > 0 and bprice > 0:
            evaluated.append(_evaluate_item(
                r.id, f"{r.name} (🔥 Опт від {bmin} шт.)", "rss", bprice, cost, rates,
                is_bulk=True, bulk_min_qty=bmin
            ))

    # 2. Сапфіри (Gems за 100k)
    for g in db.query(models.GemDB).all():
        cost = _safe_float(g.base_price, 0.0)
        rate = _safe_float(g.rate, 0.0)
        evaluated.append(_evaluate_item(g.id, f"Сапфіри {g.range} (за 100k)", "gems", rate, cost, rates))

    # 3. Інші товари / послуги
    for o in db.query(models.OtherItemDB).all():
        cost = _safe_float(o.base_price, 0.0)
        price = _safe_float(o.price, 0.0)
        evaluated.append(_evaluate_item(o.id, o.name, "other", price, cost, rates))

    # 4. Активні акаунти
    for a in db.query(models.AccountDB).filter(models.AccountDB.status == "active").all():
        cost = _safe_float(a.base_price, 0.0)
        price = _safe_float(a.price, 0.0)
        evaluated.append(_evaluate_item(a.id, a.title, "account", price, cost, rates))

    severity_rank = {"critical": 0, "warning": 1, "ok": 2}
    evaluated.sort(key=lambda x: (severity_rank.get(x["status"], 9), x["worst_profit_full"]))

    critical_count = sum(1 for i in evaluated if i["status"] == "critical")
    warning_count = sum(1 for i in evaluated if i["status"] == "warning")
    ok_count = sum(1 for i in evaluated if i["status"] == "ok")

    return {
        "summary": {
            "total_checked": len(evaluated),
            "critical_count": critical_count,
            "warning_count": warning_count,
            "ok_count": ok_count,
        },
        "rates": rates,
        "items": evaluated,
    }
