import { handleAnalyticsEvent } from '../../server/apiRouter.mjs';
export default function handler(req, res) {
  return handleAnalyticsEvent(req, res);
}
