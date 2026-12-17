
import { useEffect, useState } from "react";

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

function App() {
  const [apiStatus, setApiStatus] = useState("Перевірка...");
  const [requests, setRequests] = useState<RepairRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [form, setForm] = useState({
    customer_name: "",
    phone: "",
    device_type: "",
    device_model: "",
    description: "",
  });

  const loadRequests = () => {
    fetch("http://127.0.0.1:8000/requests")
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => setRequests(data))
      .catch(() => setError("Не вдалося завантажити заявки"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetch("http://127.0.0.1:8000/health")
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => {
        setApiStatus(
          data.status === "ok" ? "Підключено" : "Помилка"
        );
      })
      .catch(() => setApiStatus("Backend недоступний"));

    loadRequests();
  }, []);

  const total = requests.length;
  const inProgress = requests.filter(
    (r) => r.status === "У ремонті"
  ).length;
  const ready = requests.filter(
    (r) => r.status === "Готово"
  ).length;
  const issued = requests.filter(
    (r) => r.status === "Видано"
  ).length;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError("");

    try {
      const response = await fetch("http://127.0.0.1:8000/requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });

      if (!response.ok) {
        throw new Error("Не вдалося створити заявку");
      }

      setForm({
        customer_name: "",
        phone: "",
        device_type: "",
        device_model: "",
        description: "",
      });

      setShowForm(false);
      setError("");
      setLoading(true);
      loadRequests();
    } catch {
      setFormError("Помилка створення заявки. Перевірте з'єднання з сервером.");
    } finally {
      setSaving(false);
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

        <div className="sidebar-bottom">
          Сервісний центр
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h1>Головна</h1>
            <p>Панель керування сервісним центром</p>
            <p>Статус API: {apiStatus}</p>
          </div>

          <button onClick={() => setShowForm(true)}>
            + Нова заявка
          </button>
        </header>

        {showForm && (
          <section className="orders">
            <div className="section-header">
              <div>
                <h2>Створення нової заявки</h2>
                <p>Заповніть інформацію про клієнта та пристрій</p>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
              >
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
                  <tr key={request.id}>
                    <td>#FT-{String(request.id).padStart(3, "0")}</td>
                    <td>{request.customer_name}</td>
                    <td>
                      {request.device_type} {request.device_model}
                    </td>
                    <td>{request.description}</td>
                    <td>
                      <span className="status waiting">
                        {request.status}
                      </span>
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
