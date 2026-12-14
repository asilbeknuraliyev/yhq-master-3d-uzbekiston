import { handleAdminVerify } from '../../server/apiRouter.mjs';
export default function handler(req, res) {
  return handleAdminVerify(req, res);
}
