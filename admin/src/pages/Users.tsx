import { useState } from 'react';
import type { AdminCreateUserDto, AdminUserDetailDto, AdminUserListItemDto } from '@shared';
import { api } from '../api';
import { Loadable, fmtDate, go, useAction, useLoad } from '../ui';

export function UserBadges({ u }: { u: AdminUserListItemDto }) {
  return (
    <span className="row">
      {u.role === 'ADMIN' ? <span className="badge orange">ADMIN</span> : null}
      {u.bannedAt ? <span className="badge red">zablokowany</span> : null}
      {u.deletedAt ? <span className="badge red">usunięty</span> : null}
      {!u.onboardingCompleted ? <span className="badge">onboarding</span> : null}
    </span>
  );
}

export function UsersPage() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const users = useLoad(() => api.get<AdminUserListItemDto[]>(`/admin/users${query ? `?q=${encodeURIComponent(query)}` : ''}`), [query]);

  return (
    <>
      <div className="between">
        <h1>Użytkownicy</h1>
        <button className="primary" onClick={() => setCreating(c => !c)}>
          {creating ? 'Zamknij' : 'Dodaj użytkownika'}
        </button>
      </div>
      {creating ? <CreateUser onCreated={u => go(`/users/${u.id}`)} /> : null}
      <form
        className="row card"
        onSubmit={e => {
          e.preventDefault();
          setQuery(q.trim());
        }}>
        <input placeholder="email, nazwa użytkownika albo id" value={q} onChange={e => setQ(e.target.value)} style={{ flex: 1 }} />
        <button type="submit">Szukaj</button>
      </form>
      <Loadable state={users}>
        {list => (
          <div className="card">
            <table>
              <thead>
                <tr>
                  <th>Użytkownik</th>
                  <th>Email</th>
                  <th>Poziom</th>
                  <th>Aktywne cele</th>
                  <th>Urządzenia</th>
                  <th>Założone</th>
                </tr>
              </thead>
              <tbody>
                {list.map(u => (
                  <tr key={u.id} className="click" onClick={() => go(`/users/${u.id}`)}>
                    <td>
                      <b>
                        {u.avatar ?? ''} {u.username}
                      </b>{' '}
                      <UserBadges u={u} />
                    </td>
                    <td className="muted">{u.email}</td>
                    <td>
                      {u.level} <span className="faint">({u.xp} XP)</span>
                    </td>
                    <td>{u.activeGoals}</td>
                    <td>{u.devices}</td>
                    <td className="muted">{fmtDate(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.length === 0 ? <p className="muted">Nikogo nie znaleziono.</p> : null}
          </div>
        )}
      </Loadable>
    </>
  );
}

function CreateUser({ onCreated }: { onCreated: (u: AdminUserDetailDto) => void }) {
  const [form, setForm] = useState<AdminCreateUserDto>({ email: '', username: '', password: '' });
  const [temp, setTemp] = useState<string | null>(null);
  const { busy, run } = useAction();
  const submit = async () => {
    const res = await run('create', () =>
      api.post<{ user: AdminUserDetailDto; temporaryPassword: string | null }>('/admin/users', { ...form, password: form.password || undefined }),
    );
    if (!res) return;
    if (res.temporaryPassword) setTemp(res.temporaryPassword);
    else onCreated(res.user);
  };
  return (
    <div className="card">
      <h2>Nowe konto</h2>
      <label className="field">
        Email
        <input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
      </label>
      <label className="field">
        Nazwa użytkownika (3–24 znaki: litery, cyfry, _ .)
        <input value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} />
      </label>
      <label className="field">
        Hasło (puste = wygeneruj tymczasowe)
        <input type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
      </label>
      {temp ? (
        <p>
          Konto założone. Tymczasowe hasło (pokazujemy tylko raz): <b className="mono">{temp}</b>
        </p>
      ) : (
        <button className="primary" disabled={busy === 'create' || !form.email || !form.username} onClick={submit}>
          Załóż konto
        </button>
      )}
    </div>
  );
}
