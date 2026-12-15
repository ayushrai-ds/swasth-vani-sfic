"""Swasth-Vani Backend API — Idempotent Offline-First Sync Service.

Provides SQLite-backed synchronization endpoints for rural field screening
records with deterministic, transparent rule-based clinical triage support
across vitals, blood glucose, anemia, vector-borne RDTs, and maternal flags
(preliminary screening only — never an AI medical diagnosis).
"""

from __future__ import annotations

import json
import os
import re
import sqlite3
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator, Literal

from fastapi import Body, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = BASE_DIR.parent / "frontend"
DB_PATH = Path(os.environ.get("SWASTH_DB_PATH") or (BASE_DIR / "swasth_vani.db"))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)

TriageLevel = Literal["HIGH PRIORITY", "MODERATE", "NORMAL"]
ReviewStatus = Literal["Pending Review", "Reviewed", "Referred to CHC"]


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
    pulse_rate: int | None = Field(default=None, ge=25, le=240)
    resp_rate: int | None = Field(default=None, ge=6, le=70)
    blood_glucose: float | None = Field(default=None, ge=20.0, le=800.0)
    glucose_type: str | None = Field(default="Random (RBS)", max_length=32)
    hemoglobin: float | None = Field(default=None, ge=2.0, le=22.0)
    pallor: bool = False
    malaria_rdt: str | None = Field(default="Not Done", max_length=32)
    dengue_rdt: str | None = Field(default="Not Done", max_length=32)
    is_pregnant: bool = False
    symptoms: list[str] = Field(default_factory=list)
    triage_level: TriageLevel | None = None
    triage_reason: str | None = None
    condition_flags: list[str] = Field(default_factory=list)
    recommended_action: str | None = None
    review_status: ReviewStatus = "Pending Review"
    phc_note: str | None = None
    created_at: str | None = None


class BatchSyncPayload(BaseModel):
    """Optional wrapper object when syncing multiple records under a `records` key."""

    records: list[ScreeningRecordIn]


class ReviewUpdateIn(BaseModel):
    """PHC medical officer triage acknowledgment and referral note."""

    review_status: ReviewStatus
    phc_note: str | None = Field(default="", max_length=500)


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def parse_bp(bp_str: str) -> tuple[int, int] | None:
    """Extract systolic and diastolic integer values from a '120/80' string."""
    match = re.match(r"^\s*(\d{2,3})\s*/\s*(\d{2,3})\s*$", bp_str or "")
    if not match:
        return None
    return int(match.group(1)), int(match.group(2))


