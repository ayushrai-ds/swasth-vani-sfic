# Swasth-Vani — Offline-First Rural Healthcare Screening Assistant

**Seva First Innovation Challenge (SFIC) Prototype**

Swasth-Vani empowers rural ASHA/ANM health workers to screen patients with **zero internet connectivity**, compute transparent **rule-based preliminary triage** on-device, queue records safely in **IndexedDB**, and automatically sync idempotently to a **FastAPI + SQLite** Primary Health Centre (PHC) dashboard when connectivity returns.

> **Disclaimer:** Swasth-Vani provides *Preliminary Screening Triage — Not a Medical Diagnosis*. All triage levels use deterministic, transparent clinical thresholds.

---

## Live Online Demo (Hosted Now)

| Surface | Live URL | Notes |
| --- | --- | --- |
| **Google Sites (Public Showcase)** | https://sites.google.com/view/swasth-vani-sfic | Full-page live embed of the deployed FastAPI + PWA app |
| **Full-Stack Cloud App (Render)** | https://swasth-vani-ete0.onrender.com/ | Single-origin FastAPI + SQLite + PWA ([API Health](https://swasth-vani-ete0.onrender.com/api/health) • [Swagger Docs](https://swasth-vani-ete0.onrender.com/docs)) |
| **GitHub Pages PWA** | https://ayushrai-ds.github.io/swasth-vani-sfic/ | Static PWA automatically synced to the Render FastAPI backend |

> **Note (Render Free Tier):** If idle for 15+ minutes, the Render backend wakes up on the first visit in ~20–35 seconds (Swasth-Vani queues entries safely in IndexedDB and auto-syncs via its 4-second watchdog once awake).

---

## Screening Protocols & Clinical Guardrails

- **Core Clinical Vitals:** Temperature (°F), SpO2 (%), Blood Pressure (systolic/diastolic crisis & hypotension checks), and Pulse Rate (bpm).
- **Targeted Rural Screening Tests (Optional):**
  - **Blood Glucose (Glucometer):** Random (RBS) or Fasting (FBS) thresholds for hypoglycemia (`<60 mg/dL`) and severe hyperglycemia (`≥300 mg/dL`).
  - **Anemia / Hemoglobin (Anemia Mukt Bharat):** Hemoglobin (`g/dL`, severe `<7.0`, moderate `<11.0`) + clinical pallor toggle.
  - **Vector-Borne Rapid Kits:** Malaria RDT & Dengue RDT (`N/A` | `Negative` | `Positive`).
  - **Respiratory & Maternal (ANC):** Respiratory rate (`≥28/min`) + Pregnancy (ANC) pre-eclampsia danger-sign screening (`BP ≥140/90`, headache/blurred vision, pedal edema).
- **PHC Doctor Clinical Drawer:** Inspect any patient's full test panel, add medical officer notes, mark **Reviewed** or **Referred to CHC** (`PATCH /api/records/{record_id}/review`), or print a clean screening slip.

---

## Architecture & Zero-Failure Stack

- **Frontend (Zero External CDNs):** Pure HTML5, CSS3 (Grid/Flexbox + system/Devanagari typography), Vanilla ES6+, **IndexedDB** (`frontend/db.js`), **Service Worker** (`frontend/sw.js`), **Web App Manifest** (`frontend/manifest.json`), and pure inline SVG icons & charts.
- **Backend:** Python **FastAPI** + **SQLite** (`backend/swasth_vani.db`) with CORS enabled and idempotent `INSERT OR IGNORE` keyed on client-generated UUIDs (`record_id`).

### Project Structure

```text
swasth-vani/
├── .github/workflows/
│   └── deploy-pages.yml     # GitHub Actions auto-deploy for GitHub Pages
├── backend/
│   ├── main.py              # FastAPI server + SQLite idempotent sync API + static SPA host
│   └── requirements.txt     # Python dependencies (fastapi, uvicorn, pydantic)
├── frontend/
│   ├── index.html           # App shell (Header + Tab 1 Screening + Tab 2 Dashboard + Drawer)
│   ├── style.css            # Medical-Tech UI design system
│   ├── db.js                # IndexedDB persistence layer
│   ├── app.js               # Bilingual EN/HI, Voice input, Rule Triage, Auto-Sync, SVG Charts
│   ├── sw.js                # Offline-first Service Worker asset cache (v7)
│   ├── manifest.json        # PWA install manifest
│   └── icon.svg             # Local vector PWA icon
├── presentation/
│   ├── architecture_slide.html      # Interactive 16:9 v2.0 architecture diagram
│   ├── Swasth-Vani-SFIC-Pitch.pdf   # Redesigned 11-slide Canva pitch deck (PDF)
│   └── Swasth-Vani-SFIC-Pitch.pptx  # Redesigned 11-slide Canva pitch deck (PPTX)
├── Dockerfile               # Single-origin container deployment
├── render.yaml              # Render Blueprint configuration
└── README.md
```

