import { sessionUid } from "./auth.js";
import { clientIp, daily } from "./security.js";
export { daily };
/** Whose daily allowance this is: the account, or for a guest the address. */
export const whose = async (req) => { const uid = await sessionUid(req); return uid ? `u:${uid}` : `g:${clientIp(req)}`; };