def compute_rule_triage(
    temperature: float,
    spo2: int,
    bp: str,
    symptoms: list[str],
    pulse_rate: int | None = None,
    resp_rate: int | None = None,
    blood_glucose: float | None = None,
    glucose_type: str | None = None,
    hemoglobin: float | None = None,
    pallor: bool = False,
    malaria_rdt: str | None = None,
    dengue_rdt: str | None = None,
    is_pregnant: bool = False,
) -> tuple[TriageLevel, str, list[str], str]:
    """Deterministic, transparent rule-based screening triage.

    Preliminary screening support only — never a medical diagnosis.
    Returns (triage_level, triage_reason, condition_flags, recommended_action).
    """
    symptom_set = {s.strip() for s in symptoms if s and s.strip()}
    parsed_bp = parse_bp(bp)
    g_type = (glucose_type or "Random (RBS)").strip()
    mal = (malaria_rdt or "Not Done").strip()
    den = (dengue_rdt or "Not Done").strip()

    high_reasons: list[str] = []
    moderate_reasons: list[str] = []
    flags: list[str] = []

    # 1. Temperature & Respiratory / Hypoxia
    if temperature >= 101.0:
        high_reasons.append(f"Temp {temperature:.1f}°F (>= 101°F)")
        flags.append("High Fever")
    elif 99.5 <= temperature <= 100.9:
        moderate_reasons.append(f"Elevated Temp {temperature:.1f}°F (99.5–100.9°F)")
        flags.append("Low-Grade Fever")

    if spo2 < 94:
        high_reasons.append(f"SpO2 {spo2}% (< 94%)")
        flags.append("Hypoxia Risk")

    if resp_rate is not None:
        if resp_rate >= 28:
            high_reasons.append(f"Resp Rate {resp_rate}/min (>= 28)")
            flags.append("Tachypnea")
        elif 22 <= resp_rate <= 27:
            moderate_reasons.append(f"Resp Rate {resp_rate}/min (22–27)")

    # 2. Cardiac / Blood Pressure & Pulse
    if parsed_bp is not None:
        sys_bp, dia_bp = parsed_bp
        if sys_bp >= 180 or dia_bp >= 120:
            high_reasons.append(f"BP {sys_bp}/{dia_bp} (Hypertensive Crisis)")
            flags.append("Hypertensive Crisis")
        elif sys_bp < 90:
            high_reasons.append(f"BP {sys_bp}/{dia_bp} (Hypotension < 90 sys)")
            flags.append("Hypotension Risk")
        elif sys_bp >= 140 or dia_bp >= 90:
            if is_pregnant:
                high_reasons.append(f"Pregnant + BP {sys_bp}/{dia_bp} (Pre-eclampsia risk)")
                flags.append("Maternal Hypertension")
            else:
                moderate_reasons.append(f"Elevated BP {sys_bp}/{dia_bp} (>= 140/90)")
                flags.append("Elevated BP")

    if pulse_rate is not None:
        if pulse_rate >= 120 or pulse_rate <= 45:
            high_reasons.append(f"Pulse {pulse_rate} bpm (Critical rate)")
            flags.append("Cardiac Rate Alert")
        elif pulse_rate >= 101 or pulse_rate <= 54:
            moderate_reasons.append(f"Pulse {pulse_rate} bpm (Borderline)")

    # 3. Critical Symptoms
    if "Chest Pain" in symptom_set:
        high_reasons.append("Chest Pain reported")
        flags.append("Cardiac Symptom")
    if "Breathlessness" in symptom_set:
        high_reasons.append("Breathlessness reported")
        flags.append("Respiratory Distress")
    if "Persistent Vomiting" in symptom_set:
        high_reasons.append("Persistent Vomiting (dehydration risk)")
        flags.append("Dehydration Risk")
    if "Persistent Cough" in symptom_set and "Severe Fatigue" in symptom_set:
        moderate_reasons.append("Persistent Cough + Severe Fatigue")
        flags.append("TB/Respiratory Screen")

    # 4. Maternal / Pre-eclampsia danger signs
    if is_pregnant and (
        "Blurred Vision / Severe Headache" in symptom_set
        or "Pedal Edema (Swelling)" in symptom_set
    ):
        high_reasons.append("Pregnancy danger signs (headache/edema)")
        flags.append("Maternal Danger Sign")
    elif (
        "Blurred Vision / Severe Headache" in symptom_set
        or "Pedal Edema (Swelling)" in symptom_set
    ):
        moderate_reasons.append("Headache/Edema reported")

    # 5. Blood Glucose Screen
    if blood_glucose is not None:
        if blood_glucose < 60:
            high_reasons.append(f"Glucose {blood_glucose:.0f} mg/dL (< 60 hypoglycemia)")
            flags.append("Hypoglycemia Alert")
        elif blood_glucose >= 300:
            high_reasons.append(f"Glucose {blood_glucose:.0f} mg/dL (>= 300 severe)")
            flags.append("Hyperglycemia Alert")
        elif (g_type.startswith("Fasting") and blood_glucose >= 126) or (
            not g_type.startswith("Fasting") and blood_glucose >= 200
        ) or blood_glucose < 70:
            moderate_reasons.append(f"{g_type} Glucose {blood_glucose:.0f} mg/dL")
            flags.append("Dysglycemia Screen")

    # 6. Anemia / Hemoglobin Screen
    if hemoglobin is not None:
        if hemoglobin < 7.0:
            high_reasons.append(f"Hb {hemoglobin:.1f} g/dL (< 7.0 severe anemia)")
            flags.append("Severe Anemia")
        elif hemoglobin < 11.0:
            moderate_reasons.append(f"Hb {hemoglobin:.1f} g/dL (7.0–10.9 anemia)")
            flags.append("Anemia Screen")
    if pallor and "Severe Anemia" not in flags and "Anemia Screen" not in flags:
        moderate_reasons.append("Clinical pallor noted")
        flags.append("Anemia Screen")

    # 7. Vector-Borne Rapid Tests
    if mal == "Positive":
        high_reasons.append("Malaria RDT Positive")
        flags.append("Malaria RDT+")
    if den == "Positive":
        high_reasons.append("Dengue RDT Positive")
        flags.append("Dengue RDT+")

    # Deduplicate flags preserving order
    unique_flags = list(dict.fromkeys(flags))

    if high_reasons:
        return (
            "HIGH PRIORITY",
            " • ".join(high_reasons),
            unique_flags,
            "Immediate PHC medical officer review & stabilization/referral advised.",
        )

    if moderate_reasons:
        return (
            "MODERATE",
            " • ".join(moderate_reasons),
            unique_flags,
            "Same-day PHC consultation & confirmatory test recommended.",
        )

    return (
        "NORMAL",
        "All vitals & screened parameters within standard range",
        unique_flags,
        "Routine preventive counseling & standard home follow-up.",
    )


