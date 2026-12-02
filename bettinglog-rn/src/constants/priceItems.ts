import type React from 'react';
import { PH_ALTERNATIVES } from '@/constants/phPrices';
import type { LocalPrice } from '@/hooks/usePrices';
import {
  IconBowl,
  IconBus,
  IconCart,
  IconCircle,
  IconCoffee,
  IconFilm,
  IconFlame,
  IconLeaf,
  IconSmartphone,
  IconSprout,
  IconUtensils,
  IconWallet,
  IconWaves,
  IconZap,
} from '@/components/ui/icons';

// Every priced item: the calculator ("What's the bet really worth?" - random
// mix, see usePrices) and the Price list screen both read this. Keys match
// reference_prices.item; live prices come from the price-sync tables.
//  * name / per / group: how the Price list shows it ("Rice, well-milled",
//    "per kilo", "Rice & staples").
//  * one / many: calculator wording ("8 kilos of rice").
//  * legacy: the bundled PH_ALTERNATIVES entry used offline before the first
//    fetch (items without one only appear once prices load).
export const PRICE_GROUPS = ['Rice & staples', 'Meat & eggs', 'Fish', 'Vegetables', 'Fruits', 'Spices', 'Everyday costs'] as const;
export type PriceGroup = (typeof PRICE_GROUPS)[number];

export type PriceItem = {
  key: string;
  name: string;
  per: string;
  group: PriceGroup;
  icon: string;
  one: string;
  many: string;
  legacy?: string;
};

const item = (
  key: string,
  name: string,
  per: string,
  group: PriceGroup,
  icon: string,
  one: string,
  many: string,
  legacy?: string,
): PriceItem => ({ key, name, per, group, icon, one, many, legacy });

