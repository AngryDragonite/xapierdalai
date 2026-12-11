import { useState } from 'react';
import type { AdminGenerateReportResultDto, AdminGroupListItemDto } from '@shared';
import { api } from '../api';
import { Loadable, fmtDate, go, useAction, useLoad } from '../ui';

const RESULT_TEXT: Record<AdminGenerateReportResultDto['result'], string> = {
  PUBLISHED: 'Raport opublikowany – członkowie dostali push',
  NO_MEMBERS: 'Brak członków z włączonym roastem grupowym – raport nie powstał',
  FAILED: 'Generowanie nie wyszło (AI / walidacja) – spróbuj ponownie',
  SKIPPED: 'Raport jest właśnie generowany przez inny proces',
};

export function GroupsPage() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const groups = useLoad(() => api.get<AdminGroupListItemDto[]>(`/admin/groups${query ? `?q=${encodeURIComponent(query)}` : ''}`), [query]);
  const [week, setWeek] = useState('');
  const { busy, run } = useAction();

  const generate = async (g: AdminGroupListItemDto) => {
    const r = await run(
      g.id,
      () => api.post<AdminGenerateReportResultDto>(`/admin/groups/${g.id}/report`, week ? { weekStart: week } : {}),
      res => `${g.name}: ${RESULT_TEXT[res.result]} (tydzień od ${res.weekStart})`,
    );
    if (r) groups.reload();
  };

  return (
    <>
      <h1>Grupy</h1>
      <div className="card">
        <form
          className="row"
          onSubmit={e => {
            e.preventDefault();
            setQuery(q.trim());
          }}>
          <input placeholder="nazwa, kod zaproszenia albo id" value={q} onChange={e => setQ(e.target.value)} style={{ flex: 1 }} />
          <button type="submit">Szukaj</button>
        </form>
        <p className="faint" style={{ marginBottom: 0 }}>
          „Generuj raport” buduje tygodniowy roast grupy od razu (AI) i wysyła push członkom. Domyślnie bieżący tydzień do teraz; istniejący raport tego tygodnia jest
          nadpisywany.{' '}
          <label>
            Tydzień od (poniedziałek): <input type="date" value={week} onChange={e => setWeek(e.target.value)} />
          </label>{' '}
          {week ? <a onClick={() => setWeek('')}>bieżący</a> : null}
        </p>
      </div>
      <Loadable state={groups}>
        {list => (
          <div className="card">
            <table>
              <thead>
                <tr>
                  <th>Grupa</th>
                  <th>Właściciel</th>
                  <th>Członkowie</th>
                  <th>Ostatni raport</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map(g => (
                  <tr key={g.id}>
                    <td>
                      <b>{g.name}</b>
                      <div className="faint">{fmtDate(g.createdAt)}</div>
                    </td>
                    <td>
                      <a onClick={() => go(`/users/${g.ownerId}`)}>{g.ownerUsername ?? g.ownerId.slice(0, 8)}</a>
                    </td>
                    <td>{g.members}</td>
                    <td>
                      {g.lastReport ? (
                        <>
                          {g.lastReport.periodStart} <span className={`badge ${g.lastReport.status === 'PUBLISHED' ? 'green' : g.lastReport.status === 'FAILED' ? 'red' : ''}`}>{g.lastReport.status}</span>
                        </>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="primary small" disabled={!!busy} onClick={() => generate(g)}>
                        {busy === g.id ? 'Generuję…' : 'Generuj raport'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.length === 0 ? <p className="muted">Brak grup.</p> : null}
          </div>
        )}
      </Loadable>
    </>
  );
}
