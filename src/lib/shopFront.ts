export const SHOP_FRONT_CATEGORIES = {
  products: 'Products',
  foods: 'Food Market',
  cosmetics: 'Cosmetics',
  toilet_kitchen: 'Toilet & Kitchen',
  wears: 'Wears',
  uk_used: 'UK Used',
} as const;

export type ShopFrontCategory = keyof typeof SHOP_FRONT_CATEGORIES;

export function getShopFrontSettingsId(category: ShopFrontCategory) {
  return `shop_front_${category}`;
}
