
from pydantic import BaseModel
from datetime import datetime


class RepairRequestCreate(BaseModel):
    customer_name: str
    phone: str
    device_type: str
    device_model: str
    description: str


class RepairRequestResponse(BaseModel):
    id: int
    description: str
    status: str
    created_at: datetime
    customer_name: str
    phone: str
    device_type: str
    device_model: str

    class Config:
        from_attributes = True
