import { useState } from "react";
import Alert from "../ui/Alert";
import Button from "../ui/Button";
import Checkbox from "../ui/Checkbox";
import TextField from "../ui/TextField";
import Icon from "../ui/Icon";
import useAsync from "../../hooks/useAsync";
import { Link, useRouter } from "../../router";
import { loginWithEmail } from "../../services/authService";
import { isEmail } from "../../utils/validators";
import { isAdmin } from "../../utils/adminAccess";

export default function LoginForm() {
  const { go } = useRouter();
  const { busy, error, run } = useAsync();
  const [v, setV] = useState({ email: "", password: "", remember: true });
  const [errs, setErrs] = useState({});
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    const x = {};
    if (!isEmail(v.email)) x.email = "Enter a valid email address.";
    if (!v.password) x.password = "Enter your password.";
    setErrs(x);
    if (Object.keys(x).length) return;
    run(async () => { const user = await loginWithEmail({ email: v.email.trim(), password: v.password, remember: v.remember }); go(isAdmin(user) ? "/admin" : "/my-meals", { replace: true }); });
  };

  return (
    <form onSubmit={submit} noValidate>
      <Alert type="error">{error}</Alert>
      <TextField label="Email" icon="mail" type="email" autoComplete="email" inputMode="email" placeholder="name@example.com" value={v.email} onChange={set("email")} error={errs.email} />
      <TextField label="Password" icon="lock" type="password" autoComplete="current-password" value={v.password} onChange={set("password")} error={errs.password}
        labelAction={<Link to="/forgot-password" className="link">Forgot password?</Link>} />
      <Checkbox checked={v.remember} onChange={set("remember")}>Keep me signed in on this device</Checkbox>
      <Button type="submit" full size="lg" loading={busy}><Icon name="login" size={18} /> Log in</Button>
    </form>
  );
}
