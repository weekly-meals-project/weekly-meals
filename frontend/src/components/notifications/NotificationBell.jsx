import { useEffect, useState } from "react";
import Icon from "../ui/Icon";
import NotificationDropdown from "./NotificationDropdown";
import { useNotifications } from "../../context/NotificationContext";
import { useRouter } from "../../router";

/** Navbar bell: unread badge + dropdown. Closes on Escape, outside click, and navigation. */
export default function NotificationBell() {
  const { path } = useRouter();
  const { unreadCount } = useNotifications();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const onClick = (e) => { if (!e.target.closest(".nav__bellwrap")) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick); };
  }, [open]);

  return (
    <div className="nav__bellwrap">
      <button
        type="button"
        className={`nav__bell${open ? " is-open" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
      >
        <Icon name="bell" size={19} />
        {unreadCount > 0 && <span className="nav__bell-count" aria-hidden="true">{unreadCount > 9 ? "9+" : unreadCount}</span>}
      </button>
      {open && <NotificationDropdown />}
    </div>
  );
}
