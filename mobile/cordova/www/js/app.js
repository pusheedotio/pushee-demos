/* Brewly for Cordova: every screen of SPEC.md on cordova-plugin-pushee (global `Pushee`). */
(function () {
  'use strict';

  var data = window.BREWLY_DATA;
  var config = window.BREWLY_CONFIG;
  var PLACEHOLDER_KEY = 'pk_demo_replace_me';

  // -------------------------------------------------------------------------------------------
  // Local state. The SDK keeps its own state; this mirrors what it does not expose (it has no
  // getter for the permission or the push token), so the Status screen can show it.
  // -------------------------------------------------------------------------------------------

  var store = {
    get: function (key) {
      try { return localStorage.getItem('brewly.' + key); } catch (e) { return null; }
    },
    set: function (key, value) {
      try {
        if (value === null) localStorage.removeItem('brewly.' + key);
        else localStorage.setItem('brewly.' + key, value);
      } catch (e) { /* private mode: state just is not remembered */ }
    },
  };

  var state = {
    cart: new Map(),
    userId: store.get('user'),
    storeId: store.get('store'),
    permission: store.get('permission') || 'not asked yet',
    lastError: 'none',
    lastPayload: null,
    lastOrderId: null,
    // The Cordova SDK has no Message Center API (v1.2.1), so the Inbox tab keeps the pushes this
    // device received or opened, locally.
    inbox: readInbox(),
  };

  function readInbox() {
    try { return JSON.parse(store.get('inbox') || '[]'); } catch (e) { return []; }
  }
  function saveInbox() {
    state.inbox = state.inbox.slice(0, 50);
    store.set('inbox', JSON.stringify(state.inbox));
    updateBadges();
  }

  function currentUser() {
    return data.users.find(function (u) { return u.external_id === state.userId; });
  }
  function product(id) {
    return data.products.find(function (p) { return p.id === id; });
  }
  function money(n) {
    return new Intl.NumberFormat('en', { style: 'currency', currency: data.app.currency }).format(n);
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
  }
  function $(sel) { return document.querySelector(sel); }
  var view = $('#view');

  var toastTimer = 0;
  function toast(message) {
    var el = $('#toast');
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  /** Runs an SDK call; a failure is recorded for the Status screen and shown, never thrown. */
  function sdk(label, call) {
    return Promise.resolve()
      .then(call)
      .catch(function (e) {
        var code = e && e.code ? e.code + (e.status ? ' (HTTP ' + e.status + ')' : '') : (e && e.name) || 'Error';
        state.lastError = new Date().toLocaleTimeString() + ' ' + label + ': ' + code + ' ' + ((e && e.message) || '');
        toast(label + ' failed: ' + code);
        console.warn('[brewly]', state.lastError);
        return undefined;
      });
  }

  function consentGiven() {
    try { return Pushee.isConsentGiven(); } catch (e) { return false; }
  }

  // -------------------------------------------------------------------------------------------
  // Deep links: brewly://products/<id> opens the product, brewly://orders/latest opens the cart.
  // -------------------------------------------------------------------------------------------

  function openDeepLink(url) {
    if (!url) return false;
    var match = /^brewly:\/\/(.+)$/.exec(String(url).trim());
    if (!match) return false;
    var parts = match[1].split('/');
    if (parts[0] === 'products' && parts[1] && product(parts[1])) location.hash = '#/products/' + parts[1];
    else if (parts[0] === 'orders') location.hash = '#/cart';
    else return false;
    return true;
  }

  function linkOf(notification) {
    return notification.launchUrl || notification.data.url || notification.data.deep_link || null;
  }

  function remember(notification, opened) {
    var id = notification.notificationId || 'local_' + Date.now();
    var existing = state.inbox.find(function (m) { return m.id === id; });
    if (existing) {
      if (opened) existing.read = true;
    } else {
      state.inbox.unshift({
        id: id,
        title: notification.title || 'Push (opened from the background, Android does not pass its title)',
        body: notification.body || '',
        link: linkOf(notification),
        read: !!opened,
        at: new Date().toISOString(),
      });
    }
    saveInbox();
  }

  // -------------------------------------------------------------------------------------------
  // Pushee: listeners first (the tap that launched the app goes to the first listener), then init.
  // -------------------------------------------------------------------------------------------

  function startPushee() {
    Pushee.addNotificationReceivedListener(function (notification) {
      state.lastPayload = { event: 'received', at: new Date().toISOString(), notification: notification };
      if (!notification.silent) remember(notification, false);
      toast('Push: ' + (notification.title || '(silent)'));
      if (route().name === 'debug' || route().name === 'inbox') render();
    });

    Pushee.addNotificationOpenedListener(function (event) {
      var notification = event.notification;
      state.lastPayload = { event: 'opened', at: new Date().toISOString(), actionId: event.actionId, notification: notification };
      remember(notification, true);
      // openLaunchUrl is off, so the app routes the launch URL itself.
      if (!openDeepLink(linkOf(notification))) render();
    });

    if (config.pusheeAppKey === PLACEHOLDER_KEY) {
      state.lastError = 'App key is the placeholder pk_demo_replace_me: set pusheeAppKey in www/js/config.js.';
    }
    return sdk('init', function () {
      return Pushee.init({
        appKey: config.pusheeAppKey,
        consentRequired: true,
        openLaunchUrl: false,
        logLevel: 'debug',
      }).then(function () {
        // In-app messages (1.2.0) render in the WebView by themselves; their deep links open Brewly screens.
        Pushee.inAppMessages.setDeepLinkHandler(openDeepLink);
      });
    });
  }

  // -------------------------------------------------------------------------------------------
  // Screens
  // -------------------------------------------------------------------------------------------

  var lastViewed = ''; // product_viewed is sent once per visit, not on every re-render

  function route() {
    if (store.get('onboarded') !== 'true') return { name: 'onboarding' };
    var parts = location.hash.split('/');
    return { name: parts[1] || 'menu', id: parts[2] };
  }

  function render() {
    var r = route();
    if (r.name !== 'products') lastViewed = '';
    var tab = r.name === 'products' ? 'menu' : r.name;
    document.querySelectorAll('#tabs a').forEach(function (a) {
      a.classList.toggle('active', a.dataset.tab === tab);
    });
    $('#tabs').hidden = r.name === 'onboarding';
    var user = currentUser();
    $('#who').textContent = user ? 'Hi, ' + user.name.split(' ')[0] : 'Guest';

    switch (r.name) {
      case 'onboarding': return renderOnboarding();
      case 'products': return renderProduct(r.id || '');
      case 'cart': return renderCart();
      case 'account': return renderAccount();
      case 'inbox': return renderInbox();
      case 'debug': return renderDebug();
      default: return renderMenu();
    }
  }

  function updateBadges() {
    var items = 0;
    state.cart.forEach(function (qty) { items += qty; });
    var cart = $('#cart-badge');
    cart.hidden = items === 0;
    cart.textContent = String(items);
    var unread = state.inbox.filter(function (m) { return !m.read; }).length;
    var inbox = $('#inbox-badge');
    inbox.hidden = unread === 0;
    inbox.textContent = String(unread);
  }

  function on(sel, event, fn) {
    var el = $(sel);
    if (el) el.addEventListener(event, fn);
  }

  // 1. Onboarding / consent
  function renderOnboarding() {
    view.innerHTML =
      '<section class="onboarding">' +
      '<div class="cup" aria-hidden="true">☕</div>' +
      '<h1>' + esc(data.app.tagline) + '</h1>' +
      '<p class="muted">Brewly tells you when your order is ready, when new beans land and when happy hour starts. ' +
      'Nothing else, and you can turn it off at any time.</p>' +
      '<div class="card"><label class="toggle">' +
      '<span><strong>Share usage with Pushee</strong><br><span class="muted">Required before the SDK sends anything (privacy consent).</span></span>' +
      '<input type="checkbox" id="consent" ' + (consentGiven() ? 'checked' : '') + ' />' +
      '</label></div>' +
      '<button class="primary block" id="allow">Allow notifications</button>' +
      '<button class="block" id="continue">Continue</button>' +
      '<p class="muted">Permission: ' + esc(state.permission) + '</p>' +
      '</section>';
    on('#consent', 'change', function (e) { setConsent(e.target.checked); });
    on('#allow', 'click', askPermission);
    on('#continue', 'click', function () {
      store.set('onboarded', 'true');
      location.hash = '#/menu';
      render();
    });
  }

  function setConsent(given) {
    return sdk('setConsentGiven', function () { return Pushee.setConsentGiven(given); }).then(render);
  }

  function askPermission() {
    return sdk('requestPermission', function () { return Pushee.requestPermission(); }).then(function (granted) {
      if (granted !== undefined) {
        state.permission = granted ? 'granted' : 'denied';
        store.set('permission', state.permission);
      }
      render();
    });
  }

  // 2. Menu
  function renderMenu() {
    view.innerHTML =
      '<h1>Menu</h1><div class="grid">' +
      data.products.map(function (p) {
        return '<a class="card product" href="#/products/' + p.id + '">' +
          '<img src="' + p.image + '" alt="" loading="lazy" />' +
          '<div class="name">' + esc(p.name) + '</div>' +
          '<div class="price">' + money(p.price) + '</div></a>';
      }).join('') +
      '</div>';
  }

  function renderProduct(id) {
    var p = product(id);
    if (!p) {
      view.innerHTML = '<h1>Not found</h1><p><a href="#/menu">Back to the menu</a></p>';
      return;
    }
    if (lastViewed !== p.id) {
      lastViewed = p.id;
      sdk('trackEvent product_viewed', function () { return Pushee.trackEvent('product_viewed', { product_id: p.id }); });
    }
    view.innerHTML =
      '<p><a href="#/menu">← Menu</a></p>' +
      '<img class="hero" src="' + p.image + '" alt="" />' +
      '<h1>' + esc(p.name) + '</h1>' +
      '<p class="muted">' + esc(p.category) + '</p>' +
      '<p class="price">' + money(p.price) + '</p>' +
      '<button class="primary block" id="add">Add to cart</button>';
    on('#add', 'click', function () {
      state.cart.set(p.id, (state.cart.get(p.id) || 0) + 1);
      updateBadges();
      toast(p.name + ' added');
      sdk('trackEvent added_to_cart', function () {
        return Pushee.trackEvent('added_to_cart', { product_id: p.id, price: p.price }, p.price);
      });
    });
  }

  // 3. Cart / checkout
  function renderCart() {
    var lines = [];
    state.cart.forEach(function (qty, id) { lines.push({ p: product(id), qty: qty }); });
    var total = Math.round(lines.reduce(function (sum, l) { return sum + l.p.price * l.qty; }, 0) * 100) / 100;
    var html = '<h1>Cart</h1>';
    if (state.lastOrderId) {
      html += '<div class="card"><strong>Order ' + esc(state.lastOrderId) + ' placed.</strong><br>' +
        '<span class="muted">We\'ll push you when it\'s ready.</span></div>';
    }
    if (lines.length === 0) {
      html += '<p class="muted">Your cart is empty. <a href="#/menu">Browse the menu</a>.</p>';
    } else {
      html += '<div class="card">' +
        lines.map(function (l) {
          return '<div class="row"><span>' + l.qty + ' × ' + esc(l.p.name) + '</span><span>' + money(l.p.price * l.qty) + '</span></div>';
        }).join('') +
        '<div class="row"><strong>Total</strong><strong class="price">' + money(total) + '</strong></div></div>' +
        '<button class="primary block" id="order">Place order</button>';
    }
    view.innerHTML = html;
    on('#order', 'click', function () {
      var orderId = 'ord_' + Date.now().toString(36);
      var items = lines.reduce(function (n, l) { return n + l.qty; }, 0);
      var user = currentUser();
      var key = 'orders_count.' + (user ? user.external_id : 'guest');
      var ordersCount = Number(store.get(key) || (user ? user.tags.orders_count : 0)) + 1;
      store.set(key, String(ordersCount));
      state.cart.clear();
      state.lastOrderId = orderId;
      updateBadges();
      render();
      sdk('trackEvent order_placed', function () {
        return Pushee.trackEvent('order_placed', { order_id: orderId, total: total, items: items }, total);
      }).then(function () {
        return sdk('setTags orders_count', function () { return Pushee.setTags({ orders_count: ordersCount }); });
      });
    });
  }

  // 4. Account
  function renderAccount() {
    var user = currentUser();
    view.innerHTML =
      '<h1>Account</h1>' +
      '<p class="muted">Pick a demo customer to sign in. Signing in calls <code>Pushee.login(external_id)</code> and sets their tags.</p>' +
      '<div class="users">' +
      data.users.map(function (u) {
        return '<div class="card user ' + (u.external_id === state.userId ? 'selected' : '') + '" data-user="' + u.external_id + '" role="button" tabindex="0">' +
          '<div class="avatar">' + esc(u.name[0]) + '</div>' +
          '<div><strong>' + esc(u.name) + '</strong><br><span class="muted">' +
          esc(u.tags.loyalty_tier) + ' · ' + esc(u.tags.city) + ' · ' + esc(u.tags.favorite_drink.replace('_', ' ')) +
          '</span></div></div>';
      }).join('') +
      '</div>' +
      '<h2>Your store</h2>' +
      '<select class="block" id="store"><option value="">Choose a store</option>' +
      data.stores.map(function (s) {
        return '<option value="' + s.id + '" ' + (s.id === state.storeId ? 'selected' : '') + '>' + esc(s.name) + ' (' + esc(s.city) + ')</option>';
      }).join('') +
      '</select>' +
      (user ? '<button class="block" id="logout">Sign out ' + esc(user.name) + '</button>' : '');

    view.querySelectorAll('[data-user]').forEach(function (el) {
      el.addEventListener('click', function () { signIn(el.dataset.user); });
    });
    on('#store', 'change', function (e) {
      var id = e.target.value;
      if (!id) return;
      state.storeId = id;
      store.set('store', id);
      sdk('trackEvent store_selected', function () { return Pushee.trackEvent('store_selected', { store_id: id }); })
        .then(function () { return sdk('setTags store', function () { return Pushee.setTags({ store: id }); }); })
        .then(function () { toast('Store saved'); });
    });
    on('#logout', 'click', function () {
      state.userId = null;
      store.set('user', null);
      render();
      sdk('logout', function () {
        return Pushee.logout({ removeTags: ['loyalty_tier', 'favorite_drink', 'city', 'orders_count'] });
      }).then(function () { toast('Signed out'); });
    });
  }

  function identityHash(externalId) {
    if (!config.identityHashUrl) return Promise.resolve(null);
    return fetch(config.identityHashUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ external_id: externalId }),
    })
      .then(function (res) { return res.ok ? res.json().then(function (j) { return j.hash; }) : null; })
      .catch(function () { return null; });
  }

  function signIn(externalId) {
    var user = data.users.find(function (u) { return u.external_id === externalId; });
    state.userId = externalId;
    store.set('user', externalId);
    render();
    return identityHash(externalId)
      .then(function (hash) {
        return sdk('login', function () { return Pushee.login(externalId, { identityHash: hash }); });
      })
      .then(function (identity) {
        return sdk('setTags', function () {
          return Pushee.setTags({
            loyalty_tier: user.tags.loyalty_tier,
            favorite_drink: user.tags.favorite_drink,
            city: user.tags.city,
          });
        }).then(function () {
          if (identity) toast('Signed in as ' + user.name + (identity.identityVerified ? ' (verified)' : ''));
        });
      });
  }

  // 5. Inbox: the Cordova SDK has no Message Center API, so this lists the pushes received or
  // opened on this device (stored locally) with read, delete and mark all read.
  function renderInbox() {
    var html =
      '<h1>Inbox</h1>' +
      '<p class="muted">cordova-plugin-pushee 1.2.1 has no Message Center (inbox) API. This list keeps the pushes this device received or opened, on the device only.</p>';
    if (state.inbox.length === 0) {
      html += '<p class="muted">No messages yet.</p>';
    } else {
      html += '<button class="block" id="mark-all">Mark all read</button><div class="card">' +
        state.inbox.map(function (m) {
          return '<div class="row"><div data-open="' + esc(m.id) + '" role="button" tabindex="0">' +
            (m.read ? '' : '<span class="badge">new</span> ') + '<strong>' + esc(m.title) + '</strong><br>' +
            '<span class="muted">' + esc(m.body) + '</span></div>' +
            '<button data-delete="' + esc(m.id) + '" aria-label="Delete">✕</button></div>';
        }).join('') + '</div>';
    }
    view.innerHTML = html;
    on('#mark-all', 'click', function () {
      state.inbox.forEach(function (m) { m.read = true; });
      saveInbox();
      render();
    });
    view.querySelectorAll('[data-open]').forEach(function (el) {
      el.addEventListener('click', function () {
        var m = state.inbox.find(function (x) { return x.id === el.dataset.open; });
        if (!m) return;
        m.read = true;
        saveInbox();
        if (!openDeepLink(m.link)) render();
      });
    });
    view.querySelectorAll('[data-delete]').forEach(function (el) {
      el.addEventListener('click', function () {
        state.inbox = state.inbox.filter(function (x) { return x.id !== el.dataset.delete; });
        saveInbox();
        render();
      });
    });
  }

  // 6 + 7. In-app messages and Status / debug
  function renderDebug() {
    sdk('getSubscriberId', function () { return Pushee.getSubscriberId(); }).then(function (subscriberId) {
      if (route().name !== 'debug') return;
      var consent = consentGiven();
      function yes(v, t, f) { return '<span class="' + (v ? 'ok' : 'bad') + '">' + (v ? t : f) + '</span>'; }
      view.innerHTML =
        '<h1>Status</h1><div class="card"><dl>' +
        '<dt>Platform</dt><dd>' + esc((window.cordova && cordova.platformId) || 'unknown') + ' · cordova-plugin-pushee ' + esc(Pushee.SDK_VERSION) + '</dd>' +
        '<dt>App key</dt><dd>' + (config.pusheeAppKey === PLACEHOLDER_KEY ? '<span class="bad">placeholder</span>' : 'set') + '</dd>' +
        '<dt>Subscriber id</dt><dd>' + (subscriberId ? esc(subscriberId) : '<span class="bad">not registered</span>') + '</dd>' +
        '<dt>Push token</dt><dd>' + yes(!!subscriberId, 'registered', 'none yet') +
        ' <span class="muted">(the SDK keeps the token natively; a subscriber id means it reached Pushee)</span></dd>' +
        '<dt>Permission</dt><dd>' + esc(state.permission) + '</dd>' +
        '<dt>Consent</dt><dd>' + yes(consent, 'given', 'not given') + ' <span class="muted">(Pushee.isConsentGiven())</span></dd>' +
        '<dt>Signed in</dt><dd>' + esc(state.userId || 'no') + '</dd>' +
        '<dt>Last SDK error</dt><dd>' + esc(state.lastError) + '</dd>' +
        '</dl></div>' +
        '<label class="toggle card"><span><strong>Privacy consent</strong><br><span class="muted">Pushee.setConsentGiven()</span></span>' +
        '<input type="checkbox" id="consent" ' + (consent ? 'checked' : '') + ' /></label>' +
        '<button class="block" id="allow">Ask for notification permission</button>' +
        '<button class="block" id="flush">Flush queued SDK work</button>' +
        '<h2>In-app messages</h2>' +
        '<p class="muted">Shown by the SDK at session start when one matches this device ' +
        '(create one in the dashboard); its buttons open Brewly deep links.</p>' +
        '<h2>Last notification payload</h2><pre id="payload"></pre>' +
        '<button class="block" id="onboarding">Show onboarding again</button>';
      $('#payload').textContent = state.lastPayload ? JSON.stringify(state.lastPayload, null, 2) : 'none yet';
      on('#consent', 'change', function (e) { setConsent(e.target.checked); });
      on('#allow', 'click', askPermission);
      on('#flush', 'click', function () {
        sdk('flush', function () { return Pushee.flush(); }).then(function () { toast('Flushed'); });
      });
      on('#onboarding', 'click', function () {
        store.set('onboarded', null);
        render();
      });
    });
  }

  document.addEventListener('deviceready', function () {
    // Start the SDK before the first screen so the first SDK calls do not race init().
    startPushee().then(function () {
      window.addEventListener('hashchange', render);
      render();
      updateBadges();
    });
  }, false);
})();
