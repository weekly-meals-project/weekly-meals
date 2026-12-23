import { useState } from "react";
import Alert from "../../components/ui/Alert";
import Icon from "../../components/ui/Icon";
import Spinner from "../../components/ui/Spinner";
import useAdminDashboardData from "../../hooks/useAdminDashboardData";
import { mealCategoryLabel } from "../../data/mealCategories";

const formatDate = (value) => value
  ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value))
  : "Date unavailable";

export default function AdminOverview({ onNavigate }) {
  const { data, loading, error, retry } = useAdminDashboardData();
  const [selectedUserId, setSelectedUserId] = useState("");
  const shortcuts = [
    ["users", "Manage users", "users"],
    ["meals", "Manage meals", "meals"],
    ["categories", "Manage categories", "categories"],
    ["ingredients", "Manage ingredients", "ingredients"],
    ["tags", "Manage tags", "tags"],
    ["allergens", "Manage allergens", "allergens"],
  ];

  if (loading) {
    return <div className="ad-loading" role="status"><Spinner /> Loading current database totals...</div>;
  }
  if (error) {
    return <div className="ad-load-error"><Alert type="error">{error}</Alert><button type="button" className="btn btn--secondary" onClick={retry}>Retry</button></div>;
  }

  const stats = [
    { label: "Total Users", value: data.totalUsers, icon: "users", tone: "blue" },
    { label: "Total Meals", value: data.totalMeals, icon: "calendar", tone: "orange" },
    { label: "Total Categories", value: data.totalCategories, icon: "grid", tone: "green" },
    { label: "Total Ingredients", value: data.totalIngredients, icon: "leaf", tone: "green" },
    { label: "Total Tags", value: data.totalTags, icon: "star", tone: "purple" },
    { label: "Total Allergens", value: data.totalAllergens, icon: "alert", tone: "blue" },
  ];
  const recentUsers = data.recentUsers || [];
  const recentMeals = data.recentMeals || [];
  const selectedUser = data.users.find((user) => user.id === selectedUserId);
  const selectedUserMeals = data.meals.filter((meal) => meal.userId === selectedUserId);
  const selectedUserReviews = new Map();
  data.reviews
    .filter((review) => review.userId === selectedUserId)
    .forEach((review) => {
      if (!selectedUserReviews.has(review.mealId)) selectedUserReviews.set(review.mealId, review);
    });
  const referenceGroups = [
    { label: "Ingredients", target: "ingredients", scroll: true, items: data.ingredients.map((item) => ({ name: item.name, detail: `${item.count} ${item.count === 1 ? "meal" : "meals"}`, warn: item.allergens.length ? `Allergens: ${item.allergens.join(", ")}` : "" })) },
    { label: "Categories", target: "categories", items: data.categoryCounts.map((item) => ({ name: mealCategoryLabel(item.name), detail: `${item.count} meals` })) },
    { label: "Tags", target: "tags", items: data.tags.map((name) => ({ name })) },
    { label: "Allergens", target: "allergens", items: data.allergens.map((name) => ({ name })) },
  ];

  return (
    <>
      <div className="ad-tiles ad-tiles--3">
        {stats.map((stat) => (
          <div key={stat.label} className={`ad-tile ad-tile--${stat.tone}`}>
            <span className="ad-tile__icon"><Icon name={stat.icon} size={20} /></span>
            <div><b>{stat.value.toLocaleString()}</b><span>{stat.label}</span></div>
          </div>
        ))}
      </div>

      <section className="ad-panel">
        <header className="ad-panel__head">
          <div>
            <h2>Meal ratings &amp; comments</h2>
            <p className="ad-reviews__summary">
              {data.totalReviews} {data.totalReviews === 1 ? "rating" : "ratings"}
              {" · "}
              {data.averageRating == null ? "No ratings yet" : `${data.averageRating.toFixed(1)}/5 average`}
            </p>
          </div>
          <label className="ad-review-user">
            <span>Choose a user</span>
            <select value={selectedUserId} onChange={(event) => setSelectedUserId(event.target.value)}>
              <option value="">Select a user</option>
              {[...data.users].sort((a, b) => a.name.localeCompare(b.name)).map((user) => (
                <option key={user.id} value={user.id}>{user.name}{user.email && user.email !== user.name ? ` · ${user.email}` : ""}</option>
              ))}
            </select>
          </label>
        </header>
        {!selectedUserId ? (
          <p className="ad-empty-state">Choose a user to view their meals, ratings, and comments.</p>
        ) : !selectedUser ? (
          <p className="ad-empty-state">This user is no longer available.</p>
        ) : selectedUserMeals.length ? (
          <>
            <p className="ad-review-user__name">{selectedUser.name}{selectedUser.email ? ` · ${selectedUser.email}` : ""}</p>
            <ul className="ad-review-list">
              {selectedUserMeals.map((meal) => {
                const review = selectedUserReviews.get(meal.id);
                return (
                  <li key={meal.id} className="ad-review">
                    <div className="ad-review__top">
                      <div><b>{meal.name}</b><span>{meal.category}{meal.calories == null ? "" : ` · ${meal.calories} kcal`}{meal.proteinGrams == null ? "" : ` · ${meal.proteinGrams} g protein`}{meal.carbohydratesGrams == null ? "" : ` · ${meal.carbohydratesGrams} g glucides`}{meal.fatsGrams == null ? "" : ` · ${meal.fatsGrams} g lipides`}</span></div>
                      {review ? (
                        <span className="ad-review__rating" aria-label={`${review.rating} out of 5 stars`}>
                          {"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)} <b>{review.rating}/5</b>
                        </span>
                      ) : <span className="ad-review__unrated">Not rated</span>}
                    </div>
                    <p>{review?.comment || "No comment provided."}</p>
                    {review && <small>{formatDate(review.createdAt)}</small>}
                  </li>
                );
              })}
            </ul>
          </>
        ) : <p className="ad-empty-state">{selectedUser.name} has no meals yet.</p>}
      </section>

      <div className="ad-grid2">
        <section className="ad-panel">
          <header className="ad-panel__head"><h2>Recently registered users</h2><button className="link-button" type="button" onClick={() => onNavigate("users")}>View all</button></header>
          {recentUsers.length ? (
            <ul className="ad-recent-list">
              {recentUsers.map((user) => <li key={user.id}>
                <span className="ad-usercell__avatar">{(user.name || user.email || "?").split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</span>
                <div><b>{user.name || user.email}</b><span>{user.email}</span></div>
                <small>{formatDate(user.createdAt)}</small>
              </li>)}
            </ul>
          ) : <p className="ad-empty-state">No registered users were returned.</p>}
        </section>
        <section className="ad-panel">
          <header className="ad-panel__head"><h2>Recently added meals</h2><button className="link-button" type="button" onClick={() => onNavigate("meals")}>View all</button></header>
          {recentMeals.length ? (
            <ul className="ad-recent-list">
              {recentMeals.map((meal) => <li key={meal.id}>
                <span className="ad-mealcell__thumb">{meal.imageUrl ? <img src={meal.imageUrl} alt="" /> : "🍽️"}</span>
                <div>
                  <b>{meal.name}</b>
                  <span>{mealCategoryLabel(meal.category)} · {meal.calories == null ? "Calories not set" : `${meal.calories} kcal`}{meal.proteinGrams == null ? "" : ` · ${meal.proteinGrams} g protein`}{meal.carbohydratesGrams == null ? "" : ` · ${meal.carbohydratesGrams} g glucides`}{meal.fatsGrams == null ? "" : ` · ${meal.fatsGrams} g lipides`}</span>
                  <span className="ad-recent-meta">Tags: {meal.tags.length ? meal.tags.join(", ") : "—"} · Allergens: {meal.allergens.length ? meal.allergens.join(", ") : "—"}</span>
                </div>
                <small>{formatDate(meal.createdAt)}</small>
              </li>)}
            </ul>
          ) : <p className="ad-empty-state">No saved meals were returned.</p>}
        </section>
      </div>

      <section className="ad-panel">
        <header className="ad-panel__head"><h2>Ingredients, categories, tags &amp; allergens</h2></header>
        <div className="ad-reference-grid">
          {referenceGroups.map((group) => (
            <section className="ad-reference-group" key={group.target}>
              <header>
                <h3>{group.label} <span className="ad-count">{group.items.length}</span></h3>
                <button className="link-button" type="button" onClick={() => onNavigate(group.target)}>Manage</button>
              </header>
              {group.items.length ? (
                <div className={`ad-reference-items${group.scroll ? " ad-reference-items--scroll" : ""}`}>
                  {group.items.map((item) => <span className={`ad-chip${item.warn ? " ad-chip--warn" : ""}`} key={item.name} title={item.warn || undefined}>{item.name}{item.detail ? ` · ${item.detail}` : ""}</span>)}
                </div>
              ) : <p className="ad-empty-state">No saved {group.label.toLowerCase()}.</p>}
            </section>
          ))}
        </div>
      </section>

      <section className="ad-panel">
        <header className="ad-panel__head"><h2>Quick links</h2></header>
        <div className="ad-quicklinks">{shortcuts.map(([icon, label, target]) => <button key={target} type="button" onClick={() => onNavigate(target)}><Icon name={icon} size={18} />{label}<Icon name="arrow" size={15} /></button>)}</div>
      </section>
    </>
  );
}
