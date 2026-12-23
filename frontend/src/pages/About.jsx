// "About" page (public): the project, its features, the team and the technologies.

import { Link } from "../router";
import Icon from "../components/ui/Icon";

const FEATURES = [
  { icon: "user", title: "User accounts", text: "Sign up, sign in, verify your email and personalize your profile. Everyone only sees their own data." },
  { icon: "plus", title: "Meal management", text: "Add, edit and delete meals with a name, category, description, ingredients and an image." },
  { icon: "calendar", title: "Weekly planning", text: "A calendar of 7 days × 2 meals (lunch, dinner) with up to 3 dishes per meal: starter, main and dessert." },
  { icon: "check", title: "Ratings & comments", text: "Rate your meals from 1 to 5 stars and keep your impressions for the weeks to come." },
  { icon: "clock", title: "Meal history", text: "Look back at the menus you already planned, so you never repeat the same week twice." },
  { icon: "download", title: "Menu export", text: "Export the weekly menu as a PDF or an image, ready to print for the kitchen." },
];

const TEAM = [
  { name: "Fassih Mustapha", role: "Project Manager" },
  { name: "Hammoumi Moussa", role: "Developer" },
  { name: "Ouraou Anis", role: "Developer" },
  { name: "Ouafi Abderrahmen", role: "Developer" },
];

export default function About() {
  return (
    <main className="about">
      <section className="about__hero">
        <div className="container">
          <p className="eyebrow">UNITY-4 · My Weekly Meals</p>
          <h1>About the project</h1>
          <p className="about__lead">
            My Weekly Meals helps everyone plan their lunches and dinners for the whole week. No more
            repeated meals or last-minute hesitation: pick your dishes, place them in the calendar
            and export your menu.
          </p>
        </div>
      </section>

      <section className="about__section container" aria-labelledby="about-mission">
        <h2 id="about-mission">Our mission</h2>
        <div className="about__cols">
          <p>
            Many people do not have enough time to decide what to cook every day. Planning happens in
            their heads or on paper, which leads to repeated meals and forgotten family opinions. My
            Weekly Meals replaces that paper notebook with a simple web application that works on
            computers, tablets and phones, with nothing to install.
          </p>
          <p>
            The weekly menu appears as a calendar: each meal category (starter, main, dessert) has
            its own color and the week starts on Monday. Your meals, ratings and comments are saved
            between sessions, and every user can only access their own data.
          </p>
        </div>
      </section>

      <section className="about__section container" aria-labelledby="about-features">
        <h2 id="about-features">What the application can do</h2>
        <ul className="about__features">
          {FEATURES.map((f) => (
            <li key={f.title} className="card">
              <span className="card__icon" aria-hidden="true"><Icon name={f.icon} size={22} /></span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </li>
          ))}
        </ul>
        <p className="about__note">
          Ready to try it? <Link to="/signup" className="link">Create your account</Link>, add your
          dishes in <Link to="/my-meals" className="link">My Meals</Link>, then plan them in the{" "}
          <Link to="/calendar" className="link">calendar</Link>.
        </p>
      </section>

      <section className="about__section about__section--alt container" aria-labelledby="about-team">
        <h2 id="about-team">The UNITY-4 team</h2>
        <ul className="about__team">
          {TEAM.map((m) => (
            <li key={m.name}>
              <span className="about__avatar" aria-hidden="true">{m.name.charAt(0)}</span>
              <div>
                <h3>{m.name}</h3>
                <p>{m.role}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="about__section container" aria-labelledby="about-tech">
        <h2 id="about-tech">Under the hood</h2>
        <ul className="about__tech">
          <li><strong>React</strong> — reactive UI, with a tiny home-made router and no extra dependency.</li>
          <li><strong>Firebase</strong> — authentication (email, Google) and the real-time Firestore database.</li>
          <li><strong>Express</strong> — a backend API for operations that must stay server-side.</li>
          <li><strong>Cloudinary</strong> — hosting for meal images.</li>
          <li><strong>Vite</strong> — frontend tooling and production build.</li>
        </ul>
        <p className="about__note">
          The Firestore security rules guarantee that each user only accesses their own data, and
          passwords are never stored in plain text.
        </p>
      </section>
    </main>
  );
}
