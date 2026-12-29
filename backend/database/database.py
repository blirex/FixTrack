
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker


if getattr(sys, "frozen", False):
    ENV_FILE = Path(os.environ.get("PROGRAMDATA", r"C:\ProgramData")) / "FixTrack" / ".env"
else:
    BASE_DIR = Path(__file__).resolve().parents[1]
    ENV_FILE = BASE_DIR / ".env"


load_dotenv(ENV_FILE, override=True)

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise RuntimeError(
        f"Не задан DATABASE_URL. Проверь файл настроек: {ENV_FILE}"
    )


engine = create_engine(DATABASE_URL)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
