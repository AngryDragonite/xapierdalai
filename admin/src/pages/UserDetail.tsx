import { useState } from 'react';
import type {
  AdminLegendaryResultDto,
  AdminNotifyResultDto,
  AdminPasswordResetEmailResultDto,
  AdminPasswordResetResultDto,
  AdminUserDetailDto,
  GoalDto,
  NotificationTrigger,
} from '@shared';
import { GENDER_LABELS, MINOR_MAX_ROAST_LEVEL } from '@shared';
import { api } from '../api';
import { Loadable, fmtDate, go, useAction, useLoad } from '../ui';
import { UserBadges } from './Users';

const TRIGGERS: { key: NotificationTrigger; label: string }[] = [
  { key: 'RANDOM_REMINDER', label: 'Losowe przypomnienie' },
  { key: 'NO_PROGRESS', label: 'Brak postępów' },
  { key: 'DEADLINE_SOON', label: 'Zbliża się termin' },
  { key: 'LIMIT_EXCEEDED', label: 'Przekroczony limit screen time' },
  { key: 'STATS_WORSENED', label: 'Gorsze statystyki' },
  { key: 'STREAK_AT_RISK', label: 'Seria zagrożona' },
  { key: 'STREAK_LOST', label: 'Seria stracona' },
  { key: 'TASK_DONE', label: 'Zadanie zrobione' },
  { key: 'DAY_PLAN_DONE', label: 'Plan dnia zrobiony' },
  { key: 'LEVEL_UP', label: 'Nowy poziom' },
  { key: 'OTHER', label: 'Inne' },
];

const STATUS_BADGE: Record<string, string> = { ACTIVE: 'green', COMPLETED: 'gold', SUSPENDED: '', ARCHIVED: '' };

