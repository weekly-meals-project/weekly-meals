import Alert from "./Alert";
import Icon from "./Icon";

/** One toast: coloured alert + manual close button. The exit animation is driven by `toast.leaving`. */
export default function ToastItem({ toast, onDismiss }) {
  return (
    <div className={`toast toast--${toast.type}${toast.leaving ? " is-leaving" : ""}`}>
      <Alert type={toast.type} className="toast__alert">{toast.text}</Alert>
      <button type="button" className="toast__close" onClick={() => onDismiss(toast.id)} aria-label="Close notification">
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}
