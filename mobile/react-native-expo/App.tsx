import { Pushee, PusheeInAppMessageHost, useInboxUnreadCount } from '@pushee/react-native-expo';
import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { findProduct, type Product, type User } from './src/data';
import { fire, log, update } from './src/debug';
import { Account } from './src/screens/Account';
import { Cart } from './src/screens/Cart';
import { InApp } from './src/screens/InApp';
import { Inbox } from './src/screens/Inbox';
import { Menu, ProductDetail } from './src/screens/Menu';
import { Onboarding } from './src/screens/Onboarding';
import { Status } from './src/screens/Status';
import { colors } from './src/ui';

type Tab = 'menu' | 'cart' | 'account' | 'inbox' | 'inapp' | 'status';
const TABS: { key: Tab; label: string }[] = [
  { key: 'menu', label: 'Menu' },
  { key: 'cart', label: 'Cart' },
  { key: 'account', label: 'Account' },
  { key: 'inbox', label: 'Inbox' },
  { key: 'inapp', label: 'In-app' },
  { key: 'status', label: 'Status' },
];

export default function App() {
  const [onboarded, setOnboarded] = useState(false);
  const [tab, setTab] = useState<Tab>('menu');
  const [product, setProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<string[]>([]);
  const [lastOrderId, setLastOrderId] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [ordersCount, setOrdersCount] = useState(0);
  const [storeId, setStoreId] = useState<string | null>(null);
  const unread = useInboxUnreadCount();

  const openProduct = useCallback((p: Product) => {
    setProduct(p);
    setTab('menu');
    setOnboarded(true);
    fire('trackEvent(product_viewed)', () => Pushee.trackEvent('product_viewed', { product_id: p.id }));
  }, []);

  // brewly://products/<id> opens that product, brewly://orders/latest opens the cart.
  const handleUrl = useCallback(
    (url: string | null | undefined) => {
      if (!url) return;
      const match = /^brewly:\/\/([^/?#]+)\/([^/?#]+)/.exec(url);
      if (!match) return;
      log(`deep link: ${url}`);
      if (match[1] === 'products') {
        const p = findProduct(decodeURIComponent(match[2]));
        if (p) openProduct(p);
      } else if (match[1] === 'orders' && match[2] === 'latest') {
        setOnboarded(true);
        setProduct(null);
        setTab('cart');
      }
    },
    [openProduct],
  );

  useEffect(() => {
    // A tapped push's `url` is opened by the SDK with Linking.openURL and arrives here.
    void Linking.getInitialURL().then(handleUrl);
    const linkSub = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    const received = Pushee.addNotificationReceivedListener((notification) => {
      log(`received: ${notification.title ?? notification.notificationId}`);
      update({ lastNotification: notification });
    });
    const opened = Pushee.addNotificationOpenedListener(({ notification, actionId }) => {
      log(`opened: ${notification.title ?? notification.notificationId}${actionId ? ` (button ${actionId})` : ''}`);
      update({ lastNotification: notification });
    });
    // In-app message buttons with a deep_link action go through the same router.
    Pushee.inAppMessages.setDeepLinkHandler(handleUrl);
    const inAppClicks = Pushee.inAppMessages.addClickListener((e) => log(`in-app click: ${e.messageId} ${e.buttonId}`));
    return () => {
      linkSub.remove();
      received.remove();
      opened.remove();
      inAppClicks.remove();
      Pushee.inAppMessages.setDeepLinkHandler(null);
    };
  }, [handleUrl]);

  const addToCart = (p: Product) => {
    setCart((c) => [...c, p.id]);
    fire('trackEvent(added_to_cart)', () => Pushee.trackEvent('added_to_cart', { product_id: p.id, price: p.price }, p.price));
  };

  const placeOrder = () => {
    const total = Math.round(cart.reduce((sum, id) => sum + (findProduct(id)?.price ?? 0), 0) * 100) / 100;
    const orderId = `ord_${Date.now()}`;
    const next = ordersCount + 1;
    fire('trackEvent(order_placed)', () => Pushee.trackEvent('order_placed', { order_id: orderId, total, items: cart.length }, total));
    fire('setTags(orders_count)', () => Pushee.setTags({ orders_count: String(next) }));
    setOrdersCount(next);
    setLastOrderId(orderId);
    setCart([]);
  };

  const signIn = (u: User) => {
    setUser(u);
    setOrdersCount(Number(u.tags.orders_count) || 0);
    // Not awaited: with consent pending the SDK keeps the call and replays it after consent.
    fire(`login(${u.external_id})`, () => Pushee.login(u.external_id));
    fire('setTags(profile)', () =>
      Pushee.setTags({ loyalty_tier: u.tags.loyalty_tier, favorite_drink: u.tags.favorite_drink, city: u.tags.city }),
    );
  };

  const signOut = () => {
    fire('logout', () => Pushee.logout({ removeTags: ['loyalty_tier', 'favorite_drink', 'city', 'orders_count', 'store'] }));
    setUser(null);
    setOrdersCount(0);
  };

  const selectStore = (id: string) => {
    setStoreId(id);
    fire('trackEvent(store_selected)', () => Pushee.trackEvent('store_selected', { store_id: id }));
    fire('setTags(store)', () => Pushee.setTags({ store: id }));
  };

  let screen;
  if (!onboarded) {
    screen = <Onboarding onDone={() => setOnboarded(true)} />;
  } else if (tab === 'menu') {
    screen = product ? <ProductDetail product={product} onAdd={addToCart} onBack={() => setProduct(null)} /> : <Menu onOpen={openProduct} />;
  } else if (tab === 'cart') {
    screen = <Cart items={cart} lastOrderId={lastOrderId} onPlaceOrder={placeOrder} />;
  } else if (tab === 'account') {
    screen = <Account user={user} storeId={storeId} onSignIn={signIn} onSignOut={signOut} onSelectStore={selectStore} />;
  } else if (tab === 'inbox') {
    screen = <Inbox />;
  } else if (tab === 'inapp') {
    screen = <InApp cartSize={cart.length} />;
  } else {
    screen = <Status />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: Constants.statusBarHeight }}>
      <StatusBar style="dark" />
      <View style={{ flex: 1 }}>{screen}</View>
      {onboarded && (
        <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingBottom: 20 }}>
          {TABS.map((t) => {
            const active = t.key === tab;
            const badge = t.key === 'cart' ? cart.length : t.key === 'inbox' ? unread : 0;
            return (
              <Pressable
                key={t.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setTab(t.key);
                  if (t.key === 'menu') setProduct(null);
                }}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 12 }}
              >
                <Text style={{ fontSize: 12, fontWeight: active ? '700' : '500', color: active ? colors.accent : colors.muted }}>
                  {t.label}
                  {badge > 0 ? ` (${badge})` : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {/* Last child of the full-screen root: draws dashboard in-app messages over the app. */}
      <PusheeInAppMessageHost insets={{ top: Constants.statusBarHeight, bottom: 20 }} />
    </View>
  );
}
