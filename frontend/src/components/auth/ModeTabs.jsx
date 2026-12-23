import { Link } from "../../router";
import Icon from "../ui/Icon";

/** Log in / Sign up switch. The thumb slides between the two options (pure CSS, driven by data-mode). */
export default function ModeTabs({ mode }) {
  return (
    <nav className="tabs" data-mode={mode} aria-label="Account">
      <Link to="/login" className={mode === "login" ? "is-on" : ""} aria-current={mode === "login" ? "page" : undefined}><Icon name="user" size={16} /> Log in</Link>
      <Link to="/signup" className={mode === "signup" ? "is-on" : ""} aria-current={mode === "signup" ? "page" : undefined}><Icon name="userPlus" size={16} /> Sign up</Link>
    </nav>
  );
}