export const PRICE_ITEMS: PriceItem[] = [
  // Rice & staples
  item('rice_kg', 'Rice, well-milled', 'kilo', 'Rice & staples', 'rice', 'kilo of rice', 'kilos of rice', 'kilo of rice'),
  item('rice_regular_kg', 'Rice, regular-milled', 'kilo', 'Rice & staples', 'rice', 'kilo of regular rice', 'kilos of regular rice'),
  item('corn_grits_kg', 'Corn grits', 'kilo', 'Rice & staples', 'rice', 'kilo of corn grits', 'kilos of corn grits'),
  item('mungbean_kg', 'Monggo (mungbean)', 'kilo', 'Rice & staples', 'pantry', 'kilo of monggo', 'kilos of monggo'),
  item('sugar_refined_kg', 'Sugar, refined', 'kilo', 'Rice & staples', 'pantry', 'kilo of sugar', 'kilos of sugar'),
  item('sugar_brown_kg', 'Sugar, brown', 'kilo', 'Rice & staples', 'pantry', 'kilo of brown sugar', 'kilos of brown sugar'),
  item('cooking_oil_l', 'Cooking oil (palm)', 'liter', 'Rice & staples', 'pantry', 'liter of cooking oil', 'liters of cooking oil'),
  // Meat & eggs
  item('eggs_tray30', 'Eggs, medium', 'tray of 30', 'Meat & eggs', 'egg', 'tray of 30 eggs', 'trays of 30 eggs', 'tray of 30 eggs'),
  item('whole_chicken_kg', 'Whole chicken', 'kilo', 'Meat & eggs', 'meat', 'kilo of chicken', 'kilos of chicken'),
  item('pork_liempo_kg', 'Pork liempo', 'kilo', 'Meat & eggs', 'meat', 'kilo of pork liempo', 'kilos of pork liempo', 'kilo of pork liempo'),
  item('pork_kasim_kg', 'Pork kasim', 'kilo', 'Meat & eggs', 'meat', 'kilo of pork kasim', 'kilos of pork kasim'),
  item('beef_brisket_kg', 'Beef brisket', 'kilo', 'Meat & eggs', 'meat', 'kilo of beef', 'kilos of beef'),
  // Fish
  item('bangus_kg', 'Bangus', 'kilo', 'Fish', 'fish', 'kilo of bangus', 'kilos of bangus', 'kilo of bangus'),
  item('tilapia_kg', 'Tilapia', 'kilo', 'Fish', 'fish', 'kilo of tilapia', 'kilos of tilapia'),
  item('tambakol_kg', 'Tambakol (yellowfin tuna)', 'kilo', 'Fish', 'fish', 'kilo of tambakol', 'kilos of tambakol'),
  // Vegetables
  item('tomato_kg', 'Tomato', 'kilo', 'Vegetables', 'veg', 'kilo of tomatoes', 'kilos of tomatoes'),
  item('eggplant_kg', 'Talong (eggplant)', 'kilo', 'Vegetables', 'veg', 'kilo of talong', 'kilos of talong'),
  item('ampalaya_kg', 'Ampalaya', 'kilo', 'Vegetables', 'veg', 'kilo of ampalaya', 'kilos of ampalaya'),
  item('squash_kg', 'Kalabasa (squash)', 'kilo', 'Vegetables', 'veg', 'kilo of squash', 'kilos of squash'),
  item('sitaw_kg', 'Sitaw', 'kilo', 'Vegetables', 'veg', 'kilo of sitaw', 'kilos of sitaw'),
  item('pechay_kg', 'Pechay', 'kilo', 'Vegetables', 'veg', 'kilo of pechay', 'kilos of pechay'),
  item('cabbage_kg', 'Repolyo (cabbage)', 'kilo', 'Vegetables', 'veg', 'kilo of cabbage', 'kilos of cabbage'),
  item('carrots_kg', 'Carrots', 'kilo', 'Vegetables', 'veg', 'kilo of carrots', 'kilos of carrots'),
  item('potato_kg', 'Potato', 'kilo', 'Vegetables', 'veg', 'kilo of potatoes', 'kilos of potatoes'),
  // Fruits
  item('banana_lakatan_kg', 'Banana, lakatan', 'kilo', 'Fruits', 'fruit', 'kilo of lakatan', 'kilos of lakatan'),
  item('calamansi_kg', 'Calamansi', 'kilo', 'Fruits', 'fruit', 'kilo of calamansi', 'kilos of calamansi'),
  item('mango_kg', 'Mango, carabao', 'kilo', 'Fruits', 'fruit', 'kilo of mangoes', 'kilos of mangoes'),
  // Spices
  item('red_onion_kg', 'Red onion', 'kilo', 'Spices', 'veg', 'kilo of red onion', 'kilos of red onion'),
  item('garlic_kg', 'Garlic', 'kilo', 'Spices', 'veg', 'kilo of garlic', 'kilos of garlic'),
  item('ginger_kg', 'Luya (ginger)', 'kilo', 'Spices', 'veg', 'kilo of ginger', 'kilos of ginger'),
  // Everyday costs (national reference figures)
  item('jeepney_ride', 'Jeepney ride (minimum fare)', 'ride', 'Everyday costs', 'bus', 'jeepney ride', 'jeepney rides', 'jeepney ride'),
  // Fuel (DOE weekly pump prices). Plain names; the octane grade in brackets.
  item('gasoline_l', 'Gasoline, regular (RON 91)', 'liter', 'Everyday costs', 'fuel', 'liter of gasoline', 'liters of gasoline', 'liter of gasoline'),
  item('gasoline_ron95_l', 'Gasoline, premium (RON 95)', 'liter', 'Everyday costs', 'fuel', 'liter of premium gasoline', 'liters of premium gasoline'),
  item('gasoline_ron97_l', 'Gasoline, super premium (RON 97)', 'liter', 'Everyday costs', 'fuel', 'liter of super premium gasoline', 'liters of super premium gasoline'),
  item('gasoline_ron100_l', 'Gasoline, top grade (RON 100)', 'liter', 'Everyday costs', 'fuel', 'liter of top-grade gasoline', 'liters of top-grade gasoline'),
  item('diesel_l', 'Diesel, regular', 'liter', 'Everyday costs', 'fuel', 'liter of diesel', 'liters of diesel'),
  item('diesel_plus_l', 'Diesel, premium', 'liter', 'Everyday costs', 'fuel', 'liter of premium diesel', 'liters of premium diesel'),
  item('kerosene_l', 'Kerosene (gaas)', 'liter', 'Everyday costs', 'fuel', 'liter of kerosene', 'liters of kerosene'),
  item('data_7gb', 'Mobile data, 7GB', 'pack', 'Everyday costs', 'phone', '7GB data pack', '7GB data packs', '7GB no-expiry data pack'),
  item('coffee_cup', 'Coffee', 'cup', 'Everyday costs', 'coffee', 'cup of coffee', 'cups of coffee', 'cup of coffee'),
  item('meal_restaurant', 'Restaurant meal', 'meal', 'Everyday costs', 'meal', 'restaurant meal', 'restaurant meals', 'restaurant meal'),
  item('movie_ticket', 'Movie ticket', 'ticket', 'Everyday costs', 'film', 'movie ticket', 'movie tickets', 'movie ticket'),
  item('groceries_week', 'Groceries', 'week', 'Everyday costs', 'cart', 'week of groceries', 'weeks of groceries', 'week of groceries'),
  item('groceries_month', 'Groceries', 'month', 'Everyday costs', 'cart', 'month of groceries', 'months of groceries', 'month of groceries'),
  item('electricity_month', 'Electricity', 'month', 'Everyday costs', 'power', 'month of electricity', 'months of electricity', 'month of electricity'),
];

