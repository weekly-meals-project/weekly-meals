import { useState } from "react";
import Alert from "../ui/Alert";
import Button from "../ui/Button";
import TextField from "../ui/TextField";
import useAsync from "../../hooks/useAsync";
import { resetPassword } from "../../services/authService";
import { isEmail } from "../../utils/validators";

export default function ResetForm() {
  const { busy, error, run } = useAsync();
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    setSent(false);
    if (!isEmail(email)) return setFieldError("Enter a valid email address.");
    setFieldError("");
    run(async () => { await resetPassword(email); setSent(true); });
  };

  return (
    <form onSubmit={submit} noValidate>
      <Alert type="error">{error}</Alert>
      {sent && <Alert type="success">If an account exists for this email, a reset link is on its way. Check your inbox and spam folder.</Alert>}
      <TextField label="Email" icon="mail" type="email" autoComplete="email" inputMode="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} error={fieldError} />
      <Button type="submit" full size="lg" loading={busy} className="btn--spaced">Send reset link</Button>
    </form>
  );
}
