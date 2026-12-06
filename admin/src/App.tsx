import { useEffect, useState } from 'react';
import type { AuthResponseDto, MeDto } from '@shared';
import { ApiError, api, errorText, session, setSignedOutHandler } from './api';
import { go, useRoute } from './ui';
import { AuditPage, DashboardPage } from './pages/Dashboard';
import { UsersPage } from './pages/Users';
import { UserDetailPage } from './pages/UserDetail';
import { GoalDetailPage } from './pages/GoalDetail';
import { GroupsPage } from './pages/Groups';
import { ModerationPage } from './pages/Moderation';

type State = { kind: 'loading' } | { kind: 'signedOut'; error?: string } | { kind: 'signedIn'; me: MeDto };

export function App() {
  const [state, setState] = useState<State>({ kind: session.hasTokens ? 'loading' : 'signedOut' });

  useEffect(() => {
    setSignedOutHandler(() => setState({ kind: 'signedOut', error: 'Sesja wygasła – zaloguj się ponownie.' }));
    if (!session.hasTokens) return;
    api
      .get<MeDto>('/admin/me')
      .then(me => setState({ kind: 'signedIn', me }))
      .catch(e => {
        session.clear();
        setState({ kind: 'signedOut', error: e instanceof ApiError && e.status === 403 ? 'To konto nie ma roli ADMIN.' : errorText(e) });
      });
  }, []);

  if (state.kind === 'loading') return <p className="login muted">Ładuję…</p>;
  if (state.kind === 'signedOut') return <Login initialError={state.error} onSignedIn={me => setState({ kind: 'signedIn', me })} />;
  return (
    <Shell
      me={state.me}
      onSignOut={() => {
        session.clear();
        setState({ kind: 'signedOut' });
      }}
    />
  );
}

function Login({ initialError, onSignedIn }: { initialError?: string; onSignedIn: (me: MeDto) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(initialError ?? '');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      session.set(await api.post<AuthResponseDto>('/auth/login', { email, password }));
      onSignedIn(await api.get<MeDto>('/admin/me'));
    } catch (err) {
      session.clear();
      setError(err instanceof ApiError && err.status === 403 && err.code === 'ADMIN_ONLY' ? 'To konto nie ma roli ADMIN.' : errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card login" onSubmit={submit}>
      <div className="brand" style={{ padding: 0, marginBottom: 16 }}>
        Xapierdal<span>AI</span> · admin
      </div>
      <label className="field">
        Email
        <input type="email" autoFocus value={email} onChange={e => setEmail(e.target.value)} />
      </label>
      <label className="field">
        Hasło
        <input type="password" value={password} onChange={e => setPassword(e.target.value)} />
      </label>
      {error ? <div className="error">{error}</div> : null}
      <button className="primary" type="submit" disabled={busy || !email || !password} style={{ width: '100%' }}>
        {busy ? 'Loguję…' : 'Zaloguj'}
      </button>
      <p className="faint">Konto zakładasz w apce, a rolę admina nadajesz w backendzie: npm run admin:grant -- twój@email</p>
    </form>
  );
}

const NAV = [
  { path: '', label: 'Przegląd' },
  { path: 'users', label: 'Użytkownicy' },
  { path: 'groups', label: 'Grupy i raporty' },
  { path: 'moderation', label: 'Moderacja' },
  { path: 'audit', label: 'Dziennik audytu' },
];

function Shell({ me, onSignOut }: { me: MeDto; onSignOut: () => void }) {
  const route = useRoute();
  const [section, id, sub, subId] = route;
  let page: React.ReactNode;
  if (section === 'users' && id && sub === 'goals' && subId) page = <GoalDetailPage userId={id} goalId={subId} />;
  else if (section === 'users' && id) page = <UserDetailPage id={id} />;
  else if (section === 'users') page = <UsersPage />;
  else if (section === 'groups') page = <GroupsPage />;
  else if (section === 'moderation') page = <ModerationPage />;
  else if (section === 'audit') page = <AuditPage />;
  else page = <DashboardPage />;

  return (
    <div className="layout">
      <nav className="side">
        <div className="brand">
          Xapierdal<span>AI</span>
        </div>
        {NAV.map(n => (
          <a key={n.path} className={`nav ${(section ?? '') === n.path ? 'active' : ''}`} onClick={() => go(`/${n.path}`)}>
            {n.label}
          </a>
        ))}
        <div className="spacer" />
        <div className="faint" style={{ padding: '0 10px 8px' }}>
          {me.profile.username}
        </div>
        <button className="ghost small" onClick={onSignOut}>
          Wyloguj
        </button>
      </nav>
      <main className="main">{page}</main>
    </div>
  );
}
