"""
Admin API router for 24/7 Automatic Resource Delivery:
  - Manage key pool (bulk paste URLs or codes, verify without spending, sync, toggle, delete)
  - Inspect delivery logs & live tracking (admin only!)
  - Safe Dry-Run simulator (tests parsing + key rollover with ZERO real key consumption)
  - Toggle global Dry-Run Test Mode
  - Manual admin dispatch / retry failed banks for an order
"""

import json
import re
from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
import models
from utils import get_current_admin, get_store_config, save_store_config
from services.auto_rss_parser import parse_rss_target
from services.auto_rss_providers import extract_codes_from_text, get_provider, mask_key
from services.auto_rss_service import (
    get_all_resources_auto_stock,
    plan_key_allocation,
    trigger_order_auto_delivery_async,
    _invalidate_resources_cache,
)

router = APIRouter(prefix="/api/admin/auto-rss", tags=["Admin Auto-RSS"])


class ImportKeysRequest(BaseModel):
    resource_id: int
    raw_input: str
    provider: str = "winkyshop"


class DryRunTestRequest(BaseModel):
    resource_id: int
    targets: List[str]


class DryRunModeUpdate(BaseModel):
    auto_rss_dry_run: bool


class DispatchOrderRequest(BaseModel):
    only_failed: bool = False
    force_dry_run: Optional[bool] = None


class ReassignKeyRequest(BaseModel):
    resource_id: Optional[int] = None


def _pack_matches_resource_name(pack_code: str, resource_name: str) -> bool:
    """Check if provider packId (e.g. '44444') appears in resource name (e.g. '44444' or '4/4/4/4/4')."""
    if not pack_code or not resource_name:
        return True
    p_digits = re.sub(r"\D+", "", str(pack_code))
    r_digits = re.sub(r"\D+", "", str(resource_name))
    if not p_digits or not r_digits:
        return True
    return p_digits in r_digits or r_digits in p_digits


@router.get("/overview")
def get_auto_rss_overview(
    db: Session = Depends(get_db),
    current_admin: models.UserDB = Depends(get_current_admin),
):
    cfg = get_store_config()
    stock_map = get_all_resources_auto_stock(db)
    resources = db.query(models.ResourceDB).order_by(models.ResourceDB.id.asc()).all()
    keys = db.query(models.AutoRssKeyDB).order_by(models.AutoRssKeyDB.id.desc()).all()

    res_by_id = {r.id: r for r in resources}
    res_list = []
    for r in resources:
        res_list.append({
            "id": r.id,
            "name": r.name,
            "desc": r.desc,
            "price": r.price,
            "auto_delivery_enabled": bool(getattr(r, "auto_delivery_enabled", False)),
            "auto_provider": getattr(r, "auto_provider", None) or "winkyshop",
            "auto_stock": stock_map.get(r.id, 0),
        })

    keys_list = []
    for k in keys:
        r_obj = res_by_id.get(k.resource_id)
        keys_list.append({
            "id": k.id,
            "provider": k.provider or "winkyshop",
            "resource_id": k.resource_id,
            "resource_name": r_obj.name if r_obj else "—",
            "pack_code": k.pack_code or "",
            "masked_code": mask_key(k.code),
            "max_uses": int(k.max_uses or 0),
            "used_count": int(k.used_count or 0),
            "remaining_uses": int(k.remaining_uses or 0),
            "is_active": bool(k.is_active),
            "expires_at": k.expires_at,
            "last_checked_at": k.last_checked_at.isoformat() if k.last_checked_at else None,
            "created_at": k.created_at.isoformat() if k.created_at else None,
            "pack_mismatch": bool(r_obj and k.pack_code and not _pack_matches_resource_name(k.pack_code, r_obj.name)),
        })

    deliveries = (
        db.query(models.AutoRssDeliveryDB)
        .order_by(models.AutoRssDeliveryDB.id.desc())
        .limit(60)
        .all()
    )
    key_mask_map = {k.id: mask_key(k.code) for k in keys}
    deliveries_list = []
    for d in deliveries:
        try:
            parsed = json.loads(d.target_json) if d.target_json else {}
        except Exception:
            parsed = {}
        r_obj = res_by_id.get(d.resource_id)
        deliveries_list.append({
            "id": d.id,
            "order_id": d.order_id,
            "resource_id": d.resource_id,
            "resource_name": r_obj.name if r_obj else "—",
            "bank_index": d.bank_index,
            "masked_key": key_mask_map.get(d.key_id, "—"),
            "provider": d.provider or "winkyshop",
            "provider_order_no": d.provider_order_no or "",
            "target_raw": d.target_raw or "",
            "target_formatted": parsed.get("formatted") or d.target_raw or "",
            "status": d.status,
            "engine_message": d.engine_message or "",
            "error_message": d.error_message or "",
            "created_at": d.created_at.isoformat() if d.created_at else None,
            "updated_at": d.updated_at.isoformat() if d.updated_at else None,
        })

    total_remaining = sum(stock_map.values())
    active_keys_count = sum(1 for k in keys if k.is_active and (k.remaining_uses or 0) > 0)

    return {
        "auto_rss_dry_run": bool(cfg.get("auto_rss_dry_run", False)),
        "allow_auto_rss_offline": bool(cfg.get("allow_auto_rss_offline", True)),
        "total_remaining_uses": total_remaining,
        "active_keys_count": active_keys_count,
        "resources": res_list,
        "keys": keys_list,
        "deliveries": deliveries_list,
    }


