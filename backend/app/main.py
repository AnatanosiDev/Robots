import base64
import hashlib
import hmac
import json
import os
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from .database import Base, engine, get_db
from .models import Event, Registration, User
from .schemas import (
    AuthResponse,
    EventCreate,
    EventDetails,
    EventRead,
    RegistrationCreate,
    RegistrationRead,
    UserLogin,
    UserRead,
    UserRegister,
)

Base.metadata.create_all(bind=engine)

SECRET_KEY = os.getenv("SECRET_KEY", "robots-local-secret")
ADMIN_USERNAME = "Admin"
ADMIN_PASSWORD = "Admin123"
ADMIN_EMAIL = "admin@robots-events.com"

app = FastAPI(title="Robots Events API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def hash_password(password: str, salt: str | None = None) -> str:
    current_salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        current_salt.encode("utf-8"),
        120_000,
    ).hex()
    return f"{current_salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    salt, expected_digest = stored_hash.split("$", 1)
    actual_digest = hash_password(password, salt).split("$", 1)[1]
    return hmac.compare_digest(actual_digest, expected_digest)


def create_token(user: User) -> str:
    payload = {
        "sub": user.id,
        "role": user.role,
        "exp": int((datetime.now(timezone.utc) + timedelta(days=7)).timestamp()),
    }
    payload_bytes = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    payload_part = base64.urlsafe_b64encode(payload_bytes).decode("utf-8").rstrip("=")
    signature = hmac.new(SECRET_KEY.encode("utf-8"), payload_part.encode("utf-8"), hashlib.sha256)
    signature_part = base64.urlsafe_b64encode(signature.digest()).decode("utf-8").rstrip("=")
    return f"{payload_part}.{signature_part}"


