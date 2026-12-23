import { useState } from "react";
import Alert from "../ui/Alert";
import Button from "../ui/Button";
import TextField from "../ui/TextField";
import useAsync from "../../hooks/useAsync";
import { changePassword } from "../../services/authService";
import { isStrongEnough, MIN_PASSWORD } from "../../utils/validators";
import { useToast } from "../../context/ToastContext";

const EMPTY = { current: "", next: "", confirm: "" };

export default function PasswordForm() {
  const { showToast } = useToast();
  const { busy, error, run, setError } = useAsync();
  const [v, setV] = useState(EMPTY);
  const [errs, setErrs] = useState({});
  const [done, setDone] = useState(false);
  const set = (k) => (e) => { setV((s) => ({ ...s, [k]: e.target.value })); setDone(false); };

  const submit = (e) => {
    e.preventDefault();
    const x = {};
    if (!v.current) x.current = "Enter your current password.";
    if (!isStrongEnough(v.next)) x.next = `Password must be at least ${MIN_PASSWORD} characters.`;
    if (v.confirm !== v.next) x.confirm = "Passwords do not match.";
    setErrs(x); setDone(false); setError("");
    if (Object.keys(x).length) {
      showToast(Object.values(x)[0], "error");
      return;
    }
    run(async () => { await changePassword(v.current, v.next); setV(EMPTY); setDone(true); showToast("Your password has been updated.", "success"); });
  };

  return (
    <form onSubmit={submit} noValidate>
      <h2 className="panel__title">Password</h2>
      <p className="panel__sub">Choose a strong password to keep your account safe.</p>
      <Alert type="error">{error}</Alert>
      {done && <Alert type="success">Your password has been updated.</Alert>}
      <TextField label="Current password" icon="lock" type="password" autoComplete="current-password" value={v.current} onChange={set("current")} error={errs.current} />
      <TextField label="New password" icon="lock" type="password" autoComplete="new-password" value={v.next} onChange={set("next")} error={errs.next} hint={`At least ${MIN_PASSWORD} characters`} />
      <TextField label="Confirm new password" icon="shield" type="password" autoComplete="new-password" value={v.confirm} onChange={set("confirm")} error={errs.confirm} />
      <div className="panel__actions"><Button type="submit" loading={busy}>Update password</Button></div>
    </form>
  );
}
