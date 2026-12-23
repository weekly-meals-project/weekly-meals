import { useEffect, useMemo, useState } from "react";
import Alert from "../../components/ui/Alert";
import Icon from "../../components/ui/Icon";
import Spinner from "../../components/ui/Spinner";
import { subscribeActivityLogs } from "../../services/activityLogService";

const PAGE_SIZE = 8;

const ACTION_TYPES = [
  { id: "meal_add", label: "Meal added" },
  { id: "meal_edit", label: "Meal edited" },
  { id: "meal_delete", label: "Meal deleted" },
  { id: "plan_add", label: "Meal planned" },
  { id: "plan_remove", label: "Meal removed from plan" },
  { id: "calendar_share", label: "Calendar shared" },
  { id: "review_add", label: "Review added" },
  { id: "review_edit", label: "Review updated" },
  { id: "account_signup", label: "Account created" },
  { id: "account_login", label: "Signed in" },
  { id: "account_logout", label: "Signed out" },
  { id: "account_password_change", label: "Password changed" },
  { id: "account_verified", label: "Email verified" },
  { id: "account_delete", label: "Account deleted" },
  { id: "admin_create", label: "Admin record created" },
  { id: "admin_update", label: "Admin record updated" },
  { id: "admin_delete", label: "Admin record deleted" },
  { id: "role_change", label: "User role changed" },
  { id: "user_delete", label: "User removed" },
  { id: "legacy_cleanup", label: "Legacy data cleaned" },
];

const chipClass = (id) => {
  if (["meal_add", "account_signup", "admin_create"].includes(id)) return "is-add";
  if (["meal_delete", "account_delete", "admin_delete", "user_delete"].includes(id)) return "is-delete";
  if (["plan_add", "plan_remove"].includes(id)) return "is-plan";
  if (id === "calendar_share") return "is-share";
  if (id.startsWith("account_") || id === "role_change") return "is-acct";
  if (["meal_edit", "admin_update", "review_add", "review_edit", "legacy_cleanup"].includes(id)) return "is-edit";
  return "";
};

const labelOf = (id) => ACTION_TYPES.find((type) => type.id === id)?.label || "Other action";

function formatDate(value) {
  const date = value && typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return { date: "—", time: "" };
  return {
    date: new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date),
    time: new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(date),
  };
}

export default function AdminActivityLog() {
  const [entries, setEntries] = useState([]);
  const [action, setAction] = useState("");
  const [userFilter, setUserFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    let unsubscribe;
    setLoading(true);
    setError("");

    try {
      unsubscribe = subscribeActivityLogs(
        (nextEntries) => {
          if (!active) return;
          setEntries(nextEntries);
          setLoading(false);
        },
        (loadError) => {
          if (!active) return;
          setError(loadError.message || "Could not load activity history.");
          setLoading(false);
        },
      );
    } catch (loadError) {
      setError(loadError.message || "Could not load activity history.");
      setLoading(false);
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [retry]);

  const users = useMemo(() => [...new Map(entries.map((entry) => [
    entry.actorUid,
    { id: entry.actorUid, name: entry.actorName || entry.actorEmail || "Unknown user", email: entry.actorEmail || "" },
  ])).values()].sort((left, right) => left.name.localeCompare(right.name)), [entries]);

  const filtered = useMemo(() => entries.filter((entry) => (
    (!action || entry.action === action) && (!userFilter || entry.actorUid === userFilter)
  )), [entries, action, userFilter]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const shown = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const changeFilter = (setter) => (value) => { setter(value); setPage(1); };

  return (
    <section className="ad-panel">
      <header className="ad-panel__head">
        <h2>Activity <span className="ad-count">{entries.length}</span></h2>
      </header>
      <p className="ad-local-note">Live history of actions performed by registered users and administrators.</p>
      <div className="ad-entity-tools">
        <label className="ad-entity-filter">Action type
          <select value={action} onChange={(event) => changeFilter(setAction)(event.target.value)} aria-label="Filter by action type">
            <option value="">All action types</option>
            {ACTION_TYPES.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
          </select>
        </label>
        <label className="ad-entity-filter">User
          <select value={userFilter} onChange={(event) => changeFilter(setUserFilter)(event.target.value)} aria-label="Filter by user">
            <option value="">All users</option>
            {users.map((user) => <option key={user.id} value={user.id}>{user.name}{user.email && user.email !== user.name ? ` · ${user.email}` : ""}</option>)}
          </select>
        </label>
      </div>
      {error ? (
        <div className="ad-load-error">
          <Alert type="error">{error}</Alert>
          <button type="button" className="btn btn--secondary" onClick={() => setRetry((value) => value + 1)}>Retry</button>
        </div>
      ) : loading ? (
        <div className="ad-loading" role="status"><Spinner /> Loading activity...</div>
      ) : (
        <>
          <div className="ad-tablewrap">
            <table className="ad-table ad-activity">
              <thead>
                <tr><th>Date</th><th>User</th><th>Action type</th><th>Concerned item</th></tr>
              </thead>
              <tbody>
                {shown.map((entry) => {
                  const formattedDate = formatDate(entry.createdAt);
                  return (
                    <tr key={entry.id}>
                      <td><b>{formattedDate.date}</b><small>{formattedDate.time}</small></td>
                      <td>
                        <b>{entry.actorName || "Unknown user"}</b>
                        <small>{entry.actorEmail || `ID ${String(entry.actorUid || "").slice(0, 12)}`}</small>
                      </td>
                      <td><span className={`ad-activity__chip ${chipClass(entry.action)}`}>{labelOf(entry.action)}</span></td>
                      <td>{entry.item || "—"}</td>
                    </tr>
                  );
                })}
                {!shown.length && (
                  <tr><td className="ad-empty ad-empty--block" colSpan="4">
                    <Icon name="clock" size={20} />
                    <b>{entries.length ? "No activity matches these filters" : "No activity has been recorded yet"}</b>
                    <span>{entries.length ? "Try another action type or user." : "Real user and administrator actions will appear here as they happen."}</span>
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
          <footer className="ad-tablefoot">
            <span>Showing {filtered.length ? (safePage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} entries</span>
            <div className="ad-pager">
              <button type="button" disabled={safePage === 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>‹ Previous</button>
              {Array.from({ length: pages }, (_, index) => index + 1).map((number) => <button key={number} type="button" className={safePage === number ? "is-on" : ""} onClick={() => setPage(number)}>{number}</button>)}
              <button type="button" disabled={safePage === pages} onClick={() => setPage((current) => Math.min(pages, current + 1))}>Next ›</button>
            </div>
          </footer>
        </>
      )}
    </section>
  );
}
