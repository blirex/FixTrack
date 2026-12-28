
import os
from datetime import datetime, timedelta, timezone

import bcrypt
from jose import JWTError, jwt
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from database.database import get_db
from models import Employee, AuditLog


router = APIRouter(prefix="/auth", tags=["Авторизація"])

SECRET_KEY = os.getenv("JWT_SECRET_KEY")

if not SECRET_KEY:
    raise RuntimeError("Не задано JWT_SECRET_KEY у backend/.env")

ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
TOKEN_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "480"))

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/token")

ROLES = ["admin", "manager", "master"]


class LoginData(BaseModel):
    username: str
    password: str


class BootstrapData(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    username: str = Field(min_length=3, max_length=80)
    password: str = Field(min_length=8, max_length=72)


class EmployeeCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    username: str = Field(min_length=3, max_length=80)
    password: str = Field(min_length=8, max_length=72)
    role: str = "master"


class EmployeePasswordReset(BaseModel):
    password: str = Field(min_length=8, max_length=72)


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


def hash_password(password: str) -> str:
    if len(password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=400,
            detail="Пароль не повинен перевищувати 72 байти"
        )

    return bcrypt.hashpw(
        password.encode("utf-8"),
        bcrypt.gensalt()
    ).decode("utf-8")


def verify_password(password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(
            password.encode("utf-8"),
            hashed_password.encode("utf-8")
        )
    except (ValueError, TypeError):
        return False


def create_access_token(employee: Employee) -> str:
    expires = datetime.now(timezone.utc) + timedelta(
        minutes=TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(employee.id),
        "role": employee.role,
        "exp": expires
    }

    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def get_current_employee(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Недійсний або прострочений токен",
        headers={"WWW-Authenticate": "Bearer"}
    )

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )
        employee_id = payload.get("sub")

        if employee_id is None:
            raise credentials_error

    except (JWTError, ValueError):
        raise credentials_error

    employee = (
        db.query(Employee)
        .filter(Employee.id == int(employee_id))
        .first()
    )

    if employee is None or not employee.is_active:
        raise credentials_error

    return employee


def require_roles(*roles):
    def role_checker(
        employee: Employee = Depends(get_current_employee)
    ):
        if employee.role not in roles:
            raise HTTPException(
                status_code=403,
                detail="Недостатньо прав"
            )
        return employee

    return role_checker


def employee_data(employee: Employee):
    return {
        "id": employee.id,
        "full_name": employee.full_name,
        "username": employee.username,
        "role": employee.role,
        "is_active": employee.is_active,
        "created_at": employee.created_at
    }


@router.post("/bootstrap")
def create_first_admin(
    data: BootstrapData,
    db: Session = Depends(get_db)
):
    if db.query(Employee).filter(
        Employee.role == "admin"
    ).first():
        raise HTTPException(
            status_code=403,
            detail="Адміністратора вже створено"
        )

    if db.query(Employee).filter(
        Employee.username == data.username
    ).first():
        raise HTTPException(
            status_code=409,
            detail="Цей логін вже зайнятий"
        )

    admin = Employee(
        full_name=data.full_name,
        username=data.username,
        hashed_password=hash_password(data.password),
        role="admin",
        is_active=True
    )

    db.add(admin)
    db.flush()

    write_audit_log(
        db,
        admin,
        "create",
        "employee",
        admin.id,
        f"Створено першого адміністратора: {admin.full_name}"
    )

    db.commit()
    db.refresh(admin)

    return {
        "message": "Адміністратора успішно створено",
        "employee": employee_data(admin)
    }


@router.post("/login")
def login(
    data: LoginData,
    db: Session = Depends(get_db)
):
    employee = db.query(Employee).filter(
        Employee.username == data.username
    ).first()

    if (
        employee is None
        or not employee.is_active
        or not verify_password(data.password, employee.hashed_password)
    ):
        raise HTTPException(
            status_code=401,
            detail="Неправильний логін або пароль"
        )

    return {
        "access_token": create_access_token(employee),
        "token_type": "bearer",
        "employee": employee_data(employee)
    }


@router.post("/token")
def login_for_swagger(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    employee = db.query(Employee).filter(
        Employee.username == form_data.username
    ).first()

    if (
        employee is None
        or not employee.is_active
        or not verify_password(
            form_data.password,
            employee.hashed_password
        )
    ):
        raise HTTPException(
            status_code=401,
            detail="Неправильний логін або пароль"
        )

    return {
        "access_token": create_access_token(employee),
        "token_type": "bearer"
    }


@router.get("/me")
def get_me(
    employee: Employee = Depends(get_current_employee)
):
    return employee_data(employee)


@router.get("/employees")
def get_employees(
    db: Session = Depends(get_db),
    admin: Employee = Depends(require_roles("admin"))
):
    employees = db.query(Employee).order_by(Employee.id.asc()).all()
    return [employee_data(employee) for employee in employees]


@router.post("/employees")
def create_employee(
    data: EmployeeCreate,
    db: Session = Depends(get_db),
    admin: Employee = Depends(require_roles("admin"))
):
    if data.role not in ROLES:
        raise HTTPException(
            status_code=400,
            detail="Недопустима роль працівника"
        )

    if db.query(Employee).filter(
        Employee.username == data.username
    ).first():
        raise HTTPException(
            status_code=409,
            detail="Цей логін вже зайнятий"
        )

    employee = Employee(
        full_name=data.full_name,
        username=data.username,
        hashed_password=hash_password(data.password),
        role=data.role,
        is_active=True
    )

    db.add(employee)
    db.flush()

    write_audit_log(
        db,
        admin,
        "create",
        "employee",
        employee.id,
        f"Створено працівника: {employee.full_name} ({employee.username}), роль: {employee.role}"
    )

    db.commit()
    db.refresh(employee)

    return {
        "message": "Працівника створено",
        "employee": employee_data(employee)
    }


@router.patch("/employees/{employee_id}/password")
def reset_employee_password(
    employee_id: int,
    data: EmployeePasswordReset,
    db: Session = Depends(get_db),
    admin: Employee = Depends(require_roles("admin"))
):
    employee = db.query(Employee).filter(
        Employee.id == employee_id
    ).first()

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Працівника не знайдено"
        )

    employee.hashed_password = hash_password(data.password)

    write_audit_log(
        db,
        admin,
        "update",
        "employee",
        employee.id,
        f"Адміністратор змінив пароль працівника: {employee.full_name}"
    )

    db.commit()

    return {
        "message": "Пароль працівника успішно змінено"
    }


@router.patch("/employees/{employee_id}/deactivate")
def deactivate_employee(
    employee_id: int,
    db: Session = Depends(get_db),
    admin: Employee = Depends(require_roles("admin"))
):
    employee = db.query(Employee).filter(
        Employee.id == employee_id
    ).first()

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Працівника не знайдено"
        )

    if employee.id == admin.id:
        raise HTTPException(
            status_code=400,
            detail="Не можна деактивувати власний обліковий запис"
        )

    if employee.is_active:
        employee.is_active = False

        write_audit_log(
            db,
            admin,
            "deactivate",
            "employee",
            employee.id,
            f"Деактивовано працівника: {employee.full_name}"
        )

    db.commit()

    return {"message": "Працівника деактивовано"}
