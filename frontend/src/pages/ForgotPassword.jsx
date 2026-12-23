import AuthLayout from "../components/layout/AuthLayout";
import ResetForm from "../components/auth/ResetForm";
import { Link } from "../router";

export default function ForgotPassword() {
  return (
    <AuthLayout>
      <div className="card">
        <h2 className="card__title">Forgot your password?</h2>
        <p className="card__sub">Enter your email and we'll send you a link to reset it.</p>
        <ResetForm />
        <p className="card__alt">Remembered it? <Link to="/login" className="link">Log in</Link></p>
      </div>
    </AuthLayout>
  );
}
