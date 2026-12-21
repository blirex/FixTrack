
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class CustomerCreate(BaseModel):
    full_name: str
    phone: str


class CustomerUpdate(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None


class CustomerResponse(BaseModel):
    id: int
    full_name: str
    phone: str
    requests_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class DeviceCreate(BaseModel):
    device_type: str
    model: str


class DeviceUpdate(BaseModel):
    device_type: Optional[str] = None
    model: Optional[str] = None


class DeviceResponse(BaseModel):
    id: int
    device_type: str
    model: str
    requests_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class RepairRequestCreate(BaseModel):
    description: str

    # Для вибору вже існуючих записів
    customer_id: Optional[int] = None
    device_id: Optional[int] = None

    # Для створення нових записів прямо із заявки
    customer_name: Optional[str] = None
    phone: Optional[str] = None
    device_type: Optional[str] = None
    device_model: Optional[str] = None


class RepairRequestResponse(BaseModel):
    id: int
    description: str
    status: str
    created_at: datetime
    customer_id: int
    customer_name: str
    phone: str
    device_id: int
    device_type: str
    device_model: str

    model_config = ConfigDict(from_attributes=True)
