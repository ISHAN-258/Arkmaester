import { useApp } from "../../context/AppContext.jsx";
/** An empty page says one thing and offers the one step that fills it. */
export default function FirstRound({ children, note }) {
  const { setPage } = useApp();
  return <div className="first"><h2>{children}</h2>{note && <p>{note}</p>}<button className="btn-p" onClick={() => setPage("study")}>Start a round</button></div>;
}
