import { useAuth } from "../context/AuthContext";
import { Link } from "../router";
import Icon from "../components/ui/Icon";

const STEPS = [
  { title: "Add your meals", text: "Start from a ready-made library or create your own: name, category, ingredients." },
  { title: "Plan the week", text: "Place a starter, a main and a dessert at lunch or dinner, for one day or several at once." },
  { title: "Print and enjoy", text: "Check the weekly calendar, then export the menu as a PDF or an image for the fridge." },
];

const FEATURES = [
  { icon: "calendar", title: "Weekly menu", text: "Seven days, lunch and dinner, with a starter, a main and a dessert in every slot." },
  { icon: "grid", title: "Random mode", text: "Generate a whole random week, then regenerate a single slot or lock it so it never changes." },
  { icon: "cart", title: "Shopping list", text: "Ingredients grouped by aisle with a checkbox per item and a 2, 4 or 6 people selector." },
  { icon: "share", title: "Share & print", text: "A read-only link anyone can open without an account, plus a printer-friendly menu." },
];

// Fictional menu snapshot shown on the landing page ("aperçu du menu de la semaine").
const PREVIEW = {
  slots: [["Lunch", "sun"], ["Dinner", "moon"]],
  days: [
    { name: "Mon", meals: [["Tomato salad", "Ratatouille", "Fruit tart"], ["—", "Lentil curry", "—"]] },
    { name: "Tue", meals: [["Celery remoulade", "Roast chicken", "Yogurt cake"], ["—", "Pasta carbonara", "—"]] },
    { name: "Wed", meals: [["Melon slices", "Moules-frites", "—"], ["—", "Vegetable soup", "Cheese toasts"]] },
    { name: "Thu", meals: [["—", "Couscous royal", "—"], ["Salad bites", "Baked salmon", "Poached pear"]] },
    { name: "Fri", meals: [["Quiche lorraine", "—", "—"], ["—", "Homemade burger", "Brownie"]] },
    { name: "Sat", meals: [["—", "Pizza margherita", "—"], ["Gratin amuse-bouche", "Beef bourguignon", "Crème brûlée"]] },
    { name: "Sun", meals: [["Stuffed eggs", "Sunday roast", "Apple pie"], ["—", "Soup & sandwiches", "—"]] },
  ],
};

export default function Home() {
  const { user } = useAuth();
  return (
    <main>
      <section className="hero hero--photo">
        <div className="hero__inner container">
          <div className="hero__copy">
            <p className="eyebrow">Plan · Eat · Enjoy</p>
            <h1>
              Your weekly meals,
              <span>
                made easy.
                <svg className="hero__spark" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M5 9l7 3M19 3l-2 8M28 15l-8 2" /></svg>
              </span>
            </h1>
            <p className="hero__lead">Add your favorite meals and let us build a weekly plan with lunch and dinner. Save time, eat better, live easier.</p>
            <div className="hero__cta">
              {user ? (
                <Link to="/profile" className="btn btn--primary btn--lg"><Icon name="plus" size={18} /> Go to my account</Link>
              ) : (
                <>
                  {/* TP5 - Landing page: explicit login and signup buttons. */}
                  <Link to="/signup" className="btn btn--primary btn--lg">Sign up <Icon name="arrow" size={18} /></Link>
                  <Link to="/login" className="btn btn--secondary btn--lg">Log in <Icon name="arrow" size={18} /></Link>
                </>
              )}
              <Link to="/#how" className="btn btn--ghost btn--lg">How it works <Icon name="arrow" size={18} /></Link>
            </div>
          </div>
        </div>
      </section>

      <section id="how" className="how">
        <div className="container">
          <h2>How it works</h2>
          <ol className="how__list">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="how__num" aria-hidden="true">{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="features" className="features">
        <div className="container">
          <h2>Main features</h2>
          <div className="features__grid">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="features__card">
                <span className="features__icon" aria-hidden="true"><Icon name={feature.icon} size={20} /></span>
                <h3>{feature.title}</h3>
                <p>{feature.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="preview">
        <div className="container">
          <h2>Weekly menu preview</h2>
          <p className="preview__lead">A glimpse of what your week looks like — seven days, lunch and dinner, three courses per slot.</p>
          <div className="preview__grid" aria-label="Example weekly menu (illustration)">
            {PREVIEW.days.map((day) => (
              <div key={day.name} className="preview__day">
                <h3>{day.name}</h3>
                {PREVIEW.slots.map(([slotLabel, slotIcon], slotIndex) => (
                  <div key={slotLabel} className="preview__slot">
                    <span className="preview__slotlabel"><Icon name={slotIcon} size={12} /> {slotLabel}</span>
                    {day.meals[slotIndex].map((course, courseIndex) => (
                      <span
                        key={`${slotLabel}-${courseIndex}`}
                        className={`preview__course${course === "—" ? " is-empty" : ""}`}
                        data-course={["starter", "main", "dessert"][courseIndex]}
                      >
                        {course === "—" ? "Not planned" : course}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <p className="preview__cta">
            {user ? <Link to="/calendar" className="btn btn--primary">Open my menu</Link>
              : <><Link to="/signup" className="btn btn--primary">Sign up</Link></>}
          </p>
        </div>
      </section>
    </main>
  );
}
