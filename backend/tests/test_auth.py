def test_bootstrap_creates_first_admin(client):
    response = client.post(
        "/auth/bootstrap",
        json={
            "full_name": "Test Admin",
            "username": "admin",
            "password": "adminpassword123"
        }
    )

    assert response.status_code == 200
    assert response.json()["employee"]["role"] == "admin"


def test_bootstrap_cannot_create_second_admin(client):
    client.post(
        "/auth/bootstrap",
        json={
            "full_name": "First Admin",
            "username": "admin1",
            "password": "adminpassword123"
        }
    )

    response = client.post(
        "/auth/bootstrap",
        json={
            "full_name": "Second Admin",
            "username": "admin2",
            "password": "adminpassword123"
        }
    )

    assert response.status_code == 403


def test_login_success(client, admin_headers):
    response = client.post(
        "/auth/login",
        json={
            "username": "admin",
            "password": "adminpassword123"
        }
    )

    assert response.status_code == 200
    assert "access_token" in response.json()
    assert response.json()["token_type"] == "bearer"


def test_login_wrong_password(client, admin_headers):
    response = client.post(
        "/auth/login",
        json={
            "username": "admin",
            "password": "wrongpassword"
        }
    )

    assert response.status_code == 401


def test_login_unknown_user(client):
    response = client.post(
        "/auth/login",
        json={
            "username": "unknown",
            "password": "password123"
        }
    )

    assert response.status_code == 401


def test_get_me_with_valid_token(client, admin_headers):
    response = client.get(
        "/auth/me",
        headers=admin_headers
    )

    assert response.status_code == 200
    assert response.json()["username"] == "admin"
    assert response.json()["role"] == "admin"


def test_get_me_without_token(client):
    response = client.get("/auth/me")

    assert response.status_code == 401


def test_get_me_with_invalid_token(client):
    response = client.get(
        "/auth/me",
        headers={
            "Authorization": "Bearer invalid-token"
        }
    )

    assert response.status_code == 401


def test_admin_can_get_employees(client, admin_headers):
    response = client.get(
        "/auth/employees",
        headers=admin_headers
    )

    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["username"] == "admin"


def test_admin_can_create_employee(client, admin_headers):
    response = client.post(
        "/auth/employees",
        headers=admin_headers,
        json={
            "full_name": "Test Master",
            "username": "master1",
            "password": "masterpassword123",
            "role": "master"
        }
    )

    assert response.status_code == 200
    assert response.json()["employee"]["username"] == "master1"
    assert response.json()["employee"]["role"] == "master"


def test_create_employee_duplicate_username(client, admin_headers):
    employee_data = {
        "full_name": "Test Master",
        "username": "master1",
        "password": "masterpassword123",
        "role": "master"
    }

    client.post(
        "/auth/employees",
        headers=admin_headers,
        json=employee_data
    )

    response = client.post(
        "/auth/employees",
        headers=admin_headers,
        json=employee_data
    )

    assert response.status_code == 409


def test_create_employee_invalid_role(client, admin_headers):
    response = client.post(
        "/auth/employees",
        headers=admin_headers,
        json={
            "full_name": "Test User",
            "username": "user1",
            "password": "password123",
            "role": "superuser"
        }
    )

    assert response.status_code == 400


def test_non_admin_cannot_get_employees(client, admin_headers):
    client.post(
        "/auth/employees",
        headers=admin_headers,
        json={
            "full_name": "Test Master",
            "username": "master1",
            "password": "masterpassword123",
            "role": "master"
        }
    )

    login_response = client.post(
        "/auth/login",
        json={
            "username": "master1",
            "password": "masterpassword123"
        }
    )

    token = login_response.json()["access_token"]

    response = client.get(
        "/auth/employees",
        headers={
            "Authorization": f"Bearer {token}"
        }
    )

    assert response.status_code == 403


def test_admin_can_reset_employee_password(client, admin_headers):
    create_response = client.post(
        "/auth/employees",
        headers=admin_headers,
        json={
            "full_name": "Test Master",
            "username": "master1",
            "password": "masterpassword123",
            "role": "master"
        }
    )

    employee_id = create_response.json()["employee"]["id"]

    response = client.patch(
        f"/auth/employees/{employee_id}/password",
        headers=admin_headers,
        json={
            "password": "newpassword123"
        }
    )

    assert response.status_code == 200

    login_response = client.post(
        "/auth/login",
        json={
            "username": "master1",
            "password": "newpassword123"
        }
    )

    assert login_response.status_code == 200


def test_reset_password_employee_not_found(client, admin_headers):
    response = client.patch(
        "/auth/employees/9999/password",
        headers=admin_headers,
        json={
            "password": "newpassword123"
        }
    )

    assert response.status_code == 404


def test_admin_can_deactivate_employee(client, admin_headers):
    create_response = client.post(
        "/auth/employees",
        headers=admin_headers,
        json={
            "full_name": "Test Master",
            "username": "master1",
            "password": "masterpassword123",
            "role": "master"
        }
    )

    employee_id = create_response.json()["employee"]["id"]

    response = client.patch(
        f"/auth/employees/{employee_id}/deactivate",
        headers=admin_headers
    )

    assert response.status_code == 200

    login_response = client.post(
        "/auth/login",
        json={
            "username": "master1",
            "password": "masterpassword123"
        }
    )

    assert login_response.status_code == 401


def test_admin_cannot_deactivate_self(client, admin_headers):
    me_response = client.get(
        "/auth/me",
        headers=admin_headers
    )

    admin_id = me_response.json()["id"]

    response = client.patch(
        f"/auth/employees/{admin_id}/deactivate",
        headers=admin_headers
    )

    assert response.status_code == 400


def test_deactivate_employee_not_found(client, admin_headers):
    response = client.patch(
        "/auth/employees/9999/deactivate",
        headers=admin_headers
    )

    assert response.status_code == 404