"""Swasth-Vani Backend API — Idempotent Offline-First Sync Service.

Provides SQLite-backed synchronization endpoints for rural field screening
records with deterministic rule-based triage verification (never AI diagnosis).
"""

from __future__ import annotations

import json
import sqlite3
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator, Literal

from fastapi import Body, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "swasth_vani.db"

TriageLevel = Literal["HIGH PRIORITY", "MODERATE", "NORMAL"]


class ScreeningRecordIn(BaseModel):
    """Incoming screening payload generated on a field worker device."""

    record_id: str = Field(..., min_length=1, max_length=128)
    patient_name: str = Field(..., min_length=1, max_length=160)
    age: int = Field(..., ge=0, le=125)
    gender: str = Field(..., min_length=1, max_length=32)
    village: str = Field(..., min_length=1, max_length=160)
    temperature: float = Field(..., ge=85.0, le=115.0)
    spo2: int = Field(..., ge=30, le=100)
    bp: str = Field(..., min_length=3, max_length=32)
    symptoms: list[str] = Field(default_factory=list)
    triage_level: TriageLevel | None = None
    triage_reason: str | None = None
    created_at: str | None = None


class BatchSyncPayload(BaseModel):
    """Optional wrapper object when syncing multiple records under a `records` key."""

    records: list[ScreeningRecordIn]


class ScreeningRecordOut(BaseModel):
    """Persisted screening record returned to the PHC Doctor Dashboard."""

    record_id: str
    patient_name: str
    age: int
    gender: str
    village: str
    temperature: float
    spo2: int
    bp: str
    symptoms: list[str]
    triage_level: TriageLevel
    triage_reason: str
    created_at: str
    synced_at: str


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def compute_rule_triage(
    temperature: float,
    spo2: int,
    symptoms: list[str],
) -> tuple[TriageLevel, str]:
    """Deterministic, transparent rule-based screening triage.

    Preliminary screening support only — never a medical diagnosis.
    """
    symptom_set = {s.strip() for s in symptoms if s and s.strip()}

    high_reasons: list[str] = []
    if temperature >= 101.0:
        high_reasons.append(f"Temp {temperature:.1f}°F (>= 101°F)")
    if spo2 < 94:
        high_reasons.append(f"SpO2 {spo2}% (< 94%)")
    if "Chest Pain" in symptom_set:
        high_reasons.append("Chest Pain reported")
    if "Breathlessness" in symptom_set:
        high_reasons.append("Breathlessness reported")

    if high_reasons:
        return "HIGH PRIORITY", " • ".join(high_reasons)

    moderate_reasons: list[str] = []
    if 99.5 <= temperature <= 100.9:
        moderate_reasons.append(f"Elevated Temp {temperature:.1f}°F (99.5–100.9°F)")
    if "Persistent Cough" in symptom_set and "Severe Fatigue" in symptom_set:
        moderate_reasons.append("Persistent Cough + Severe Fatigue")

    if moderate_reasons:
        return "MODERATE", " • ".join(moderate_reasons)

    return "NORMAL", "All vitals & screened symptoms within standard range"


