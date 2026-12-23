/** Narrow centered card used by the verification and profile-completion screens. */
export default function CenteredCard({ title, subtitle, icon, children, as: Tag = "div", ...rest }) {
  return (
    <main className="centered">
      <Tag className="card card--narrow" {...rest}>
        {icon && <div className="card__icon">{icon}</div>}
        <h1 className="card__title">{title}</h1>
        {subtitle && <p className="card__sub">{subtitle}</p>}
        {children}
      </Tag>
    </main>
  );
}
