import { FlatList, Image, Pressable, Text, View } from 'react-native';

import { formatPrice, products, type Product } from '../data';
import { Button, Card, colors, styles } from '../ui';

export function Menu({ onOpen }: { onOpen: (product: Product) => void }) {
  return (
    <FlatList
      data={products}
      keyExtractor={(p) => p.id}
      contentContainerStyle={styles.screen}
      ListHeaderComponent={<Text style={styles.h1}>Menu</Text>}
      renderItem={({ item }) => (
        <Pressable onPress={() => onOpen(item)} accessibilityRole="button">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Image source={{ uri: item.image }} style={{ width: 56, height: 56, borderRadius: 10, backgroundColor: colors.border }} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.p, { fontWeight: '600' }]}>{item.name}</Text>
              <Text style={styles.muted}>{item.category}</Text>
            </View>
            <Text style={styles.p}>{formatPrice(item.price)}</Text>
          </Card>
        </Pressable>
      )}
    />
  );
}

export function ProductDetail({ product, onAdd, onBack }: { product: Product; onAdd: (product: Product) => void; onBack: () => void }) {
  return (
    <View style={styles.screen}>
      <Image source={{ uri: product.image }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 14, backgroundColor: colors.border }} />
      <Text style={styles.h1}>{product.name}</Text>
      <Text style={styles.muted}>{product.category}</Text>
      <Text style={[styles.h2, { color: colors.accent }]}>{formatPrice(product.price)}</Text>
      <Button title="Add to cart" onPress={() => onAdd(product)} />
      <Button title="Back to the menu" kind="secondary" onPress={onBack} />
    </View>
  );
}
