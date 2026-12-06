import { useEffect, useState } from 'react';
import type { AdminGoalDetailDto, GoalDto, GoalStatus, Visibility } from '@shared';
import { api } from '../api';
import { Loadable, fmtDate, go, useAction, useLoad } from '../ui';

type Form = { title: string; description: string; status: GoalStatus; visibility: Visibility; targetValue: string; unit: string; deadline: string };
const toForm = (g: GoalDto): Form => ({
  title: g.title,
  description: g.description ?? '',
  status: g.status,
  visibility: g.visibility,
  targetValue: g.targetValue == null ? '' : String(g.targetValue),
  unit: g.unit ?? '',
  deadline: g.deadline ? g.deadline.slice(0, 10) : '',
});

export function GoalDetailPage({ userId, goalId }: { userId: string; goalId: string }) {
  const detail = useLoad(() => api.get<AdminGoalDetailDto>(`/admin/users/${userId}/goals/${goalId}`), [userId, goalId]);
  return (
    <>
      <p>
        <a onClick={() => go(`/users/${userId}`)}>← Użytkownik</a>
      </p>
      <Loadable state={detail}>{d => <GoalEditor userId={userId} detail={d} reload={detail.reload} />}</Loadable>
    </>
  );
}

function GoalEditor({ userId, detail, reload }: { userId: string; detail: AdminGoalDetailDto; reload: () => void }) {
  const g = detail.goal;
  const [form, setForm] = useState<Form>(toForm(g));
  useEffect(() => setForm(toForm(g)), [g]);
  const { busy, run } = useAction();
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => ({ ...f, [k]: v }));

  const save = async () => {
    const before = toForm(g);
    const patch: Record<string, unknown> = {};
    if (form.title !== before.title) patch.title = form.title;
    if (form.description !== before.description) patch.description = form.description;
    if (form.status !== before.status) patch.status = form.status;
    if (form.visibility !== before.visibility) patch.visibility = form.visibility;
    if (form.targetValue !== before.targetValue && form.targetValue !== '') patch.targetValue = Number(form.targetValue);
    if (form.unit !== before.unit && form.unit !== '') patch.unit = form.unit;
    if (form.deadline !== before.deadline && form.deadline !== '') patch.deadline = new Date(`${form.deadline}T23:59:00`).toISOString();
    if (!Object.keys(patch).length) return;
    const r = await run('save', () => api.patch<GoalDto>(`/admin/users/${userId}/goals/${g.id}`, patch), 'Cel zapisany');
    if (r) reload();
  };
  const del = async () => {
    if (!window.confirm(`Usunąć cel „${g.title}”? (miękkie usunięcie – historia zostaje)`)) return;
    const ok = await run('delete', () => api.del(`/admin/users/${userId}/goals/${g.id}`).then(() => true), 'Cel usunięty');
    if (ok) go(`/users/${userId}`);
  };

  return (
    <>
      <h1>{g.title}</h1>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))' }}>
        <div className="card">
          <h2>Edycja</h2>
          <p className="faint">
            Typ {g.type} (nie da się zmienić) · wersja {g.version} · każda zmiana trafia do dziennika audytu
          </p>
          <label className="field">
            Tytuł
            <input value={form.title} onChange={e => set('title', e.target.value)} />
          </label>
          <label className="field">
            Opis
            <textarea value={form.description} onChange={e => set('description', e.target.value)} />
          </label>
          <div className="row">
            <label className="field">
              Status
              <select value={form.status} onChange={e => set('status', e.target.value as GoalStatus)}>
                {['ACTIVE', 'COMPLETED', 'SUSPENDED', 'ARCHIVED'].map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Widoczność
              <select value={form.visibility} onChange={e => set('visibility', e.target.value as Visibility)}>
                {['PRIVATE', 'PERCENT_ONLY', 'FULL'].map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="row">
            <label className="field">
              Cel liczbowy
              <input type="number" value={form.targetValue} onChange={e => set('targetValue', e.target.value)} />
            </label>
            <label className="field">
              Jednostka
              <input value={form.unit} onChange={e => set('unit', e.target.value)} />
            </label>
            <label className="field">
              Termin
              <input type="date" value={form.deadline} onChange={e => set('deadline', e.target.value)} />
            </label>
          </div>
          <div className="row">
            <button className="primary" disabled={busy === 'save'} onClick={save}>
              Zapisz zmiany
            </button>
            <button className="ghost" disabled={!!busy} onClick={del}>
              Usuń cel
            </button>
          </div>
        </div>
        <div className="card">
          <h2>Stan</h2>
          <p>
            Postęp: <b>{Math.round(g.progress * 100)}%</b> · seria {g.streak.current} (najdłuższa {g.streak.longest})
          </p>
          {g.currentCycle ? (
            <p className="muted">
              Bieżący cykl: {g.currentCycle.periodStart} – {g.currentCycle.periodEnd}
            </p>
          ) : null}
          <h3>Checkpointy</h3>
          {g.checkpoints.length ? (
            <ul>
              {g.checkpoints.map(c => (
                <li key={c.id}>
                  {c.completedAt ? '✔' : '○'} {c.title} <span className="faint">{c.completedAt ? fmtDate(c.completedAt) : ''}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Brak.</p>
          )}
        </div>
      </div>
      <div className="card">
        <h2>Ostatnie postępy</h2>
        <table>
          <thead>
            <tr>
              <th>Kiedy</th>
              <th>Rodzaj</th>
              <th>Wartość</th>
              <th>Checkpoint</th>
              <th>Cofnięte</th>
            </tr>
          </thead>
          <tbody>
            {detail.recentProgress.map(p => (
              <tr key={p.id}>
                <td>{fmtDate(p.occurredAt)}</td>
                <td>{p.kind}</td>
                <td>{p.value ?? '—'}</td>
                <td className="muted">{g.checkpoints.find(c => c.id === p.checkpointId)?.title ?? (p.checkpointId ? p.checkpointId.slice(0, 8) : '—')}</td>
                <td>{p.revertedAt ? fmtDate(p.revertedAt) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {detail.recentProgress.length === 0 ? <p className="muted">Brak wpisów.</p> : null}
      </div>
    </>
  );
}
