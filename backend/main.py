
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import text

from database.database import engine, Base, SessionLocal
import models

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
def get_requests(db: Session = Depends(get_db)):
    requests = db.query(models.RepairRequest).all()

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
def create_request(data: dict, db: Session = Depends(get_db)):
    customer = models.Customer(
        full_name=data["customer_name"],
        phone=data["phone"]
    )

    device = models.Device(
        device_type=data["device_type"],
        model=data["device_model"]
    )

    db.add(customer)
    db.add(device)
    db.flush()

    request = models.RepairRequest(
        description=data["description"],
        status="Прийнято",
        customer_id=customer.id,
        device_id=device.id
    )

    db.add(request)
    db.commit()
    db.refresh(request)

    return {
        "message": "Заявку успішно створено",
        "id": request.id
    }
