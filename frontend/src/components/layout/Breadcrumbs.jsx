import Icon from "../ui/Icon";
import { Link, useRouter } from "../../router";

/** trail: [{ label, to? }] — the last entry is the active page. Also renders the Retour / Back button. */
export default function Breadcrumbs({ trail = [] }) {
  const { back } = useRouter();
  return (
    <div className="crumbs">
      <div className="crumbs__inner container">
        <nav className="crumbs__path" aria-label="Breadcrumb">
          <ol>
            {trail.map((item, index) => {
              const last = index === trail.length - 1;
              return (
                <li key={`${item.label}-${index}`}>
                  {item.to && !last ? <Link to={item.to}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}
                </li>
              );
            })}
          </ol>
        </nav>
        <button type="button" className="crumbs__back" onClick={back}>
          <Icon name="arrowLeft" size={15} /> Back
        </button>
      </div>
    </div>
  );
}
