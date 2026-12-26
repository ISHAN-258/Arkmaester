import { reloadNow, useUpdateReady } from "../../utils/update.js";
export default function UpdateBar() {
  if (!useUpdateReady()) return null;
  return <div className="update-bar" role="status"><span>A new version is ready. It opens by itself when you finish.</span><button onClick={reloadNow}>Open it now</button></div>;
}