---

## Quick Start (Local Demo Setup)

### 1. Start the FastAPI Backend (`port 8000`)

Open Terminal 1 inside `swasth-vani`:

**Windows PowerShell (using included `.venv`):**
```powershell
cd swasth-vani
.\backend\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000
```

*(If setting up fresh on another machine without `.venv`:)*
```powershell
cd swasth-vani\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Verify API docs at: `http://localhost:8000/docs`

### 2. Start the Frontend PWA Server (`port 5500`)

Open Terminal 2 inside `swasth-vani`:

```powershell
cd swasth-vani
python -m http.server 5500 --directory frontend
```

Open in Chrome / Edge:
**`http://localhost:5500`**

> **Tip before going on stage:** Open `http://localhost:5500` once while both servers are running so the Service Worker (`sw.js`) caches the complete UI shell in the browser. After that, the UI loads even with zero internet.

---

## Online Cloud & Google Sites Deployment

Swasth-Vani supports **single-origin full-stack cloud hosting** (FastAPI serves both the API and `frontend/` PWA cleanly) and is deployed live:

1. **Full Real-Time Stack (Render / Docker):** Deployed at https://swasth-vani-ete0.onrender.com/ via [`render.yaml`](render.yaml) (also portable via [`Dockerfile`](Dockerfile)) and embedded full-page on Google Sites at https://sites.google.com/view/swasth-vani-sfic.
2. **GitHub Pages Static PWA:** [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) publishes `frontend/` automatically to https://ayushrai-ds.github.io/swasth-vani-sfic/ on every push to `main`, automatically routing sync calls to the Render FastAPI backend (or any custom `?api=https://...` instance).

---

## Pre-Presentation Clean Reset

Before walking on stage, clear any rehearsal test records from SQLite and browser IndexedDB:
1. Click **Reset** in the **PHC Doctor Triage Dashboard** header (clears both SQLite and IndexedDB), **or**
2. Run via PowerShell:
   ```powershell
   Invoke-RestMethod -Method Delete http://127.0.0.1:8000/api/records/reset
   ```
   and refresh `http://localhost:5500`.

---

## 60-Second Stage Demo Checklist (December 15)

1. **0:00–0:10 | Bilingual & Zero-CDN Ready:**
   - Show the **Online • Auto-Sync Active** pulsing green pill.
   - Click **`EN | हिंदी`** once to show instant bilingual translation for rural ASHA workers, then toggle back (or keep in Hindi/English as preferred).
2. **0:10–0:25 | Simulate Zero-Connectivity Field Screening:**
   - Flip **`Simulate Offline`** ON in the top bar -> status pill turns red (**Offline Mode • Local Queue**), and voice mic gracefully disables offline.
   - Enter a patient (e.g., *Mohan Lal, 56, Male, Rampur*, Temp `102.4°F`, SpO2 `90%`, BP `142/90`, tap **Breathlessness**).
   - Point out the **Live Rule-Based Triage Preview** turning **HIGH PRIORITY** with the transparent trigger reason and *"Preliminary Screening Triage — Not a Medical Diagnosis"* label.
   - Click **Save Screening Record** -> toast **"Saved Offline to IndexedDB"** appears; **Pending Sync** counter increments to `1 Pending` with an amber **Pending Sync** badge in the queue list.
3. **0:25–0:40 | Instant Auto-Sync on Reconnect:**
   - Flip **`Simulate Offline`** OFF -> status pill turns green (**Online • Auto-Sync Active**).
   - Within a second, toast **"Auto-Synced 1 Record!"** fires, `1 Pending` drops to `0 Pending`, and the amber badge flips to green **`✓ Synced`**.
4. **0:40–0:60 | PHC Doctor Triage Dashboard & CSV Export:**
   - Switch to **PHC Doctor Triage Dashboard**.
   - Click **Load Demo Data** to populate 5 realistic Indian rural cases -> Bento KPI cards, the offline **inline SVG Donut Chart**, Detected Screening Alerts bars, and filterable table update immediately.
   - Filter by **High Priority** to show urgent triage isolation, then click **Export CSV Report** to download the PHC-ready spreadsheet.
