import { Pushee } from '@pushee/react-native-expo';
import { ScrollView, Text } from 'react-native';

import { log } from '../debug';
import { Button, Card, styles } from '../ui';

// In-app messages are created in the Pushee dashboard and drawn by <PusheeInAppMessageHost /> (mounted
// in App.tsx). The app only feeds local triggers and events; nothing here is sent to the server.
export function InApp({ cartSize }: { cartSize: number }) {
  const event = (name: string) => {
    Pushee.inAppMessages.triggerEvent(name);
    log(`inAppMessages.triggerEvent(${name})`);
  };

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.h1}>In-app messages</Text>
      <Card>
        <Text style={styles.p}>
          Create a message in the dashboard with an event trigger (for example <Text style={{ fontWeight: '700' }}>happy_hour_teaser</Text>) or a
          trigger condition on <Text style={{ fontWeight: '700' }}>cart_items</Text>, then fire it here. Sessions also evaluate messages on start.
        </Text>
      </Card>
      <Button title="Event: happy_hour_teaser" onPress={() => event('happy_hour_teaser')} />
      <Button title="Event: loyalty_offer" kind="secondary" onPress={() => event('loyalty_offer')} />
      <Button
        title={`Trigger: cart_items = ${cartSize}`}
        kind="secondary"
        onPress={() => {
          Pushee.inAppMessages.addTrigger('cart_items', cartSize);
          log(`inAppMessages.addTrigger(cart_items, ${cartSize})`);
        }}
      />
      <Button
        title="Clear triggers"
        kind="secondary"
        onPress={() => {
          Pushee.inAppMessages.clearTriggers();
          log('inAppMessages.clearTriggers()');
        }}
      />
    </ScrollView>
  );
}
