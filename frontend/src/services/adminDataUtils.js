export function relationNames(values, ids, references) {
  const byId = new Map(references.map((item) => [item.id, item.name]).filter(([, name]) => name));
  const names = (Array.isArray(values) ? values : values ? [values] : [])
    .map((item) => {
      if (typeof item === "string") return byId.get(item) || item;
      return item?.name || byId.get(item?.id || item?.tagId || item?.allergenId || "") || "";
    })
    .filter(Boolean);

  (Array.isArray(ids) ? ids : ids ? [ids] : []).forEach((id) => {
    const name = byId.get(id);
    if (name) names.push(name);
  });
  return [...new Set(names)];
}
