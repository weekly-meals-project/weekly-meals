import { useId, useState } from "react";
import Icon from "./Icon";

/** Labelled input with optional leading icon, inline error/hint and automatic show/hide for passwords. */
export default function TextField({ label, labelAction, icon, error, hint, type = "text", id, className = "", ...input }) {
  const autoId = useId();
  const fieldId = id || autoId;
  const msgId = `${fieldId}-msg`;
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  return (
    <div className={`field ${className}`}>
      <div className="field__head">
        <label htmlFor={fieldId}>{label}</label>
        {labelAction}
      </div>
      <div className={`field__control${error ? " is-invalid" : ""}`}>
        {icon && <Icon name={icon} size={16} className="field__icon" />}
        <input id={fieldId} type={isPassword && shown ? "text" : type} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? msgId : undefined} {...input} />
        {isPassword && (
          <button type="button" className="field__toggle" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown}>
            <Icon name={shown ? "eyeOff" : "eye"} />
          </button>
        )}
      </div>
      {error ? <p id={msgId} className="field__msg field__msg--error" role="alert">{error}</p> : hint && <p id={msgId} className="field__msg">{hint}</p>}
    </div>
  );
}
