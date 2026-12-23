/** Avatar, name and membership date. The email address is intentionally not displayed. */
export default function ProfileSummary({ name, photoURL, since }) {
  return (
    <section className="card pf-summary">
      <div className="pf-avatar">
        {photoURL ? <img src={photoURL} alt="" referrerPolicy="no-referrer" /> : <span aria-hidden="true">{(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}</span>}
      </div>
      <h2>{name || "Your account"}</h2>
      {since && <p className="pf-summary__since">Member since {since}</p>}
    </section>
  );
}
