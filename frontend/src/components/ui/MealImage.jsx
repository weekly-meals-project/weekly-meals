import { useEffect, useState } from "react";

const FALLBACK_ICON = { dessert: "🍰", starter: "🥗" };

// A meal photo with one fixed frame. Sizing comes from the parent class (for example lib-card__img or
// meal-image--thumb) and images are cropped with object-fit: cover. A missing or broken image shows a placeholder.
export default function MealImage({ src, alt = "", category = "", className = "" }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
    return (
      <div className={`meal-image meal-image--fallback ${className}`.trim()} role="img" aria-label={alt ? `No photo for ${alt}` : "No photo"}>
        <span aria-hidden="true">{FALLBACK_ICON[category] || "🍽️"}</span>
      </div>
    );
  }
  return (
    <div className={`meal-image ${className}`.trim()}>
      <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    </div>
  );
}
