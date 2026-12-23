import Spinner from "./Spinner";

/** variant: primary | secondary | ghost | danger-ghost · size: md | lg */
export default function Button({ variant = "primary", size = "md", full = false, loading = false, disabled, className = "", children, type = "button", ...rest }) {
  const cls = ["btn", `btn--${variant}`, size === "lg" && "btn--lg", full && "btn--full", className].filter(Boolean).join(" ");
  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Spinner dark={variant !== "primary"} /> : children}
    </button>
  );
}
