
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

    fetch("http://127.0.0.1:8000/requests")
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => setRequests(data))
      .catch(() => setError("Не вдалося завантажити заявки"))
      .finally(() => setLoading(false));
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

          <button>+ Нова заявка</button>
        </header>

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
