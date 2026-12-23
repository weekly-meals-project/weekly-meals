import { useState } from "react";
import Alert from "../ui/Alert";
import Button from "../ui/Button";
import Checkbox from "../ui/Checkbox";
import TextField from "../ui/TextField";
import useAsync from "../../hooks/useAsync";
import { useRouter } from "../../router";
import { registerWithEmail } from "../../services/authService";
import { isValidName } from "../../utils/profile";
import { isEmail, isStrongEnough, MIN_PASSWORD } from "../../utils/validators";

export default function SignupForm() {
  const { go } = useRouter();
  const { busy, error, run } = useAsync();
  const [v, setV] = useState({ name: "", email: "", password: "", confirm: "", agree: false });
  const [errs, setErrs] = useState({});
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    const x = {};
    if (!isValidName(v.name)) x.name = "Please enter your full name (at least 2 characters).";
    if (!isEmail(v.email)) x.email = "Enter a valid email address.";
    if (!isStrongEnough(v.password)) x.password = `Password must be at least ${MIN_PASSWORD} characters.`;
    if (v.confirm !== v.password) x.confirm = "Passwords do not match.";
    if (!v.agree) x.agree = "Please accept the terms to continue.";
    setErrs(x);
    if (Object.keys(x).length) return;
    run(async () => { await registerWithEmail({ name: v.name, email: v.email.trim(), password: v.password }); go("/", { replace: true }); });
  };

  return (
    <form onSubmit={submit} noValidate>
      <Alert type="error">{error}</Alert>
      <TextField label="Full name" icon="user" autoComplete="name" placeholder="e.g. Sarah Jenkins" value={v.name} onChange={set("name")} error={errs.name} maxLength={80} />
      <TextField label="Email" icon="mail" type="email" autoComplete="email" inputMode="email" placeholder="name@example.com" value={v.email} onChange={set("email")} error={errs.email} />
      <TextField label="Password" icon="lock" type="password" autoComplete="new-password" placeholder={`At least ${MIN_PASSWORD} characters`} value={v.password} onChange={set("password")} error={errs.password} />
      <TextField label="Confirm password" icon="shield" type="password" autoComplete="new-password" placeholder="Repeat your password" value={v.confirm} onChange={set("confirm")} error={errs.confirm} />
      <Checkbox checked={v.agree} onChange={set("agree")} error={errs.agree}>I agree to the Terms of Service and Privacy Policy</Checkbox>
      <Button type="submit" full size="lg" loading={busy}>Create account</Button>
    </form>
  );
}