@router.put("/dry-run-mode")
def set_dry_run_mode(
    payload: DryRunModeUpdate,
    current_admin: models.UserDB = Depends(get_current_admin),
):
    save_store_config({"auto_rss_dry_run": bool(payload.auto_rss_dry_run)})
    return {
        "status": "success",
        "auto_rss_dry_run": bool(payload.auto_rss_dry_run),
    }


@router.post("/keys/import")
def import_keys(
    payload: ImportKeysRequest,
    db: Session = Depends(get_db),
    current_admin: models.UserDB = Depends(get_current_admin),
):
    resource = db.query(models.ResourceDB).filter(models.ResourceDB.id == payload.resource_id).first()
    if not resource:
        raise HTTPException(status_code=404, detail="Пак ресурсів не знайдено")

    codes = extract_codes_from_text(payload.raw_input)
    if not codes:
        raise HTTPException(status_code=400, detail="Не знайдено жодного ключа у введеному тексті")

    provider = get_provider(payload.provider)
    results = []
    added_count = 0
    updated_count = 0
    error_count = 0

    for code in codes:
        ver = provider.verify_key(code)
        if not ver.get("ok"):
            error_count += 1
            results.append({
                "masked_code": mask_key(code),
                "ok": False,
                "error": ver.get("error") or "Не вдалося перевірити ключ",
            })
            continue

        pack_code = ver.get("pack_code") or ""
        pack_mismatch = bool(pack_code and not _pack_matches_resource_name(pack_code, resource.name))

        existing = db.query(models.AutoRssKeyDB).filter(models.AutoRssKeyDB.code == code).first()
        if existing:
            existing.resource_id = resource.id
            existing.provider = provider.name
            existing.pack_code = pack_code
            existing.max_uses = ver["max_uses"]
            existing.used_count = ver["used_count"]
            existing.remaining_uses = ver["remaining_uses"]
            existing.expires_at = ver.get("expires_at")
            existing.is_active = ver["remaining_uses"] > 0 and not ver.get("is_expired")
            existing.last_checked_at = datetime.utcnow()
            updated_count += 1
            action_str = "updated"
        else:
            new_key = models.AutoRssKeyDB(
                provider=provider.name,
                resource_id=resource.id,
                pack_code=pack_code,
                code=code,
                max_uses=ver["max_uses"],
                used_count=ver["used_count"],
                remaining_uses=ver["remaining_uses"],
                is_active=ver["remaining_uses"] > 0 and not ver.get("is_expired"),
                expires_at=ver.get("expires_at"),
                last_checked_at=datetime.utcnow(),
            )
            db.add(new_key)
            added_count += 1
            action_str = "added"

        db.commit()
        results.append({
            "masked_code": mask_key(code),
            "ok": True,
            "action": action_str,
            "pack_code": pack_code,
            "remaining_uses": ver["remaining_uses"],
            "max_uses": ver["max_uses"],
            "pack_mismatch": pack_mismatch,
        })

    _invalidate_resources_cache()
    return {
        "status": "success",
        "added": added_count,
        "updated": updated_count,
        "errors": error_count,
        "results": results,
    }


