
import { useCallback, useEffect, useState, type FormEvent } from "react";
import "./App.css";

const API = "http://127.0.0.1:8000";
const AUDIT_LIMIT = 100;

type Employee = {
  id: number;
  full_name: string;
  username: string;
  role: string;
  is_active: boolean;
};

type Customer = {
  id: number;
  full_name: string;
  phone: string;
  requests_count: number;
};

type Device = {
  id: number;
  device_type: string;
  model: string;
  requests_count: number;
};

type RepairRequest = {
  id: number;
  description: string;
  status: string;
  created_at: string;
  customer_id: number;
  customer_name: string;
  phone: string;
  device_id: number;
  device_type: string;
  device_model: string;
};

type StatusHistory = {
  id: number;
  status: string;
  changed_at: string;
};

type AuditLog = {
  id: number;
  employee_id: number | null;
  employee_name: string;
  action: string;
  entity_type: string;
  entity_id: number | null;
  description: string;
  created_at: string;
};

type AuditLogResponse = {
  items: AuditLog[];
  total: number;
  limit: number;
  offset: number;
};

type Page =
  | "Головна"
  | "Заявки"
  | "Клієнти"
  | "Пристрої"
  | "Майстри"
  | "Журнал дій"
  | "Налаштування";

const statuses = ["Прийнято", "У ремонті", "Готово", "Видано"];

const auditActions = [
  { value: "Усі", label: "Усі дії" },
  { value: "create", label: "Створення" },
  { value: "update", label: "Редагування" },
  { value: "delete", label: "Видалення" },
  { value: "deactivate", label: "Деактивація" },
  { value: "password_reset", label: "Зміна пароля" },
];

function formatAuditAction(action: string) {
  const labels: Record<string, string> = {
    create: "Створення",
    update: "Редагування",
    delete: "Видалення",
    deactivate: "Деактивація",
    password_reset: "Зміна пароля",
    login: "Вхід",
    logout: "Вихід",
  };

  return labels[action] || action;
}

function formatAuditEntity(entity: string) {
  const labels: Record<string, string> = {
    employee: "Працівник",
    customer: "Клієнт",
    device: "Пристрій",
    request: "Заявка",
  };

  return labels[entity] || entity;
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("uk-UA");
}

