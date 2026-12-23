import { useEffect, useState } from "react";
import Alert from "../components/ui/Alert";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Icon from "../components/ui/Icon";
import Spinner from "../components/ui/Spinner";
import logo from "../assets/logo.png";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useNotifications } from "../context/NotificationContext";
import { Link, useRouter } from "../router";
import { logout } from "../services/authService";
import { deleteAdminEntity, getAdminManagementData, getAdminUsers, refreshBundledIngredients, saveAdminEntity, setManagedUserRole, removeManagedUser, removeLegacyNutritionData } from "../services/adminManagementService";
import { recordActivity } from "../services/activityLogService";
import { isAdmin } from "../utils/adminAccess";
import AdminOverview from "./admin/AdminOverview";
import AdminUsers from "./admin/AdminUsers";
import AdminEntityManager from "./admin/AdminEntityManager";
import AdminAnalytics from "./admin/AdminAnalytics";
import AdminActivityLog from "./admin/AdminActivityLog";
import AdminProfile from "./admin/AdminProfile";

const SECTIONS = [
  { id: "overview", label: "Overview", icon: "home" },
  { id: "users", label: "Users", icon: "users" },
  { id: "meals", label: "Meals", icon: "calendar" },
  { id: "categories", label: "Categories", icon: "grid" },
  { id: "ingredients", label: "Ingredients", icon: "leaf" },
  { id: "tags", label: "Tags", icon: "star" },
  { id: "allergens", label: "Allergens", icon: "alert" },
  { id: "activity", label: "Activity log", icon: "clock" },
  { id: "analytics", label: "Analytics", icon: "chart" },
];

const SUBTITLES = {
  overview: "Here's an overview of your platform and recent activity.",
  meals: "Manage meals, ingredients, nutrition, tags, and allergens.",
  categories: "Organize the categories used across your meals.",
  ingredients: "Manage the shared ingredient list used in meal recipes.",
  tags: "Manage dietary and nutrition tags for your meals.",
  allergens: "Maintain the allergen reference list.",
  users: "Manage verified accounts, roles, and removals.",
  activity: "Review the actions performed in the application (date, user, action type, item).",
  analytics: "Track user activity and dish performance.",
  profile: "Manage your administrator account details.",
};

const ENTITY_TABS = new Set(["meals", "categories", "ingredients", "tags", "allergens"]);
const EMPTY_ENTITIES = { meals: [], categories: [], ingredients: [], tags: [], allergens: [] };

