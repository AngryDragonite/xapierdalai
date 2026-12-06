import type { GoalStatus, GoalType, Period, Visibility } from '../../shared';
import type { IconName } from '../../components/Icon';

/** TODO(spec §6): goal type list/labels provisional. */
export const GOAL_TYPE_INFO: Record<GoalType, { label: string; hint: string; icon: IconName }> = {
  ONE_TIME: { label: 'Jednorazowy', hint: 'Zrób raz. Opcjonalnie z checkpointami.', icon: 'target' },
  RECURRING: { label: 'Cykliczny', hint: 'Np. 3 razy w tygodniu. Każdy okres to nowy cykl.', icon: 'repeat' },
  QUANTITATIVE: { label: 'Ilościowy', hint: 'Np. 300 stron. Postęp dodajesz ręcznie.', icon: 'trendUp' },
  TIME_BASED: { label: 'Czasowy', hint: 'Np. 60 minut dziennie.', icon: 'timer' },
  SCREEN_TIME_LIMIT: { label: 'Limit aplikacji', hint: 'Np. max 30 min Instagrama dziennie. Liczone automatycznie, gdy dane są kompletne.', icon: 'phoneOff' },
};
export const GOAL_TYPES = Object.keys(GOAL_TYPE_INFO) as GoalType[];

export const PERIOD_LABEL: Record<Period, string> = { DAY: 'dzień', WEEK: 'tydzień', MONTH: 'miesiąc' };
export const PERIODS: Period[] = ['DAY', 'WEEK', 'MONTH'];

export const VISIBILITY_INFO: Record<Visibility, { label: string; hint: string }> = {
  PRIVATE: { label: 'Prywatny', hint: 'Wpływa na Twoje statystyki, szczegóły nie są nikomu pokazywane.' },
  PERCENT_ONLY: { label: 'Tylko procent', hint: 'Znajomi widzą tylko % realizacji, bez nazwy.' },
  FULL: { label: 'Nazwa i postęp', hint: 'Znajomi widzą nazwę celu i postęp.' },
};
export const VISIBILITIES = Object.keys(VISIBILITY_INFO) as Visibility[];

export const STATUS_LABEL: Record<GoalStatus, string> = {
  ACTIVE: 'Aktywne',
  COMPLETED: 'Ukończone',
  SUSPENDED: 'Zawieszone',
  ARCHIVED: 'Archiwum',
};

/** 0=Sun … 6=Sat, displayed Monday-first */
export const WEEKDAYS: { n: number; short: string }[] = [
  { n: 1, short: 'Pn' },
  { n: 2, short: 'Wt' },
  { n: 3, short: 'Śr' },
  { n: 4, short: 'Cz' },
  { n: 5, short: 'Pt' },
  { n: 6, short: 'So' },
  { n: 0, short: 'Nd' },
];

export const isValidIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00`).getTime());

export function localDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });
}