@router.post("/keys/sync")
def sync_all_keys(
    db: Session = Depends(get_db),
    current_admin: models.UserDB = Depends(get_current_admin),
):
    """Read-only re-verification of all active keys (NEVER spends a use)."""
    keys = db.query(models.AutoRssKeyDB).filter(models.AutoRssKeyDB.is_active == True).all()
    synced = 0
    errors = []
    for k in keys:
        provider = get_provider(k.provider)
        ver = provider.verify_key(k.code)
        if ver.get("ok"):
            k.pack_code = ver.get("pack_code") or k.pack_code
            k.max_uses = ver["max_uses"]
            k.used_count = ver["used_count"]
            k.remaining_uses = ver["remaining_uses"]
            k.expires_at = ver.get("expires_at")
            k.last_checked_at = datetime.utcnow()
            synced += 1
        else:
            errors.append({"masked_code": mask_key(k.code), "error": ver.get("error")})
    db.commit()
    _invalidate_resources_cache()
    return {"status": "success", "synced": synced, "errors": errors}


@router.put("/keys/{key_id}/toggle")
def toggle_key(
    key_id: int,
    db: Session = Depends(get_db),
    current_admin: models.UserDB = Depends(get_current_admin),
):
    key = db.query(models.AutoRssKeyDB).filter(models.AutoRssKeyDB.id == key_id).first()
    if not key:
        raise HTTPException(status_code=404, detail="Ключ не знайдено")
    key.is_active = not bool(key.is_active)
    db.commit()
    _invalidate_resources_cache()
    return {"status": "success", "id": key.id, "is_active": bool(key.is_active)}


@router.put("/keys/{key_id}/resource")
def reassign_key_resource(
    key_id: int,
    payload: ReassignKeyRequest,
    db: Session = Depends(get_db),
    current_admin: models.UserDB = Depends(get_current_admin),
):
    key = db.query(models.AutoRssKeyDB).filter(models.AutoRssKeyDB.id == key_id).first()
    if not key:
        raise HTTPException(status_code=404, detail="Ключ не знайдено")
    if payload.resource_id is not None:
        res = db.query(models.ResourceDB).filter(models.ResourceDB.id == payload.resource_id).first()
        if not res:
            raise HTTPException(status_code=404, detail="Пак ресурсів не знайдено")
        key.resource_id = res.id
    else:
        key.resource_id = None
    db.commit()
    _invalidate_resources_cache()
    return {"status": "success", "id": key.id, "resource_id": key.resource_id}


@router.delete("/keys/{key_id}")
def delete_key(
    key_id: int,
    db: Session = Depends(get_db),
    current_admin: models.UserDB = Depends(get_current_admin),
):
    key = db.query(models.AutoRssKeyDB).filter(models.AutoRssKeyDB.id == key_id).first()
    if not key:
        raise HTTPException(status_code=404, detail="Ключ не знайдено")
    # Unlink from delivery logs before delete so history stays intact
    db.query(models.AutoRssDeliveryDB).filter(models.AutoRssDeliveryDB.key_id == key_id).update(
        {"key_id": None}, synchronize_session=False
    )
    db.delete(key)
    db.commit()
    _invalidate_resources_cache()
    return {"status": "success"}


