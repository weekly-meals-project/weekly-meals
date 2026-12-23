import logo from "../../assets/logo.png";
import { Link } from "../../router";
import { useAuth } from "../../context/AuthContext";
import { navLinksFor } from "./Navbar";

export default function Footer() {
  const { user } = useAuth();
  return (
    <footer className="footer">
      <div className="footer__inner container">
        <div className="footer__brand">
          <span className="footer__logo"><img src={logo} alt="My Weekly Meals" /></span>
          <p>Plan your meals. Enjoy your week.</p>
        </div>
        <nav className="footer__links" aria-label="Footer">
          {navLinksFor(user).map(({ to, label }) => <Link key={to} to={to}>{label}</Link>)}
        </nav>
        <p className="footer__copy">© 2026 My Weekly Meals</p>
      </div>
    </footer>
  );
}
