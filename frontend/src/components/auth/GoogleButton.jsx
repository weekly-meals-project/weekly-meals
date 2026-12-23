import Alert from "../ui/Alert";
import Button from "../ui/Button";
import { GoogleLogo } from "../ui/Icon";
import useAsync from "../../hooks/useAsync";
import { loginWithGoogle } from "../../services/authService";
import { useRouter } from "../../router";
import { isAdmin } from "../../utils/adminAccess";

export default function GoogleButton({ label }) {
  const { go } = useRouter();
  const { busy, error, run } = useAsync();
  const onClick = () => run(async () => { const user = await loginWithGoogle(); go(isAdmin(user) ? "/admin" : "/my-meals", { replace: true }); });
  return (
    <>
      <Button variant="secondary" full loading={busy} onClick={onClick}><GoogleLogo /> {label}</Button>
      <Alert type="error" className="alert--spaced">{error}</Alert>
    </>
  );
}