def decode_token(token: str) -> dict:
    try:
        payload_part, signature_part = token.split(".", 1)
        expected_signature = hmac.new(
            SECRET_KEY.encode("utf-8"),
            payload_part.encode("utf-8"),
            hashlib.sha256,
        ).digest()
        actual_signature = base64.urlsafe_b64decode(signature_part + "=" * (-len(signature_part) % 4))
        if not hmac.compare_digest(actual_signature, expected_signature):
            raise ValueError
        payload_bytes = base64.urlsafe_b64decode(payload_part + "=" * (-len(payload_part) % 4))
        payload = json.loads(payload_bytes)
    except (ValueError, json.JSONDecodeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Нужно войти заново")

    if payload.get("exp", 0) < int(datetime.now(timezone.utc).timestamp()):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Сессия истекла")
    return payload


def get_current_user(
    authorization: str = Header(default=""),
    db: Session = Depends(get_db),
) -> User:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Сначала войдите в аккаунт")

    payload = decode_token(authorization.removeprefix("Bearer ").strip())
    user = db.get(User, payload["sub"])
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Пользователь не найден")
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Доступно только админу")
    return current_user


def to_event_read(event: Event) -> EventRead:
    registrations_count = len(event.registrations)
    return EventRead(
        id=event.id,
        title=event.title,
        description=event.description,
        location=event.location,
        starts_at=event.starts_at,
        robot_type=event.robot_type,
        capacity=event.capacity,
        image_url=event.image_url,
        created_at=event.created_at,
        registrations_count=registrations_count,
        seats_left=max(event.capacity - registrations_count, 0),
    )


def seed_admin(db: Session) -> None:
    admin = db.scalar(select(User).where(User.username == ADMIN_USERNAME))
    if admin:
        if admin.email != ADMIN_EMAIL:
            admin.email = ADMIN_EMAIL
            db.commit()
        return

    db.add(
        User(
            username=ADMIN_USERNAME,
            email=ADMIN_EMAIL,
            full_name="Администратор",
            password_hash=hash_password(ADMIN_PASSWORD),
            role="admin",
        )
    )
    db.commit()


def seed_events(db: Session) -> None:
    events_count = db.scalar(select(func.count(Event.id)))
    if events_count:
        return

    now = datetime.utcnow()
    demo_events = [
        Event(
            title="RoboLab: сборка мобильного робота",
            description="Практический воркшоп для новичков: соберем шасси, подключим датчики и запустим первого автономного робота.",
            location="Москва, Технопарк РобоHub",
            starts_at=now + timedelta(days=5, hours=3),
            robot_type="Образовательные роботы",
            capacity=24,
            image_url="https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=1200&q=80",
        ),
        Event(
            title="Битва роботов: мини-сумо",
            description="Турнир компактных роботов на арене. Участники смогут протестировать стратегию, механику и алгоритмы управления.",
            location="Санкт-Петербург, FabLab Arena",
            starts_at=now + timedelta(days=12, hours=6),
            robot_type="Соревновательные роботы",
            capacity=40,
            image_url="https://images.unsplash.com/photo-1516192518150-0d8fee5425e3?auto=format&fit=crop&w=1200&q=80",
        ),
        Event(
            title="AI Robotics Meetup",
            description="Встреча инженеров и энтузиастов: компьютерное зрение, навигация, манипуляторы и реальные кейсы внедрения.",
            location="Онлайн + Казань, IT Park",
            starts_at=now + timedelta(days=20, hours=2),
            robot_type="AI и автономные системы",
            capacity=120,
            image_url="https://images.unsplash.com/photo-1581090464777-f3220bbe1b8b?auto=format&fit=crop&w=1200&q=80",
        ),
    ]
    db.add_all(demo_events)
    db.commit()


@app.on_event("startup")
def on_startup() -> None:
    db = next(get_db())
    try:
        seed_admin(db)
        seed_events(db)
    finally:
        db.close()


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserRegister, db: Session = Depends(get_db)) -> AuthResponse:
    existing_user = db.scalar(
        select(User).where(or_(User.username == payload.username, User.email == payload.email))
    )
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Пользователь с таким логином или email уже существует",
        )

    user = User(
        username=payload.username,
        email=payload.email,
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        role="user",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return AuthResponse(token=create_token(user), user=user)


@app.post("/api/auth/login", response_model=AuthResponse)
def login_user(payload: UserLogin, db: Session = Depends(get_db)) -> AuthResponse:
    user = db.scalar(select(User).where(User.username == payload.username))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Неверный логин или пароль")

    return AuthResponse(token=create_token(user), user=user)


@app.get("/api/auth/me", response_model=UserRead)
def get_me(current_user: User = Depends(get_current_user)) -> User:
    return current_user


@app.get("/api/events", response_model=list[EventRead])
def list_events(db: Session = Depends(get_db)) -> list[EventRead]:
    events = db.scalars(
        select(Event).options(selectinload(Event.registrations)).order_by(Event.starts_at)
    ).all()
    return [to_event_read(event) for event in events]


@app.get("/api/events/{event_id}", response_model=EventDetails)
def get_event(event_id: int, db: Session = Depends(get_db)) -> EventDetails:
    event = db.scalar(
        select(Event).options(selectinload(Event.registrations)).where(Event.id == event_id)
    )
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Мероприятие не найдено")

    event_read = to_event_read(event)
    return EventDetails(**event_read.model_dump(), registrations=event.registrations)


@app.post("/api/events", response_model=EventRead, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> EventRead:
    event = Event(**payload.model_dump())
    db.add(event)
    db.commit()
    db.refresh(event)
    event.registrations = []
    return to_event_read(event)


@app.post(
    "/api/events/{event_id}/registrations",
    response_model=RegistrationRead,
    status_code=status.HTTP_201_CREATED,
)
def register_for_event(
    event_id: int,
    payload: RegistrationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RegistrationRead:
    event = db.scalar(
        select(Event).options(selectinload(Event.registrations)).where(Event.id == event_id)
    )
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Мероприятие не найдено")
    if len(event.registrations) >= event.capacity:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Свободных мест уже нет")

    duplicate = db.scalar(
        select(Registration).where(
            Registration.event_id == event_id,
            Registration.email == current_user.email,
        )
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Вы уже записаны на это мероприятие",
        )

    registration = Registration(
        event_id=event_id,
        name=current_user.full_name,
        email=current_user.email,
        phone=payload.phone,
    )
    db.add(registration)
    db.commit()
    db.refresh(registration)
    return registration
