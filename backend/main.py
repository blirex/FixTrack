
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import text, or_
import sys
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from database.database import engine, Base, SessionLocal
from auth import (
    router as auth_router,
    get_current_employee,
    require_roles
)
from models import (
    Customer,
    Device,
    Employee,
    RepairRequest,
    StatusHistory,
    AuditLog
)


app = FastAPI(
    title="FixTrack API",
    description="API для системи керування сервісним центром",
    version="1.0.0"
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@app.on_event("startup")
def create_tables():
    Base.metadata.create_all(bind=engine)
    print("FixTrack: таблиці бази даних створено!")


def write_audit_log(
    db: Session,
    employee: Employee,
    action: str,
    entity_type: str,
    entity_id: int | None,
    description: str
):
    """Додає запис до журналу в поточну транзакцію."""

    db.add(
        AuditLog(
            employee_id=employee.id,
            employee_name=employee.full_name,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            description=description
        )
    )


def request_to_dict(request):
    return {
        "id": request.id,
        "description": request.description,
        "status": request.status,
        "created_at": request.created_at,
        "customer_id": request.customer_id,
        "customer_name": request.customer.full_name,
        "phone": request.customer.phone,
        "device_id": request.device_id,
        "device_type": request.device.device_type,
        "device_model": request.device.model
    }


def audit_to_dict(item: AuditLog):
    return {
        "id": item.id,
        "employee_id": item.employee_id,
        "employee_name": item.employee_name,
        "action": item.action,
        "entity_type": item.entity_type,
        "entity_id": item.entity_id,
        "description": item.description,
        "created_at": item.created_at
    }


if getattr(sys, "frozen", False):
    FRONTEND_DIST = Path(sys._MEIPASS) / "frontend" / "dist"
else:
    FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"


@app.get("/")
def read_root():
    return FileResponse(FRONTEND_DIST / "index.html")


@app.get("/health")
def health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception:
        return {"status": "error", "database": "disconnected"}


# =====================================================
# ЖУРНАЛ ДІЙ
# =====================================================

@app.get("/audit-logs")
def get_audit_logs(
    q: str = "",
    limit: int = 100,
    offset: int = 0,
    db: Session = Depends(get_db),
    admin: Employee = Depends(require_roles("admin"))
):
    limit = max(1, min(limit, 500))
    offset = max(0, offset)

    query = db.query(AuditLog)

    if q.strip():
        search = f"%{q.strip()}%"
        query = query.filter(
            or_(
                AuditLog.employee_name.ilike(search),
                AuditLog.action.ilike(search),
                AuditLog.entity_type.ilike(search),
                AuditLog.description.ilike(search)
            )
        )

    total = query.count()

    logs = (
        query
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    return {
        "items": [audit_to_dict(item) for item in logs],
        "total": total,
        "limit": limit,
        "offset": offset
    }


# =====================================================
# КЛІЄНТИ
# =====================================================

@app.get("/customers")
def get_customers(
    q: str = "",
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee)
):
    query = db.query(Customer)

    if q.strip():
        search = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Customer.full_name.ilike(search),
                Customer.phone.ilike(search)
            )
        )

    customers = query.order_by(Customer.id.desc()).all()

    return [
        {
            "id": customer.id,
            "full_name": customer.full_name,
            "phone": customer.phone,
            "requests_count": len(customer.repair_requests)
        }
        for customer in customers
    ]


@app.post("/customers")
def create_customer(
    data: dict,
    db: Session = Depends(get_db),
    employee: Employee = Depends(
        require_roles("admin", "manager")
    )
):
    full_name = str(data.get("full_name", "")).strip()
    phone = str(data.get("phone", "")).strip()

    if not full_name or not phone:
        raise HTTPException(
            status_code=400,
            detail="Вкажіть ім'я клієнта та номер телефону"
        )

    customer = Customer(
        full_name=full_name,
        phone=phone
    )

    db.add(customer)
    db.flush()

    write_audit_log(
        db,
        employee,
        "create",
        "customer",
        customer.id,
        f"Створено клієнта: {customer.full_name}, телефон: {customer.phone}"
    )

    db.commit()
    db.refresh(customer)

    return {
        "message": "Клієнта успішно додано",
        "id": customer.id,
        "full_name": customer.full_name,
        "phone": customer.phone,
        "requests_count": 0
    }


