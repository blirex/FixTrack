
import { useEffect, useState } from "react";
import "./App.css";

const API = "http://127.0.0.1:8000";

interface Employee {
  id: number;
  full_name: string;
  username: string;
  role: "admin" | "manager" | "master";
  is_active: boolean;
  created_at: string;
}

interface RepairRequest {
  id: number;
  description: string;
  status: string;
  created_at: string;
  customer_name: string;
  phone: string;
  device_type: string;
  device_model: string;
}

interface StatusHistory {
  id: number;
  status: string;
  changed_at: string;
}

const statuses = ["Прийнято", "У ремонті", "Готово", "Видано"];

const roleNames: Record<string, string> = {
  admin: "Адміністратор",
  manager: "Менеджер",
  master: "Майстер",
};

function App() {
  const [token, setToken] = useState(localStorage.getItem("fixtrack_token") || "");
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [loginData, setLoginData] = useState({ username: "", password: "" });
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const [page, setPage] = useState("Головна");
  const [apiStatus, setApiStatus] = useState("Перевірка...");
  const [requests, setRequests] = useState<RepairRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<RepairRequest | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusError, setStatusError] = useState("");

  const [statusHistory, setStatusHistory] = useState<StatusHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [employeesError, setEmployeesError] = useState("");
  const [employeeSaving, setEmployeeSaving] = useState(false);
  const [employeeMessage, setEmployeeMessage] = useState("");
  const [employeeForm, setEmployeeForm] = useState({
    full_name: "",
    username: "",
    password: "",
    role: "master",
  });

  const [form, setForm] = useState({
    customer_name: "",
    phone: "",
    device_type: "",
    device_model: "",
    description: "",
  });

  const isAdmin = employee?.role === "admin";
  const canCreateRequest = employee?.role === "admin" || employee?.role === "manager";

  const apiFetch = async (path: string, options: RequestInit = {}) => {
    const headers = new Headers(options.headers || {});
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (options.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    return fetch(`${API}${path}`, { ...options, headers });
  };

  const logout = () => {
    localStorage.removeItem("fixtrack_token");
    setToken("");
    setEmployee(null);
    setRequests([]);
    setEmployees([]);
    setSelectedRequest(null);
    setPage("Головна");
  };

  const loadRequests = async () => {
    try {
      const response = await apiFetch("/requests");
      if (response.status === 401) {
        logout();
        throw new Error("Сесія завершилася. Увійдіть знову.");
      }
      if (!response.ok) throw new Error();

      const data: RepairRequest[] = await response.json();
      setRequests(data);
      setError("");
      return data;
    } catch {
      setError("Не вдалося завантажити заявки.");
      return null;
    } finally {
      setLoading(false);
    }
  };

  const loadEmployees = async () => {
    setEmployeesLoading(true);
    setEmployeesError("");
    try {
      const response = await apiFetch("/auth/employees");
      if (response.status === 401) {
        logout();
        return;
      }
      if (!response.ok) throw new Error();
      setEmployees(await response.json());
    } catch {
      setEmployeesError("Не вдалося завантажити список працівників.");
    } finally {
      setEmployeesLoading(false);
    }
  };

  const loadStatusHistory = async (requestId: number) => {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const response = await apiFetch(`/requests/${requestId}/history`);
      if (response.status === 401) {
        logout();
        return;
      }
      if (!response.ok) throw new Error();
      setStatusHistory(await response.json());
    } catch {
      setHistoryError("Не вдалося завантажити історію статусів.");
      setStatusHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    fetch(`${API}/health`)
      .then((response) => response.json())
      .then((data) => setApiStatus(data.status === "ok" ? "Підключено" : "Помилка"))
      .catch(() => setApiStatus("Backend недоступний"));
  }, []);

  useEffect(() => {
    if (!token) {
      setAuthChecking(false);
      return;
    }

    let cancelled = false;

    const checkSession = async () => {
      try {
        const response = await fetch(`${API}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error();
        const currentEmployee: Employee = await response.json();
        if (!cancelled) setEmployee(currentEmployee);
      } catch {
        if (!cancelled) {
          localStorage.removeItem("fixtrack_token");
          setToken("");
          setEmployee(null);
        }
      } finally {
        if (!cancelled) setAuthChecking(false);
      }
    };

    checkSession();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!employee) return;
    setLoading(true);
    loadRequests();
  }, [employee?.id]);

  useEffect(() => {
    if (selectedRequest && token) {
      loadStatusHistory(selectedRequest.id);
    } else {
      setStatusHistory([]);
      setHistoryError("");
    }
  }, [selectedRequest?.id, token]);

  useEffect(() => {
    if (page === "Майстри" && isAdmin) loadEmployees();
  }, [page, isAdmin]);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoginLoading(true);
    setLoginError("");

    try {
      const response = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginData),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "Не вдалося увійти.");
      }

      localStorage.setItem("fixtrack_token", data.access_token);
      setEmployee(data.employee);
      setToken(data.access_token);
      setLoginData({ username: "", password: "" });
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Помилка входу.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError("");

    try {
      const response = await apiFetch("/requests", {
        method: "POST",
        body: JSON.stringify(form),
      });

      if (response.status === 401) {
        logout();
        throw new Error("Потрібно увійти знову.");
      }
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Помилка створення заявки.");
      }

      setForm({
        customer_name: "",
        phone: "",
        device_type: "",
        device_model: "",
        description: "",
      });
      setShowForm(false);
      setLoading(true);
      await loadRequests();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Помилка створення заявки.");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!selectedRequest) return;
    setStatusSaving(true);
    setStatusError("");

    try {
      const response = await apiFetch(`/requests/${selectedRequest.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });

      if (response.status === 401) {
        logout();
        return;
      }
      if (!response.ok) throw new Error();

      const updatedRequests = await loadRequests();
      const updated = updatedRequests?.find((item) => item.id === selectedRequest.id);
      if (updated) setSelectedRequest(updated);
      await loadStatusHistory(selectedRequest.id);
    } catch {
      setStatusError("Не вдалося змінити статус заявки.");
    } finally {
      setStatusSaving(false);
    }
  };

  const handleCreateEmployee = async (event: React.FormEvent) => {
    event.preventDefault();
    setEmployeeSaving(true);
    setEmployeeMessage("");
    setEmployeesError("");

    try {
      const response = await apiFetch("/auth/employees", {
        method: "POST",
        body: JSON.stringify(employeeForm),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Не вдалося створити працівника.");

      setEmployeeMessage("Працівника успішно створено.");
      setEmployeeForm({
        full_name: "",
        username: "",
        password: "",
        role: "master",
      });
      await loadEmployees();
    } catch (err) {
      setEmployeesError(err instanceof Error ? err.message : "Помилка створення.");
    } finally {
      setEmployeeSaving(false);
    }
  };

  const handleDeactivateEmployee = async (id: number) => {
    if (!window.confirm("Деактивувати цього працівника?")) return;

    try {
      const response = await apiFetch(`/auth/employees/${id}/deactivate`, {
        method: "PATCH",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Не вдалося деактивувати працівника.");
      setEmployeeMessage("Працівника деактивовано.");
      await loadEmployees();
    } catch (err) {
      setEmployeesError(err instanceof Error ? err.message : "Помилка.");
    }
  };

  const total = requests.length;
  const inProgress = requests.filter((r) => r.status === "У ремонті").length;
  const ready = requests.filter((r) => r.status === "Готово").length;
  const issued = requests.filter((r) => r.status === "Видано").length;

  if (authChecking) {
    return <div className="auth-screen"><div className="auth-card"><h1>FixTrack</h1><p>Перевірка авторизації...</p></div></div>;
  }

  if (!employee) {
    return (
      <div className="auth-screen">
        <form className="auth-card" onSubmit={handleLogin}>
          <div className="auth-logo">FixTrack</div>
          <p className="auth-subtitle">Система керування сервісним центром</p>
          <h1>Вхід до системи</h1>
          <label>
            Логін
            <input
              required
              autoComplete="username"
              value={loginData.username}
              onChange={(e) => setLoginData({ ...loginData, username: e.target.value })}
              placeholder="Введіть логін"
            />
          </label>
          <label>
            Пароль
            <input
              required
              type="password"
              autoComplete="current-password"
              value={loginData.password}
              onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
              placeholder="Введіть пароль"
            />
          </label>
          {loginError && <p className="auth-error">{loginError}</p>}
          <button type="submit" disabled={loginLoading}>
            {loginLoading ? "Вхід..." : "Увійти"}
          </button>
          <span className="auth-api-status">API: {apiStatus}</span>
        </form>
      </div>
    );
  }

  const navigation = ["Головна", "Заявки", "Клієнти", "Пристрої", "Майстри", "Налаштування"];

  return (
    <div className="app">
      <aside className="sidebar">
        <h2>FixTrack</h2>
        <nav>
          {navigation.map((item) => (
            <a
              key={item}
              href="#"
              className={page === item ? "active" : ""}
              onClick={(e) => {
                e.preventDefault();
                if (item === "Майстри" && !isAdmin) return;
                setPage(item);
                setSelectedRequest(null);
                setShowForm(false);
              }}
              style={item === "Майстри" && !isAdmin ? { display: "none" } : undefined}
            >
              {item}
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <strong>{employee.full_name}</strong>
          <span>{roleNames[employee.role]}</span>
          <button className="logout-button" onClick={logout}>Вийти з акаунта</button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h1>{page}</h1>
            <p>Панель керування сервісним центром</p>
            <p>Статус API: {apiStatus}</p>
          </div>
          {page !== "Майстри" && canCreateRequest && (
            <button onClick={() => { setPage("Заявки"); setShowForm(true); }}>
              + Нова заявка
            </button>
          )}
        </header>

        {page === "Майстри" && isAdmin && (
          <section className="orders">
            <div className="section-header">
              <div>
                <h2>Додавання працівника</h2>
                <p>Створюйте облікові записи та призначайте ролі</p>
              </div>
            </div>
            <form onSubmit={handleCreateEmployee} className="employee-form">
              <p><label>ПІБ<input required minLength={2} value={employeeForm.full_name} onChange={(e) => setEmployeeForm({ ...employeeForm, full_name: e.target.value })} placeholder="Ім'я та прізвище" /></label></p>
              <p><label>Логін<input required minLength={3} value={employeeForm.username} onChange={(e) => setEmployeeForm({ ...employeeForm, username: e.target.value })} placeholder="Логін для входу" /></label></p>
              <p><label>Пароль<input required minLength={8} maxLength={72} type="password" value={employeeForm.password} onChange={(e) => setEmployeeForm({ ...employeeForm, password: e.target.value })} placeholder="Мінімум 8 символів" /></label></p>
              <p>
                <label>Роль
                  <select value={employeeForm.role} onChange={(e) => setEmployeeForm({ ...employeeForm, role: e.target.value })}>
                    <option value="master">Майстер</option>
                    <option value="manager">Менеджер</option>
                    <option value="admin">Адміністратор</option>
                  </select>
                </label>
              </p>
              <button type="submit" disabled={employeeSaving}>{employeeSaving ? "Створення..." : "Додати працівника"}</button>
            </form>
            {employeeMessage && <p className="success-message">{employeeMessage}</p>}
            {employeesError && <p className="error-message">{employeesError}</p>}
          </section>
        )}

        {page === "Майстри" && isAdmin && (
          <section className="orders">
            <div className="section-header">
              <div><h2>Працівники сервісного центру</h2><p>Облікові записи та їхні ролі</p></div>
            </div>
            {employeesLoading ? <p>Завантаження працівників...</p> : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Ім'я</th><th>Логін</th><th>Роль</th><th>Статус</th><th>Дія</th></tr></thead>
                  <tbody>
                    {employees.map((item) => (
                      <tr key={item.id}>
                        <td>{item.full_name}</td>
                        <td>{item.username}</td>
                        <td>{roleNames[item.role] || item.role}</td>
                        <td><span className={`status ${item.is_active ? "active-status" : "inactive-status"}`}>{item.is_active ? "Активний" : "Неактивний"}</span></td>
                        <td>
                          {item.is_active && item.id !== employee.id && (
                            <button className="danger-button" onClick={() => handleDeactivateEmployee(item.id)}>Деактивувати</button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {employees.length === 0 && <tr><td colSpan={5}>Працівників поки немає</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {(page === "Головна" || page === "Заявки") && (
          <>
            {showForm && canCreateRequest && (
              <section className="orders">
                <div className="section-header">
                  <div><h2>Створення нової заявки</h2><p>Заповніть інформацію про клієнта та пристрій</p></div>
                  <button type="button" onClick={() => setShowForm(false)}>Закрити</button>
                </div>
                <form onSubmit={handleSubmit}>
                  <p><label>Ім'я клієнта<input required value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} placeholder="Введіть ім'я клієнта" /></label></p>
                  <p><label>Номер телефону<input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+380..." /></label></p>
                  <p><label>Тип пристрою<input required value={form.device_type} onChange={(e) => setForm({ ...form, device_type: e.target.value })} placeholder="Наприклад: Смартфон" /></label></p>
                  <p><label>Модель пристрою<input required value={form.device_model} onChange={(e) => setForm({ ...form, device_model: e.target.value })} placeholder="Наприклад: iPhone 13" /></label></p>
                  <p><label>Опис несправності<textarea required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Опишіть проблему" /></label></p>
                  {formError && <p className="error-message">{formError}</p>}
                  <button type="submit" disabled={saving}>{saving ? "Збереження..." : "Створити заявку"}</button>
                </form>
              </section>
            )}

            {selectedRequest && (
              <section className="orders">
                <div className="section-header">
                  <div><h2>Заявка #FT-{String(selectedRequest.id).padStart(3, "0")}</h2><p>Детальна інформація про ремонт</p></div>
                  <button onClick={() => setSelectedRequest(null)}>Закрити</button>
                </div>
                <p><strong>Клієнт:</strong> {selectedRequest.customer_name}</p>
                <p><strong>Телефон:</strong> {selectedRequest.phone}</p>
                <p><strong>Тип пристрою:</strong> {selectedRequest.device_type}</p>
                <p><strong>Модель:</strong> {selectedRequest.device_model}</p>
                <p><strong>Несправність:</strong> {selectedRequest.description}</p>
                <p><strong>Дата створення:</strong> {new Date(selectedRequest.created_at).toLocaleString("uk-UA")}</p>
                <p><strong>Статус заявки:</strong></p>
                <select value={selectedRequest.status} disabled={statusSaving} onChange={(e) => handleStatusChange(e.target.value)}>
                  {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
                {statusSaving && <p>Збереження статусу...</p>}
                {statusError && <p className="error-message">{statusError}</p>}
                <div className="status-history">
                  <h3>Історія статусів</h3>
                  {historyLoading && <p>Завантаження історії...</p>}
                  {historyError && <p>{historyError}</p>}
                  {!historyLoading && !historyError && (
                    statusHistory.length > 0 ? (
                      <ul>{statusHistory.map((item) => <li key={item.id}><strong>{item.status}</strong><span> — {new Date(item.changed_at).toLocaleString("uk-UA")}</span></li>)}</ul>
                    ) : <p>Історія статусів поки порожня.</p>
                  )}
                </div>
              </section>
            )}

            {page === "Головна" && (
              <section className="stats">
                <div className="stat-card"><span>Усього заявок</span><strong>{total}</strong><small>За весь час</small></div>
                <div className="stat-card"><span>У ремонті</span><strong>{inProgress}</strong><small>Потребують уваги</small></div>
                <div className="stat-card"><span>Готові до видачі</span><strong>{ready}</strong><small>Очікують клієнтів</small></div>
                <div className="stat-card"><span>Видано</span><strong>{issued}</strong><small>Успішно завершено</small></div>
              </section>
            )}

            <section className="orders">
              <div className="section-header">
                <div><h2>{page === "Головна" ? "Останні заявки" : "Усі заявки"}</h2><p>Нещодавно додані ремонти</p></div>
              </div>
              {loading && <p>Завантаження заявок...</p>}
              {error && <p className="error-message">{error}</p>}
              {!loading && !error && (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Номер</th><th>Клієнт</th><th>Пристрій</th><th>Проблема</th><th>Статус</th></tr></thead>
                    <tbody>
                      {requests.map((request) => (
                        <tr key={request.id} onClick={() => { setSelectedRequest(request); setStatusError(""); }} style={{ cursor: "pointer" }}>
                          <td>#FT-{String(request.id).padStart(3, "0")}</td>
                          <td>{request.customer_name}</td>
                          <td>{request.device_type} {request.device_model}</td>
                          <td>{request.description}</td>
                          <td><span className="status">{request.status}</span></td>
                        </tr>
                      ))}
                      {requests.length === 0 && <tr><td colSpan={5}>Заявок поки немає</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {page !== "Головна" && page !== "Заявки" && page !== "Майстри" && (
          <section className="orders">
            <h2>{page}</h2>
            <p>Цей розділ буде реалізовано в наступному етапі розробки.</p>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