export function UserDetailPage({ id }: { id: string }) {
  const user = useLoad(() => api.get<AdminUserDetailDto>(`/admin/users/${id}`), [id]);
  const goals = useLoad(() => api.get<GoalDto[]>(`/admin/users/${id}/goals`), [id]);
  return (
    <>
      <p>
        <a onClick={() => go('/users')}>← Użytkownicy</a>
      </p>
      <Loadable state={user}>
        {u => (
          <>
            <div className="between">
              <h1>
                {u.avatar ?? ''} {u.username} <UserBadges u={u} />
              </h1>
            </div>
            <div className="grid" style={{ marginBottom: 16 }}>
              <Info label="Email" value={u.email} wide />
              <Info label="Wiek" value={u.age === null ? '— (konto sprzed pytania o wiek)' : u.isMinor ? `${u.age} (cenzura, maks. poziom ${MINOR_MAX_ROAST_LEVEL})` : String(u.age)} />
              <Info label="Płeć" value={u.gender ? GENDER_LABELS[u.gender] : '— (konto sprzed pytania)'} />
              <Info label="Poziom / XP" value={`${u.level} / ${u.xp}`} />
              <Info label="Postać / roast" value={u.settings ? `${u.settings.personality} / ${u.settings.roastLevel}` : '—'} />
              <Info label="Urządzenia (push)" value={String(u.devices)} />
              <Info label="Założone" value={fmtDate(u.createdAt)} />
              <Info label="Legendarna pochwała" value={fmtDate(u.legendaryPraiseAt)} />
              <Info label="Otwarte zgłoszenia na usera" value={String(u.openReportsAgainst)} />
              <Info label="Grupy" value={u.groups.map(g => `${g.name} (${g.role})`).join(', ') || '—'} wide />
            </div>
            {u.bannedAt ? (
              <div className="card error">
                Zablokowany {fmtDate(u.bannedAt)}
                {u.bannedReason ? ` – ${u.bannedReason}` : ''}
              </div>
            ) : null}
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
              <NotifyCard user={u} />
              <PraiseCard user={u} onDone={user.reload} />
              <AccountCard user={u} onChange={d => user.setData(d)} />
            </div>
            <h2 style={{ marginTop: 8 }}>Cele</h2>
            <Loadable state={goals}>
              {list => (
                <div className="card">
                  <table>
                    <thead>
                      <tr>
                        <th>Cel</th>
                        <th>Typ</th>
                        <th>Status</th>
                        <th>Postęp</th>
                        <th>Seria</th>
                        <th>Wersja</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map(g => (
                        <tr key={g.id} className="click" onClick={() => go(`/users/${id}/goals/${g.id}`)}>
                          <td>
                            <b>{g.title}</b>
                          </td>
                          <td className="muted">{g.type}</td>
                          <td>
                            <span className={`badge ${STATUS_BADGE[g.status] ?? ''}`}>{g.status}</span>
                          </td>
                          <td>{Math.round(g.progress * 100)}%</td>
                          <td>{g.streak.current}</td>
                          <td className="muted">v{g.version}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {list.length === 0 ? <p className="muted">Brak celów.</p> : null}
                </div>
              )}
            </Loadable>
          </>
        )}
      </Loadable>
    </>
  );
}

function Info({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={`card stat${wide ? ' wide' : ''}`} style={{ marginBottom: 0 }}>
      <div className="faint">{label}</div>
      <div>{value}</div>
    </div>
  );
}

function NotifyCard({ user }: { user: AdminUserDetailDto }) {
  const [mode, setMode] = useState<'AI' | 'CUSTOM'>('AI');
  const [trigger, setTrigger] = useState<NotificationTrigger>('RANDOM_REMINDER');
  const [title, setTitle] = useState('XapierdalAI');
  const [body, setBody] = useState('');
  const [last, setLast] = useState<AdminNotifyResultDto | null>(null);
  const { busy, run } = useAction();
  const send = async () => {
    const res = await run(
      'notify',
      () => api.post<AdminNotifyResultDto>(`/admin/users/${user.id}/notify`, mode === 'AI' ? { mode, trigger } : { mode, title, body }),
      r => (r.delivered > 0 ? `Wysłane na ${r.delivered}/${r.devices} urządzeń` : 'Zapisane, ale push nie doszedł (brak tokenu urządzenia albo Firebase nie jest skonfigurowany)'),
    );
    if (res) setLast(res);
  };
  return (
    <div className="card">
      <h2>Powiadomienie</h2>
      <div className="tabs">
        <button className={`small ${mode === 'AI' ? 'primary' : ''}`} onClick={() => setMode('AI')}>
          Wygeneruj (AI)
        </button>
        <button className={`small ${mode === 'CUSTOM' ? 'primary' : ''}`} onClick={() => setMode('CUSTOM')}>
          Własny tekst
        </button>
      </div>
      {mode === 'AI' ? (
        <label className="field">
          Powód (trigger) – postać i poziom roastu z ustawień użytkownika
          <select value={trigger} onChange={e => setTrigger(e.target.value as NotificationTrigger)}>
            {TRIGGERS.map(t => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <label className="field">
            Tytuł
            <input value={title} maxLength={80} onChange={e => setTitle(e.target.value)} />
          </label>
          <label className="field">
            Treść
            <textarea value={body} maxLength={500} onChange={e => setBody(e.target.value)} />
          </label>
        </>
      )}
      <button className="primary" disabled={busy === 'notify' || (mode === 'CUSTOM' && (!title || !body))} onClick={send}>
        {busy === 'notify' ? 'Wysyłam…' : 'Wyślij powiadomienie'}
      </button>
      {last ? (
        <div className="pre">
          <b>{last.title}</b>
          {'\n'}
          {last.body}
          {last.isFallback ? <div className="faint">tekst zapasowy (AI niedostępne)</div> : null}
        </div>
      ) : null}
    </div>
  );
}

function PraiseCard({ user, onDone }: { user: AdminUserDetailDto; onDone: () => void }) {
  const [last, setLast] = useState<AdminLegendaryResultDto | null>(null);
  const { busy, run } = useAction();
  const send = async () => {
    if (!window.confirm(`Wysłać legendarną pochwałę do ${user.username}? Odblokuje osiągnięcie i pokaże ekran pochwały w apce.`)) return;
    const res = await run('praise', () => api.post<AdminLegendaryResultDto>(`/admin/users/${user.id}/legendary-praise`), r =>
      r.delivered > 0 ? 'Pochwała wysłana (push dostarczony)' : 'Pochwała zapisana – pokaże się przy następnym otwarciu apki',
    );
    if (res) {
      setLast(res);
      onDone();
    }
  };
  return (
    <div className="card">
      <h2>Legendarna pochwała</h2>
      <p className="muted">Pochwała od postaci użytkownika. Apka pokaże ją raz: od razu po pushu albo przy następnym otwarciu.</p>
      <button className="legendary" disabled={busy === 'praise'} onClick={send}>
        {busy === 'praise' ? 'Wysyłam…' : 'Wyślij legendarną pochwałę'}
      </button>
      {last ? (
        <div className="pre">
          <span className="badge gold">{last.personality}</span>
          {'\n'}
          {last.message}
        </div>
      ) : null}
    </div>
  );
}

function AccountCard({ user, onChange }: { user: AdminUserDetailDto; onChange: (u: AdminUserDetailDto) => void }) {
  const [temp, setTemp] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const { busy, run } = useAction();
  const resetEmail = async () => {
    if (!window.confirm(`Wysłać do ${user.username} (${user.email}) e-mail z kodem do ustawienia nowego hasła? Obecne hasło działa, dopóki użytkownik go nie zmieni.`)) return;
    await run('resetEmail', () => api.post<AdminPasswordResetEmailResultDto>(`/admin/users/${user.id}/password-reset-email`), r => `Kod wysłany na ${r.sentTo}`);
  };
  const reset = async () => {
    if (!window.confirm(`Ustawić ${user.username} hasło tymczasowe? Obecne hasło przestanie działać, wszystkie sesje zostaną wylogowane, a nowe hasło musisz przekazać sam.`)) return;
    const r = await run('reset', () => api.post<AdminPasswordResetResultDto>(`/admin/users/${user.id}/reset-password`), 'Hasło zresetowane');
    if (r) setTemp(r.temporaryPassword);
  };
  const ban = async () => {
    const r = await run('ban', () => api.post<AdminUserDetailDto>(`/admin/users/${user.id}/ban`, { reason: reason || undefined }), 'Konto zablokowane');
    if (r) onChange(r);
  };
  const unban = async () => {
    const r = await run('ban', () => api.post<AdminUserDetailDto>(`/admin/users/${user.id}/unban`), 'Konto odblokowane');
    if (r) onChange(r);
  };
  const role = async () => {
    const next = user.role === 'ADMIN' ? 'USER' : 'ADMIN';
    if (!window.confirm(`Zmienić rolę ${user.username} na ${next}?`)) return;
    const r = await run('role', () => api.patch<AdminUserDetailDto>(`/admin/users/${user.id}/role`, { role: next }), `Rola: ${next}`);
    if (r) onChange(r);
  };
  const del = async () => {
    if (window.prompt(`Usunięcie konta jest nieodwracalne. Wpisz nazwę użytkownika (${user.username}), żeby potwierdzić:`) !== user.username) return;
    const ok = await run('delete', () => api.del(`/admin/users/${user.id}`).then(() => true), 'Konto usunięte');
    if (ok) go('/users');
  };
  return (
    <div className="card">
      <h2>Konto</h2>
      <div className="row" style={{ marginBottom: 10 }}>
        <button className="primary" disabled={!!busy || !!user.deletedAt} onClick={resetEmail}>
          {busy === 'resetEmail' ? 'Wysyłam…' : 'Wyślij mail z resetem hasła'}
        </button>
        <button disabled={!!busy} onClick={reset}>
          Hasło tymczasowe
        </button>
        <button disabled={!!busy} onClick={role}>
          {user.role === 'ADMIN' ? 'Odbierz admina' : 'Nadaj admina'}
        </button>
      </div>
      {temp ? (
        <p>
          Tymczasowe hasło (pokazujemy tylko raz): <b className="mono">{temp}</b>
        </p>
      ) : null}
      {user.bannedAt ? (
        <button disabled={!!busy} onClick={unban}>
          Odblokuj konto
        </button>
      ) : (
        <div className="row">
          <input placeholder="powód blokady (opcjonalnie)" value={reason} onChange={e => setReason(e.target.value)} style={{ flex: 1 }} />
          <button className="danger" disabled={!!busy} onClick={ban}>
            Zablokuj
          </button>
        </div>
      )}
      <div style={{ marginTop: 14 }}>
        <button className="ghost small" disabled={!!busy || !!user.deletedAt} onClick={del}>
          Usuń konto…
        </button>
      </div>
    </div>
  );
}
