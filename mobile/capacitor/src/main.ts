import { Capacitor } from '@capacitor/core';
import { Pushee, PusheeError, SDK_VERSION } from '@pushee/capacitor';
import type { PusheeInboxView } from '@pushee/capacitor';

import data from './brewly.json';
import { IDENTITY_HASH_URL, PUSHEE_APP_KEY } from './config';
import './style.css';

type Product = (typeof data.products)[number];
type User = (typeof data.users)[number];

// ---------------------------------------------------------------------------------------------
// Local state. The SDK keeps its own state natively; this mirrors what the SDK does not expose
// (it has no getter for the permission), so the Status screen can show it. Consent comes from
// Pushee.isConsentGiven() once init ran.
// ---------------------------------------------------------------------------------------------

const store = {
  get: (key: string): string | null => {
    try {
      return localStorage.getItem(`brewly.${key}`);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string | null) => {
    try {
      if (value === null) localStorage.removeItem(`brewly.${key}`);
      else localStorage.setItem(`brewly.${key}`, value);
    } catch {
      /* private mode: state just is not remembered */
    }
  },
};

const state = {
  cart: new Map<string, number>(),
  userId: store.get('user'),
  storeId: store.get('store'),
  consent: store.get('consent') === 'true',
  permission: store.get('permission') ?? 'not asked yet',
  initError: null as string | null,
  lastError: 'none',
  lastPayload: null as unknown,
  unread: 0,
  inAppPaused: false,
  lastOrderId: null as string | null,
};

const currentUser = (): User | undefined => data.users.find((u) => u.external_id === state.userId);
const product = (id: string): Product | undefined => data.products.find((p) => p.id === id);
const money = (n: number) => new Intl.NumberFormat('en', { style: 'currency', currency: data.app.currency }).format(n);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const view = $('#view');

let toastTimer = 0;
function toast(message: string) {
  const el = $('#toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), 2600);
}

/** Runs an SDK call; a failure is recorded for the Status screen and shown, never thrown. */
async function sdk<T>(label: string, call: () => Promise<T>): Promise<T | undefined> {
  try {
    return await call();
  } catch (e) {
    const err = e as Error;
    const code = e instanceof PusheeError ? `${e.code}${e.status ? ` (HTTP ${e.status})` : ''}` : err.name;
    state.lastError = `${new Date().toLocaleTimeString()} ${label}: ${code} ${err.message}`;
    toast(`${label} failed: ${code}`);
    console.warn('[brewly]', state.lastError);
    return undefined;
  }
}

// ---------------------------------------------------------------------------------------------
// Deep links: brewly://products/<id> opens the product, brewly://orders/latest opens the cart.
// ---------------------------------------------------------------------------------------------

function openDeepLink(url: string | null | undefined): boolean {
  if (!url) return false;
  const match = /^brewly:\/\/(.+)$/.exec(url.trim());
  if (!match) return false;
  const [kind, id] = match[1].split('/');
  if (kind === 'products' && id && product(id)) location.hash = `#/products/${id}`;
  else if (kind === 'orders') location.hash = '#/cart';
  else return false;
  return true;
}

// ---------------------------------------------------------------------------------------------
// Pushee: listeners first (the tap that launched the app goes to the first listener), then init.
// ---------------------------------------------------------------------------------------------

Pushee.addNotificationReceivedListener((notification) => {
  state.lastPayload = { event: 'received', at: new Date().toISOString(), notification };
  toast(`Push: ${notification.title ?? '(silent)'}`);
  if (route().name === 'debug') render();
});

Pushee.addNotificationOpenedListener(({ notification, actionId }) => {
  state.lastPayload = { event: 'opened', at: new Date().toISOString(), actionId, notification };
  // openLaunchUrl is off, so the app routes the launch URL itself (data.url / data.deep_link as fallbacks).
  if (!openDeepLink(notification.launchUrl ?? notification.data.url ?? notification.data.deep_link)) render();
});

Pushee.inAppMessages.addClickListener(({ messageId, buttonId, action }) => {
  state.lastPayload = { event: 'in_app_click', at: new Date().toISOString(), messageId, buttonId, action };
  if (action.type === 'deep_link') openDeepLink(action.url);
});

async function startPushee() {
  try {
    await Pushee.init({
      appKey: PUSHEE_APP_KEY, // same options as plugins.Pushee in capacitor.config.ts
      consentRequired: true,
      openLaunchUrl: false,
      logLevel: 'debug',
    });
  } catch (e) {
    state.initError = `${e instanceof PusheeError ? e.code : (e as Error).name}: ${(e as Error).message}`;
    state.lastError = `init: ${state.initError}`;
  }
  if (!state.initError) state.consent = Pushee.isConsentGiven();
  if (PUSHEE_APP_KEY === 'pk_demo_replace_me') {
    state.lastError = 'App key is the placeholder pk_demo_replace_me: set PUSHEE_APP_KEY in src/config.ts.';
  }
  try {
    Pushee.inbox.addUnreadCountListener((count) => {
      state.unread = count;
      updateBadges();
    });
  } catch {
    /* not initialised: the inbox screen explains why */
  }
}

// ---------------------------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------------------------

type Route = { name: string; id?: string };
function route(): Route {
  const [, name = 'menu', id] = location.hash.split('/');
  if (store.get('onboarded') !== 'true') return { name: 'onboarding' };
  return { name, id };
}

let inboxView: PusheeInboxView | null = null;
let lastViewed = ''; // product_viewed is sent once per visit, not on every re-render

function render() {
  const r = route();
  if (r.name !== 'products') lastViewed = '';
  if (inboxView && r.name !== 'inbox') {
    inboxView.unmount();
    inboxView = null;
  }
  document.querySelectorAll<HTMLAnchorElement>('#tabs a').forEach((a) => {
    a.classList.toggle('active', a.dataset.tab === (r.name === 'products' ? 'menu' : r.name));
  });
  $('#tabs').hidden = r.name === 'onboarding';
  const user = currentUser();
  $('#who').textContent = user ? `Hi, ${user.name.split(' ')[0]}` : 'Guest';

  switch (r.name) {
    case 'onboarding': return renderOnboarding();
    case 'products': return renderProduct(r.id ?? '');
    case 'cart': return renderCart();
    case 'account': return renderAccount();
    case 'inbox': return renderInbox();
    case 'debug': return renderDebug();
    default: return renderMenu();
  }
}

function updateBadges() {
  const items = [...state.cart.values()].reduce((a, b) => a + b, 0);
  const cart = $('#cart-badge');
  cart.hidden = items === 0;
  cart.textContent = String(items);
  const inbox = $('#inbox-badge');
  inbox.hidden = state.unread === 0;
  inbox.textContent = String(state.unread);
}

// 1. Onboarding / consent
function renderOnboarding() {
  view.innerHTML = `
    <section class="onboarding">
      <div class="cup" aria-hidden="true">☕</div>
      <h1>${esc(data.app.tagline)}</h1>
      <p class="muted">Brewly tells you when your order is ready, when new beans land and when happy hour starts.
      Nothing else, and you can turn it off at any time.</p>
      <div class="card">
        <label class="toggle">
          <span><strong>Share usage with Pushee</strong><br><span class="muted">Required before the SDK sends anything (privacy consent).</span></span>
          <input type="checkbox" id="consent" ${state.consent ? 'checked' : ''} />
        </label>
      </div>
      <button class="primary block" id="allow">Allow notifications</button>
      <button class="block" id="continue">Continue</button>
      <p class="muted" id="perm">Permission: ${esc(state.permission)}</p>
    </section>`;
  $('#consent').addEventListener('change', (e) => setConsent((e.target as HTMLInputElement).checked));
  $('#allow').addEventListener('click', askPermission);
  $('#continue').addEventListener('click', () => {
    store.set('onboarded', 'true');
    location.hash = '#/menu';
    render();
  });
}

async function setConsent(given: boolean) {
  const ok = await sdk('setConsentGiven', () => Pushee.setConsentGiven(given).then(() => true));
  if (ok) {
    state.consent = given;
    store.set('consent', String(given));
  }
  render();
}

async function askPermission() {
  const granted = await sdk('requestPermission', () => Pushee.requestPermission());
  if (granted !== undefined) {
    state.permission = granted ? 'granted' : 'denied';
    store.set('permission', state.permission);
  }
  render();
}

// 2. Menu
function renderMenu() {
  view.innerHTML = `
    <h1>Menu</h1>
    <div class="grid">
      ${data.products
        .map(
          (p) => `
        <a class="card product" href="#/products/${p.id}">
          <img src="${p.image}" alt="" loading="lazy" />
          <div class="name">${esc(p.name)}</div>
          <div class="price">${money(p.price)}</div>
        </a>`,
        )
        .join('')}
    </div>`;
}

function renderProduct(id: string) {
  const p = product(id);
  if (!p) {
    view.innerHTML = `<h1>Not found</h1><p><a href="#/menu">Back to the menu</a></p>`;
    return;
  }
  if (lastViewed !== p.id) {
    lastViewed = p.id;
    void sdk('trackEvent product_viewed', () => Pushee.trackEvent('product_viewed', { product_id: p.id }));
  }
  view.innerHTML = `
    <p><a href="#/menu">← Menu</a></p>
    <img class="hero" src="${p.image}" alt="" />
    <h1>${esc(p.name)}</h1>
    <p class="muted">${esc(p.category)}</p>
    <p class="price">${money(p.price)}</p>
    <button class="primary block" id="add">Add to cart</button>`;
  $('#add').addEventListener('click', async () => {
    state.cart.set(p.id, (state.cart.get(p.id) ?? 0) + 1);
    updateBadges();
    toast(`${p.name} added`);
    await sdk('trackEvent added_to_cart', () => Pushee.trackEvent('added_to_cart', { product_id: p.id, price: p.price }, p.price));
  });
}

// 3. Cart / checkout
function renderCart() {
  const lines = [...state.cart.entries()].map(([id, qty]) => ({ p: product(id)!, qty }));
  const total = Math.round(lines.reduce((sum, l) => sum + l.p.price * l.qty, 0) * 100) / 100;
  view.innerHTML = `
    <h1>Cart</h1>
    ${state.lastOrderId ? `<div class="card"><strong>Order ${esc(state.lastOrderId)} placed.</strong><br><span class="muted">We'll push you when it's ready.</span></div>` : ''}
    ${
      lines.length === 0
        ? `<p class="muted">Your cart is empty. <a href="#/menu">Browse the menu</a>.</p>`
        : `<div class="card">
            ${lines.map((l) => `<div class="row"><span>${l.qty} × ${esc(l.p.name)}</span><span>${money(l.p.price * l.qty)}</span></div>`).join('')}
            <div class="row"><strong>Total</strong><strong class="price">${money(total)}</strong></div>
          </div>
          <button class="primary block" id="order">Place order</button>`
    }`;
  $('#order')?.addEventListener('click', async () => {
    const orderId = `ord_${Date.now().toString(36)}`;
    const items = lines.reduce((n, l) => n + l.qty, 0);
    const user = currentUser();
    const key = `orders_count.${user?.external_id ?? 'guest'}`;
    const ordersCount = Number(store.get(key) ?? user?.tags.orders_count ?? 0) + 1;
    store.set(key, String(ordersCount));
    state.cart.clear();
    state.lastOrderId = orderId;
    updateBadges();
    render();
    await sdk('trackEvent order_placed', () => Pushee.trackEvent('order_placed', { order_id: orderId, total, items }, total));
    await sdk('setTags orders_count', () => Pushee.setTags({ orders_count: ordersCount }));
    // In-app messages with an "order_placed" event trigger (dashboard) show now.
    await sdk('inAppMessages.triggerEvent', () => Pushee.inAppMessages.triggerEvent('order_placed'));
  });
}

// 4. Account
function renderAccount() {
  const user = currentUser();
  view.innerHTML = `
    <h1>Account</h1>
    <p class="muted">Pick a demo customer to sign in. Signing in calls <code>Pushee.login(external_id)</code> and sets their tags.</p>
    <div class="users">
      ${data.users
        .map(
          (u) => `
        <div class="card user ${u.external_id === state.userId ? 'selected' : ''}" data-user="${u.external_id}" role="button" tabindex="0">
          <div class="avatar">${esc(u.name[0])}</div>
          <div><strong>${esc(u.name)}</strong><br><span class="muted">${esc(u.tags.loyalty_tier)} · ${esc(u.tags.city)} · ${esc(u.tags.favorite_drink.replace('_', ' '))}</span></div>
        </div>`,
        )
        .join('')}
    </div>
    <h2>Your store</h2>
    <select class="block" id="store">
      <option value="">Choose a store</option>
      ${data.stores.map((s) => `<option value="${s.id}" ${s.id === state.storeId ? 'selected' : ''}>${esc(s.name)} (${esc(s.city)})</option>`).join('')}
    </select>
    ${user ? `<button class="block" id="logout">Sign out ${esc(user.name)}</button>` : ''}`;

  view.querySelectorAll<HTMLElement>('[data-user]').forEach((el) =>
    el.addEventListener('click', () => signIn(el.dataset.user!)),
  );
  $('#store').addEventListener('change', async (e) => {
    const id = (e.target as HTMLSelectElement).value;
    if (!id) return;
    state.storeId = id;
    store.set('store', id);
    await sdk('trackEvent store_selected', () => Pushee.trackEvent('store_selected', { store_id: id }));
    await sdk('setTags store', () => Pushee.setTags({ store: id }));
    toast('Store saved');
  });
  $('#logout')?.addEventListener('click', async () => {
    state.userId = null;
    store.set('user', null);
    render();
    await sdk('logout', () =>
      Pushee.logout({ removeTags: ['loyalty_tier', 'favorite_drink', 'city', 'orders_count'] }),
    );
    await sdk('inAppMessages.removeTrigger', () => Pushee.inAppMessages.removeTrigger('loyalty_tier'));
    toast('Signed out');
  });
}

async function identityHash(externalId: string): Promise<string | null> {
  if (!IDENTITY_HASH_URL) return null;
  const res = await fetch(IDENTITY_HASH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ external_id: externalId }),
  });
  return res.ok ? ((await res.json()) as { hash: string }).hash : null;
}

