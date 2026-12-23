import { useState } from "react";
import Alert from "../../components/ui/Alert";
import Icon from "../../components/ui/Icon";
import { changePassword } from "../../services/authService";
import { updateUserProfile } from "../../services/userService";
import { useToast } from "../../context/ToastContext";
import { useNotifications } from "../../context/NotificationContext";

export default function AdminProfile({ user, profile }) {
  const { showToast } = useToast();
  const { notify } = useNotifications();
  const [values, setValues] = useState({
    name: profile?.displayName || user?.displayName || "",
    email: user?.email || "",
    currentPassword: "",
    password: "",
    confirmPassword: "",
  });
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const update = (key) => (event) => setValues((current) => ({ ...current, [key]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!values.name.trim()) nextErrors.name = "Enter your name.";
    if (values.password && !values.currentPassword) nextErrors.currentPassword = "Enter your current password.";
    if (values.password && values.password.length < 8) nextErrors.password = "Use at least 8 characters.";
    if (values.password !== values.confirmPassword) nextErrors.confirmPassword = "Passwords do not match.";
    setErrors(nextErrors);
    setMessage(null);
    if (Object.keys(nextErrors).length) {
      showToast(Object.values(nextErrors)[0], "error");
      return;
    }
    setBusy(true);
    try {
      await updateUserProfile(user, { name: values.name.trim() });
      if (values.password) await changePassword(values.currentPassword, values.password);
      setValues((current) => ({ ...current, currentPassword: "", password: "", confirmPassword: "" }));
      setMessage({ type: "success", text: "Admin profile saved to Firebase." });
      notify({ audience: "admin", title: "Admin profile updated", message: "Your administrator profile was saved.", type: "success" });
    } catch (error) {
      const errorText = error.message || "Could not update the admin profile.";
      setMessage({ type: "error", text: errorText });
      showToast(errorText, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="ad-panel ad-profile">
      <header className="ad-panel__head"><div><h2>Admin profile</h2><p>Update your administrator details and password.</p></div><span className="ad-profile-icon"><Icon name="user" size={22} /></span></header>
      {message && <Alert type={message.type} className="ad-feedback">{message.text}</Alert>}
      <form className="ad-profile-form" onSubmit={submit} noValidate>
        <label className="ad-label">Full name<input autoComplete="name" value={values.name} onChange={update("name")} aria-invalid={Boolean(errors.name)} />{errors.name && <span className="field__msg field__msg--error">{errors.name}</span>}</label>
        <label className="ad-label">Email address<input type="email" autoComplete="email" value={values.email} readOnly /><span className="ad-local-note">The administrator email is fixed to this Firebase account.</span></label>
        <div className="ad-profile-divider"><b>Change password</b><span>Leave these fields blank to keep your current password.</span></div>
        <label className="ad-label">Current password<input type="password" autoComplete="current-password" value={values.currentPassword} onChange={update("currentPassword")} aria-invalid={Boolean(errors.currentPassword)} />{errors.currentPassword && <span className="field__msg field__msg--error">{errors.currentPassword}</span>}</label>
        <label className="ad-label">New password<input type="password" autoComplete="new-password" value={values.password} onChange={update("password")} aria-invalid={Boolean(errors.password)} />{errors.password && <span className="field__msg field__msg--error">{errors.password}</span>}</label>
        <label className="ad-label">Confirm new password<input type="password" autoComplete="new-password" value={values.confirmPassword} onChange={update("confirmPassword")} aria-invalid={Boolean(errors.confirmPassword)} />{errors.confirmPassword && <span className="field__msg field__msg--error">{errors.confirmPassword}</span>}</label>
        <button type="submit" className="btn btn--primary ad-entity-span" disabled={busy}>{busy ? "Saving..." : "Save profile"}</button>
      </form>
    </section>
  );
}
