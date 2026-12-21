export const ITEM_EFFECTS = ["heal", "harm", "key", "trinket"] as const;
export type ItemEffect = (typeof ITEM_EFFECTS)[number];
