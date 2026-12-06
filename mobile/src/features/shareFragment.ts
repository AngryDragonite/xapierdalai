/**
 * "Udostępnij mój fragment" (spec §17: share own fragment as an image WITHOUT other members' data).
 * Data comes ONLY from GET /reports/:id/my-fragment (backend returns the caller's own section);
 * toFragmentCardData() whitelists fields so nothing else can leak into the card.
 */
import { api } from '../api/client';

export interface MyFragmentDto {
  heading: string;
  body: string;
  title?: string;
}

/** Exactly what the share card may render. */
export interface FragmentCardData {
  heading: string;
  body: string;
  title: string | null;
  periodLabel: string | null;
}

export function toFragmentCardData(f: MyFragmentDto, periodLabel: string | null = null): FragmentCardData {
  return {
    heading: String(f.heading ?? ''),
    body: String(f.body ?? ''),
    title: f.title ? String(f.title) : null,
    periodLabel,
  };
}

export async function fetchMyFragment(reportId: string, periodLabel: string | null = null): Promise<FragmentCardData | null> {
  const f = await api.get<MyFragmentDto | null>(`/reports/${encodeURIComponent(reportId)}/my-fragment`);
  if (!f || (!f.heading && !f.body)) return null;
  return toFragmentCardData(f, periodLabel);
}

export function toFileUrl(uri: string): string {
  return uri.startsWith('file://') || uri.startsWith('content://') ? uri : `file://${uri}`;
}
