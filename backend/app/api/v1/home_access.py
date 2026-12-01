from datetime import datetime, timedelta, timezone
import secrets
from typing import Optional
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

# তোমার app/api/v1/homes.py ফাইলে যেখান থেকে get_db ও get_current_user নেওয়া আছে, সেটি মিলিয়ে নাও:
from app.database.database import get_db
from app.auth.dependencies import get_current_user

router = APIRouter(tags=["Home QR Access & Members"])

ADMIN_ROLES = {"owner", "admin"}


# ---------------- Schemas ----------------

class CreateInviteRequest(BaseModel):
    expires_in_hours: int = Field(default=72, ge=1, le=720)
    role: str = Field(default="MEMBER")
    max_uses: Optional[int] = Field(default=None, ge=1, le=500)


class JoinByTokenRequest(BaseModel):
    token: str = Field(..., min_length=4, max_length=128)


# ---------------- Helpers ----------------

def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _extract_user_id(current_user) -> str:
    user_id = current_user["id"] if isinstance(current_user, dict) else current_user.id
    return str(user_id)


def _get_user_role_in_home(db: Session, home_id: str, user_id: str) -> Optional[str]:
    home = (
        db.execute(
            text("SELECT id, owner_id FROM public.homes WHERE id = :home_id"),
            {"home_id": home_id},
        )
        .mappings()
        .first()
    )

    if not home:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Home not found")

    if str(home["owner_id"]) == str(user_id):
        return "owner"

    member = (
        db.execute(
            text(
                """
                SELECT role FROM public.home_members
                WHERE home_id = :home_id AND user_id = :user_id
                LIMIT 1
                """
            ),
            {"home_id": home_id, "user_id": user_id},
        )
        .mappings()
        .first()
    )

    return member["role"] if member else None


def _require_home_admin(db: Session, home_id: str, user_id: str) -> str:
    role = _get_user_role_in_home(db, home_id, user_id)
    if not role or role.lower() not in ADMIN_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only home owner or admin can perform this action",
        )
    return role


# ---------------- 1. Generate QR Invite Token ----------------

