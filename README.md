# Appointment Booking API & Web App

A focused, production-minded appointment booking REST API and web portal built with **FastAPI**, **Pydantic v2**, **PyJWT**, **bcrypt**, and **Vanilla HTML/CSS/JavaScript**.

It implements role-based access control (Admin vs Regular User), IDOR protection, multi-day 24-hour scheduling with 15-minute slot validation, read-only historical views, and thread-safe interval overlap conflict detection.

For architecture diagrams, domain rules, and test strategy details, see [docs/DESIGN.md](docs/DESIGN.md).

## UI Preview

| Regular User View (`alice`) | Admin View (`admin`) |
| :---: | :---: |
| ![Regular User View](docs/screenshots/booking-user.png) | ![Admin View](docs/screenshots/booking-admin.png) |

---

## Quickstart

### 1. Local Virtual Environment (Recommended)

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Optional environment configuration (safe local defaults are built in so the app runs out of the box):

```bash
cp .env.example .env
```

Once running:
- **Web Portal:** http://127.0.0.1:8000/login.html
- **Interactive Swagger UI:** http://127.0.0.1:8000/docs
- **Health Check:** http://127.0.0.1:8000/health

### 2. Docker

```bash
docker build -t appointment-bookings .
docker run --rm -p 8000:8000 --env-file .env.example appointment-bookings
```

---

## Pre-Seeded Demo Accounts

Passwords are hashed at startup using `bcrypt`. The login page also provides 1-click autofill buttons for fast review.

| Username | Password | Role (`is_admin`) | Permissions |
| :--- | :--- | :--- | :--- |
| `admin` | `Admin@123` | Admin (`true`) | View and manage all bookings across all users |
| `alice` | `Alice@123` | User (`false`) | Create, view, reschedule, and cancel own bookings only |
| `bob` | `Bob@123` | User (`false`) | Create, view, reschedule, and cancel own bookings only |

At server startup, four sample bookings (one historical record on yesterday, two on today, and one on tomorrow) are seeded so role differences and historical viewing can be tested immediately.

---

## API Endpoints

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Liveness health check (`{"status": "ok"}`) |
| `POST` | `/api/auth/login` | Public | Validate credentials and issue Bearer JWT |
| `GET` | `/api/auth/me` | Authenticated | Return current user profile (never exposes password hash) |
| `POST` | `/api/bookings` | Authenticated | Book a time slot (`booking_date` optional, defaults to today) |
| `GET` | `/api/bookings` | Authenticated | List all bookings (Admin) or own bookings (User) |
| `GET` | `/api/admin/bookings` | Admin only | List all bookings (`403 Forbidden` for non-admin users) |
| `GET` | `/api/bookings/{id}` | Owner or Admin | View a single booking (`403` on IDOR attempt, `404` if missing) |
| `PUT` | `/api/bookings/{id}` | Owner or Admin | Reschedule date/time slot (`409` on overlap, `400` if historical) |
| `DELETE` | `/api/bookings/{id}` | Owner or Admin | Cancel a booking (`204 No Content`, `400` if historical) |

Both 24-hour (`"10:00-11:00"`, `"14:15-15:00"`) and 12-hour (`"10am-11am"`, `"2pm-3:30pm"`) time-slot strings are accepted in 15-minute increments with a minimum duration of 15 minutes.

---

## Running Automated Tests

```bash
pytest -v
```

The test suite covers 4 layers (41 test cases, running cleanly with zero warnings):
1. **Smoke (`tests/test_smoke.py`):** `/health`, static pages/assets, Swagger `/docs`, demo seeding.
2. **Unit (`tests/test_unit.py`):** 24h/12h slot parser, 15-minute validation, interval overlap math, `bcrypt`, JWT expiry.
3. **API & Security (`tests/test_auth.py`, `tests/test_bookings.py`):** Strict `401` vs `403` (IDOR & admin guard), CRUD, `409` overlap conflicts, multi-day isolation, and historical read-only enforcement.
4. **Concurrency (`tests/test_concurrency.py`):** 10 concurrent threads competing for overlapping slots asserting exactly `1 × 201 Created` and `9 × 409 Conflict`.

---

## Design Decisions & Production Readiness

### 1. Layered Architecture & Repository Pattern
Business logic (`app/services/`) never touches Python dictionaries directly; it depends on `InMemoryUserRepository` and `InMemoryBookingRepository` (`app/repositories/`) via FastAPI `Depends`. Swapping in PostgreSQL (SQLAlchemy/psycopg) requires only new repository implementations while keeping services, routers, and schemas unchanged.

### 2. Intentional Sync `def` (Instead of Forcing `async def`)
All FastAPI endpoints and dependencies intentionally use synchronous `def`:
- Storage is an in-memory dictionary (no async network I/O).
- Authentication (`bcrypt.checkpw`) is CPU-bound blocking work, and booking mutations acquire a synchronous `threading.Lock`.
- Running blocking work inside `async def` would stall the ASGI event loop. Using `def` allows FastAPI/Starlette to offload each request safely onto its worker threadpool.
- **Production migration path:** When migrating to PostgreSQL with `asyncpg` / SQLAlchemy Async, switch I/O-bound endpoints to `async def` while offloading CPU-bound `bcrypt` verification via `anyio.to_thread.run_sync`.

### 3. Concurrency Safety & Multi-Instance Scaling
`InMemoryBookingRepository` protects check-and-write mutations (`create`, `update`, `delete`) with a `threading.Lock` and returns immutable `@dataclass(frozen=True)` records, eliminating check-then-act race conditions within a single process.
- **Multi-instance production migration:** Across multiple Uvicorn workers or Kubernetes pods, a process-local `threading.Lock` is insufficient. Replace it with PostgreSQL-enforced range constraints (`EXCLUDE USING gist` on `(booking_date, int4range(start_min, end_min))`) or transactional `SELECT ... FOR UPDATE` row locking (or a Redis distributed lock where cross-service coordination is required).

### 4. Production Security Hardening
- **Token Storage:** The demo frontend stores the JWT in `localStorage` for simplicity and transparent review. In production, store tokens in `HttpOnly; Secure; SameSite=Strict` cookies with short-lived access tokens (5–15 min) and rotating refresh tokens backed by a revocation list.
- **Timing-Attack Defense:** Login executes a pre-computed dummy `bcrypt` check when a username does not exist so valid vs invalid usernames take equivalent time.
- **Additional Production Controls:** Add per-IP/account rate limiting on `POST /api/auth/login`, enforce secret loading from a secrets manager (Vault/KMS) with startup refusal on weak keys, add structured JSON audit logs (request ID, actor, target booking ID, outcome), and run Playwright E2E checks in a dedicated CI stage.
