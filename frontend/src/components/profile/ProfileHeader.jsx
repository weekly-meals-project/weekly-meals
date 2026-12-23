// Profile header: banner, large avatar, identity (name, email, verified badge), provider chip,
// membership date and a profile-completeness meter.

import Icon from "../ui/Icon";
import { profileName, isValidName } from "../../utils/profile";

const providerLabel = (user) => {
  const ids = (user?.providerData || []).map((p) => p.providerId || "");
  if (ids.some((id) => id.includes("google"))) return "Signed up with Google";
  if (ids.some((id) => id.includes("password"))) return "Email & password";
  return "";
};

export default function ProfileHeader({ user, profile, since }) {
  const name = profileName(profile) || user?.displayName || "Your profile";
  const photoURL = profile?.photoURL || user?.photoURL || "";
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
  const provider = providerLabel(user);

  const checks = [
    { ok: isValidName(profileName(profile)), label: "your name" },
    { ok: Boolean(photoURL), label: "a profile photo" },
    { ok: Boolean(user?.emailVerified), label: "email verification" },
  ];
  const percent = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  const missing = checks.find((c) => !c.ok);

  return (
    <section className="card ph" aria-label="Profile overview">
      <div className="ph__banner" aria-hidden="true" />
      <div className="ph__row">
        <span className="ph__avatar">
          {photoURL ? <img src={photoURL} alt="" referrerPolicy="no-referrer" /> : <span aria-hidden="true">{initials}</span>}
        </span>
        <div className="ph__id">
          <h1>{name}</h1>
          <p className="ph__email">
            <Icon name="mail" size={15} />
            <span>{user?.email}</span>
            {user?.emailVerified && (
              <span className="ph__badge"><Icon name="check" size={12} /> Verified</span>
            )}
          </p>
          <p className="ph__meta">
            {provider && <span className="ph__chip">{provider}</span>}
            {since && <span className="ph__chip">Member since {since}</span>}
          </p>
        </div>
        <div className="ph__complete">
          <div
            className="ph__meter"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Profile completeness"
          >
            <span style={{ width: `${percent}%` }} />
          </div>
          <p>
            Profile {percent}% complete
            {missing ? <> — add {missing.label}</> : " — all set!"}
          </p>
        </div>
      </div>
    </section>
  );
}
