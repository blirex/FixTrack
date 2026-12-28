
from datetime import datetime

from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    DateTime,
    ForeignKey,
    Boolean
)
from sqlalchemy.orm import relationship

from database.database import Base


class Customer(Base):
    __tablename__ = "customers"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(150), nullable=False)
    phone = Column(String(30), nullable=False)

    repair_requests = relationship(
        "RepairRequest",
        back_populates="customer"
    )


class Device(Base):
    __tablename__ = "devices"

    id = Column(Integer, primary_key=True, index=True)
    device_type = Column(String(100), nullable=False)
    model = Column(String(150), nullable=False)

    repair_requests = relationship(
        "RepairRequest",
        back_populates="device"
    )


class Employee(Base):
    __tablename__ = "employees"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(150), nullable=False)
    username = Column(String(80), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(30), nullable=False, default="master")
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class RepairRequest(Base):
    __tablename__ = "repair_requests"

    id = Column(Integer, primary_key=True, index=True)
    description = Column(Text, nullable=False)
    status = Column(String(50), default="Прийнято", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    customer_id = Column(
        Integer,
        ForeignKey("customers.id"),
        nullable=False
    )
    device_id = Column(
        Integer,
        ForeignKey("devices.id"),
        nullable=False
    )

    customer = relationship(
        "Customer",
        back_populates="repair_requests"
    )
    device = relationship(
        "Device",
        back_populates="repair_requests"
    )

    status_history = relationship(
        "StatusHistory",
        back_populates="repair_request",
        cascade="all, delete-orphan",
        order_by="StatusHistory.changed_at"
    )


class StatusHistory(Base):
    __tablename__ = "status_history"

    id = Column(Integer, primary_key=True, index=True)
    status = Column(String(50), nullable=False)
    changed_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    request_id = Column(
        Integer,
        ForeignKey("repair_requests.id"),
        nullable=False
    )

    repair_request = relationship(
        "RepairRequest",
        back_populates="status_history"
    )


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)

    employee_id = Column(
        Integer,
        ForeignKey("employees.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )

    # Зберігаємо ім'я окремо, щоб воно залишилося
    # в журналі навіть після видалення працівника.
    employee_name = Column(String(150), nullable=False)

    action = Column(String(50), nullable=False, index=True)
    entity_type = Column(String(50), nullable=False, index=True)
    entity_id = Column(Integer, nullable=True, index=True)
    description = Column(Text, nullable=False)

    created_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
        index=True
    )
