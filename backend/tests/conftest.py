import os

os.environ["JWT_SECRET_KEY"] = "test-secret-key-for-fixtrack"
os.environ["DATABASE_URL"] = "sqlite:///:memory:"

import pytest

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from database.database import Base, get_db
from auth import router


TEST_DATABASE_URL = "sqlite://"

engine = create_engine(
    TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool
)

TestingSessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)


@pytest.fixture()
def db():
    Base.metadata.create_all(bind=engine)

    session = TestingSessionLocal()

    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client(db):
    app = FastAPI()
    app.include_router(router)

    def override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()


@pytest.fixture()
def admin_token(client):
    response = client.post(
        "/auth/bootstrap",
        json={
            "full_name": "Test Admin",
            "username": "admin",
            "password": "adminpassword123"
        }
    )

    assert response.status_code == 200

    login_response = client.post(
        "/auth/login",
        json={
            "username": "admin",
            "password": "adminpassword123"
        }
    )

    assert login_response.status_code == 200

    return login_response.json()["access_token"]


@pytest.fixture()
def admin_headers(admin_token):
    return {
        "Authorization": f"Bearer {admin_token}"
    }