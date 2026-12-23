import { useEffect, useRef, useState } from "react";
import Alert from "../components/ui/Alert";
import Button from "../components/ui/Button";
import Icon from "../components/ui/Icon";
import CenteredCard from "../components/layout/CenteredCard";
import { useAuth } from "../context/AuthContext";
import useNow from "../hooks/useNow";
import { errorMessage, lastVerificationSent, logout, sendVerification } from "../services/authService";
import { useRouter } from "../router";

const COOLDOWN_S = 60;
const AUTO_SEND_AFTER_MS = 5 * 60 * 1000;

export default function VerifyEmail() {
  const { go } = useRouter();
  const { user, refreshUser } = useAuth();
  const now = useNow();
  const [note, setNote] = useState({ type: "", text: "" });
  const [busy, setBusy] = useState(false);
  const autoSent = useRef(false);
  const cooldown = Math.max(0, COOLDOWN_S - Math.floor((now - lastVerificationSent(user.uid)) / 1000));

  const send = async (silent = false) => {
    setBusy(true);
    try {
      await sendVerification(user);
      setNote({ type: "success", text: `Verification email sent to ${user.email}. Open the link inside, then come back here.` });
    } catch (e) { if (!silent) setNote({ type: "error", text: errorMessage(e) }); }
    setBusy(false);
  };
  const check = async (silent = false) => {
    if (!silent) { setBusy(true); setNote({ type: "", text: "" }); }
    try {
      const ok = await refreshUser();
      if (!ok && !silent) setNote({ type: "error", text: "Your email isn't verified yet. Open the link in the email we sent, or resend it if the link expired." });
    } catch (e) { if (!silent) setNote({ type: "error", text: errorMessage(e) }); }
    if (!silent) setBusy(false);
  };

  useEffect(() => { // one automatic email on arrival, unless one was sent recently (e.g. right after sign up)
    if (autoSent.current) return;
    autoSent.current = true;
    if (Date.now() - lastVerificationSent(user.uid) > AUTO_SEND_AFTER_MS) send(true);
  }, []);
  useEffect(() => { // quiet status check every 5 s and whenever the tab regains focus
    const timer = setInterval(() => check(true), 5000);
    const onFocus = () => check(true);
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(timer); window.removeEventListener("focus", onFocus); };
  }, []);

  return (
    <CenteredCard icon={<Icon name="mail" size={26} />} title="Check your inbox"
      subtitle={<>We sent a verification link to <b className="break">{user.email}</b>. Open it to activate your account.</>}>
      <Alert type={note.type || "info"}>{note.text}</Alert>
      <Button full size="lg" loading={busy} onClick={() => check(false)}>I've verified my email</Button>
      <Button full variant="secondary" className="btn--spaced" disabled={cooldown > 0} onClick={() => send(false)}>
        {cooldown > 0 ? `Resend email (${cooldown}s)` : "Resend verification email"}
      </Button>
      <p className="card__hint">Can't find it? Check your spam folder. The link expires after a while; if it no longer works, resend it.</p>
      <p className="card__alt"><button type="button" className="link-button" onClick={async () => { await logout(); go("/signup", { replace: true }); }}>Use a different email</button></p>
    </CenteredCard>
  );
}
