import { useState } from "react";
import AuthLayout from "../components/layout/AuthLayout";
import GoogleButton from "../components/auth/GoogleButton";
import LoginForm from "../components/auth/LoginForm";
import ModeTabs from "../components/auth/ModeTabs";
import Alert from "../components/ui/Alert";
import SignupForm from "../components/auth/SignupForm";
import { Link, useRouter } from "../router";
import { consumeSessionExpired } from "../utils/session";

const COPY = {
  login: { title: "Welcome back", sub: "Log in to plan your week.", google: "Continue with Google" },
  signup: { title: "Create your account", sub: "Join and start planning your meals.", google: "Sign up with Google" },
};

/** One component for /login and /signup so the card can animate between the two modes. */
export default function AuthPage() {
  const { path } = useRouter();
  const mode = path.startsWith("/signup") ? "signup" : "login";
  const c = COPY[mode];
  // TP5: the flag is set by App.jsx when the simulated session expires; read it once, never again.
  const [sessionExpired] = useState(() => consumeSessionExpired());
  return (
    <AuthLayout>
      <div className="card">
        <ModeTabs mode={mode} />
        <div key={mode} className={`slide-${mode}`}>
          {sessionExpired && <Alert type="warning">Votre session a expiré. Veuillez vous reconnecter.</Alert>}
          <h2 className="card__title">{c.title}</h2>
          <p className="card__sub">{c.sub}</p>
          {mode === "signup" ? <SignupForm /> : <LoginForm />}
          <div className="divider">or</div>
          <GoogleButton label={c.google} />
          <p className="card__alt">
            {mode === "signup" ? <>Already have an account? <Link to="/login" className="link">Log in</Link></> : <>New here? <Link to="/signup" className="link">Create an account</Link></>}
          </p>
        </div>
      </div>
    </AuthLayout>
  );
}
