import { useState } from 'react';
import type { AdminContentReportDto, AdminReportAction, ContentReportStatus } from '@shared';
import { api } from '../api';
import { Loadable, fmtDate, go, useAction, useLoad } from '../ui';

const TARGET_LABEL: Record<AdminContentReportDto['targetType'], string> = {
  AI_MESSAGE: 'Tekst AI',
  TAUNT: 'Zaczepka',
  WEEKLY_REPORT: 'Raport grupy',
  USER: 'Użytkownik',
};
const REMOVE_LABEL: Record<AdminContentReportDto['targetType'], string> = {
  AI_MESSAGE: 'Usuń tekst',
  TAUNT: 'Usuń zaczepkę',
  WEEKLY_REPORT: 'Ukryj raport',
  USER: 'Usuń awatar',
};

export function ModerationPage() {
  const [status, setStatus] = useState<ContentReportStatus | 'ALL'>('OPEN');
  const reports = useLoad(() => api.get<AdminContentReportDto[]>(`/admin/reports?status=${status}`), [status]);
  return (
    <>
      <h1>Moderacja</h1>
      <div className="tabs">
        {(['OPEN', 'ACTIONED', 'DISMISSED', 'ALL'] as const).map(s => (
          <button key={s} className={`small ${status === s ? 'primary' : ''}`} onClick={() => setStatus(s)}>
            {{ OPEN: 'Do przejrzenia', ACTIONED: 'Z akcją', DISMISSED: 'Odrzucone', ALL: 'Wszystkie' }[s]}
          </button>
        ))}
      </div>
      <Loadable state={reports}>
        {list => (
          <>
            {list.length === 0 ? <p className="muted">Pusto. Ludzie albo są mili, albo nie umieją klikać „Zgłoś”.</p> : null}
            {list.map(r => (
              <ReportCard key={r.id} report={r} onResolved={reports.reload} />
            ))}
          </>
        )}
      </Loadable>
    </>
  );
}

function ReportCard({ report: r, onResolved }: { report: AdminContentReportDto; onResolved: () => void }) {
  const [note, setNote] = useState('');
  const { busy, run } = useAction();
  const act = async (action: AdminReportAction) => {
    if (action === 'BAN_USER' && !window.confirm(`Zablokować ${r.subjectUser?.username}?`)) return;
    const res = await run(action, () => api.post<AdminContentReportDto>(`/admin/reports/${r.id}/resolve`, { action, note: note || undefined }), 'Zgłoszenie zamknięte');
    if (res) onResolved();
  };
  const meta = Object.entries(r.contentMeta).filter(([, v]) => v !== null && v !== undefined);
  return (
    <div className="card">
      <div className="between">
        <div className="row">
          <span className="badge orange">{TARGET_LABEL[r.targetType]}</span>
          <b>{r.reason}</b>
          <span className={`badge ${r.status === 'OPEN' ? 'red' : r.status === 'ACTIONED' ? 'green' : ''}`}>{r.status}</span>
        </div>
        <span className="faint">{fmtDate(r.createdAt)}</span>
      </div>
      <div className="pre">{r.content ?? <span className="muted">(treść już usunięta)</span>}</div>
      <div className="faint">
        Zgłosił: {r.reporter ? <a onClick={() => go(`/users/${r.reporter!.id}`)}>{r.reporter.username}</a> : '—'} · Dotyczy:{' '}
        {r.subjectUser ? <a onClick={() => go(`/users/${r.subjectUser!.id}`)}>{r.subjectUser.username}</a> : '—'}
        {meta.length ? ` · ${meta.map(([k, v]) => `${k}: ${String(v)}`).join(' · ')}` : ''}
      </div>
      {r.status === 'OPEN' ? (
        <>
          <input
            placeholder="notatka / treść ostrzeżenia / powód blokady (opcjonalnie)"
            value={note}
            onChange={e => setNote(e.target.value)}
            style={{ width: '100%', margin: '10px 0' }}
          />
          <div className="row">
            <button disabled={!!busy} onClick={() => act('DISMISS')}>
              Odrzuć zgłoszenie
            </button>
            <button className="primary" disabled={!!busy || r.content == null} onClick={() => act('REMOVE_CONTENT')}>
              {REMOVE_LABEL[r.targetType]}
            </button>
            <button disabled={!!busy || !r.subjectUser} onClick={() => act('WARN_USER')}>
              Ostrzeż autora (push)
            </button>
            <button className="danger" disabled={!!busy || !r.subjectUser} onClick={() => act('BAN_USER')}>
              Zablokuj autora
            </button>
          </div>
        </>
      ) : (
        <p className="faint">
          Rozwiązane {fmtDate(r.resolvedAt)}: {r.resolution}
        </p>
      )}
    </div>
  );
}