// Offline fallback cost for an item, from the bundled price list.
export const legacyCost = (item: PriceItem) =>
  item.legacy ? PH_ALTERNATIVES.find((a) => a.one === item.legacy)?.cost : undefined;

// Outline icon per PriceItem `icon` kind.
const ICONS: Record<string, React.ComponentType<{ size?: number; color?: string }>> = {
  rice: IconBowl,
  egg: IconCircle,
  meat: IconUtensils,
  meal: IconUtensils,
  pantry: IconCart,
  cart: IconCart,
  bus: IconBus,
  fish: IconWaves,
  veg: IconLeaf,
  fruit: IconSprout,
  phone: IconSmartphone,
  fuel: IconFlame,
  coffee: IconCoffee,
  power: IconZap,
  film: IconFilm,
};
export const priceItemIcon = (kind: string) => ICONS[kind] ?? IconWallet;

// Where shown prices come from, e.g. "DA Bantay Presyo, Sep 8 · PSA, Sep 2026".
// Bantay Presyo is a market day; PSA figures are monthly averages.
const asDate = (iso?: string) => new Date(`${iso ?? ''}T00:00:00`);

// Short per-row source for the Price list: "Market · Sep 8",
// "PSA average · Sep 2026", "Reference estimate".
export function sourceShort(p: LocalPrice): string {
  if (p.source === 'bantay_presyo')
    return `Market · ${asDate(p.asOf).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}`;
  if (p.source === 'doe')
    return `DOE weekly · ${asDate(p.asOf).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}`;
  if (p.source === 'psa')
    return `PSA average · ${asDate(p.asOf).toLocaleDateString('en-PH', { month: 'short', year: 'numeric' })}`;
  return 'Reference estimate';
}

// ₱1,234.50 - prices always show centavos.
export const pesoPrice = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export function describeSources(prices: LocalPrice[]): string {
  const label = (p: LocalPrice) =>
    p.source === 'bantay_presyo'
      ? `DA Bantay Presyo, ${asDate(p.asOf).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}`
      : p.source === 'doe'
        ? `DOE, week to ${asDate(p.asOf).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}`
        : p.source === 'psa'
          ? `PSA, ${asDate(p.asOf).toLocaleDateString('en-PH', { month: 'short', year: 'numeric' })}`
          : 'reference estimate';
  return [...new Set(prices.map(label))].join(' · ');
}
