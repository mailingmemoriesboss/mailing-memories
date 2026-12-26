export const singles = ["gratitude","in-the-hard-season","growth-and-pride","just-because","the-long-friendship"];
export const master = "complete-collection";
export const skus = [...singles,master];
export const singleCents = 999;
export const masterCents = 2499;
export function quote(sku: string, owned: string[]) {
  if (!skus.includes(sku)) throw new Error("Unknown book");
  const eligible = singles.filter(id => owned.includes(id));
  if (owned.includes(master) || owned.includes(sku)) return 0;
  return sku === master ? Math.max(0, masterCents - 500 * eligible.length) : singleCents;
}
export function accessFor(owned: string[]) {
  const eligible = singles.filter(id => owned.includes(id));
  return owned.includes(master) || eligible.length === singles.length ? skus : eligible;
}