@app.patch("/customers/{customer_id}")
def update_customer(
    customer_id: int,
    data: dict,
    db: Session = Depends(get_db),
    employee: Employee = Depends(
        require_roles("admin", "manager")
    )
):
    customer = db.query(Customer).filter(
        Customer.id == customer_id
    ).first()

    if customer is None:
        raise HTTPException(
            status_code=404,
            detail="Клієнта не знайдено"
        )

    changes = []

    if "full_name" in data:
        full_name = str(data["full_name"]).strip()
        if not full_name:
            raise HTTPException(
                status_code=400,
                detail="Ім'я клієнта не може бути порожнім"
            )

        if customer.full_name != full_name:
            changes.append(
                f"ім'я: «{customer.full_name}» → «{full_name}»"
            )
            customer.full_name = full_name

    if "phone" in data:
        phone = str(data["phone"]).strip()
        if not phone:
            raise HTTPException(
                status_code=400,
                detail="Телефон не може бути порожнім"
            )

        if customer.phone != phone:
            changes.append(
                f"телефон: «{customer.phone}» → «{phone}»"
            )
            customer.phone = phone

    if changes:
        write_audit_log(
            db,
            employee,
            "update",
            "customer",
            customer.id,
            f"Оновлено дані клієнта {customer.full_name}: "
            + "; ".join(changes)
        )

    db.commit()
    db.refresh(customer)

    return {
        "message": "Дані клієнта оновлено",
        "id": customer.id,
        "full_name": customer.full_name,
        "phone": customer.phone,
        "requests_count": len(customer.repair_requests)
    }


@app.get("/customers/{customer_id}/requests")
def get_customer_requests(
    customer_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee)
):
    customer = db.query(Customer).filter(
        Customer.id == customer_id
    ).first()

    if customer is None:
        raise HTTPException(
            status_code=404,
            detail="Клієнта не знайдено"
        )

    requests = (
        db.query(RepairRequest)
        .filter(RepairRequest.customer_id == customer_id)
        .order_by(RepairRequest.id.desc())
        .all()
    )

    return [request_to_dict(item) for item in requests]


# =====================================================
# ПРИСТРОЇ
# =====================================================

@app.get("/devices")
def get_devices(
    q: str = "",
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee)
):
    query = db.query(Device)

    if q.strip():
        search = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Device.device_type.ilike(search),
                Device.model.ilike(search)
            )
        )

    devices = query.order_by(Device.id.desc()).all()

    return [
        {
            "id": device.id,
            "device_type": device.device_type,
            "model": device.model,
            "requests_count": len(device.repair_requests)
        }
        for device in devices
    ]


@app.post("/devices")
def create_device(
    data: dict,
    db: Session = Depends(get_db),
    employee: Employee = Depends(
        require_roles("admin", "manager")
    )
):
    device_type = str(data.get("device_type", "")).strip()
    model = str(data.get("model", "")).strip()

    if not device_type or not model:
        raise HTTPException(
            status_code=400,
            detail="Вкажіть тип пристрою та модель"
        )

    device = Device(
        device_type=device_type,
        model=model
    )

    db.add(device)
    db.flush()

    write_audit_log(
        db,
        employee,
        "create",
        "device",
        device.id,
        f"Створено пристрій: {device.device_type} {device.model}"
    )

    db.commit()
    db.refresh(device)

    return {
        "message": "Пристрій успішно додано",
        "id": device.id,
        "device_type": device.device_type,
        "model": device.model,
        "requests_count": 0
    }


