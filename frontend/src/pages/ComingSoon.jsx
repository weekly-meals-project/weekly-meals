import Icon from "../components/ui/Icon";

/** Placeholder screen for member pages whose TP5 task is not implemented yet (navigation wired first). */
export default function ComingSoon({ title, description, icon = "grid" }) {
  return (
    <main className="container coming-soon">
      <div className="card card--narrow">
        <span className="card__icon"><Icon name={icon} size={22} /></span>
        <h1 className="card__title">{title}</h1>
        <p className="card__sub">{description}</p>
      </div>
    </main>
  );
}

export const COMING_SOON_PAGES = {
  "/group": {
    title: "My group",
    icon: "users",
    description: "Group management is a separate TP5 task; the navigation entry is already wired.",
  },
};
