import { useEffect, useMemo, useState } from "react";
import Alert from "../../components/ui/Alert";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import Icon from "../../components/ui/Icon";

const PAGE_SIZE = 6;
const PROTECTED_EMAIL = "adminmyweeklymeals@gmail.com";
const initials = (name = "") => name.split(/\s+/).filter(Boolean).map((word) => word[0]).join("").slice(0, 2).toUpperCase() || "?";
const roleLabel = (role) => (role === "Admin" ? "Administrator" : "Member");

// `users` already contains only verified accounts (the backend filters them out).
export default function AdminUsers({ users, onRoleChange, onDelete, currentUserId, deleteDisabled = false }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState("");
  const [pendingRole, setPendingRole] = useState(null); // { user, nextRole }
  const [removing, setRemoving] = useState(null);
  const [error, setError] = useState("");

  const filtered = useMemo(() => users.filter((user) => {
    const text = `${user.name || ""} ${user.email || ""}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase())) && (!role || user.role === role);
  }), [users, query, role]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const shown = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const isLocked = (user) => user.id === currentUserId || user.email?.toLowerCase() === PROTECTED_EMAIL;

  const applyRole = async () => {
    if (!pendingRole) return;
    setBusyId(pendingRole.user.id);
    setError("");
    try {
      await onRoleChange(pendingRole.user, pendingRole.nextRole);
      setPendingRole(null);
    } catch (failure) {
      setError(failure.message || "Could not update this user's role.");
    } finally {
      setBusyId("");
    }
  };

  const deleteUser = async () => {
    if (!removing) return;
    setBusyId(removing.id);
    setError("");
    try {
      await onDelete(removing);
      setRemoving(null);
    } catch (failure) {
      setError(failure.message || "Could not remove this user.");
    } finally {
      setBusyId("");
    }
  };

  useEffect(() => {
    const exportUsers = () => {
      const quote = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
      const csv = [["Name", "Email", "Role", "Registered"], ...users.map((user) => [
        user.name,
        user.email,
        user.role,
        user.createdAt,
      ])].map((row) => row.map(quote).join(",")).join("\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "my-weekly-meals-users.csv";
      anchor.click();
      URL.revokeObjectURL(url);
    };
    window.addEventListener("admin:export-users", exportUsers);
    return () => window.removeEventListener("admin:export-users", exportUsers);
  }, [users]);

  return (
    <>
      <div className="ad-tiles ad-tiles--3">
        <div className="ad-stat"><span className="ad-stat__icon ad-stat__icon--green"><Icon name="check" size={19} /></span><div><b>{users.length}</b><span>Verified accounts</span></div></div>
        <div className="ad-stat"><span className="ad-stat__icon ad-stat__icon--orange"><Icon name="shield" size={19} /></span><div><b>{users.filter((user) => user.role === "Admin").length}</b><span>Administrators</span></div></div>
        <div className="ad-stat"><span className="ad-stat__icon"><Icon name="users" size={19} /></span><div><b>{users.filter((user) => user.role !== "Admin").length}</b><span>Members</span></div></div>
      </div>
      <section className="ad-panel">
        <header className="ad-panel__head ad-entity-head">
          <h2>Users <span className="ad-count">{users.length}</span></h2>
        </header>
        <p className="ad-local-note">Only verified accounts are listed. Changing a role or removing a user asks for confirmation. Removing a user also deletes their meals, plans, reviews, and shared links.</p>
        {error && <Alert type="error">{error}</Alert>}
        <div className="ad-entity-tools">
          <label className="field__control ad-entity-search"><Icon name="search" size={16} /><input type="search" placeholder="Search users by name or email..." value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} aria-label="Search users" /></label>
          <label className="ad-entity-filter">Role
            <select value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }}>
              <option value="">All roles</option><option>Admin</option><option>Member</option>
            </select>
          </label>
        </div>
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead><tr><th>User</th><th>Role</th><th>Registered</th><th>Actions</th></tr></thead>
            <tbody>
              {shown.map((user) => (
                <tr key={user.id}>
                  <td><div className="ad-usercell"><span className="ad-usercell__avatar">{initials(user.name)}</span><div><b>{user.name || "Unnamed account"}</b><span>{user.email}</span></div></div></td>
                  <td>
                    <select aria-label={`Role for ${user.name || user.email}`} value={user.role === "Admin" ? "admin" : "user"} disabled={busyId === user.id || isLocked(user)} onChange={(event) => {
                      const nextRole = event.target.value;
                      if (nextRole !== (user.role === "Admin" ? "admin" : "user")) setPendingRole({ user, nextRole });
                    }}>
                      <option value="user">Member</option><option value="admin">Admin</option>
                    </select>
                  </td>
                  <td>{user.createdAt || "Date unavailable"}</td>
                  <td><button type="button" className="ad-iconbtn ad-iconbtn--danger" disabled={busyId === user.id || isLocked(user) || deleteDisabled} aria-label={`Remove ${user.name || user.email}`} onClick={() => setRemoving(user)}><Icon name="trash" size={14} /></button></td>
                </tr>
              ))}
              {!shown.length && <tr><td className="ad-empty" colSpan="4">No verified users match your search.</td></tr>}
            </tbody>
          </table>
        </div>
        <footer className="ad-tablefoot"><span>Showing {filtered.length ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length} users</span><div className="ad-pager">
          <button type="button" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>‹ Previous</button>
          {Array.from({ length: pages }, (_, index) => index + 1).map((number) => <button key={number} type="button" className={page === number ? "is-on" : ""} onClick={() => setPage(number)}>{number}</button>)}
          <button type="button" disabled={page === pages} onClick={() => setPage((current) => current + 1)}>Next ›</button>
        </div></footer>
      </section>
      <ConfirmDialog
        open={Boolean(pendingRole)}
        title="Change this user's role?"
        message={pendingRole ? `Set ${pendingRole.user.email} to ${roleLabel(pendingRole.nextRole === "admin" ? "Admin" : "Member")}? Administrators can manage all meals, ingredients, and users.` : ""}
        confirmLabel="Change role"
        danger={pendingRole?.nextRole !== "admin"}
        busy={Boolean(busyId)}
        onConfirm={applyRole}
        onCancel={() => !busyId && setPendingRole(null)}
      />
      <ConfirmDialog
        open={Boolean(removing)}
        title="Remove this user?"
        message={removing ? `Delete ${removing.email} and their meals, plans, reviews, and shared links? This cannot be undone.` : ""}
        confirmLabel="Remove user"
        danger
        busy={Boolean(busyId)}
        onConfirm={deleteUser}
        onCancel={() => !busyId && setRemoving(null)}
      />
    </>
  );
}
