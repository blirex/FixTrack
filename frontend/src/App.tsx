
function App() {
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
          </div>
          <button>+ Нова заявка</button>
        </header>

        <section className="stats">
          <div className="stat-card">
            <span>Усього заявок</span>
            <strong>128</strong>
            <small>За весь час</small>
          </div>

          <div className="stat-card">
            <span>У ремонті</span>
            <strong>24</strong>
            <small>Потребують уваги</small>
          </div>

          <div className="stat-card">
            <span>Готові до видачі</span>
            <strong>8</strong>
            <small>Очікують клієнтів</small>
          </div>

          <div className="stat-card">
            <span>Видано</span>
            <strong>96</strong>
            <small>Успішно завершено</small>
          </div>
        </section>

        <section className="orders">
          <div className="section-header">
            <div>
              <h2>Останні заявки</h2>
              <p>Нещодавно додані ремонти</p>
            </div>
            <button className="secondary">Усі заявки</button>
          </div>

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
              <tr>
                <td>#FT-001</td>
                <td>Іван Петренко</td>
                <td>iPhone 13</td>
                <td>Заміна дисплея</td>
                <td><span className="status progress">У ремонті</span></td>
              </tr>

              <tr>
                <td>#FT-002</td>
                <td>Анна Ковальчук</td>
                <td>MacBook Air</td>
                <td>Не вмикається</td>
                <td><span className="status waiting">Очікує</span></td>
              </tr>

              <tr>
                <td>#FT-003</td>
                <td>Максим Іваненко</td>
                <td>Samsung S23</td>
                <td>Заміна акумулятора</td>
                <td><span className="status ready">Готово</span></td>
              </tr>

              <tr>
                <td>#FT-004</td>
                <td>Ольга Шевченко</td>
                <td>iPad Air</td>
                <td>Пошкодження роз'єму</td>
                <td><span className="status progress">У ремонті</span></td>
              </tr>
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}

export default App;
