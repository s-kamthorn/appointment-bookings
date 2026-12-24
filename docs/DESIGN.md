# Architecture & Design Specification

## 1. System Architecture

The application follows a clean layered architecture separating HTTP transport, validation, authorization/business logic, and persistence so the in-memory dictionary store can be replaced with PostgreSQL without modifying services or routers.

```mermaid
flowchart LR
    UI["Vanilla HTML/CSS/JS Frontend"] --> R["FastAPI Routers (sync def)"]
    R --> D["Auth & RBAC Dependencies (HTTPBearer / JWT)"]
    R --> S["Service Layer (AuthService / BookingService)"]
    S --> V["Pydantic v2 Schemas & Slot Validator"]
    S --> REPO["Repository Layer (InMemory dict + threading.Lock)"]
```

### Layer Responsibilities
- **`app/core/`**: Environment configuration (`config.py`), direct `bcrypt` + `PyJWT` primitives (`security.py`), and FastAPI dependency injection (`dependencies.py`).
- **`app/schemas/`**: Strict separation of request/response Pydantic v2 models (`hashed_password` never exists on any response model) plus time-slot parsing and date validation.
- **`app/repositories/`**: Immutable `@dataclass(frozen=True)` entities (`User`, `Booking`) backed by Python dictionaries with a `threading.Lock` guarding check-and-write booking mutations.
- **`app/services/`**: Domain rules, RBAC scoping, IDOR ownership checks (`403 Forbidden`), and historical read-only protection.
- **`app/routers/`**: Thin synchronous HTTP endpoints delegating business rules to services.
- **`app/static/`**: Self-contained Vanilla HTML/CSS/JS (`login.html`, `booking.html`, `styles.css`, `app.js`) with zero external CDN dependencies.

---

## 2. Domain & Time-Slot Rules

1. **Dual-Format Time-Slot Parser (`parse_time_slot`)**:
   - Accepts both **24-hour** (`10:00-11:00`, `14:15-15:00`, `23:45-24:00`) and **12-hour** (`10am-11am`, `2pm-3:30pm`, `11pm-12am`) ranges and normalizes storage to canonical 24-hour `HH:MM-HH:MM`.
   - Enforces **15-minute alignment** (`:00`, `:15`, `:30`, `:45`), `end > start`, and a **minimum duration of 15 minutes** (`422 Unprocessable Entity` on violation).
2. **Interval Overlap Detection (`409 Conflict`)**:
   - Instead of fragile exact-string comparison, each booking stores `(start_min, end_min)` in minutes from midnight.
   - Two bookings on the same `booking_date` conflict if and only if `start_a < end_b and start_b < end_a`.
   - Adjacent back-to-back bookings (e.g., `10:00-10:30` and `10:30-11:00`) are permitted; partial overlaps (e.g., `10:00-11:00` and `10:30-11:30`) return `409 Conflict`.
   - Updating an existing booking excludes its own `booking_id` from the overlap check so users can resize their own slot cleanly.
3. **Date Boundary & Historical Records**:
   - `booking_date` defaults to today in the configured business timezone (`APP_TIMEZONE=Asia/Bangkok`), preventing UTC container midnight drift.
   - Creating or rescheduling onto a past date (`booking_date < today`) is rejected with `422`.
   - Any valid 24-hour slot on `today` is allowed (supporting walk-in/same-day recording and avoiding time-of-day test failures).
   - Existing appointments on past dates (`booking_date < today`) remain viewable for historical reference but are immutable (`400 Bad Request` on `PUT`/`DELETE`).

---

## 3. UI/UX Design Decisions

- **Role-Tailored Agenda Cards**: Regular users only ever see their own appointments, so redundant owner labels are omitted from cards in User view; Admin view displays owner avatars, usernames, and `All | Mine` filters.
- **Sunday–Saturday Week Strip**: Anchored to `Sun–Sat` with only `Today` highlighted, booking indicator dots, and clickable past dates that switch the right panel into read-only `Historical` view without adding extra tab bars.
- **Separated 24-Hour Selectors**: Separate `Hour (00–23 / 00–24)` and `Minute (00, 15, 30, 45)` controls with Quick Duration pills (`15m`–`2h`) prevent long dropdown scrolling and invalid minute inputs.
- **XSS-Safe Rendering**: All dynamic values (`username`, `time_slot`, error messages) are written exclusively through `textContent`.

### Verified UI Screenshots

**Regular User View (`alice`)** — Clean owner-free agenda cards and 24-hour slot picker:

![Regular User Booking View](screenshots/booking-user.png)

**Admin View (`admin`)** — Multi-user visibility with owner avatars and `All | Mine` filter controls:

![Admin Booking View](screenshots/booking-admin.png)

---

## 4. Test Pyramid Strategy (4 Layers)

All tests run via `pytest` in seconds with zero external browser binaries required:

| Layer | File | Coverage |
| :--- | :--- | :--- |
| **1. Smoke** | `tests/test_smoke.py` | `/health`, `/` redirect, HTML/CSS/JS serving, OpenAPI `/docs`, startup demo seeding |
| **2. Unit** | `tests/test_unit.py` | 24h/12h slot parser, 15-min rules, interval overlap math, `bcrypt`, JWT expiry |
| **3. API & Security** | `tests/test_auth.py`, `tests/test_bookings.py` | Strict `401` vs `403` (IDOR & admin route), CRUD lifecycle, `404`, `409` overlap, multi-day & read-only past dates |
| **4. Concurrency** | `tests/test_concurrency.py` | 10-thread `ThreadPoolExecutor` race on overlapping slots asserting exactly `1 × 201` and `9 × 409` |
