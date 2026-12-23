import { useState } from "react";
import Alert from "../components/ui/Alert";
import Button from "../components/ui/Button";
import TextField from "../components/ui/TextField";
import CenteredCard from "../components/layout/CenteredCard";
import { useAuth } from "../context/AuthContext";
import useAsync from "../hooks/useAsync";
import { useRouter } from "../router";
import { logout } from "../services/authService";
import { completeProfile } from "../services/userService";
import { isValidName, profileName } from "../utils/profile";
import { useToast } from "../context/ToastContext";

// Only reached when no valid name exists anywhere (neither Firestore nor the sign-in provider).
export default function CompleteProfile() {
  const { showToast } = useToast();
  const { go } = useRouter();
  const { user, profile } = useAuth();
  const { busy, error, run } = useAsync();
  const [name, setName] = useState(profileName(profile) || user.displayName || "");
  const [fieldError, setFieldError] = useState("");

  const submit = (e) => {
    e.preventDefault();
    if (!isValidName(name)) {
      const message = "Please enter your full name (2 to 80 characters).";
      setFieldError(message);
      showToast(message, "error");
      return;
    }
    setFieldError("");
    run(async () => { await completeProfile(user, name); showToast("Your profile has been completed.", "success"); go("/", { replace: true }); });
  };

  return (
    <CenteredCard as="form" onSubmit={submit} noValidate title="Welcome to My Weekly Meals" subtitle="One last step: tell us your name so we can personalize your account.">
      <Alert type="error">{error}</Alert>
      <TextField label="Full name" icon="user" autoComplete="name" autoFocus maxLength={80} placeholder="e.g. Sarah Jenkins" value={name} onChange={(e) => setName(e.target.value)} error={fieldError} />
      <Button type="submit" full size="lg" loading={busy} className="btn--spaced">Continue</Button>
      <p className="card__alt"><button type="button" className="link-button" onClick={async () => { await logout(); go("/login", { replace: true }); }}>Log out</button></p>
    </CenteredCard>
  );
}
