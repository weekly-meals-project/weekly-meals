import { useState } from "react";
import Button from "../ui/Button";
import ConfirmDialog from "../ui/ConfirmDialog";
import Icon from "../ui/Icon";
import useAsync from "../../hooks/useAsync";
import { useRouter } from "../../router";
import { deleteMyAccount, logout } from "../../services/authService";
import { useToast } from "../../context/ToastContext";

export default function AccountActions() {
  const { showToast } = useToast();
  const { go } = useRouter();
  const [confirming, setConfirming] = useState(false);
  const { busy, error, setError, run } = useAsync();
  const close = () => { setConfirming(false); setError(""); };
  return (
    <section className="account-actions account-actions--danger" aria-label="Danger zone">
      <h3>Danger zone</h3>
      <div className="account-actions__row">
        <Button variant="secondary" onClick={async () => { try { await logout(); showToast("You have been logged out.", "success"); go("/login", { replace: true }); } catch (failure) { showToast(failure.message || "Could not log out.", "error"); } }}><Icon name="logout" size={16} /> Log out</Button>
        <Button variant="danger-ghost" onClick={() => setConfirming(true)}><Icon name="trash" size={16} /> Delete my account</Button>
      </div>
      <ConfirmDialog open={confirming} danger busy={busy} error={error} title="Delete your account?" message="Your profile and all your data will be permanently deleted. This cannot be undone." confirmLabel="Delete account" onCancel={close}
        onConfirm={() => run(async () => { await deleteMyAccount(); setConfirming(false); showToast("Your account has been deleted.", "success"); go("/signup", { replace: true }); })} />
    </section>
  );
}
