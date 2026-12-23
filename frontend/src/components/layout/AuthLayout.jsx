import Icon from "../ui/Icon";

const CHIPS = [
  { icon: "calendar", label: "Plan Your Meals" },
  { icon: "utensils", label: "Discover Recipes" },
  { icon: "heart", label: "Eat Healthier" },
];

/** Shell for Login / Sign up / Forgot password: welcome text on the left, glass form card on the right, kitchen photo behind. */
export default function AuthLayout({ children }) {
  return (
    <main className="auth auth--photo">
      <div className="auth__inner container">
        <section className="auth__aside" aria-label="Welcome">
          <p className="auth__tag"><Icon name="heart" size={14} /> A happier week starts here</p>
          <h1>Welcome to your little <span>food corner.</span></h1>
          <p className="auth__lead">Plan your week, save your favorite recipes, and make mealtime simpler, healthier, and full of joy.</p>
          <ul className="auth__chips">
            {CHIPS.map((chip) => (
              <li key={chip.label}>
                <span className="auth__chip-icon" aria-hidden="true"><Icon name={chip.icon} size={18} /></span>
                {chip.label}
              </li>
            ))}
          </ul>
        </section>
        <div className="auth__panel">{children}</div>
      </div>
      <svg className="auth__wave" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 66C240 112 480 22 720 54s480 56 720-14v80H0z" /></svg>
    </main>
  );
}
