import type { AdminAuditEntryDto, AdminStatsDto } from '@shared';
import { api } from '../api';
import { Loadable, fmtDate, go, useLoad } from '../ui';

export function DashboardPage() {
  const stats = useLoad(() => api.get<AdminStatsDto>('/admin/stats'), []);
  return (
    <>
      <h1>Przegląd</h1>
      <Loadable state={stats}>
        {s => (
          <div className="grid">
            <Stat label="Użytkownicy" value={s.users} onClick={() => go('/users')} />
            <Stat label="Aktywni (7 dni)" value={s.activeUsers7d} />
            <Stat label="Zablokowani" value={s.bannedUsers} />
            <Stat label="Grupy" value={s.groups} onClick={() => go('/groups')} />
            <Stat label="Cele" value={s.goals} />
            <Stat label="Zgłoszenia do przejrzenia" value={s.openReports} onClick={() => go('/moderation')} accent={s.openReports > 0} />
          </div>
        )}
      </Loadable>
      <h2 style={{ marginTop: 24 }}>Ostatnie akcje adminów</h2>
      <AuditTable limit={10} />
    </>
  );
}

function Stat({ label, value, onClick, accent }: { label: string; value: number; onClick?: () => void; accent?: boolean }) {
  return (
    <div className="card stat" style={{ cursor: onClick ? 'pointer' : undefined, borderColor: accent ? 'var(--primary)' : undefined }} onClick={onClick}>
      <div className="value">{value}</div>
      <div className="label">{label}</div>
    </div>
  );
}

export function AuditPage() {
  return (
    <>
      <h1>Dziennik audytu</h1>
      <AuditTable />
    </>
  );
}

function AuditTable({ limit }: { limit?: number }) {
  const log = useLoad(() => api.get<AdminAuditEntryDto[]>('/admin/audit'), []);
  return (
    <Loadable state={log}>
      {rows => (
        <div className="card">
          <table>
            <thead>
              <tr>
                <th>Kiedy</th>
                <th>Admin</th>
                <th>Akcja</th>
                <th>Cel</th>
                <th>Szczegóły</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit ?? rows.length).map(r => (
                <tr key={r.id}>
                  <td className="muted">{fmtDate(r.createdAt)}</td>
                  <td>{r.adminUsername ?? r.adminId.slice(0, 8)}</td>
                  <td>
                    <span className="badge">{r.action}</span>
                  </td>
                  <td>
                    {r.targetType === 'USER' && r.targetId ? <a onClick={() => go(`/users/${r.targetId}`)}>{r.targetId.slice(0, 8)}</a> : `${r.targetType} ${r.targetId?.slice(0, 8) ?? ''}`}
                  </td>
                  <td className="mono faint">{r.details ? JSON.stringify(r.details).slice(0, 160) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 ? <p className="muted">Jeszcze nic.</p> : null}
        </div>
      )}
    </Loadable>
  );
}