@app.patch("/devices/{device_id}")
def update_device(
    device_id: int,
    data: dict,
    db: Session = Depends(get_db),
    employee: Employee = Depends(
        require_roles("admin", "manager")
    )
):
    device = db.query(Device).filter(
        Device.id == device_id
    ).first()

    if device is None:
        raise HTTPException(
            status_code=404,
            detail="Пристрій не знайдено"
        )

    changes = []

    if "device_type" in data:
        device_type = str(data["device_type"]).strip()
        if not device_type:
            raise HTTPException(
                status_code=400,
                detail="Тип пристрою не може бути порожнім"
            )

        if device.device_type != device_type:
            changes.append(
                f"тип: «{device.device_type}» → «{device_type}»"
            )
            device.device_type = device_type

    if "model" in data:
        model = str(data["model"]).strip()
        if not model:
            raise HTTPException(
                status_code=400,
                detail="Модель не може бути порожньою"
            )

        if device.model != model:
            changes.append(
                f"модель: «{device.model}» → «{model}»"
            )
            device.model = model

    if changes:
        write_audit_log(
            db,
            employee,
            "update",
            "device",
            device.id,
            f"Оновлено пристрій {device.device_type} {device.model}: "
            + "; ".join(changes)
        )

    db.commit()
    db.refresh(device)

    return {
        "message": "Дані пристрою оновлено",
        "id": device.id,
        "device_type": device.device_type,
        "model": device.model,
        "requests_count": len(device.repair_requests)
    }


@app.get("/devices/{device_id}/requests")
def get_device_requests(
    device_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee)
):
    device = db.query(Device).filter(
        Device.id == device_id
    ).first()

    if device is None:
        raise HTTPException(
            status_code=404,
            detail="Пристрій не знайдено"
        )

    requests = (
        db.query(RepairRequest)
        .filter(RepairRequest.device_id == device_id)
        .order_by(RepairRequest.id.desc())
        .all()
    )

    return [request_to_dict(item) for item in requests]


# =====================================================
# ЗАЯВКИ
# =====================================================

@app.get("/requests")
def get_requests(
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee)
):
    requests = (
        db.query(RepairRequest)
        .order_by(RepairRequest.id.desc())
        .all()
    )

    return [request_to_dict(item) for item in requests]


@app.delete("/requests/{request_id}")
def delete_request(
    request_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(require_roles("admin"))
):
    request = db.query(RepairRequest).filter(
        RepairRequest.id == request_id
    ).first()

    if request is None:
        raise HTTPException(
            status_code=404,
            detail="Заявку не знайдено"
        )

    if request.status != "Видано":
        raise HTTPException(
            status_code=400,
            detail="Видаляти можна лише видані заявки"
        )

    try:
        request_description = request.description
        customer_name = request.customer.full_name
        device_name = (
            f"{request.device.device_type} {request.device.model}"
        )

        write_audit_log(
            db,
            employee,
            "delete",
            "request",
            request.id,
            f"Видалено заявку №{request.id}. "
            f"Клієнт: {customer_name}. "
            f"Пристрій: {device_name}. "
            f"Опис: {request_description}"
        )

        db.query(StatusHistory).filter(
            StatusHistory.request_id == request_id
        ).delete(synchronize_session=False)

        db.delete(request)
        db.commit()

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Не вдалося видалити заявку"
        )

    return {
        "message": "Заявку та її історію успішно видалено",
        "id": request_id
    }


