import type { NtError } from "@nexttodo/plugin";

export const PALETTE = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"];
export const colorVar = (c: string) => (c.startsWith("#") ? c : `var(--nt-${c})`);
/** Deleted items stay restorable this many days, then go for good with their check-ins. */
export const KEEP_DAYS = 7;
const DAY_MS = 86_400_000;

export type Item = { id: string; name: string; color: string; order: number; createdAt: number; deletedAt?: number };
type Saved = Omit<Item, "id">;
export type View = { selected: string[] | null; mode: "split" | "merged" };

// One key per thing: the same key written on two devices keeps what reached the server last.
const itemKey = (id: string) => `item:${id}`;
const checkKey = (id: string, date: string) => `c:${id}:${date}`;
const VIEW = "pref:view";

export const state = {
  /** All items, deleted ones included. */
  items: [] as Item[],
  /** Dates checked in, by item id. */
  checks: new Map<string, Set<string>>(),
  view: { selected: null, mode: "split" } as View,
};

export const live = () => state.items.filter((i) => !i.deletedAt);
export const trashed = () => state.items.filter((i) => i.deletedAt).sort((a, b) => b.deletedAt! - a.deletedAt!);
export const doneOf = (id: string) => state.checks.get(id) ?? new Set<string>();

export const selectedItems = () => {
  const sel = state.view.selected;
  return sel ? live().filter((i) => sel.includes(i.id)) : live();
};

async function get(key: string): Promise<unknown> {
  try {
    return await nt.storage.get(key);
  } catch {
    return undefined; // a broken key is skipped, not fatal
  }
}

export async function read() {
  const keys = await nt.storage.keys();
  const items = await Promise.all(
    keys.filter((k) => k.startsWith("item:")).map(async (k) => {
      const v = (await get(k)) as Saved | undefined;
      return v && typeof v.name === "string" ? { ...v, color: v.color || PALETTE[0], id: k.slice(5) } : undefined;
    }),
  );
  state.items = items.filter((i): i is Item => !!i).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
  const checks = new Map<string, Set<string>>();
  for (const k of keys) {
    if (!k.startsWith("c:")) continue;
    const [, id, date] = k.split(":");
    if (id && /^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) checks.set(id, (checks.get(id) ?? new Set()).add(date));
  }
  state.checks = checks;
  const v = (await get(VIEW)) as Partial<View> | undefined;
  state.view = { selected: Array.isArray(v?.selected) ? v.selected : null, mode: v?.mode === "merged" ? "merged" : "split" };
}

const busy = new Set<string>();

/** Checks in or takes it back; the state flips at once, and back again if the write fails. */
export async function toggle(id: string, date: string) {
  const key = checkKey(id, date);
  if (busy.has(key)) return;
  const set = state.checks.get(id) ?? new Set<string>();
  state.checks.set(id, set);
  const was = set.has(date);
  if (was) set.delete(date);
  else set.add(date);
  busy.add(key);
  try {
    if (was) await nt.storage.remove(key);
    else await nt.storage.set(key, true);
  } catch (e) {
    if (was) set.add(date);
    else set.delete(date);
    throw e;
  } finally {
    busy.delete(key);
  }
}

const save = (i: Item) => {
  const v: Saved = { name: i.name, color: i.color, order: i.order, createdAt: i.createdAt };
  if (i.deletedAt) v.deletedAt = i.deletedAt;
  return nt.storage.set(itemKey(i.id), v);
};

export async function addItem(name: string, color: string) {
  const item: Item = { id: String(await nt.id()), name, color, order: Math.max(0, ...state.items.map((i) => i.order)) + 1, createdAt: Date.now() };
  await save(item);
  state.items.push(item);
}

export async function updateItem(item: Item, change: Partial<Pick<Item, "name" | "color" | "deletedAt">>) {
  const next = { ...item, ...change };
  await save(next);
  Object.assign(item, change);
}

/** Soft delete: hidden at once, restorable for KEEP_DAYS days. */
export const removeItem = (item: Item) => updateItem(item, { deletedAt: Date.now() });

export async function restoreItem(item: Item) {
  const next = { ...item };
  delete next.deletedAt;
  await save(next);
  delete item.deletedAt;
}

export const daysLeft = (item: Item, now = Date.now()) =>
  Math.max(0, Math.ceil(((item.deletedAt ?? now) + KEEP_DAYS * DAY_MS - now) / DAY_MS));

/**
 * Removes up to `most` keys of items deleted over KEEP_DAYS ago and check-ins with no item: check-ins first,
 * the item's own key last, so a run cut short leaves the item still in the trash. Writes are limited to 60 a
 * minute; what is left goes next time.
 */
export async function tidy(most: number) {
  const now = Date.now();
  const expired = state.items.filter((i) => i.deletedAt && now - i.deletedAt > KEEP_DAYS * DAY_MS).map((i) => i.id);
  const kept = new Set(state.items.map((i) => i.id).filter((id) => !expired.includes(id)));
  const keys = [...state.checks].filter(([id]) => !kept.has(id)).flatMap(([id, dates]) => [...dates].map((d) => checkKey(id, d)));
  keys.push(...expired.map(itemKey));
  try {
    for (const key of keys.slice(0, most)) await nt.storage.remove(key);
  } catch (e) {
    if ((e as NtError).code !== "too_fast") throw e;
  }
}

export const saveView = () => nt.storage.set(VIEW, state.view);
