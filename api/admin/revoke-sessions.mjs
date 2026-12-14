import { handleAdminRevokeSessions } from '../../server/apiRouter.mjs';
export default function handler(req, res) {
  return handleAdminRevokeSessions(req, res);
}