function App() {
  const [token, setToken] = useState(
    () => localStorage.getItem("fixtrack_token") || ""
  );
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [loginData, setLoginData] = useState({
    username: "",
    password: "",
  });
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const [page, setPage] = useState<Page>("Головна");
  const [apiStatus, setApiStatus] = useState("checking");
  const [error, setError] = useState("");

  const [requests, setRequests] = useState<RepairRequest[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);

  const [customerSearch, setCustomerSearch] = useState("");
  const [deviceSearch, setDeviceSearch] = useState("");
  const [requestSearch, setRequestSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("Усі");

  const [customerForm, setCustomerForm] = useState({
    full_name: "",
    phone: "",
  });
  const [deviceForm, setDeviceForm] = useState({
    device_type: "",
    model: "",
  });
  const [editingCustomer, setEditingCustomer] = useState<number | null>(null);
  const [editingDevice, setEditingDevice] = useState<number | null>(null);

  const [requestForm, setRequestForm] = useState({
    customer_id: "",
    device_id: "",
    customer_name: "",
    phone: "",
    device_type: "",
    device_model: "",
    description: "",
  });

  const [employeeForm, setEmployeeForm] = useState({
    full_name: "",
    username: "",
    password: "",
    role: "master",
  });

  const [selectedRequest, setSelectedRequest] =
    useState<RepairRequest | null>(null);
  const [relatedTitle, setRelatedTitle] = useState("");
  const [relatedRequests, setRelatedRequests] = useState<RepairRequest[]>([]);
  const [statusHistory, setStatusHistory] = useState<StatusHistory[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditOffset, setAuditOffset] = useState(0);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditActionFilter, setAuditActionFilter] = useState("Усі");
  const [auditLoading, setAuditLoading] = useState(false);

  const isAdmin = employee?.role === "admin";
  const canManage =
    employee?.role === "admin" || employee?.role === "manager";

  const apiFetch = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const headers = new Headers(options.headers);

      if (token) headers.set("Authorization", `Bearer ${token}`);

      if (options.body && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }

      const response = await fetch(`${API}${path}`, {
        ...options,
        headers,
      });

      if (response.status === 401) {
        throw new Error("Сесія завершилася. Увійдіть знову.");
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        let errorMessage = "Сталася помилка запиту";

        if (Array.isArray(data.detail)) {
          errorMessage = data.detail
            .map((item: { loc?: (string | number)[]; msg?: string }) => {
              const field = item.loc?.slice(1).join(".");
              return `${field ? field + ": " : ""}${item.msg || "Помилка даних"}`;
            })
            .join("; ");
        } else if (typeof data.detail === "string") {
          errorMessage = data.detail;
        }

        throw new Error(errorMessage);
      }

      return data;
    },
    [token]
  );

  const loadRequests = useCallback(async () => {
    const data = await apiFetch("/requests");
    setRequests(data);
    return data as RepairRequest[];
  }, [apiFetch]);

  const loadCustomers = useCallback(async () => {
    const data = await apiFetch(
      `/customers?q=${encodeURIComponent(customerSearch)}`
    );
    setCustomers(data);
  }, [apiFetch, customerSearch]);

  const loadDevices = useCallback(async () => {
    const data = await apiFetch(
      `/devices?q=${encodeURIComponent(deviceSearch)}`
    );
    setDevices(data);
  }, [apiFetch, deviceSearch]);

  const loadEmployees = useCallback(async () => {
    const data = await apiFetch("/auth/employees");
    setEmployees(data);
  }, [apiFetch]);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);

    try {
      const data: AuditLogResponse = await apiFetch(
        `/audit-logs?limit=${AUDIT_LIMIT}&offset=${auditOffset}`
      );

      setAuditLogs(data.items || []);
      setAuditTotal(data.total || 0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не вдалося завантажити журнал дій"
      );
    } finally {
      setAuditLoading(false);
    }
  }, [apiFetch, auditOffset]);

  useEffect(() => {
    fetch(`${API}/health`)
      .then((response) => response.json())
      .then((data) =>
        setApiStatus(data.status === "ok" ? "online" : "offline")
      )
      .catch(() => setApiStatus("offline"));
  }, []);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      if (!token) {
        setAuthChecking(false);
        return;
      }

      try {
        const data = await apiFetch("/auth/me");
        if (active) setEmployee(data);
      } catch {
        if (active) {
          localStorage.removeItem("fixtrack_token");
          setToken("");
          setEmployee(null);
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    }

    checkSession();

    return () => {
      active = false;
    };
  }, [apiFetch, token]);

  useEffect(() => {
    if (!employee) return;
    loadRequests().catch((err) => setError(err.message));
  }, [employee, loadRequests]);

  useEffect(() => {
    if (!employee || page !== "Клієнти") return;
    loadCustomers().catch((err) => setError(err.message));
  }, [employee, page, loadCustomers]);

  useEffect(() => {
    if (!employee || page !== "Заявки") return;

    Promise.all([loadCustomers(), loadDevices()]).catch((err) => {
      setError(
        err instanceof Error ? err.message : "Помилка завантаження даних"
      );
    });
  }, [employee, page, loadCustomers, loadDevices]);

  useEffect(() => {
    if (!employee || page !== "Пристрої") return;
    loadDevices().catch((err) => setError(err.message));
  }, [employee, page, loadDevices]);

  useEffect(() => {
    if (!employee || page !== "Майстри" || !isAdmin) return;
    loadEmployees().catch((err) => setError(err.message));
  }, [employee, page, isAdmin, loadEmployees]);

  useEffect(() => {
    if (!employee || page !== "Журнал дій" || !isAdmin) return;
    loadAuditLogs();
  }, [employee, page, isAdmin, loadAuditLogs]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError("");
    setLoginLoading(true);

    try {
      const response = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Невірний логін або пароль");
      }

      localStorage.setItem("fixtrack_token", data.access_token);
      setToken(data.access_token);
      setEmployee(data.employee);
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : "Не вдалося увійти"
      );
    } finally {
      setLoginLoading(false);
      setAuthChecking(false);
    }
  }

  function logout() {
    localStorage.removeItem("fixtrack_token");
    setToken("");
    setEmployee(null);
    setRequests([]);
    setCustomers([]);
    setDevices([]);
    setEmployees([]);
    setAuditLogs([]);
    setAuditTotal(0);
    setSelectedRequest(null);
    setPage("Головна");
  }

  async function handleCreateRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const payload: Record<string, unknown> = {
        description: requestForm.description,
      };

      if (requestForm.customer_id) {
        payload.customer_id = Number(requestForm.customer_id);
      } else {
        payload.customer_name = requestForm.customer_name;
        payload.phone = requestForm.phone;
      }

      if (requestForm.device_id) {
        payload.device_id = Number(requestForm.device_id);
      } else {
        payload.device_type = requestForm.device_type;
        payload.device_model = requestForm.device_model;
      }

      await apiFetch("/requests", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setRequestForm({
        customer_id: "",
        device_id: "",
        customer_name: "",
        phone: "",
        device_type: "",
        device_model: "",
        description: "",
      });

      await loadRequests();
      setMessage("Заявку успішно створено");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Помилка створення заявки"
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(request: RepairRequest, status: string) {
    if (request.status === "Видано") {
      setError("Видану заявку більше не можна змінювати");
      return;
    }

    if (!statuses.includes(status) || status === request.status) {
      return;
    }

    setError("");
    setMessage("");

    try {
      await apiFetch(`/requests/${request.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });

      const updatedRequests = await loadRequests();

      if (selectedRequest?.id === request.id) {
        const updatedRequest = updatedRequests.find(
          (item) => item.id === request.id
        );

        setSelectedRequest(updatedRequest || { ...request, status });

        const history = await apiFetch(
          `/requests/${request.id}/history`
        );
        setStatusHistory(history);
      }

      setMessage("Статус заявки оновлено");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не вдалося змінити статус"
      );
    }
  }

  async function deleteRequest(request: RepairRequest) {
    if (!isAdmin || request.status !== "Видано") return;

    const confirmed = window.confirm(
      `Видалити заявку №${request.id}? Її історію статусів також буде видалено. Цю дію неможливо скасувати.`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      await apiFetch(`/requests/${request.id}`, {
        method: "DELETE",
      });

      await loadRequests();

      if (selectedRequest?.id === request.id) {
        setSelectedRequest(null);
        setStatusHistory([]);
      }

      setMessage(`Заявку №${request.id} успішно видалено`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не вдалося видалити заявку"
      );
    }
  }

  async function openRequest(request: RepairRequest) {
    setSelectedRequest(request);
    setStatusHistory([]);
    setDetailLoading(true);

    try {
      const data = await apiFetch(`/requests/${request.id}/history`);
      setStatusHistory(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не вдалося завантажити історію"
      );
    } finally {
      setDetailLoading(false);
    }
  }

  async function saveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const editing = editingCustomer !== null;

      await apiFetch(
        editing ? `/customers/${editingCustomer}` : "/customers",
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(customerForm),
        }
      );

      setCustomerForm({ full_name: "", phone: "" });
      setEditingCustomer(null);
      await loadCustomers();

      setMessage(editing ? "Дані клієнта оновлено" : "Клієнта додано");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не вдалося зберегти клієнта"
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const editing = editingDevice !== null;

      await apiFetch(
        editing ? `/devices/${editingDevice}` : "/devices",
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(deviceForm),
        }
      );

      setDeviceForm({ device_type: "", model: "" });
      setEditingDevice(null);
      await loadDevices();

      setMessage(editing ? "Дані пристрою оновлено" : "Пристрій додано");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не вдалося зберегти пристрій"
      );
    } finally {
      setSaving(false);
    }
  }

  async function showCustomerRequests(customer: Customer) {
    setRelatedTitle(`Заявки клієнта: ${customer.full_name}`);
    setDetailLoading(true);

    try {
      const data = await apiFetch(`/customers/${customer.id}/requests`);
      setRelatedRequests(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не вдалося завантажити заявки"
      );
    } finally {
      setDetailLoading(false);
    }
  }

  async function showDeviceRequests(device: Device) {
    setRelatedTitle(`Заявки пристрою: ${device.device_type} ${device.model}`);
    setDetailLoading(true);

    try {
      const data = await apiFetch(`/devices/${device.id}/requests`);
      setRelatedRequests(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не вдалося завантажити заявки"
      );
    } finally {
      setDetailLoading(false);
    }
  }

  async function createEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      await apiFetch("/auth/employees", {
        method: "POST",
        body: JSON.stringify(employeeForm),
      });

      setEmployeeForm({
        full_name: "",
        username: "",
        password: "",
        role: "master",
      });

      await loadEmployees();
      setMessage("Працівника додано");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не вдалося додати працівника"
      );
    } finally {
      setSaving(false);
    }
  }

  async function deactivateEmployee(id: number) {
    if (!window.confirm("Деактивувати цього працівника?")) return;

    try {
      await apiFetch(`/auth/employees/${id}/deactivate`, {
        method: "PATCH",
      });

      await loadEmployees();
      setMessage("Працівника деактивовано");
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не вдалося деактивувати працівника"
      );
    }
  }

  async function resetEmployeePassword(id: number) {
    const newPassword = window.prompt(
      "Введіть новий пароль (мінімум 8 символів):"
    );

    if (newPassword === null) return;

    if (newPassword.length < 8) {
      setError("Пароль повинен містити щонайменше 8 символів");
      setMessage("");
      return;
    }

    const confirmed = window.confirm(
      "Ви впевнені, що хочете змінити пароль цього працівника?"
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      await apiFetch(`/auth/employees/${id}/password`, {
        method: "PATCH",
        body: JSON.stringify({ password: newPassword }),
      });

      setMessage("Пароль працівника успішно змінено");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не вдалося змінити пароль"
      );
    }
  }

  const stats = {
    total: requests.length,
    accepted: requests.filter((item) => item.status === "Прийнято").length,
    inProgress: requests.filter((item) => item.status === "У ремонті").length,
    ready: requests.filter((item) => item.status === "Готово").length,
    issued: requests.filter((item) => item.status === "Видано").length,
  };

  const statusStats = [
    { label: "Прийнято", value: stats.accepted, className: "accepted" },
    { label: "У ремонті", value: stats.inProgress, className: "in-progress" },
    { label: "Готово", value: stats.ready, className: "ready" },
    { label: "Видано", value: stats.issued, className: "issued" },
  ];

  const monthlyStats = (() => {
    const now = new Date();

    return Array.from({ length: 6 }, (_, index) => {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - (5 - index),
        1
      );

      const count = requests.filter((item) => {
        const created = new Date(item.created_at);

        return (
          !Number.isNaN(created.getTime()) &&
          created.getFullYear() === date.getFullYear() &&
          created.getMonth() === date.getMonth()
        );
      }).length;

      return {
        label: date.toLocaleDateString("uk-UA", { month: "short" }),
        count,
      };
    });
  })();

  const maxMonthlyCount = Math.max(
    1,
    ...monthlyStats.map((item) => item.count)
  );

  const filteredRequests = requests.filter((item) => {
    const query = requestSearch.trim().toLowerCase();

    const searchableText = [
      item.id,
      item.customer_name,
      item.phone,
      item.device_type,
      item.device_model,
      item.description,
    ]
      .join(" ")
      .toLowerCase();

    const matchesSearch = !query || searchableText.includes(query);
    const matchesStatus =
      statusFilter === "Усі" || item.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const filteredAuditLogs = auditLogs.filter((item) => {
    const query = auditSearch.trim().toLowerCase();

    const searchableText = [
      item.employee_name,
      item.description,
      item.action,
      item.entity_type,
      item.entity_id,
      item.employee_id,
    ]
      .join(" ")
      .toLowerCase();

    const matchesSearch = !query || searchableText.includes(query);
    const matchesAction =
      auditActionFilter === "Усі" || item.action === auditActionFilter;

    return matchesSearch && matchesAction;
  });

  const auditPage = Math.floor(auditOffset / AUDIT_LIMIT) + 1;
  const auditPages = Math.max(1, Math.ceil(auditTotal / AUDIT_LIMIT));

  if (authChecking) {
    return (
      <div className="auth-screen">
        <div className="auth-card">Завантаження FixTrack...</div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="auth-screen">
        <form className="auth-card" onSubmit={handleLogin}>
          <div className="auth-logo">FixTrack</div>
          <p className="muted">Система керування сервісним центром</p>

          <label>Логін</label>
          <input
            value={loginData.username}
            onChange={(e) =>
              setLoginData({ ...loginData, username: e.target.value })
            }
            placeholder="Введіть логін"
            required
          />

          <label>Пароль</label>
          <input
            type="password"
            value={loginData.password}
            onChange={(e) =>
              setLoginData({ ...loginData, password: e.target.value })
            }
            placeholder="Введіть пароль"
            required
          />

          {loginError && <div className="error-message">{loginError}</div>}

          <button
            className="primary-button"
            type="submit"
            disabled={loginLoading}
          >
            {loginLoading ? "Вхід..." : "Увійти"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">FixTrack</div>

        <nav className="nav">
          {(["Головна", "Заявки", "Клієнти", "Пристрої"] as Page[]).map(
            (item) => (
              <button
                key={item}
                className={`nav-item ${page === item ? "active" : ""}`}
                onClick={() => {
                  setPage(item);
                  setError("");
                  setMessage("");
                }}
              >
                {item}
              </button>
            )
          )}

          {isAdmin && (
            <>
              <button
                className={`nav-item ${page === "Майстри" ? "active" : ""}`}
                onClick={() => {
                  setPage("Майстри");
                  setError("");
                  setMessage("");
                }}
              >
                Майстри
              </button>

              <button
                className={`nav-item ${
                  page === "Журнал дій" ? "active" : ""
                }`}
                onClick={() => {
                  setPage("Журнал дій");
                  setError("");
                  setMessage("");
                  setAuditOffset(0);
                }}
              >
                Журнал дій
              </button>
            </>
          )}

          <button
            className={`nav-item ${page === "Налаштування" ? "active" : ""}`}
            onClick={() => setPage("Налаштування")}
          >
            Налаштування
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="employee-info">
            <strong>{employee.full_name}</strong>
            <span>{employee.role}</span>
          </div>
          <button className="logout-button" onClick={logout}>
            Вийти
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h1>{page}</h1>
            <p>Панель керування сервісним центром</p>
          </div>
          <div className={`api-indicator ${apiStatus}`}>
            <span className="api-dot" />
            {apiStatus === "online" ? "API онлайн" : "API недоступний"}
          </div>
        </header>

        {error && <div className="error-message page-message">{error}</div>}
        {message && (
          <div className="success-message page-message">{message}</div>
        )}

        {page === "Головна" && (
          <>
            <section className="stats">
              <div className="stat-card">
                <span>Усього заявок</span>
                <strong>{stats.total}</strong>
              </div>
              <div className="stat-card">
                <span>Прийнято</span>
                <strong>{stats.accepted}</strong>
              </div>
              <div className="stat-card">
                <span>У ремонті</span>
                <strong>{stats.inProgress}</strong>
              </div>
              <div className="stat-card">
                <span>Готово</span>
                <strong>{stats.ready}</strong>
              </div>
            </section>

            <section className="dashboard-grid">
              <div className="panel dashboard-panel">
                <div className="section-header">
                  <h2>Розподіл заявок</h2>
                  <span>{stats.total} загалом</span>
                </div>

                <div className="status-stat-list">
                  {statusStats.map((item) => {
                    const percent =
                      stats.total > 0
                        ? Math.round((item.value / stats.total) * 100)
                        : 0;

                    return (
                      <div className="status-stat" key={item.label}>
                        <div className="status-stat-heading">
                          <span>{item.label}</span>
                          <div className="status-stat-value">
                            <strong>{item.value}</strong>
                            <small>({percent}%)</small>
                          </div>
                        </div>
                        <div className="progress-track">
                          <div
                            className={`progress-fill ${item.className}`}
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="panel dashboard-panel">
                <div className="section-header">
                  <h2>Заявки за місяцями</h2>
                  <span>Останні 6 місяців</span>
                </div>

                <div className="monthly-chart">
                  {monthlyStats.map((item) => (
                    <div className="month-column" key={item.label}>
                      <strong className="month-count">{item.count}</strong>
                      <div className="month-bar-area">
                        <div
                          className="month-bar"
                          style={{
                            height: `${
                              item.count > 0
                                ? Math.max(
                                    8,
                                    (item.count / maxMonthlyCount) * 100
                                  )
                                : 3
                            }%`,
                          }}
                        />
                      </div>
                      <span className="month-label">{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="section-header">
                <h2>Останні заявки</h2>
                <button
                  className="secondary-button"
                  onClick={() => setPage("Заявки")}
                >
                  Усі заявки
                </button>
              </div>
              <RequestTable
                requests={requests.slice(0, 5)}
                onOpen={openRequest}
              />
            </section>
          </>
        )}

        {page === "Заявки" && (
          <div className="content-grid">
            {canManage && (
              <section className="panel">
                <h2>Нова заявка</h2>
                <form className="data-form" onSubmit={handleCreateRequest}>
                  <label>Існуючий клієнт</label>
                  <select
                    value={requestForm.customer_id}
                    onChange={(e) =>
                      setRequestForm({
                        ...requestForm,
                        customer_id: e.target.value,
                      })
                    }
                  >
                    <option value="">Створити нового клієнта</option>
                    {customers.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.full_name} — {item.phone}
                      </option>
                    ))}
                  </select>

                  {!requestForm.customer_id && (
                    <>
                      <label>Ім'я клієнта</label>
                      <input
                        value={requestForm.customer_name}
                        onChange={(e) =>
                          setRequestForm({
                            ...requestForm,
                            customer_name: e.target.value,
                          })
                        }
                        required
                      />
                      <label>Телефон</label>
                      <input
                        value={requestForm.phone}
                        onChange={(e) =>
                          setRequestForm({
                            ...requestForm,
                            phone: e.target.value,
                          })
                        }
                        required
                      />
                    </>
                  )}

                  <label>Існуючий пристрій</label>
                  <select
                    value={requestForm.device_id}
                    onChange={(e) =>
                      setRequestForm({
                        ...requestForm,
                        device_id: e.target.value,
                      })
                    }
                  >
                    <option value="">Створити новий пристрій</option>
                    {devices.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.device_type} — {item.model}
                      </option>
                    ))}
                  </select>

                  {!requestForm.device_id && (
                    <>
                      <label>Тип пристрою</label>
                      <input
                        value={requestForm.device_type}
                        onChange={(e) =>
                          setRequestForm({
                            ...requestForm,
                            device_type: e.target.value,
                          })
                        }
                        required
                      />
                      <label>Модель</label>
                      <input
                        value={requestForm.device_model}
                        onChange={(e) =>
                          setRequestForm({
                            ...requestForm,
                            device_model: e.target.value,
                          })
                        }
                        required
                      />
                    </>
                  )}

                  <label>Опис проблеми</label>
                  <textarea
                    value={requestForm.description}
                    onChange={(e) =>
                      setRequestForm({
                        ...requestForm,
                        description: e.target.value,
                      })
                    }
                    required
                  />

                  <button className="primary-button" disabled={saving}>
                    {saving ? "Збереження..." : "Створити заявку"}
                  </button>
                </form>
              </section>
            )}

            <section className="panel">
              <div className="section-header">
                <h2>Усі заявки</h2>
                <span>{filteredRequests.length} заявок</span>
              </div>

              <div className="request-filters">
                <input
                  className="search-input"
                  placeholder="Пошук за номером, клієнтом, телефоном, пристроєм..."
                  value={requestSearch}
                  onChange={(e) => setRequestSearch(e.target.value)}
                />

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="Усі">Усі статуси</option>
                  {statuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <RequestTable
                requests={filteredRequests}
                onOpen={openRequest}
                canDelete={isAdmin}
                onDelete={deleteRequest}
              />
            </section>
          </div>
        )}

        {page === "Клієнти" && (
          <section className="panel">
            <div className="section-header">
              <h2>Клієнти</h2>
              <span>{customers.length} записів</span>
            </div>

            <input
              className="search-input entity-search"
              placeholder="Пошук за ім'ям або телефоном..."
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
            />

            {canManage && (
              <form className="inline-form" onSubmit={saveCustomer}>
                <input
                  placeholder="Ім'я та прізвище"
                  value={customerForm.full_name}
                  onChange={(e) =>
                    setCustomerForm({
                      ...customerForm,
                      full_name: e.target.value,
                    })
                  }
                  required
                />
                <input
                  placeholder="Телефон"
                  value={customerForm.phone}
                  onChange={(e) =>
                    setCustomerForm({
                      ...customerForm,
                      phone: e.target.value,
                    })
                  }
                  required
                />
                <button className="primary-button" disabled={saving}>
                  {editingCustomer ? "Зберегти" : "Додати клієнта"}
                </button>
                {editingCustomer !== null && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setEditingCustomer(null);
                      setCustomerForm({ full_name: "", phone: "" });
                    }}
                  >
                    Скасувати
                  </button>
                )}
              </form>
            )}

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Клієнт</th>
                    <th>Телефон</th>
                    <th>Заявки</th>
                    <th>Дії</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((item) => (
                    <tr key={item.id}>
                      <td>{item.full_name}</td>
                      <td>{item.phone}</td>
                      <td>{item.requests_count}</td>
                      <td className="actions-cell">
                        <button
                          className="text-button"
                          onClick={() => showCustomerRequests(item)}
                        >
                          Заявки
                        </button>
                        {canManage && (
                          <button
                            className="text-button"
                            onClick={() => {
                              setEditingCustomer(item.id);
                              setCustomerForm({
                                full_name: item.full_name,
                                phone: item.phone,
                              });
                            }}
                          >
                            Редагувати
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {customers.length === 0 && (
                    <tr>
                      <td colSpan={4}>Клієнтів не знайдено</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {relatedTitle.startsWith("Заявки клієнта:") && (
              <RelatedRequests
                title={relatedTitle}
                requests={relatedRequests}
                loading={detailLoading}
                onOpen={openRequest}
                onClose={() => setRelatedTitle("")}
              />
            )}
          </section>
        )}

        {page === "Пристрої" && (
          <section className="panel">
            <div className="section-header">
              <h2>Пристрої</h2>
              <span>{devices.length} записів</span>
            </div>

            <input
              className="search-input entity-search"
              placeholder="Пошук за типом або моделлю..."
              value={deviceSearch}
              onChange={(e) => setDeviceSearch(e.target.value)}
            />

            {canManage && (
              <form className="inline-form" onSubmit={saveDevice}>
                <input
                  placeholder="Тип пристрою"
                  value={deviceForm.device_type}
                  onChange={(e) =>
                    setDeviceForm({
                      ...deviceForm,
                      device_type: e.target.value,
                    })
                  }
                  required
                />
                <input
                  placeholder="Модель"
                  value={deviceForm.model}
                  onChange={(e) =>
                    setDeviceForm({ ...deviceForm, model: e.target.value })
                  }
                  required
                />
                <button className="primary-button" disabled={saving}>
                  {editingDevice ? "Зберегти" : "Додати пристрій"}
                </button>
                {editingDevice !== null && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setEditingDevice(null);
                      setDeviceForm({ device_type: "", model: "" });
                    }}
                  >
                    Скасувати
                  </button>
                )}
              </form>
            )}

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Тип пристрою</th>
                    <th>Модель</th>
                    <th>Заявки</th>
                    <th>Дії</th>
                  </tr>
                </thead>
                <tbody>
                  {devices.map((item) => (
                    <tr key={item.id}>
                      <td>{item.device_type}</td>
                      <td>{item.model}</td>
                      <td>{item.requests_count}</td>
                      <td className="actions-cell">
                        <button
                          className="text-button"
                          onClick={() => showDeviceRequests(item)}
                        >
                          Заявки
                        </button>
                        {canManage && (
                          <button
                            className="text-button"
                            onClick={() => {
                              setEditingDevice(item.id);
                              setDeviceForm({
                                device_type: item.device_type,
                                model: item.model,
                              });
                            }}
                          >
                            Редагувати
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {devices.length === 0 && (
                    <tr>
                      <td colSpan={4}>Пристроїв не знайдено</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {relatedTitle.startsWith("Заявки пристрою:") && (
              <RelatedRequests
                title={relatedTitle}
                requests={relatedRequests}
                loading={detailLoading}
                onOpen={openRequest}
                onClose={() => setRelatedTitle("")}
              />
            )}
          </section>
        )}

        {page === "Майстри" && isAdmin && (
          <section className="panel">
            <h2>Управління працівниками</h2>

            <form className="inline-form" onSubmit={createEmployee}>
              <input
                placeholder="ПІБ працівника"
                value={employeeForm.full_name}
                onChange={(e) =>
                  setEmployeeForm({
                    ...employeeForm,
                    full_name: e.target.value,
                  })
                }
                required
              />
              <input
                placeholder="Логін"
                value={employeeForm.username}
                onChange={(e) =>
                  setEmployeeForm({
                    ...employeeForm,
                    username: e.target.value,
                  })
                }
                required
              />
              <input
                type="password"
                placeholder="Пароль"
                value={employeeForm.password}
                onChange={(e) =>
                  setEmployeeForm({
                    ...employeeForm,
                    password: e.target.value,
                  })
                }
                required
              />
              <select
                value={employeeForm.role}
                onChange={(e) =>
                  setEmployeeForm({
                    ...employeeForm,
                    role: e.target.value,
                  })
                }
              >
                <option value="master">Майстер</option>
                <option value="manager">Менеджер</option>
                <option value="admin">Адміністратор</option>
              </select>
              <button className="primary-button" disabled={saving}>
                Додати
              </button>
            </form>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ПІБ</th>
                    <th>Логін</th>
                    <th>Роль</th>
                    <th>Статус</th>
                    <th>Дія</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((item) => (
                    <tr key={item.id}>
                      <td>{item.full_name}</td>
                      <td>{item.username}</td>
                      <td>{item.role}</td>
                      <td>{item.is_active ? "Активний" : "Неактивний"}</td>
                      <td className="actions-cell">
                        {item.is_active ? (
                          <>
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => resetEmployeePassword(item.id)}
                            >
                              Змінити пароль
                            </button>

                            <button
                              type="button"
                              className="text-button danger"
                              onClick={() => deactivateEmployee(item.id)}
                            >
                              Деактивувати
                            </button>
                          </>
                        ) : (
                          <span className="muted">Недоступно</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {employees.length === 0 && (
                    <tr>
                      <td colSpan={5}>Працівників поки немає</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {page === "Журнал дій" && isAdmin && (
          <section className="panel">
            <div className="section-header">
              <div>
                <h2>Журнал дій</h2>
                <p className="muted">Усього записів: {auditTotal}</p>
              </div>

              <button
                className="secondary-button"
                onClick={loadAuditLogs}
                disabled={auditLoading}
              >
                {auditLoading ? "Оновлення..." : "Оновити"}
              </button>
            </div>

            <div className="request-filters">
              <input
                className="search-input"
                placeholder="Пошук за працівником або описом..."
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
              />

              <select
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
              >
                {auditActions.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Дата та час</th>
                    <th>Працівник</th>
                    <th>Дія</th>
                    <th>Об'єкт</th>
                    <th>Опис</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLoading ? (
                    <tr>
                      <td colSpan={5}>Завантаження журналу...</td>
                    </tr>
                  ) : filteredAuditLogs.length > 0 ? (
                    filteredAuditLogs.map((item) => (
                      <tr key={item.id}>
                        <td>{formatDate(item.created_at)}</td>
                        <td>
                          <strong>{item.employee_name || "Невідомий"}</strong>
                          {item.employee_id !== null && (
                            <small className="muted">
                              ID: {item.employee_id}
                            </small>
                          )}
                        </td>
                        <td>{formatAuditAction(item.action)}</td>
                        <td>
                          {formatAuditEntity(item.entity_type)}
                          {item.entity_id !== null && ` №${item.entity_id}`}
                        </td>
                        <td>{item.description}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5}>
                        {auditLogs.length === 0
                          ? "Записів у журналі поки немає"
                          : "За вашим запитом нічого не знайдено"}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="section-header" style={{ marginTop: "20px" }}>
              <span className="muted">
                Сторінка {auditPage} з {auditPages}
              </span>

              <div className="actions-cell">
                <button
                  className="secondary-button"
                  disabled={auditOffset === 0 || auditLoading}
                  onClick={() =>
                    setAuditOffset((current) =>
                      Math.max(0, current - AUDIT_LIMIT)
                    )
                  }
                >
                  Назад
                </button>

                <button
                  className="secondary-button"
                  disabled={
                    auditOffset + AUDIT_LIMIT >= auditTotal || auditLoading
                  }
                  onClick={() =>
                    setAuditOffset((current) => current + AUDIT_LIMIT)
                  }
                >
                  Далі
                </button>
              </div>
            </div>

            <p className="muted">
              Пошук і фільтр застосовуються до завантаженої сторінки журналу.
            </p>
          </section>
        )}

        {page === "Налаштування" && (
          <section className="panel">
            <h2>Налаштування</h2>
            <p>Поточний користувач: {employee.full_name}</p>
            <p>Роль: {employee.role}</p>
            <p>
              Стан API: {apiStatus === "online" ? "Підключено" : "Недоступний"}
            </p>
            <p>Версія FixTrack API: 1.0.0</p>
          </section>
        )}
      </main>

      {selectedRequest && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedRequest(null)}
        >
          <div className="request-modal" onClick={(e) => e.stopPropagation()}>
            <div className="section-header modal-heading">
              <div>
                <span className="modal-eyebrow">Картка ремонту</span>
                <h2>Заявка №{selectedRequest.id}</h2>
              </div>

              <button
                className="close-button no-print"
                onClick={() => setSelectedRequest(null)}
                aria-label="Закрити"
              >
                ✕
              </button>
            </div>

            <div className="request-detail-status">
              <span
                className={`status ${
                  selectedRequest.status === "Готово" ||
                  selectedRequest.status === "Видано"
                    ? "ready"
                    : ""
                }`}
              >
                {selectedRequest.status}
              </span>
              <span className="detail-created">
                Створено: {formatDate(selectedRequest.created_at)}
              </span>
            </div>

            <div className="detail-section">
              <h3>Інформація про клієнта</h3>
              <div className="detail-info-grid">
                <div className="detail-info-item">
                  <span>ПІБ клієнта</span>
                  <strong>{selectedRequest.customer_name || "—"}</strong>
                </div>
                <div className="detail-info-item">
                  <span>Контактний телефон</span>
                  <strong>{selectedRequest.phone || "—"}</strong>
                </div>
              </div>
            </div>

            <div className="detail-section">
              <h3>Інформація про пристрій</h3>
              <div className="detail-info-grid">
                <div className="detail-info-item">
                  <span>Тип пристрою</span>
                  <strong>{selectedRequest.device_type || "—"}</strong>
                </div>
                <div className="detail-info-item">
                  <span>Модель</span>
                  <strong>{selectedRequest.device_model || "—"}</strong>
                </div>
              </div>
            </div>

            <div className="detail-section">
              <h3>Опис несправності</h3>
              <div className="detail-description">
                {selectedRequest.description || "Опис не вказано"}
              </div>
            </div>

            <div className="detail-section no-print">
              <h3>Керування заявкою</h3>
              <label>Поточний статус</label>
              <select
                value={selectedRequest.status}
                disabled={selectedRequest.status === "Видано"}
                onChange={(e) => changeStatus(selectedRequest, e.target.value)}
              >
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>

              {selectedRequest.status === "Видано" && (
                <p className="muted">
                  Заявка видана клієнту. Подальша зміна статусу недоступна.
                </p>
              )}
            </div>

            <div className="detail-section no-print">
              <h3>Історія статусів</h3>

              {detailLoading ? (
                <p className="muted">Завантаження історії...</p>
              ) : (
                <div className="status-history">
                  {statusHistory.map((item) => (
                    <div className="history-item" key={item.id}>
                      <strong>{item.status}</strong>
                      <span>{formatDate(item.changed_at)}</span>
                    </div>
                  ))}

                  {statusHistory.length === 0 && (
                    <p className="muted">Історія поки порожня</p>
                  )}
                </div>
              )}
            </div>

            <div className="modal-actions no-print">
              <button
                className="secondary-button"
                onClick={() => window.print()}
              >
                Друкувати квитанцію
              </button>
              <button
                className="primary-button"
                onClick={() => setSelectedRequest(null)}
              >
                Закрити картку
              </button>
            </div>

            <div className="print-receipt">
              <div className="receipt-header">
                <div className="receipt-logo">FixTrack</div>
                <p>Квитанція про приймання пристрою в ремонт</p>
              </div>

              <div className="receipt-number">
                <span>Заявка №</span>
                <strong>{selectedRequest.id}</strong>
              </div>

              <div className="receipt-row">
                <span>Дата створення:</span>
                <strong>{formatDate(selectedRequest.created_at)}</strong>
              </div>

              <div className="receipt-divider" />

              <h3>Дані клієнта</h3>
              <div className="receipt-row">
                <span>ПІБ:</span>
                <strong>{selectedRequest.customer_name || "—"}</strong>
              </div>
              <div className="receipt-row">
                <span>Телефон:</span>
                <strong>{selectedRequest.phone || "—"}</strong>
              </div>

              <div className="receipt-divider" />

              <h3>Дані пристрою</h3>
              <div className="receipt-row">
                <span>Тип:</span>
                <strong>{selectedRequest.device_type || "—"}</strong>
              </div>
              <div className="receipt-row">
                <span>Модель:</span>
                <strong>{selectedRequest.device_model || "—"}</strong>
              </div>

              <div className="receipt-divider" />

              <h3>Опис несправності</h3>
              <p className="receipt-description">
                {selectedRequest.description || "Не вказано"}
              </p>

              <div className="receipt-row receipt-status">
                <span>Статус заявки:</span>
                <strong>{selectedRequest.status}</strong>
              </div>

              <div className="receipt-signatures">
                <div>
                  <span>Підпис клієнта</span>
                  <i />
                </div>
                <div>
                  <span>Підпис працівника</span>
                  <i />
                </div>
              </div>

              <p className="receipt-footer">
                Дякуємо, що скористалися послугами FixTrack.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RequestTable({
  requests,
  onOpen,
  canDelete = false,
  onDelete,
}: {
  requests: RepairRequest[];
  onOpen: (request: RepairRequest) => void;
  canDelete?: boolean;
  onDelete?: (request: RepairRequest) => void;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>№</th>
            <th>Клієнт</th>
            <th>Пристрій</th>
            <th>Опис</th>
            <th>Статус</th>
            <th>Дата</th>
            {canDelete && <th>Дії</th>}
          </tr>
        </thead>
        <tbody>
          {requests.map((item) => (
            <tr
              key={item.id}
              onClick={() => onOpen(item)}
              className="clickable-row"
            >
              <td>#{item.id}</td>
              <td>
                {item.customer_name}
                <br />
                <small>{item.phone}</small>
              </td>
              <td>
                {item.device_type} {item.device_model}
              </td>
              <td>{item.description}</td>
              <td>
                <span
                  className={`status ${
                    item.status === "Готово" || item.status === "Видано"
                      ? "ready"
                      : ""
                  }`}
                >
                  {item.status}
                </span>
              </td>
              <td>{new Date(item.created_at).toLocaleDateString("uk-UA")}</td>
              {canDelete && (
                <td className="actions-cell">
                  {item.status === "Видано" && onDelete && (
                    <button
                      type="button"
                      className="text-button danger"
                      onClick={(event) => {
                        event.stopPropagation();
                        onDelete(item);
                      }}
                    >
                      Видалити
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
          {requests.length === 0 && (
            <tr>
              <td colSpan={canDelete ? 7 : 6}>
                За вашим запитом заявок не знайдено
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function RelatedRequests({
  title,
  requests,
  loading,
  onOpen,
  onClose,
}: {
  title: string;
  requests: RepairRequest[];
  loading: boolean;
  onOpen: (request: RepairRequest) => void;
  onClose: () => void;
}) {
  return (
    <div className="related-requests">
      <div className="section-header">
        <h3>{title}</h3>
        <button className="secondary-button" onClick={onClose}>
          Закрити
        </button>
      </div>
      {loading ? (
        <p>Завантаження...</p>
      ) : (
        <RequestTable requests={requests} onOpen={onOpen} />
      )}
    </div>
  );
}

export default App;