export default function Admin() {
  const { user, profile } = useAuth();
  const { go } = useRouter();
  const { showToast } = useToast();
  const { notify } = useNotifications();
  const [tab, setTab] = useState("overview");
  const [entities, setEntities] = useState(EMPTY_ENTITIES);
  const [lookups, setLookups] = useState({ categories: [], ingredients: [], tags: [], allergens: [] });
  const [users, setUsers] = useState([]);
  const [usersFallback, setUsersFallback] = useState(false);
  const [managementLoading, setManagementLoading] = useState(true);
  const [managementError, setManagementError] = useState("");
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [openMealForm, setOpenMealForm] = useState(0);
  const [clearDataOpen, setClearDataOpen] = useState(false);
  const [clearDataBusy, setClearDataBusy] = useState(false);
  const [clearDataError, setClearDataError] = useState("");
  const [clearDataNotice, setClearDataNotice] = useState("");
  const [ingredientRefreshBusy, setIngredientRefreshBusy] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user || !isAdmin(user, profile)) {
      setManagementLoading(false);
      setUsersLoading(false);
      return undefined;
    }

    setManagementLoading(true);
    setManagementError("");
    getAdminManagementData()
      .then((data) => {
        if (!active) return;
        setEntities(data.entities);
        setLookups(data.lookups);
      })
      .catch((error) => {
        if (!active) return;
        setManagementError(error.code === "permission-denied"
          ? "Firestore denied admin access. Publish the updated firestore.rules to your Firebase project, then retry."
          : error.message || "Could not load admin records.");
      })
      .finally(() => { if (active) setManagementLoading(false); });

    setUsersLoading(true);
    setUsersError("");
    getAdminUsers()
      .then((result) => {
        if (!active) return;
        setUsers(result.users);
        setUsersFallback(result.isFallback);
      })
      .catch((error) => {
        if (active) setUsersError(error.message || "Could not load user accounts.");
      })
      .finally(() => { if (active) setUsersLoading(false); });

    return () => { active = false; };
  }, [user?.uid, profile?.role, attempt]);

  if (user && !isAdmin(user, profile)) {
    return (
      <main className="admin-denied container">
        <div className="card card--narrow">
          <span className="card__icon"><Icon name="lock" size={22} /></span>
          <h1 className="card__title">Admin access only</h1>
          <p className="card__sub">The admin space is reserved for platform administrators. You are signed in as <strong>{user.email}</strong>.</p>
          <Link to="/" className="btn btn--primary">Back to the app</Link>
        </div>
      </main>
    );
  }

  const saveEntity = async (entity, record) => {
    const saved = await saveAdminEntity(entity, record, user.uid);
    await recordActivity(record.id ? "admin_update" : "admin_create", `${entity} · ${saved.name || saved.id}`);
    setEntities((current) => ({
      ...current,
      [entity]: current[entity].some((item) => item.id === saved.id)
        ? current[entity].map((item) => item.id === saved.id ? saved : item)
        : [saved, ...current[entity]],
    }));
    if (["categories", "ingredients", "tags", "allergens"].includes(entity)) {
        const lookupRecord = { ...saved, isReference: true };
        setLookups((current) => ({
          ...current,
          [entity]: current[entity].some((item) => item.id === saved.id)
            ? current[entity].map((item) => item.id === saved.id ? lookupRecord : item)
            : [lookupRecord, ...current[entity]],
        }));
    }
    return saved;
  };
  const refreshIngredients = async () => {
    if (ingredientRefreshBusy) return;
    setIngredientRefreshBusy(true);
    try {
      const result = await refreshBundledIngredients();
      const data = await getAdminManagementData();
      setEntities(data.entities);
      setLookups(data.lookups);
      showToast(`Updated ${result.updated} and added ${result.created} of ${result.total} ingredients.`, "success");
    } catch (error) {
      showToast(error.message || "Could not refresh the ingredient database.", "error");
    } finally {
      setIngredientRefreshBusy(false);
    }
  };
  const createReference = async (entity, name) => {
    const existing = (lookups[entity] || []).find((item) => String(item.name || "").toLowerCase() === name.toLowerCase());
    if (existing) return existing;
    return { ...(await saveEntity(entity, { name })), isReference: true };
  };
  const deleteEntity = async (entity, id) => {
    const removed = entities[entity].find((record) => record.id === id);
    await deleteAdminEntity(entity, id);
    await recordActivity("admin_delete", `${entity} · ${removed?.name || id}`);
    setEntities((current) => ({ ...current, [entity]: current[entity].filter((record) => record.id !== id) }));
    if (["categories", "ingredients", "tags", "allergens"].includes(entity)) {
        setLookups((current) => ({ ...current, [entity]: current[entity].filter((record) => record.id !== id) }));
    }
  };
  const changeUserRole = async (target, role) => {
    try {
      await setManagedUserRole(target.id, role);
      setUsers((current) => current.map((item) => item.id === target.id ? { ...item, role: role === "admin" ? "Admin" : "Member" } : item));
      await recordActivity("role_change", `${target.name || target.email} → ${role === "admin" ? "Admin" : "Member"}`, { targetUid: target.id });
      notify({ audience: "admin", title: "User role updated", message: `${target.name || target.email}'s role was changed to ${role === "admin" ? "Admin" : "Member"}.`, type: "success" });
    } catch (error) {
      showToast(error.message || "Could not update this user's role.", "error");
      throw error;
    }
  };
  const deleteUser = async (target) => {
    try {
      await removeManagedUser(target.id);
      setUsers((current) => current.filter((item) => item.id !== target.id));
      await recordActivity("user_delete", `Removed account · ${target.name || target.email}`, { targetUid: target.id });
      notify({ audience: "admin", title: "User removed", message: `${target.name || target.email} was removed.`, type: "warning" });
    } catch (error) {
      showToast(error.message || "Could not remove this user.", "error");
      throw error;
    }
  };
  const clearSavedNutrition = async () => {
    setClearDataBusy(true);
    setClearDataError("");
    setClearDataNotice("");
    try {
      const result = await removeLegacyNutritionData();
      await recordActivity("legacy_cleanup", "Removed obsolete nutrition fields");
      setClearDataOpen(false);
      setClearDataNotice(`Removed obsolete nutrition fields from ${result.clearedMeals} meals and ${result.clearedIngredients} ingredients. Current per-100-g ingredient nutrition was kept.`);
      notify({ audience: "admin", title: "Legacy nutrition data cleared", message: "Legacy nutrition fields were removed from meals and ingredients.", type: "success" });
      setAttempt((current) => current + 1);
    } catch (error) {
      const message = error.message || "Could not clear the saved values.";
      setClearDataError(message);
      showToast(message, "error");
    } finally {
      setClearDataBusy(false);
    }
  };
  const signOut = async () => {
    try {
      await logout();
      showToast("You have been logged out. See you soon!", "success");
      go("/login", { replace: true });
    } catch (error) {
      showToast(error.message || "Could not log out. Please try again.", "error");
    }
  };

  return (
    <div className="admin">
      <aside className="ad-side">
        <Link to="/" className="ad-side__brand" aria-label="My Weekly Meals, home"><img src={logo} alt="" /><span>my weekly<br />meals</span></Link>
        <button type="button" className="ad-side__cta" onClick={() => { setTab("meals"); setOpenMealForm((current) => current + 1); }}><Icon name="plus" size={15} /> Add New Meal</button>
        <nav className="ad-side__nav" aria-label="Admin sections">
          {SECTIONS.map((section) => <button key={section.id} type="button" className={`ad-side__item${tab === section.id ? " is-on" : ""}`} onClick={() => setTab(section.id)}><Icon name={section.icon} size={17} /> {section.label}</button>)}
        </nav>
        <div className="ad-side__foot">
          <button type="button" className={`ad-side__item${tab === "profile" ? " is-on" : ""}`} onClick={() => setTab("profile")}><Icon name="user" size={17} /> Profile</button>
          <button type="button" className="ad-side__item ad-side__logout" onClick={signOut}><Icon name="logout" size={17} /> Log Out</button>
        </div>
      </aside>

      <div className="ad-main">
        <header className="ad-topbar">
          <button type="button" className="ad-topbar__back" onClick={() => go("/")}><Icon name="arrowLeft" size={15} /> Back</button>
          <span className="ad-topbar__label">Administration / {tab === "profile" ? "Admin profile" : SECTIONS.find((section) => section.id === tab)?.label}</span>
          <span className="ad-pill"><i aria-hidden="true" /> Admin workspace</span>
          <button type="button" className="ad-avatar ad-avatar--button" aria-label="Open admin profile" onClick={() => setTab("profile")}>{(user?.email || profile?.email || "A").charAt(0).toUpperCase()}</button>
        </header>
        <div className="ad-page">
          <header className="ad-page__head">
            <div>
              {tab === "overview" ? <h1 className="ad-welcome">Welcome back, <span>{profile?.displayName || user?.displayName || "Admin"}!</span></h1> : <h1>{tab === "profile" ? "Admin profile" : SECTIONS.find((section) => section.id === tab)?.label}</h1>}
              <p>{SUBTITLES[tab]}</p>
            </div>
            <div className="ad-page__head-actions">
              {tab === "users" && <button type="button" className="btn btn--secondary" onClick={() => window.dispatchEvent(new CustomEvent("admin:export-users"))}><Icon name="export" size={15} /> Export Users</button>}
              {tab === "meals" && <button type="button" className="btn btn--danger-ghost" onClick={() => { setClearDataError(""); setClearDataOpen(true); }}>Clean legacy nutrition data</button>}
            </div>
          </header>
          {clearDataNotice && <Alert type="success">{clearDataNotice}</Alert>}
          {clearDataError && !clearDataOpen && <Alert type="error">{clearDataError}</Alert>}
          {tab === "overview" && <AdminOverview onNavigate={setTab} />}
          {ENTITY_TABS.has(tab) && managementLoading && <div className="ad-loading" role="status"><Spinner /> Loading database records...</div>}
          {ENTITY_TABS.has(tab) && !managementLoading && managementError && <div className="ad-load-error"><Alert type="error">{managementError}</Alert><button type="button" className="btn btn--secondary" onClick={() => setAttempt((current) => current + 1)}>Retry</button></div>}
          {tab === "users" && usersLoading && <div className="ad-loading" role="status"><Spinner /> Loading user accounts...</div>}
          {tab === "users" && !usersLoading && usersError && <div className="ad-load-error"><Alert type="error">{usersError} Configure Firebase Admin credentials in <code>backend/.env</code> if they are missing, then restart the backend.</Alert><button type="button" className="btn btn--secondary" onClick={() => setAttempt((current) => current + 1)}>Retry</button></div>}
          {tab === "users" && !usersLoading && !usersError && usersFallback && <Alert type="info">Showing verified Firestore profiles. Role changes can be saved here; deleting Firebase Authentication accounts requires Firebase Admin credentials in <code>backend/.env</code>.</Alert>}
          {tab === "users" && !usersLoading && !usersError && <AdminUsers users={users} onRoleChange={changeUserRole} onDelete={deleteUser} currentUserId={user.uid} deleteDisabled={usersFallback} />}
          {ENTITY_TABS.has(tab) && !managementLoading && !managementError && <AdminEntityManager entity={tab} records={entities[tab]} lookupData={{ ...entities, ...lookups, categoryReferences: entities.categories, adminUid: user.uid }} onSave={saveEntity} onDelete={deleteEntity} onCreateReference={createReference} onRefresh={tab === "ingredients" ? refreshIngredients : undefined} refreshBusy={ingredientRefreshBusy} createSignal={tab === "meals" ? openMealForm : 0} onCreateHandled={() => setOpenMealForm(0)} />}
          {tab === "analytics" && <AdminAnalytics />}
          {tab === "activity" && <AdminActivityLog />}
          {tab === "profile" && <AdminProfile user={user} profile={profile} />}
        </div>
      </div>
      <ConfirmDialog
        open={clearDataOpen}
        title="Clean legacy nutrition data?"
        message="This removes obsolete macro fields and old single-value ingredient nutrition fields. Current per-100-g ingredient nutrition and gram quantities are kept. This cannot be undone."
        confirmLabel="Clean legacy data"
        danger
        busy={clearDataBusy}
        error={clearDataError}
        onConfirm={clearSavedNutrition}
        onCancel={() => !clearDataBusy && setClearDataOpen(false)}
      />
    </div>
  );
}
