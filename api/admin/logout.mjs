import { handleAdminLogout } from '../../server/apiRouter.mjs';
export default function handler(req, res) {
  return handleAdminLogout(req, res);
}
