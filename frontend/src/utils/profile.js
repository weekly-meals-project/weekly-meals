// Pure helpers shared by the UI and the route guard.
export const profileName = (p) => String(p?.displayName ?? p?.name ?? "").trim(); // `name` = legacy field of older documents
export const isValidName = (n) => { const t = String(n || "").trim(); return t.length >= 2 && t.length <= 80; };
// A profile is complete as soon as it holds a valid name. (The `profileCompleted` flag is informational and is
// repaired automatically, so a user with a name is never asked for it again.)
export const isProfileComplete = (p) => !!p && isValidName(profileName(p));
