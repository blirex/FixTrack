
import { useEffect, useState } from "react";
import "./App.css";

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

function App() {
  const [apiStatus, setApiStatus] = useState("Перевірка...");
  const [requests, setRequests] = useState<RepairRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [selectedRequest, setSelectedRequest] =
    useState<RepairRequest | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusError, setStatusError] = useState("");

  const [statusHistory, setStatusHistory] = useState<StatusHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const [form, setForm] = useState({
    customer_name: "",
    phone: "",
    device_type: "",
    device_model: "",
    description: "",
  });

  const loadRequests = async () => {
    try {
      const response = await fetch("http://127.0.0.1:8000/requests");
      if (!response.ok) throw new Error();

      const data: RepairRequest[] = await response.json();
      setRequests(data);
      setError("");
      return data;
    } catch {
      setError("Не вдалося завантажити заявки");
      return null;
    } finally {
      setLoading(false);
    }
  };

  const loadStatusHistory = async (requestId: number) => {
    setHistoryLoading(true);
    setHistoryError("");

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/requests/${requestId}/history`
      );

      if (!response.ok) throw new Error();

      const data: StatusHistory[] = await response.json();
      setStatusHistory(data);
    } catch {
      setHistoryError("Не вдалося завантажити історію статусів.");
      setStatusHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    fetch("http://127.0.0.1:8000/health")
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => {
        setApiStatus(data.status === "ok" ? "Підключено" : "Помилка");
      })
      .catch(() => setApiStatus("Backend недоступний"));

    loadRequests();
  }, []);

  useEffect(() => {
    if (selectedRequest) {
      loadStatusHistory(selectedRequest.id);
    } else {
      setStatusHistory([]);
      setHistoryError("");
    }
  }, [selectedRequest?.id]);

  const total = requests.length;
  const inProgress = requests.filter((r) => r.status === "У ремонті").length;
  const ready = requests.filter((r) => r.status === "Готово").length;
  const issued = requests.filter((r) => r.status === "Видано").length;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError("");

    try {
      const response = await fetch("http://127.0.0.1:8000/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      if (!response.ok) throw new Error();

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
    } catch {
      setFormError("Помилка створення заявки. Перевірте з'єднання з сервером.");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!selectedRequest) return;

    setStatusSaving(true);
    setStatusError("");

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/requests/${selectedRequest.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        }
      );

      if (!response.ok) throw new Error();

      const updatedRequests = await loadRequests();

      if (updatedRequests) {
        const updatedRequest = updatedRequests.find(
          (request) => request.id === selectedRequest.id
        );

        if (updatedRequest) setSelectedRequest(updatedRequest);
      }

      await loadStatusHistory(selectedRequest.id);
    } catch {
      setStatusError("Не вдалося змінити статус заявки.");
    } finally {
      setStatusSaving(false);
    }
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <h2>FixTrack</h2>
        <nav>
          <a className="active" href="#">Головна</a>
          <a href="#">Заявки</a>
          <a href="#">Клієнти</a>
          <a href="#">Пристрої</a>
          <a href="#">Майстри</a>
          <a href="#">Налаштування</a>
        </nav>
        <div className="sidebar-bottom">Сервісний центр</div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h1>Головна</h1>
            <p>Панель керування сервісним центром</p>
            <p>Статус API: {apiStatus}</p>
          </div>
          <button onClick={() => setShowForm(true)}>+ Нова заявка</button>
        </header>

        {showForm && (
          <section className="orders">
            <div className="section-header">
              <div>
                <h2>Створення нової заявки</h2>
                <p>Заповніть інформацію про клієнта та пристрій</p>
              </div>
              <button type="button" onClick={() => setShowForm(false)}>
                Закрити
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <p>
                <label>Ім'я клієнта</label><br />
                <input
                  required
                  value={form.customer_name}
                  onChange={(e) =>
                    setForm({ ...form, customer_name: e.target.value })
                  }
                  placeholder="Введіть ім'я клієнта"
                />
              </p>
              <p>
                <label>Номер телефону</label><br />
                <input
                  required
                  value={form.phone}
                  onChange={(e) =>
                    setForm({ ...form, phone: e.target.value })
                  }
                  placeholder="+380..."
                />
              </p>
              <p>
                <label>Тип пристрою</label><br />
                <input
                  required
                  value={form.device_type}
                  onChange={(e) =>
                    setForm({ ...form, device_type: e.target.value })
                  }
                  placeholder="Наприклад: Смартфон"
                />
              </p>
              <p>
                <label>Модель пристрою</label><br />
                <input
                  required
                  value={form.device_model}
                  onChange={(e) =>
                    setForm({ ...form, device_model: e.target.value })
                  }
                  placeholder="Наприклад: iPhone 13"
                />
              </p>
              <p>
                <label>Опис несправності</label><br />
                <textarea
                  required
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Опишіть проблему"
                />
              </p>
              {formError && <p>{formError}</p>}
              <button type="submit" disabled={saving}>
                {saving ? "Збереження..." : "Створити заявку"}
              </button>
            </form>
          </section>
        )}

        {selectedRequest && (
          <section className="orders">
            <div className="section-header">
              <div>
                <h2>
                  Заявка #FT-{String(selectedRequest.id).padStart(3, "0")}
                </h2>
                <p>Детальна інформація про ремонт</p>
              </div>
              <button onClick={() => setSelectedRequest(null)}>
                Закрити
              </button>
            </div>

            <p><strong>Клієнт:</strong> {selectedRequest.customer_name}</p>
            <p><strong>Телефон:</strong> {selectedRequest.phone}</p>
            <p><strong>Тип пристрою:</strong> {selectedRequest.device_type}</p>
            <p><strong>Модель:</strong> {selectedRequest.device_model}</p>
            <p><strong>Несправність:</strong> {selectedRequest.description}</p>
            <p>
              <strong>Дата створення:</strong>{" "}
              {new Date(selectedRequest.created_at).toLocaleString("uk-UA")}
            </p>

            <p><strong>Статус заявки:</strong></p>
            <select
              value={selectedRequest.status}
              disabled={statusSaving}
              onChange={(e) => handleStatusChange(e.target.value)}
            >
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>

            {statusSaving && <p>Збереження статусу...</p>}
            {statusError && <p>{statusError}</p>}

            <div className="status-history">
              <h3>Історія статусів</h3>

              {historyLoading && <p>Завантаження історії...</p>}
              {historyError && <p>{historyError}</p>}

              {!historyLoading && !historyError && (
                <>
                  {statusHistory.length > 0 ? (
                    <ul>
                      {statusHistory.map((item) => (
                        <li key={item.id}>
                          <strong>{item.status}</strong>
                          <span>
                            {" — "}
                            {new Date(item.changed_at).toLocaleString("uk-UA")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>Історія статусів поки порожня.</p>
                  )}
                </>
              )}
            </div>
          </section>
        )}

        <section className="stats">
          <div className="stat-card">
            <span>Усього заявок</span>
            <strong>{total}</strong>
            <small>За весь час</small>
          </div>
          <div className="stat-card">
            <span>У ремонті</span>
            <strong>{inProgress}</strong>
            <small>Потребують уваги</small>
          </div>
          <div className="stat-card">
            <span>Готові до видачі</span>
            <strong>{ready}</strong>
            <small>Очікують клієнтів</small>
          </div>
          <div className="stat-card">
            <span>Видано</span>
            <strong>{issued}</strong>
            <small>Успішно завершено</small>
          </div>
        </section>

        <section className="orders">
          <div className="section-header">
            <div>
              <h2>Останні заявки</h2>
              <p>Нещодавно додані ремонти</p>
            </div>
          </div>

          {loading && <p>Завантаження заявок...</p>}
          {error && <p>{error}</p>}

          {!loading && !error && (
            <table>
              <thead>
                <tr>
                  <th>Номер</th>
                  <th>Клієнт</th>
                  <th>Пристрій</th>
                  <th>Проблема</th>
                  <th>Статус</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => (
                  <tr
                    key={request.id}
                    onClick={() => {
                      setSelectedRequest(request);
                      setStatusError("");
                    }}
                    style={{ cursor: "pointer" }}
                  >
                    <td>#FT-{String(request.id).padStart(3, "0")}</td>
                    <td>{request.customer_name}</td>
                    <td>{request.device_type} {request.device_model}</td>
                    <td>{request.description}</td>
                    <td>
                      <span className="status waiting">{request.status}</span>
                    </td>
                  </tr>
                ))}
                {requests.length === 0 && (
                  <tr>
                    <td colSpan={5}>Заявок поки немає</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
