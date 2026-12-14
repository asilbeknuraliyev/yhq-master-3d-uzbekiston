import { handleAdminStats } from '../../server/apiRouter.mjs';
export default function handler(req, res) {
  return handleAdminStats(req, res);
}