@router.post("/homes/{home_id}/invite-qr", status_code=status.HTTP_201_CREATED)
def create_home_invite_qr(
    home_id: str,
    payload: CreateInviteRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    current_user_id = _extract_user_id(current_user)
    _require_home_admin(db, home_id, current_user_id)

    role_normalized = payload.role.strip().upper()
    if role_normalized not in {"MEMBER", "ADMIN"}:
        role_normalized = "MEMBER"

    invite_id = f"inv-{uuid4().hex[:16]}"
    token = f"HTQR-{secrets.token_urlsafe(12)}"
    expires_at = _now_utc() + timedelta(hours=payload.expires_in_hours)

    db.execute(
        text(
            """
            INSERT INTO public.home_invite_tokens
                (id, home_id, token, role, created_by, expires_at, is_active, used_count, max_uses)
            VALUES
                (:id, :home_id, :token, :role, :created_by, :expires_at, TRUE, 0, :max_uses)
            """
        ),
        {
            "id": invite_id,
            "home_id": home_id,
            "token": token,
            "role": role_normalized,
            "created_by": current_user_id,
            "expires_at": expires_at,
            "max_uses": payload.max_uses,
        },
    )
    db.commit()

    return {
        "invite_id": invite_id,
        "home_id": home_id,
        "token": token,
        "qr_payload": f"humantech://join-home?token={token}",
        "role": role_normalized,
        "expires_at": expires_at.isoformat(),
        "max_uses": payload.max_uses,
    }


# ---------------- 2. Scan / Claim QR Token to Join Home ----------------

@router.post("/homes/join-by-qr")
def join_home_by_qr(
    payload: JoinByTokenRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    current_user_id = _extract_user_id(current_user)
    clean_token = payload.token.strip()

    if "token=" in clean_token:
        clean_token = clean_token.split("token=")[-1].split("&")[0].strip()

    invite = (
        db.execute(
            text(
                """
                SELECT id, home_id, token, role, expires_at, is_active, used_count, max_uses
                FROM public.home_invite_tokens
                WHERE token = :token
                LIMIT 1
                """
            ),
            {"token": clean_token},
        )
        .mappings()
        .first()
    )

    if not invite or not invite["is_active"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or inactive QR invite token",
        )

    expires_at = invite["expires_at"]
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at <= _now_utc():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="QR invite token has expired",
        )

    if invite["max_uses"] is not None and invite["used_count"] >= invite["max_uses"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="QR invite token usage limit reached",
        )

    home_id = invite["home_id"]
    home = (
        db.execute(
            text("SELECT id, name FROM public.homes WHERE id = :home_id"),
            {"home_id": home_id},
        )
        .mappings()
        .first()
    )

    if not home:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target home not found")

    existing_member = (
        db.execute(
            text(
                """
                SELECT id, role FROM public.home_members
                WHERE home_id = :home_id AND user_id = :user_id
                LIMIT 1
                """
            ),
            {"home_id": home_id, "user_id": current_user_id},
        )
        .mappings()
        .first()
    )

    if existing_member:
        return {
            "status": "already_member",
            "home_id": home_id,
            "home_name": home["name"],
            "role": existing_member["role"],
            "message": "আপনি ইতিমধ্যেই এই হোমের সদস্য আছেন।",
        }

    member_id = f"hm-{uuid4().hex[:16]}"
    assigned_role = invite["role"] or "MEMBER"

    db.execute(
        text(
            """
            INSERT INTO public.home_members (id, home_id, user_id, role)
            VALUES (:id, :home_id, :user_id, :role)
            """
        ),
        {
            "id": member_id,
            "home_id": home_id,
            "user_id": current_user_id,
            "role": assigned_role,
        },
    )

    db.execute(
        text(
            """
            UPDATE public.home_invite_tokens
            SET used_count = used_count + 1
            WHERE id = :id
            """
        ),
        {"id": invite["id"]},
    )

    db.commit()

    return {
        "status": "joined",
        "member_id": member_id,
        "home_id": home_id,
        "home_name": home["name"],
        "role": assigned_role,
        "message": "সফলভাবে হোমে যুক্ত হয়েছেন।",
    }


# ---------------- 3. List Home Members ----------------

@router.get("/homes/{home_id}/members")
def list_home_members(
    home_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    current_user_id = _extract_user_id(current_user)
    role = _get_user_role_in_home(db, home_id, current_user_id)
    if not role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this home",
        )

    rows = (
        db.execute(
            text(
                """
                SELECT
                    hm.id AS member_record_id,
                    hm.home_id,
                    hm.user_id,
                    hm.role,
                    hm.created_at,
                    u.name,
                    u.email
                FROM public.home_members hm
                LEFT JOIN public.users u ON u.id = hm.user_id
                WHERE hm.home_id = :home_id
                ORDER BY hm.created_at ASC
                """
            ),
            {"home_id": home_id},
        )
        .mappings()
        .all()
    )

    return {
        "home_id": home_id,
        "members": [
            {
                "id": r["member_record_id"],
                "home_id": r["home_id"],
                "user_id": r["user_id"],
                "name": r["name"],
                "email": r["email"],
                "role": r["role"],
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
            }
            for r in rows
        ],
    }


# ---------------- 4. Remove / Revoke Member Access ----------------

@router.delete("/homes/{home_id}/members/{target_user_id}")
def remove_home_member(
    home_id: str,
    target_user_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    current_user_id = _extract_user_id(current_user)
    _require_home_admin(db, home_id, current_user_id)

    home = (
        db.execute(
            text("SELECT id, owner_id FROM public.homes WHERE id = :home_id"),
            {"home_id": home_id},
        )
        .mappings()
        .first()
    )

    if not home:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Home not found")

    if str(home["owner_id"]) == str(target_user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Home owner cannot be removed",
        )

    result = db.execute(
        text(
            """
            DELETE FROM public.home_members
            WHERE home_id = :home_id AND user_id = :user_id
            """
        ),
        {"home_id": home_id, "user_id": target_user_id},
    )
    db.commit()

    if result.rowcount == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member not found in this home",
        )

    return {
        "status": "removed",
        "home_id": home_id,
        "removed_user_id": target_user_id,
        "message": "মেম্বারের অ্যাক্সেস বাতিল করা হয়েছে।",
    }