import { ScrollView, Text } from 'react-native';

import { findProduct, formatPrice } from '../data';
import { Button, Card, Row, styles } from '../ui';

export function Cart({ items, lastOrderId, onPlaceOrder }: { items: string[]; lastOrderId: string | null; onPlaceOrder: () => void }) {
  const lines = items.map((id) => findProduct(id)).filter((p) => p !== undefined);
  const total = lines.reduce((sum, p) => sum + p.price, 0);

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.h1}>Cart</Text>
      {lastOrderId && (
        <Card>
          <Text style={styles.h2}>Latest order</Text>
          <Text style={styles.p}>Order {lastOrderId} is being brewed. We will send you a push when it is ready.</Text>
        </Card>
      )}
      <Card>
        {lines.length === 0 ? (
          <Text style={styles.muted}>Your cart is empty. Add something from the menu.</Text>
        ) : (
          lines.map((p, i) => <Row key={`${p.id}-${i}`} label={p.name} value={formatPrice(p.price)} />)
        )}
        <Row label="Total" value={formatPrice(total)} />
      </Card>
      <Button title="Place order" onPress={onPlaceOrder} disabled={lines.length === 0} />
    </ScrollView>
  );
}
