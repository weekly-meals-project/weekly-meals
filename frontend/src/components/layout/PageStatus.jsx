import Button from "../ui/Button";
import Spinner from "../ui/Spinner";
import { useAuth } from "../../context/AuthContext";
import { logout } from "../../services/authService";

export function PageLoader() {
  return <main className="status"><Spinner dark size={28} /></main>;
}

// Shown when the profile cannot be read: never confused with "name missing", so there is no repeated name screen.
export function ProfileError() {
  const { retryProfile, profileErrorInfo } = useAuth();
  return (
    <main className="status">
      <div className="status__box">
        <h1>We couldn't load your profile</h1>
        <p>Check your connection and try again. If the problem continues, make sure the database rules are published.</p>
        {profileErrorInfo && <p className="status__detail">{profileErrorInfo}</p>}
        <div className="status__actions">
          <Button onClick={retryProfile}>Try again</Button>
          <Button variant="secondary" onClick={logout}>Log out</Button>
        </div>
      </div>
    </main>
  );
}

export function ConfigError() {
  return (
    <main className="status">
      <div className="status__box">
        <h1>Firebase is not configured</h1>
        <p>Copy <code>frontend/.env.example</code> to <code>frontend/.env</code>, fill in your Firebase web app values, then restart the development server.</p>
        <p>Setup instructions are in <code>FIREBASE_SETUP.md</code>.</p>
      </div>
    </main>
  );
}