@app.post("/requests")
def create_request(
    data: dict,
    db: Session = Depends(get_db),
    employee: Employee = Depends(
        require_roles("admin", "manager")
    )
):
    description = str(data.get("description", "")).strip()

    if not description:
        raise HTTPException(
            status_code=400,
            detail="Вкажіть опис проблеми"
        )

    customer_id = data.get("customer_id")
    new_customer = False

    if customer_id is not None:
        customer = db.query(Customer).filter(
            Customer.id == customer_id
        ).first()

        if customer is None:
            raise HTTPException(
                status_code=404,
                detail="Клієнта не знайдено"
            )
    else:
        full_name = str(data.get("customer_name", "")).strip()
        phone = str(data.get("phone", "")).strip()

        if not full_name or not phone:
            raise HTTPException(
                status_code=400,
                detail="Виберіть клієнта або вкажіть його ім'я та телефон"
            )

        customer = Customer(
            full_name=full_name,
            phone=phone
        )
        db.add(customer)
        db.flush()
        new_customer = True

    device_id = data.get("device_id")
    new_device = False

    if device_id is not None:
        device = db.query(Device).filter(
            Device.id == device_id
        ).first()

        if device is None:
            raise HTTPException(
                status_code=404,
                detail="Пристрій не знайдено"
            )
    else:
        device_type = str(data.get("device_type", "")).strip()
        device_model = str(data.get("device_model", "")).strip()

        if not device_type or not device_model:
            raise HTTPException(
                status_code=400,
                detail="Виберіть пристрій або вкажіть його тип та модель"
            )

        device = Device(
            device_type=device_type,
            model=device_model
        )
        db.add(device)
        db.flush()
        new_device = True

    request = RepairRequest(
        description=description,
        status="Прийнято",
        customer_id=customer.id,
        device_id=device.id
    )

    db.add(request)
    db.flush()

    history = StatusHistory(
        status="Прийнято",
        request_id=request.id
    )

    db.add(history)

    if new_customer:
        write_audit_log(
            db,
            employee,
            "create",
            "customer",
            customer.id,
            f"Створено клієнта під час оформлення заявки: "
            f"{customer.full_name}, телефон: {customer.phone}"
        )

    if new_device:
        write_audit_log(
            db,
            employee,
            "create",
            "device",
            device.id,
            f"Створено пристрій під час оформлення заявки: "
            f"{device.device_type} {device.model}"
        )

    write_audit_log(
        db,
        employee,
        "create",
        "request",
        request.id,
        f"Створено заявку №{request.id}. "
        f"Клієнт: {customer.full_name}. "
        f"Пристрій: {device.device_type} {device.model}. "
        f"Початковий статус: Прийнято. "
        f"Опис: {description}"
    )

    db.commit()
    db.refresh(request)

    return {
        "message": "Заявку успішно створено",
        "id": request.id
    }


@app.patch("/requests/{request_id}/status")
def update_request_status(
    request_id: int,
    data: dict,
    db: Session = Depends(get_db),
    employee: Employee = Depends(
        require_roles("admin", "manager", "master")
    )
):
    allowed_statuses = [
        "Прийнято",
        "У ремонті",
        "Готово",
        "Видано"
    ]

    new_status = data.get("status")

    if new_status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Недопустимий статус заявки"
        )

    request = db.query(RepairRequest).filter(
        RepairRequest.id == request_id
    ).first()

    if request is None:
        raise HTTPException(
            status_code=404,
            detail="Заявку не знайдено"
        )

    if request.status == "Видано":
        raise HTTPException(
            status_code=400,
            detail="Заявка вже видана. Змінювати її статус заборонено"
        )

    if request.status != new_status:
        old_status = request.status
        request.status = new_status

        history = StatusHistory(
            status=new_status,
            request_id=request.id
        )

        db.add(history)

        write_audit_log(
            db,
            employee,
            "update",
            "request",
            request.id,
            f"Змінено статус заявки №{request.id}: "
            f"«{old_status}» → «{new_status}»"
        )

        db.commit()
        db.refresh(request)

    return {
        "message": "Статус заявки успішно змінено",
        "id": request.id,
        "status": request.status
    }


@app.get("/requests/{request_id}/history")
def get_request_history(
    request_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee)
):
    request = db.query(RepairRequest).filter(
        RepairRequest.id == request_id
    ).first()

    if request is None:
        raise HTTPException(
            status_code=404,
            detail="Заявку не знайдено"
        )

    history = (
        db.query(StatusHistory)
        .filter(StatusHistory.request_id == request_id)
        .order_by(StatusHistory.changed_at.asc())
        .all()
    )

    return [
        {
            "id": item.id,
            "status": item.status,
            "changed_at": item.changed_at
        }
        for item in history
    ]
if FRONTEND_DIST.exists():
    app.mount(
        "/",
        StaticFiles(directory=str(FRONTEND_DIST), html=True),
        name="frontend"
    )
