import Alert from "../../components/ui/Alert";
import Icon from "../../components/ui/Icon";
import Spinner from "../../components/ui/Spinner";
import useAdminDashboardData from "../../hooks/useAdminDashboardData";
import { mealCategoryLabel } from "../../data/mealCategories";

export default function AdminAnalytics() {
  const { data, loading, error, retry } = useAdminDashboardData();

  if (loading) return <div className="ad-loading" role="status"><Spinner /> Loading current database totals...</div>;
  if (error) return <div className="ad-load-error"><Alert type="error">{error}</Alert><button type="button" className="btn btn--secondary" onClick={retry}>Retry</button></div>;

  const categories = data.categoryCounts.filter((category) => category.count > 0);
  return (
    <>
      <div className="ad-tiles ad-tiles--3">
        {[
          ["Total Users", data.totalUsers, "users"],
          ["Total Meals", data.totalMeals, "calendar"],
          ["Total Categories", data.totalCategories, "grid"],
        ].map(([label, value, icon]) => (
          <div key={label} className="ad-tile ad-tile--blue">
            <span className="ad-tile__icon"><Icon name={icon} size={20} /></span>
            <div><b>{value.toLocaleString()}</b><span>{label}</span></div>
          </div>
        ))}
      </div>
      <section className="ad-panel">
        <header className="ad-panel__head"><h2>Meals by saved category</h2></header>
        {categories.length ? (
          <ul className="ad-category-counts">
            {categories.map((category) => {
              const share = data.totalMeals ? Math.round((category.count / data.totalMeals) * 100) : 0;
              return <li key={category.name}>
                <div><b>{mealCategoryLabel(category.name)}</b><span>{category.count.toLocaleString()} meals · {share}%</span></div>
                <div className="ad-progress"><i style={{ width: `${share}%` }} /></div>
              </li>;
            })}
          </ul>
        ) : <p className="ad-empty-state">No saved meals have a category yet.</p>}
        <p className="ad-local-note">Counts reflect records currently stored in the meals collection. No trend estimates are shown.</p>
      </section>
    </>
  );
}
