from pathlib import Path
from typing import Dict

from fastapi import FastAPI
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.routers import auth, bookings

STATIC_DIR = Path(__file__).resolve().parent / "static"

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="Appointment booking REST API and web portal with JWT authentication, RBAC, and thread-safe interval conflict detection.",
)

app.include_router(auth.router)
app.include_router(bookings.router)

if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/health", tags=["System"])
def health_check() -> Dict[str, str]:
    return {"status": "ok"}


@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    return RedirectResponse(url="/login.html", status_code=302)


@app.get("/login.html", include_in_schema=False)
def login_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "login.html")


@app.get("/booking.html", include_in_schema=False)
def booking_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "booking.html")
