import { Pressable, ScrollView, Text } from 'react-native';

import { stores, users, type User } from '../data';
import { Button, Card, colors, styles } from '../ui';

interface Props {
  user: User | null;
  storeId: string | null;
  onSignIn: (user: User) => void;
  onSignOut: () => void;
  onSelectStore: (storeId: string) => void;
}

export function Account({ user, storeId, onSignIn, onSignOut, onSelectStore }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.h1}>Account</Text>
      {user ? (
        <Card>
          <Text style={styles.h2}>{user.name}</Text>
          <Text style={styles.muted}>
            {user.external_id} · {user.tags.loyalty_tier} · {user.tags.city}
          </Text>
          <Button title="Sign out" kind="secondary" onPress={onSignOut} />
        </Card>
      ) : (
        <Card>
          <Text style={styles.h2}>Sign in as</Text>
          {users.map((u) => (
            <Button key={u.external_id} title={`${u.name} (${u.tags.loyalty_tier})`} kind="secondary" onPress={() => onSignIn(u)} />
          ))}
        </Card>
      )}

      <Card>
        <Text style={styles.h2}>Your store</Text>
        {stores.map((s) => {
          const selected = s.id === storeId;
          return (
            <Pressable
              key={s.id}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onSelectStore(s.id)}
              style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border }}
            >
              <Text style={[styles.p, selected && { fontWeight: '700', color: colors.accent }]}>
                {selected ? '● ' : '○ '}
                {s.name}, {s.city}
              </Text>
            </Pressable>
          );
        })}
      </Card>
    </ScrollView>
  );
}
