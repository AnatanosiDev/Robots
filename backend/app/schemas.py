from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserRegister(BaseModel):
    username: str = Field(min_length=3, max_length=80)
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=6, max_length=80)


class UserLogin(BaseModel):
    username: str = Field(min_length=3, max_length=80)
    password: str = Field(min_length=1, max_length=80)


class UserRead(BaseModel):
    id: int
    username: str
    email: EmailStr
    full_name: str
    role: str

    model_config = ConfigDict(from_attributes=True)


class AuthResponse(BaseModel):
    token: str
    user: UserRead


class RegistrationCreate(BaseModel):
    phone: str = Field(min_length=5, max_length=40)


class RegistrationRead(BaseModel):
    id: int
    event_id: int
    name: str
    email: EmailStr
    phone: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class EventBase(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    description: str = Field(min_length=10)
    location: str = Field(min_length=3, max_length=160)
    starts_at: datetime
    robot_type: str = Field(min_length=2, max_length=80)
    capacity: int = Field(gt=0, le=10000)
    image_url: str = Field(min_length=8, max_length=500)


class EventCreate(EventBase):
    pass


class EventRead(EventBase):
    id: int
    created_at: datetime
    registrations_count: int
    seats_left: int

    model_config = ConfigDict(from_attributes=True)


class EventDetails(EventRead):
    registrations: list[RegistrationRead] = []
