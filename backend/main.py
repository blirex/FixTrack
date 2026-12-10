
from fastapi import FastAPI
from sqlalchemy import text
from database.database import engine

app = FastAPI(
    title="FixTrack API",
    description="API для системи керування сервісним центром",
    version="1.0.0"
)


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
