import Icon from "./Icon";

/** type: error | success | warning | info */
export default function Alert({ type = "info", children, className = "" }) {
  if (!children) return null;
  const icons = { error: "alert", warning: "alert", success: "check", info: "bell" };
  return (
    <div className={`alert alert--${type} ${className}`} role={type === "error" ? "alert" : "status"}>
      <Icon name={icons[type] || icons.info} size={18} />
      <span>{children}</span>
    </div>
  );
}