def init_db() -> None:
    """Create SQLite tables and indexes if they do not already exist."""
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS screening_records (
                record_id TEXT PRIMARY KEY,
                patient_name TEXT NOT NULL,
                age INTEGER NOT NULL,
                gender TEXT NOT NULL,
                village TEXT NOT NULL,
                temperature REAL NOT NULL,
                spo2 INTEGER NOT NULL,
                bp TEXT NOT NULL,
                symptoms TEXT NOT NULL,
                triage_level TEXT NOT NULL,
                triage_reason TEXT NOT NULL,
                created_at TEXT NOT NULL,
                synced_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_screening_created_at
            ON screening_records (created_at DESC)
            """
        )
        conn.commit()


@contextmanager
def get_db() -> Iterator[sqlite3.Connection]:
    """Open a short-lived SQLite connection with row dictionary access."""
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize SQLite storage on application startup."""
    init_db()
    yield


app = FastAPI(
    title="Swasth-Vani Sync API",
    description="Offline-First Rural Healthcare Screening Assistant Backend",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root() -> dict[str, str]:
    """Root info endpoint for quick browser verification."""
    return {
        "service": "Swasth-Vani Offline-First Sync API",
        "status": "running",
        "docs": "/docs",
    }


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Health check endpoint polled by the PWA sync engine."""
    return {
        "status": "healthy",
        "service": "swasth-vani-api",
        "database": "sqlite",
    }


@app.post("/api/sync")
def sync_records(
    payload: ScreeningRecordIn | list[ScreeningRecordIn] | BatchSyncPayload = Body(...),
) -> dict[str, object]:
    """Idempotently sync one or many field screening records into SQLite.

    Uses client-generated `record_id` as PRIMARY KEY with INSERT OR IGNORE so
    retries after flaky rural connectivity never create duplicate patients.
    """
    if isinstance(payload, BatchSyncPayload):
        items = payload.records
    elif isinstance(payload, list):
        items = payload
    else:
        items = [payload]

    if not items:
        return {
            "status": "ok",
            "received": 0,
            "inserted": 0,
            "duplicates_ignored": 0,
            "synced_ids": [],
        }

    synced_at = utc_now_iso()
    inserted = 0
    synced_ids: list[str] = []

    with get_db() as conn:
        for item in items:
            triage_level, computed_reason = compute_rule_triage(
                item.temperature, item.spo2, item.symptoms
            )
            triage_reason = (item.triage_reason or "").strip() or computed_reason
            created_at = (item.created_at or "").strip() or synced_at

            cursor = conn.execute(
                """
                INSERT OR IGNORE INTO screening_records (
                    record_id,
                    patient_name,
                    age,
                    gender,
                    village,
                    temperature,
                    spo2,
                    bp,
                    symptoms,
                    triage_level,
                    triage_reason,
                    created_at,
                    synced_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    item.record_id.strip(),
                    item.patient_name.strip(),
                    item.age,
                    item.gender.strip(),
                    item.village.strip(),
                    round(float(item.temperature), 1),
                    int(item.spo2),
                    item.bp.strip(),
                    json.dumps(item.symptoms, ensure_ascii=False),
                    triage_level,
                    triage_reason,
                    created_at,
                    synced_at,
                ),
            )
            if cursor.rowcount > 0:
                inserted += 1
            synced_ids.append(item.record_id.strip())
        conn.commit()

    return {
        "status": "ok",
        "received": len(items),
        "inserted": inserted,
        "duplicates_ignored": len(items) - inserted,
        "synced_ids": synced_ids,
    }


@app.get("/api/records")
def get_records() -> dict[str, object]:
    """Return all synced records ordered newest-first with triage counts."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT
                record_id,
                patient_name,
                age,
                gender,
                village,
                temperature,
                spo2,
                bp,
                symptoms,
                triage_level,
                triage_reason,
                created_at,
                synced_at
            FROM screening_records
            ORDER BY created_at DESC, rowid DESC
            """
        ).fetchall()

    records: list[dict[str, object]] = []
    high_priority = 0
    moderate = 0
    normal = 0

    for row in rows:
        level = row["triage_level"]
        if level == "HIGH PRIORITY":
            high_priority += 1
        elif level == "MODERATE":
            moderate += 1
        else:
            normal += 1

        try:
            symptoms_list = json.loads(row["symptoms"])
        except json.JSONDecodeError:
            symptoms_list = []

        records.append(
            {
                "record_id": row["record_id"],
                "patient_name": row["patient_name"],
                "age": row["age"],
                "gender": row["gender"],
                "village": row["village"],
                "temperature": row["temperature"],
                "spo2": row["spo2"],
                "bp": row["bp"],
                "symptoms": symptoms_list,
                "triage_level": level,
                "triage_reason": row["triage_reason"],
                "created_at": row["created_at"],
                "synced_at": row["synced_at"],
            }
        )

    total = len(records)
    return {
        "records": records,
        "total": total,
        "high_priority": high_priority,
        "moderate": moderate,
        "normal": normal,
        "summary": {
            "total": total,
            "high_priority": high_priority,
            "moderate": moderate,
            "normal": normal,
        },
    }


@app.delete("/api/records/reset")
def reset_records() -> dict[str, object]:
    """Clear all stored screening records cleanly for demo resets."""
    with get_db() as conn:
        cursor = conn.execute("DELETE FROM screening_records")
        deleted = cursor.rowcount
        conn.commit()
    return {"status": "ok", "deleted": deleted}
