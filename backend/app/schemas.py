from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterIn(BaseModel):
    email: EmailStr
    name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=72)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    name: str
    role: str
    ward_id: int | None = None
    department: str | None = None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class WardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str
    boundary: dict


class LogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    status: str
    note: str
    actor: str
    created_at: datetime


class ReportOut(BaseModel):
    id: int
    category: str
    category_label: str
    department: str
    description: str
    latitude: float
    longitude: float
    image_url: str
    status: str
    ward_id: int | None
    ward_name: str | None
    user_category: str | None
    ai_category: str | None
    ai_confidence: float | None
    ai_detections: list
    quality: dict
    location_source: str
    duplicate_of: int | None
    upvotes: int
    reporter: str | None = None
    created_at: datetime
    updated_at: datetime
    logs: list[LogOut] = []


class PublicPin(BaseModel):
    id: int
    category: str
    category_label: str
    department: str
    status: str
    latitude: float
    longitude: float
    ward_name: str | None = None
    upvotes: int = 0
    created_at: datetime | None = None


class StatusUpdateIn(BaseModel):
    status: str
    note: str = Field(default="", max_length=500)
