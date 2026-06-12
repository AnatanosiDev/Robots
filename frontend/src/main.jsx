import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Bot,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  LogOut,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserRound,
  Users,
} from 'lucide-react';
import './styles.css';

const API_URL = 'http://localhost:8000/api';
const AUTH_STORAGE_KEY = 'robots_auth';

const emptyEvent = {
  title: '',
  description: '',
  location: '',
  starts_at: '',
  robot_type: '',
  capacity: 30,
  image_url: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=1200&q=80',
};

const emptyLogin = {
  username: '',
  password: '',
};

const emptySignup = {
  username: '',
  full_name: '',
  email: '',
  password: '',
};

function readSavedAuth() {
  try {
    return JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY)) || null;
  } catch {
    return null;
  }
}

function formatDate(value) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || 'Что-то пошло не так');
  }

  return response.json();
}

function App() {
  const [events, setEvents] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [details, setDetails] = useState(null);
  const [eventForm, setEventForm] = useState(emptyEvent);
  const [loginForm, setLoginForm] = useState(emptyLogin);
  const [signupForm, setSignupForm] = useState(emptySignup);
  const [phone, setPhone] = useState('');
  const [auth, setAuth] = useState(readSavedAuth);
  const [authMode, setAuthMode] = useState('login');
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const selectedEvent = useMemo(
    () => events.find((event) => event.id === selectedId) || events[0],
    [events, selectedId],
  );
  const isAdmin = auth?.user?.role === 'admin';

  function authHeaders() {
    return auth?.token ? { Authorization: `Bearer ${auth.token}` } : {};
  }

  function saveAuth(nextAuth) {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextAuth));
    setAuth(nextAuth);
  }

  async function loadEvents() {
    setLoading(true);
    setError('');
    try {
      const data = await request('/events');
      setEvents(data);
      if (!selectedId && data.length > 0) {
        setSelectedId(data[0].id);
      }
    } catch (currentError) {
      setError(currentError.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadDetails(id) {
    if (!id) return;
    try {
      const data = await request(`/events/${id}`);
      setDetails(data);
    } catch (currentError) {
      setError(currentError.message);
    }
  }

  useEffect(() => {
    loadEvents();
  }, []);

  useEffect(() => {
    if (selectedEvent?.id) {
      loadDetails(selectedEvent.id);
    }
  }, [selectedEvent?.id]);

  async function handleLogin(event) {
    event.preventDefault();
    setMessage('');
    setError('');

    try {
      const data = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify(loginForm),
      });
      saveAuth(data);
      setLoginForm(emptyLogin);
      setIsAuthOpen(false);
      setMessage(data.user.role === 'admin' ? 'Вы вошли как админ' : 'Вы вошли в аккаунт');
    } catch (currentError) {
      setError(currentError.message);
    }
  }

  async function handleSignup(event) {
    event.preventDefault();
    setMessage('');
    setError('');

    try {
      const data = await request('/auth/register', {
        method: 'POST',
        body: JSON.stringify(signupForm),
      });
      saveAuth(data);
      setSignupForm(emptySignup);
      setIsAuthOpen(false);
      setMessage('Аккаунт создан');
    } catch (currentError) {
      setError(currentError.message);
    }
  }

  function handleLogout() {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setAuth(null);
    setIsAdminOpen(false);
    setMessage('Вы вышли из аккаунта');
  }

  async function handleCreateEvent(event) {
    event.preventDefault();
    setMessage('');
    setError('');

    try {
      const payload = {
        ...eventForm,
        capacity: Number(eventForm.capacity),
        starts_at: new Date(eventForm.starts_at).toISOString(),
      };
      const created = await request('/events', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      setEventForm(emptyEvent);
      setIsAdminOpen(false);
      setMessage('Мероприятие добавлено');
      await loadEvents();
      setSelectedId(created.id);
    } catch (currentError) {
      setError(currentError.message);
    }
  }

  async function handleRegister(event) {
    event.preventDefault();
    setMessage('');
    setError('');

    if (!auth) {
      setIsAuthOpen(true);
      setError('Чтобы записаться, войдите или зарегистрируйтесь');
      return;
    }

    try {
      await request(`/events/${selectedEvent.id}/registrations`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ phone }),
      });
      setPhone('');
      setMessage('Вы записаны на мероприятие');
      await loadEvents();
      await loadDetails(selectedEvent.id);
    } catch (currentError) {
      setError(currentError.message);
    }
  }

  return (
    <main className="app">
      <header className="topbar">
        <span className="brand"><Bot size={21} /> Robots Events</span>
        {auth ? (
          <div className="account-chip">
            <span>{auth.user.full_name}</span>
            <strong>{auth.user.role === 'admin' ? 'Админ' : 'Пользователь'}</strong>
            <button className="icon-button icon-button--light" onClick={handleLogout} title="Выйти">
              <LogOut size={18} />
            </button>
          </div>
        ) : (
          <button className="auth-button" onClick={() => setIsAuthOpen((value) => !value)}>
            <UserRound size={18} /> Вход / Регистрация
          </button>
        )}
      </header>

      {isAuthOpen && !auth && (
        <section className="auth-panel">
          <div className="tabs">
            <button className={authMode === 'login' ? 'tabs__item tabs__item--active' : 'tabs__item'} onClick={() => setAuthMode('login')}>
              Вход
            </button>
            <button className={authMode === 'signup' ? 'tabs__item tabs__item--active' : 'tabs__item'} onClick={() => setAuthMode('signup')}>
              Регистрация
            </button>
          </div>

          {authMode === 'login' ? (
            <form onSubmit={handleLogin}>
              <div className="form-head">
                <div>
                  <span>Аккаунт</span>
                  <h2>Войти на сайт</h2>
                </div>
                <ShieldCheck size={24} />
              </div>
              <div className="grid grid--two">
                <label>Логин<input required value={loginForm.username} onChange={(event) => setLoginForm({ ...loginForm, username: event.target.value })} /></label>
                <label>Пароль<input required type="password" value={loginForm.password} onChange={(event) => setLoginForm({ ...loginForm, password: event.target.value })} /></label>
              </div>
              <button className="primary-button" type="submit">Войти</button>
            </form>
          ) : (
            <form onSubmit={handleSignup}>
              <div className="form-head">
                <div>
                  <span>Новый пользователь</span>
                  <h2>Создать аккаунт</h2>
                </div>
                <UserRound size={24} />
              </div>
              <div className="grid grid--two">
                <label>Логин<input required value={signupForm.username} onChange={(event) => setSignupForm({ ...signupForm, username: event.target.value })} /></label>
                <label>Имя<input required value={signupForm.full_name} onChange={(event) => setSignupForm({ ...signupForm, full_name: event.target.value })} /></label>
                <label>Email<input required type="email" value={signupForm.email} onChange={(event) => setSignupForm({ ...signupForm, email: event.target.value })} /></label>
                <label>Пароль<input required type="password" minLength={6} value={signupForm.password} onChange={(event) => setSignupForm({ ...signupForm, password: event.target.value })} /></label>
              </div>
              <button className="primary-button" type="submit">Зарегистрироваться</button>
            </form>
          )}
        </section>
      )}

      <section className="hero">
        <div className="hero__content">
          <span className="eyebrow"><Sparkles size={16} /> Robots community</span>
          <h1>Мероприятия про роботов</h1>
          <p>Пользователи регистрируются и записываются на события, админ входит как организатор и добавляет новые ивенты.</p>
        </div>
        <div className="hero__stats">
          <div><strong>{events.length}</strong><span>события</span></div>
          <div><strong>{events.reduce((sum, item) => sum + item.seats_left, 0)}</strong><span>мест доступно</span></div>
        </div>
      </section>

      <section className="workspace">
        <aside className="sidebar">
          <div className="sidebar__title">
            <div>
              <span>Афиша</span>
              <h2>Ближайшие события</h2>
            </div>
            {isAdmin && (
              <button className="icon-button" onClick={() => setIsAdminOpen((value) => !value)} title="Добавить мероприятие">
                <Plus size={20} />
              </button>
            )}
          </div>

          {loading && <p className="muted">Загрузка...</p>}
          {!loading && events.map((event) => (
            <button
              className={`event-row ${selectedEvent?.id === event.id ? 'event-row--active' : ''}`}
              key={event.id}
              onClick={() => setSelectedId(event.id)}
            >
              <img src={event.image_url} alt="" />
              <span>
                <strong>{event.title}</strong>
                <small>{formatDate(event.starts_at)} · {event.seats_left} мест</small>
              </span>
            </button>
          ))}
        </aside>

        <section className="details">
          {message && <div className="notice notice--success"><CheckCircle2 size={18} /> {message}</div>}
          {error && <div className="notice notice--error">{error}</div>}

          {isAdminOpen && isAdmin && (
            <form className="admin-panel" onSubmit={handleCreateEvent}>
              <div className="form-head">
                <div>
                  <span>Админ</span>
                  <h2>Новое мероприятие</h2>
                </div>
                <button type="button" className="ghost-button" onClick={() => setIsAdminOpen(false)}>
                  <ChevronLeft size={17} /> Скрыть
                </button>
              </div>
              <div className="grid">
                <label>Название<input required value={eventForm.title} onChange={(event) => setEventForm({ ...eventForm, title: event.target.value })} /></label>
                <label>Тип роботов<input required value={eventForm.robot_type} onChange={(event) => setEventForm({ ...eventForm, robot_type: event.target.value })} /></label>
                <label>Локация<input required value={eventForm.location} onChange={(event) => setEventForm({ ...eventForm, location: event.target.value })} /></label>
                <label>Дата и время<input required type="datetime-local" value={eventForm.starts_at} onChange={(event) => setEventForm({ ...eventForm, starts_at: event.target.value })} /></label>
                <label>Мест<input required type="number" min="1" value={eventForm.capacity} onChange={(event) => setEventForm({ ...eventForm, capacity: event.target.value })} /></label>
                <label>Картинка URL<input required value={eventForm.image_url} onChange={(event) => setEventForm({ ...eventForm, image_url: event.target.value })} /></label>
              </div>
              <label>Описание<textarea required value={eventForm.description} onChange={(event) => setEventForm({ ...eventForm, description: event.target.value })} /></label>
              <button className="primary-button" type="submit"><Plus size={18} /> Добавить</button>
            </form>
          )}

          {selectedEvent && (
            <article className="event-detail">
              <img className="event-detail__image" src={selectedEvent.image_url} alt="" />
              <div className="event-detail__body">
                <span className="tag"><Bot size={16} /> {selectedEvent.robot_type}</span>
                <h2>{selectedEvent.title}</h2>
                <p>{selectedEvent.description}</p>

                <div className="meta-grid">
                  <div><CalendarDays size={19} /><span>{formatDate(selectedEvent.starts_at)}</span></div>
                  <div><MapPin size={19} /><span>{selectedEvent.location}</span></div>
                  <div><Users size={19} /><span>{selectedEvent.registrations_count} записались</span></div>
                  <div><Ticket size={19} /><span>{selectedEvent.seats_left} из {selectedEvent.capacity} мест</span></div>
                </div>

                {!isAdmin && (
                  <form className="registration" onSubmit={handleRegister}>
                    <h3>Записаться</h3>
                    {auth ? (
                      <>
                        <p className="muted">Запись будет оформлена на {auth.user.full_name} ({auth.user.email}).</p>
                        <label>Телефон<input required value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
                        <button className="primary-button" disabled={selectedEvent.seats_left <= 0} type="submit">
                          <Ticket size={18} /> {selectedEvent.seats_left > 0 ? 'Забронировать место' : 'Мест нет'}
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="muted">Чтобы записаться на мероприятие, войдите или зарегистрируйтесь.</p>
                        <button className="primary-button" type="button" onClick={() => setIsAuthOpen(true)}>
                          <UserRound size={18} /> Вход / Регистрация
                        </button>
                      </>
                    )}
                  </form>
                )}

                {isAdmin && details?.registrations?.length > 0 && (
                  <div className="registrations-list">
                    <h3>Участники</h3>
                    {details.registrations.map((item) => (
                      <div key={item.id}>
                        <strong>{item.name}</strong>
                        <span>{item.email} · {item.phone}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </article>
          )}
        </section>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
