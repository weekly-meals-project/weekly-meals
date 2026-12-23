import { useId } from "react";

export default function Checkbox({ children, error, ...input }) {
  const id = useId();
  return (
    <div className="check-wrap">
      <label className="check" htmlFor={id}>
        <input id={id} type="checkbox" {...input} />
        <span>{children}</span>
      </label>
      {error && <p className="field__msg field__msg--error" role="alert">{error}</p>}
    </div>
  );
}
