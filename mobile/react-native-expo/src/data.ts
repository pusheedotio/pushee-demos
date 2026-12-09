// Copy of ../../data/brewly.json (a mobile app cannot read the repo root at runtime).
import brewly from './data/brewly.json';

export type Product = (typeof brewly.products)[number];
export type User = (typeof brewly.users)[number];
export type Store = (typeof brewly.stores)[number];

export const app = brewly.app;
export const products: Product[] = brewly.products;
export const users: User[] = brewly.users;
export const stores: Store[] = brewly.stores;

export const findProduct = (id: string) => products.find((p) => p.id === id);

export const formatPrice = (amount: number) => `${amount.toFixed(2)} ${app.currency === 'EUR' ? '€' : app.currency}`;
