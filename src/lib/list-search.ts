import type { ListItemDTO } from "./types";

/** Matches a list row by Tamil, Tanglish or English name, category or shop. */
export function matchesListQuery(item: ListItemDTO, query: string): boolean {
  const trimmed = query.trim();
  const needle = trimmed.toLowerCase();
  if (!needle) return true;
  return (
    item.nameEn.toLowerCase().includes(needle) ||
    item.nameTa.includes(trimmed) ||
    (item.nameTl ?? "").toLowerCase().includes(needle) ||
    item.categoryName.toLowerCase().includes(needle) ||
    (item.categoryNameTa ?? "").includes(trimmed) ||
    (item.shopName ?? "").toLowerCase().includes(needle)
  );
}
