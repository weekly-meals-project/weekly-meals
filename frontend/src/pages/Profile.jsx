import { useState } from "react";
import AccountActions from "../components/profile/AccountActions";
import ActivityPanel from "../components/profile/ActivityPanel";
import PasswordForm from "../components/profile/PasswordForm";
import PersonalInfoForm from "../components/profile/PersonalInfoForm";
import ProfileHeader from "../components/profile/ProfileHeader";
import ProfileSummary from "../components/profile/ProfileSummary";
import Icon from "../components/ui/Icon";
import { useAuth } from "../context/AuthContext";
import { profileName } from "../utils/profile";
import { isAdmin } from "../utils/adminAccess";

export default function Profile() {
  const { user, profile } = useAuth();
  const [tab, setTab] = useState("info");
  const name = profileName(profile) || user.displayName || "";
  const admin = isAdmin(user, profile);
  const hasPassword = user.providerData.some((p) => p.providerId === "password"); // Google-only accounts have none
  const since = profile?.createdAt?.toDate?.().toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const tabs = [
    { id: "info", label: "Personal information", icon: "user" },
    ...(hasPassword ? [{ id: "password", label: "Password", icon: "lock" }] : []),
    ...(!admin ? [{ id: "activity", label: "My activity", icon: "chart" }] : []),
  ];

  return (
    <main className="profile container">
      <ProfileHeader user={user} profile={profile} since={since} />
      <div className="profile__grid">
        <aside className="profile__side">
          <ProfileSummary name={name} photoURL={profile?.photoURL || user.photoURL} since={since} />
          <nav className="pf-tabs" aria-label="Profile sections">
            {tabs.map((t) => (
              <button key={t.id} type="button" className={tab === t.id ? "is-on" : ""} aria-current={tab === t.id ? "true" : undefined} onClick={() => setTab(t.id)}>
                <Icon name={t.icon} size={17} />{t.label}
              </button>
            ))}
          </nav>
        </aside>
        <div className="profile__main">
          <section className="card panel">
            {tab === "info" && <PersonalInfoForm user={user} savedName={name} savedPhotoURL={profile?.photoURL || user.photoURL || ""} />}
            {tab === "password" && hasPassword && <PasswordForm />}
            {tab === "activity" && <ActivityPanel uid={user.uid} />}
          </section>
          <AccountActions />
        </div>
      </div>
    </main>
  );
}