MIGRATION_COLUMNS: dict[str, str] = {
    "pulse_rate": "INTEGER",
    "resp_rate": "INTEGER",
    "blood_glucose": "REAL",
    "glucose_type": "TEXT",
    "hemoglobin": "REAL",
    "pallor": "INTEGER NOT NULL DEFAULT 0",
    "malaria_rdt": "TEXT DEFAULT 'Not Done'",
    "dengue_rdt": "TEXT DEFAULT 'Not Done'",
    "is_pregnant": "INTEGER NOT NULL DEFAULT 0",
    "condition_flags": "TEXT NOT NULL DEFAULT '[]'",
    "recommended_action": "TEXT DEFAULT ''",
    "review_status": "TEXT NOT NULL DEFAULT 'Pending Review'",
    "phc_note": "TEXT DEFAULT ''",
}


def init_db() -> None:
    """Create SQLite tables, indexes, and migrate any missing screening columns."""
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
                pulse_rate INTEGER,
                resp_rate INTEGER,
                blood_glucose REAL,
                glucose_type TEXT,
                hemoglobin REAL,
                pallor INTEGER NOT NULL DEFAULT 0,
                malaria_rdt TEXT DEFAULT 'Not Done',
                dengue_rdt TEXT DEFAULT 'Not Done',
                is_pregnant INTEGER NOT NULL DEFAULT 0,
                symptoms TEXT NOT NULL,
                triage_level TEXT NOT NULL,
                triage_reason TEXT NOT NULL,
                condition_flags TEXT NOT NULL DEFAULT '[]',
                recommended_action TEXT DEFAULT '',
                review_status TEXT NOT NULL DEFAULT 'Pending Review',
                phc_note TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                synced_at TEXT NOT NULL
            )
            """
        )

        existing_cols = {
            row[1]
            for row in conn.execute("PRAGMA table_info(screening_records)").fetchall()
        }
        for col_name, col_def in MIGRATION_COLUMNS.items():
            if col_name not in existing_cols:
                conn.execute(
                    f"ALTER TABLE screening_records ADD COLUMN {col_name} {col_def}"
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
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api")
def root() -> dict[str, str]:
    """API info endpoint for quick service verification."""
    return {
        "service": "Swasth-Vani Offline-First Sync API",
        "version": "2.0.0",
        "status": "running",
        "docs": "/docs",
    }


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Health check endpoint polled by the PWA sync engine."""
    return {
        "status": "healthy",
        "service": "swasth-vani-api",
        "version": "2.0.0",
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
            triage_level, computed_reason, computed_flags, computed_action = compute_rule_triage(
                temperature=item.temperature,
                spo2=item.spo2,
                bp=item.bp,
                symptoms=item.symptoms,
                pulse_rate=item.pulse_rate,
                resp_rate=item.resp_rate,
                blood_glucose=item.blood_glucose,
                glucose_type=item.glucose_type,
                hemoglobin=item.hemoglobin,
                pallor=item.pallor,
                malaria_rdt=item.malaria_rdt,
                dengue_rdt=item.dengue_rdt,
                is_pregnant=item.is_pregnant,
            )
            triage_reason = (item.triage_reason or "").strip() or computed_reason
            flags = item.condition_flags if item.condition_flags else computed_flags
            recommended_action = (item.recommended_action or "").strip() or computed_action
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
                    pulse_rate,
                    resp_rate,
                    blood_glucose,
                    glucose_type,
                    hemoglobin,
                    pallor,
                    malaria_rdt,
                    dengue_rdt,
                    is_pregnant,
                    symptoms,
                    triage_level,
                    triage_reason,
                    condition_flags,
                    recommended_action,
                    review_status,
                    phc_note,
                    created_at,
                    synced_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                    int(item.pulse_rate) if item.pulse_rate is not None else None,
                    int(item.resp_rate) if item.resp_rate is not None else None,
                    round(float(item.blood_glucose), 1) if item.blood_glucose is not None else None,
                    (item.glucose_type or "Random (RBS)").strip(),
                    round(float(item.hemoglobin), 1) if item.hemoglobin is not None else None,
                    1 if item.pallor else 0,
                    (item.malaria_rdt or "Not Done").strip(),
                    (item.dengue_rdt or "Not Done").strip(),
                    1 if item.is_pregnant else 0,
                    json.dumps(item.symptoms, ensure_ascii=False),
                    triage_level,
                    triage_reason,
                    json.dumps(flags, ensure_ascii=False),
                    recommended_action,
                    item.review_status or "Pending Review",
                    (item.phc_note or "").strip(),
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


def _row_to_dict(row: sqlite3.Row) -> dict[str, object]:
    """Serialize a SQLite screening row cleanly into an API JSON object."""
    try:
        symptoms_list = json.loads(row["symptoms"])
    except (json.JSONDecodeError, TypeError):
        symptoms_list = []

    try:
        flags_list = json.loads(row["condition_flags"] or "[]")
    except (json.JSONDecodeError, TypeError):
        flags_list = []

    return {
        "record_id": row["record_id"],
        "patient_name": row["patient_name"],
        "age": row["age"],
        "gender": row["gender"],
        "village": row["village"],
        "temperature": row["temperature"],
        "spo2": row["spo2"],
        "bp": row["bp"],
        "pulse_rate": row["pulse_rate"],
        "resp_rate": row["resp_rate"],
        "blood_glucose": row["blood_glucose"],
        "glucose_type": row["glucose_type"] or "Random (RBS)",
        "hemoglobin": row["hemoglobin"],
        "pallor": bool(row["pallor"]),
        "malaria_rdt": row["malaria_rdt"] or "Not Done",
        "dengue_rdt": row["dengue_rdt"] or "Not Done",
        "is_pregnant": bool(row["is_pregnant"]),
        "symptoms": symptoms_list,
        "triage_level": row["triage_level"],
        "triage_reason": row["triage_reason"],
        "condition_flags": flags_list,
        "recommended_action": row["recommended_action"] or "",
        "review_status": row["review_status"] or "Pending Review",
        "phc_note": row["phc_note"] or "",
        "created_at": row["created_at"],
        "synced_at": row["synced_at"],
    }


@app.get("/api/records")
def get_records() -> dict[str, object]:
    """Return all synced records ordered newest-first with triage counts."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT *
            FROM screening_records
            ORDER BY created_at DESC, rowid DESC
            """
        ).fetchall()

    records: list[dict[str, object]] = []
    high_priority = 0
    moderate = 0
    normal = 0

    for row in rows:
        item = _row_to_dict(row)
        level = item["triage_level"]
        if level == "HIGH PRIORITY":
            high_priority += 1
        elif level == "MODERATE":
            moderate += 1
        else:
            normal += 1
        records.append(item)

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


@app.patch("/api/records/{record_id}/review")
def update_review_status(record_id: str, body: ReviewUpdateIn) -> dict[str, object]:
    """Allow a PHC doctor to mark a synced record Reviewed or Referred with notes."""
    with get_db() as conn:
        cursor = conn.execute(
            """
            UPDATE screening_records
            SET review_status = ?, phc_note = ?
            WHERE record_id = ?
            """,
            (body.review_status, (body.phc_note or "").strip(), record_id.strip()),
        )
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Record not found")

        row = conn.execute(
            "SELECT * FROM screening_records WHERE record_id = ?",
            (record_id.strip(),),
        ).fetchone()

    return {"status": "ok", "record": _row_to_dict(row)}


@app.delete("/api/records/reset")
def reset_records() -> dict[str, object]:
    """Clear all stored screening records cleanly for demo resets."""
    with get_db() as conn:
        cursor = conn.execute("DELETE FROM screening_records")
        deleted = cursor.rowcount
        conn.commit()
    return {"status": "ok", "deleted": deleted}


if FRONTEND_DIR.is_dir():
    # Mount the PWA static frontend at root after all /api/* routes for single-origin cloud hosting
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