@router.post("/test-dry-run")
def test_dry_run_simulator(
    payload: DryRunTestRequest,
    db: Session = Depends(get_db),
    current_admin: models.UserDB = Depends(get_current_admin),
):
    """
    SAFE END-TO-END SIMULATOR — spends ZERO real keys!
    Validates every target string using the exact production parser,
    computes the exact multi-key rollover allocation plan, and returns
    the simulated delivery schedule (10s delay between banks).
    """
    resource = db.query(models.ResourceDB).filter(models.ResourceDB.id == payload.resource_id).first()
    if not resource:
        raise HTTPException(status_code=404, detail="Пак ресурсів не знайдено")

    cleaned_targets = [str(t).strip() for t in (payload.targets or []) if str(t).strip()]
    if not cleaned_targets:
        raise HTTPException(status_code=400, detail="Введіть хоча б один рядок з координатами")

    parsed_results = []
    all_valid = True
    for idx, raw_line in enumerate(cleaned_targets, 1):
        res = parse_rss_target(raw_line)
        if not res["ok"]:
            all_valid = False
        parsed_results.append({
            "bank_index": idx,
            "raw": raw_line,
            "ok": res["ok"],
            "data": res.get("data"),
            "warnings": res.get("warnings", []),
            "error_uk": res.get("error_uk"),
            "error_en": res.get("error_en"),
            "delay_seconds": 0 if idx == 1 else 10,
        })

    allocation = plan_key_allocation(db, resource.id, len(cleaned_targets))

    # Map each bank to the key it would consume (without touching DB!)
    bank_key_plan = []
    flat_keys = []
    for alloc in allocation["allocations"]:
        for _ in range(alloc["take_uses"]):
            flat_keys.append(alloc["masked_code"])

    for idx, pr in enumerate(parsed_results):
        assigned_key = flat_keys[idx] if idx < len(flat_keys) else None
        bank_key_plan.append({
            **pr,
            "would_use_key": assigned_key,
            "simulated_status": (
                "ready" if (pr["ok"] and assigned_key) else (
                    "parse_error" if not pr["ok"] else "insufficient_keys"
                )
            ),
        })

    return {
        "dry_run": True,
        "keys_spent": 0,
        "resource": {
            "id": resource.id,
            "name": resource.name,
            "auto_delivery_enabled": bool(getattr(resource, "auto_delivery_enabled", False)),
        },
        "all_valid": all_valid,
        "allocation": allocation,
        "banks": bank_key_plan,
        "estimated_duration_seconds": max(0, (len(cleaned_targets) - 1) * 10),
    }


@router.get("/deliveries/{delivery_id}/live-status")
def check_delivery_live_status(
    delivery_id: int,
    db: Session = Depends(get_db),
    current_admin: models.UserDB = Depends(get_current_admin),
):
    """Admin-only live status check via provider read-only endpoint."""
    row = db.query(models.AutoRssDeliveryDB).filter(models.AutoRssDeliveryDB.id == delivery_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Запис доставки не знайдено")
    provider = get_provider(row.provider)
    return provider.check_order(row.provider_order_no or "")


@router.post("/orders/{order_id}/dispatch")
def admin_dispatch_order(
    order_id: int,
    payload: DispatchOrderRequest = DispatchOrderRequest(),
    db: Session = Depends(get_db),
    current_admin: models.UserDB = Depends(get_current_admin),
):
    order = db.query(models.OrderDB).filter(models.OrderDB.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Замовлення не знайдено")
    trigger_order_auto_delivery_async(
        order_id=order_id,
        only_failed=payload.only_failed,
        force_dry_run=payload.force_dry_run,
        triggered_by=f"admin:{current_admin.username}",
    )
    return {
        "status": "started",
        "order_id": order_id,
        "only_failed": payload.only_failed,
    }
