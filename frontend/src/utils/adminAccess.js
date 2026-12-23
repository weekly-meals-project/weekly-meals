const ADMIN_EMAIL = "adminmyweeklymeals@gmail.com";

export const adminEmails = () => [ADMIN_EMAIL];

export const isAdmin = (user, profile) =>
  Boolean(user) && (
    adminEmails().includes(String(user.email || "").toLowerCase())
    || user.role === "admin"
    || profile?.role === "admin"
  );
