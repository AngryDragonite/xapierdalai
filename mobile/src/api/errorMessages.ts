/**
 * Readable Polish messages for API errors (TODO 6). Codes, HTTP statuses and raw server messages are never
 * shown to the user – they only go to the logs (see `request` in client.ts).
 * Known backend codes first, then a fallback by HTTP status.
 */
const BY_CODE: Record<string, string> = {
  // auth / account
  INVALID_CREDENTIALS: 'Zły e-mail lub hasło.',
  ACCOUNT_BANNED: 'To konto jest zablokowane. Jeśli to pomyłka, napisz do nas.',
  EMAIL_TAKEN: 'Na ten e-mail jest już konto. Zaloguj się albo zresetuj hasło.',
  USERNAME_TAKEN: 'Ta nazwa jest już zajęta. Wymyśl inną.',
  CONFLICT: 'Ten e-mail albo ta nazwa są już zajęte.',
  ROAST_LEVEL_MINOR: 'Do 18. roku życia najwyższy poziom roastu to 2.',
  AGE_TOO_LOW: 'Konto można założyć od 16. roku życia.',
  RESET_CODE_INVALID: 'Kod jest nieprawidłowy albo wygasł. Poproś o nowy.',
  MAIL_FAILED: 'Nie udało się wysłać e-maila. Spróbuj ponownie za chwilę.',
  INVALID_REFRESH_TOKEN: 'Sesja wygasła. Zaloguj się ponownie.',
  REFRESH_TOKEN_EXPIRED: 'Sesja wygasła. Zaloguj się ponownie.',
  UNAUTHORIZED: 'Sesja wygasła. Zaloguj się ponownie.',
  VALIDATION_FAILED: 'Coś jest nie tak z wpisanymi danymi. Sprawdź pola i spróbuj ponownie.',
  // not found
  USER_NOT_FOUND: 'Nie znaleziono tego użytkownika.',
  GROUP_NOT_FOUND: 'Tej grupy już nie ma.',
  MEMBER_NOT_FOUND: 'Tej osoby nie ma już w grupie.',
  GOAL_NOT_FOUND: 'Ten cel już nie istnieje.',
  CHECKPOINT_NOT_FOUND: 'Ten etap już nie istnieje.',
  EVENT_NOT_FOUND: 'Ten wpis już nie istnieje.',
  TAUNT_NOT_FOUND: 'Ta zaczepka już nie istnieje.',
  TARGET_NOT_FOUND: 'To już nie istnieje.',
  REPORT_NOT_FOUND: 'Ten raport już nie istnieje.',
  FRIEND_REQUEST_NOT_FOUND: 'To zaproszenie już nie istnieje.',
  CONTENT_REPORT_NOT_FOUND: 'To zgłoszenie już nie istnieje.',
  // goals / progress
  NOTHING_TO_UNDO: 'Nie ma czego cofać.',
  GOAL_NOT_ACTIVE: 'Ten cel nie jest aktywny – najpierw go wznów.',
  GOAL_NOT_COMPLETED: 'Ten cel nie jest ukończony.',
  CHECKPOINT_ALREADY_COMPLETED: 'Ten etap jest już odhaczony.',
  CHECKPOINT_NOT_COMPLETED: 'Ten etap nie jest odhaczony.',
  CYCLE_ALREADY_COMPLETED: 'Na ten okres cel jest już wykonany. Nadgorliwość nie jest punktowana.',
  CHECKPOINT_LIMIT_REACHED: 'Ten cel ma już maksymalną liczbę etapów.',
  ACTIVE_GOAL_LIMIT_REACHED: 'Masz już maksymalną liczbę aktywnych celów. Zarchiwizuj któryś.',
  IDEMPOTENCY_KEY_REUSED: 'Ta operacja została już wysłana.',
  IMPOSSIBLE_VALUE: 'Ta wartość wygląda na niemożliwą. Sprawdź, co wpisujesz.',
  INVALID_VALUE: 'Ta wartość jest nieprawidłowa.',
  DATE_IN_FUTURE: 'Nie można wpisać daty z przyszłości.',
  DATE_TOO_OLD: 'Ta data jest zbyt odległa.',
  REST_DAY_TOO_FAR: 'Ten dzień jest za daleko – dni odpoczynku planujesz na krótszy okres.',
  REST_DAY_IN_PAST: 'Dnia odpoczynku nie da się ustawić wstecz.',
  INVALID_STATUS_TRANSITION: 'Tej zmiany statusu nie da się wykonać.',
  GOAL_TYPE_IMMUTABLE: 'Typu celu nie można zmienić po utworzeniu.',
  CHECKPOINTS_NOT_SUPPORTED: 'Ten typ celu nie ma etapów.',
  USE_COMPLETE_ENDPOINT: 'Tej operacji nie da się tak wykonać.',
  USE_UNCOMPLETE_ENDPOINT: 'Tej operacji nie da się tak wykonać.',
  OPERATION_NOT_SUPPORTED: 'Ta operacja nie jest obsługiwana.',
  SCREEN_TIME_INVALID: 'Dane o czasie przed ekranem są nieprawidłowe.',
  // social
  GROUP_FULL: 'Ta grupa jest już pełna.',
  GROUP_LIMIT_REACHED: 'Jesteś już w maksymalnej liczbie grup. Wyjdź z którejś, żeby dołączyć.',
  GROUP_MUTED: 'Ta osoba wyciszyła zaczepki w tej grupie.',
  NOT_CONNECTED: 'Możesz zaczepiać tylko znajomych i osoby z Twoich grup.',
  TAUNTS_DISABLED: 'Ta osoba wyłączyła zaczepki.',
  UNKNOWN_TEMPLATE: 'Ten szablon zaczepki już nie istnieje.',
  INVALID_REACTION: 'Na własne wpisy nie można reagować. Wiemy, że byś chciał.',
  CANNOT_BLOCK_SELF: 'Siebie nie da się zablokować. Próbowaliśmy.',
  CANNOT_FRIEND_SELF: 'Siebie nie da się dodać do znajomych.',
  CANNOT_TAUNT_SELF: 'Siebie nie da się zaczepić. Od tego jest roaster.',
  RATE_LIMITED: 'Za dużo naraz. Odczekaj chwilę i spróbuj ponownie.',
};

export const NETWORK_ERROR_MESSAGE = 'Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.';
const CLIENT_ERROR_MESSAGE = 'Coś poszło nie tak po stronie aplikacji. Spróbuj ponownie.';

export function friendlyErrorMessage(status: number, code: string): string {
  if (status === 0) return NETWORK_ERROR_MESSAGE;
  const known = BY_CODE[code];
  if (known) return known;
  if (status === 401) return BY_CODE.UNAUTHORIZED;
  if (status === 403) return 'Nie masz do tego dostępu.';
  if (status === 404) return 'Nie znaleziono – możliwe, że to już zostało usunięte.';
  if (status === 409) return 'To się w międzyczasie zmieniło. Odśwież i spróbuj ponownie.';
  if (status === 429) return BY_CODE.RATE_LIMITED;
  if (status >= 500) return 'Serwer ma gorszy dzień. Spróbuj ponownie za chwilę.';
  if (status >= 400) return BY_CODE.VALIDATION_FAILED;
  return CLIENT_ERROR_MESSAGE;
}

export { CLIENT_ERROR_MESSAGE };
