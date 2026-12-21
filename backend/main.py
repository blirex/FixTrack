
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import text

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
    StatusHistory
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

# Підключення авторизації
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


@app.get("/")
def read_root():
    return {"message": "Вітаємо у FixTrack API!"}


@app.get("/health")
def health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception as error:
        return {"status": "error", "database": str(error)}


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

    return [
        {
            "id": request.id,
            "description": request.description,
            "status": request.status,
            "created_at": request.created_at,
            "customer_name": request.customer.full_name,
            "phone": request.customer.phone,
            "device_type": request.device.device_type,
            "device_model": request.device.model
        }
        for request in requests
    ]


@app.post("/requests")
def create_request(
    data: dict,
    db: Session = Depends(get_db),
    employee: Employee = Depends(
        require_roles("admin", "manager")
    )
):
    required_fields = [
        "customer_name",
        "phone",
        "device_type",
        "device_model",
        "description"
    ]

    if any(not data.get(field) for field in required_fields):
        raise HTTPException(
            status_code=400,
            detail="Заповніть усі обов'язкові поля"
        )

    customer = Customer(
        full_name=data["customer_name"],
        phone=data["phone"]
    )

    device = Device(
        device_type=data["device_type"],
        model=data["device_model"]
    )

    db.add(customer)
    db.add(device)
    db.flush()

    request = RepairRequest(
        description=data["description"],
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

    request = (
        db.query(RepairRequest)
        .filter(RepairRequest.id == request_id)
        .first()
    )

    if request is None:
        raise HTTPException(
            status_code=404,
            detail="Заявку не знайдено"
        )

    if request.status != new_status:
        request.status = new_status

        history = StatusHistory(
            status=new_status,
            request_id=request.id
        )

        db.add(history)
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
    request = (
        db.query(RepairRequest)
        .filter(RepairRequest.id == request_id)
        .first()
    )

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
