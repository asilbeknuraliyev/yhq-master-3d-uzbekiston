import { handleAdminLogin } from '../../server/apiRouter.mjs';
export default function handler(req, res) {
  return handleAdminLogin(req, res);
}