async function signIn(externalId: string) {
  const user = data.users.find((u) => u.external_id === externalId)!;
  state.userId = externalId;
  store.set('user', externalId);
  render();
  const hash = await identityHash(externalId).catch(() => null);
  const identity = await sdk('login', () => Pushee.login(externalId, { identityHash: hash }));
  await sdk('setTags', () =>
    Pushee.setTags({
      loyalty_tier: user.tags.loyalty_tier,
      favorite_drink: user.tags.favorite_drink,
      city: user.tags.city,
    }),
  );
  // In-app messages can target the tier (trigger "loyalty_tier" = "gold" in the dashboard).
  await sdk('inAppMessages.addTrigger', () => Pushee.inAppMessages.addTrigger('loyalty_tier', user.tags.loyalty_tier));
  if (identity) toast(`Signed in as ${user.name}${identity.identityVerified ? ' (verified)' : ''}`);
}

// 5. Inbox: the SDK's drop-in Message Center view (read, delete, mark all read built in).
function renderInbox() {
  if (inboxView) return;
  view.innerHTML = `
    <h1>Inbox</h1>
    ${state.consent ? '' : `<p class="muted">Give consent on the Status screen first; the inbox needs a registered device.</p>`}
    <div id="inbox" class="inbox-host"></div>`;
  try {
    inboxView = Pushee.inbox.mount($('#inbox'), {
      title: false,
      onSelect: (message) => {
        const link = message.data?.url ?? message.data?.deep_link;
        if (typeof link === 'string') openDeepLink(link);
      },
      onError: (error) => {
        state.lastError = `inbox: ${error.code} ${error.message}`;
      },
    });
  } catch (e) {
    $('#inbox').textContent = `The inbox is not available: ${(e as Error).message}`;
  }
}

