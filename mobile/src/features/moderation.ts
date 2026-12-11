import { api } from '../api/client';
import type { ContentReportTarget, CreateContentReportDto } from '../shared';
import { copy, describeError } from './copy';
import { appAlert } from '../components/Dialog';

/** POST /moderation/reports after a confirm dialog (spec §21). */
export function confirmAndReport(targetType: ContentReportTarget, targetId: string, reason = copy.common.reportReasonDefault) {
  appAlert(copy.common.report, 'Zgłoszenie trafi do moderacji. Kontynuować?', [
    { text: copy.common.cancel, style: 'cancel' },
    {
      text: copy.common.confirm,
      style: 'destructive',
      onPress: async () => {
        try {
          const body: CreateContentReportDto = { targetType, targetId, reason };
          await api.post<void>('/moderation/reports', body);
          appAlert(copy.common.report, copy.common.reportSent);
        } catch (e) {
          const d = describeError(e);
          appAlert(d.headline, d.details);
        }
      },
    },
  ]);
}

export function showError(e: unknown) {
  const d = describeError(e);
  appAlert(d.headline, d.details);
}