// 6 + 7. In-app messages and Status / debug
async function renderDebug() {
  const subscriberId = await Pushee.getSubscriberId().catch(() => null);
  if (route().name !== 'debug') return;
  const yes = (v: boolean, t = 'yes', f = 'no') => `<span class="${v ? 'ok' : 'bad'}">${v ? t : f}</span>`;
  view.innerHTML = `
    <h1>Status</h1>
    <div class="card">
      <dl>
        <dt>Platform</dt><dd>${Capacitor.getPlatform()} · @pushee/capacitor ${SDK_VERSION}</dd>
        <dt>App key</dt><dd>${PUSHEE_APP_KEY === 'pk_demo_replace_me' ? '<span class="bad">placeholder</span>' : 'set'}</dd>
        <dt>Subscriber id</dt><dd>${subscriberId ? esc(subscriberId) : '<span class="bad">not registered</span>'}</dd>
        <dt>Push token</dt><dd>${yes(!!subscriberId, 'registered', 'none yet')} <span class="muted">(the SDK keeps the token natively; a subscriber id means it reached Pushee)</span></dd>
        <dt>Permission</dt><dd>${esc(state.permission)}</dd>
        <dt>Consent</dt><dd>${yes(state.consent, 'given', 'not given')}</dd>
        <dt>Signed in</dt><dd>${esc(currentUser()?.external_id ?? 'no')}</dd>
        <dt>Unread inbox</dt><dd>${state.unread}</dd>
        <dt>Last SDK error</dt><dd>${esc(state.lastError)}</dd>
      </dl>
    </div>
    <label class="toggle card">
      <span><strong>Privacy consent</strong><br><span class="muted">Pushee.setConsentGiven()</span></span>
      <input type="checkbox" id="consent" ${state.consent ? 'checked' : ''} />
    </label>
    <button class="block" id="allow">Ask for notification permission</button>

    <h2>In-app messages</h2>
    <p class="muted">Create in-app messages in the Pushee dashboard; the native SDK shows them over the app when their triggers hold.</p>
    <button class="block" id="happy-hour">Trigger event "happy_hour"</button>
    <button class="block" id="pause">${state.inAppPaused ? 'Resume' : 'Pause'} in-app messages</button>
    <button class="block" id="clear">Clear triggers</button>

    <h2>Last notification payload</h2>
    <pre id="payload"></pre>
    <button class="block" id="onboarding">Show onboarding again</button>`;
  $('#payload').textContent = state.lastPayload ? JSON.stringify(state.lastPayload, null, 2) : 'none yet';
  $('#consent').addEventListener('change', (e) => setConsent((e.target as HTMLInputElement).checked));
  $('#allow').addEventListener('click', askPermission);
  $('#happy-hour').addEventListener('click', () => sdk('triggerEvent', () => Pushee.inAppMessages.triggerEvent('happy_hour')));
  $('#pause').addEventListener('click', async () => {
    const next = !state.inAppPaused;
    const ok = await sdk(next ? 'pause' : 'resume', () =>
      (next ? Pushee.inAppMessages.pause() : Pushee.inAppMessages.resume()).then(() => true),
    );
    if (ok) state.inAppPaused = next;
    render();
  });
  $('#clear').addEventListener('click', () => sdk('clearTriggers', () => Pushee.inAppMessages.clearTriggers()));
  $('#onboarding').addEventListener('click', () => {
    store.set('onboarded', null);
    render();
  });
}

// Start the SDK before the first screen so the first SDK calls do not race init().
await startPushee();
window.addEventListener('hashchange', render);
render();
updateBadges();
