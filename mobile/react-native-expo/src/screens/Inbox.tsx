import { PusheeInbox } from '@pushee/react-native-expo';
import { Linking, Text, View } from 'react-native';

import { log, update } from '../debug';
import { colors, styles } from '../ui';

// The SDK's drop-in Message Center: list, unread dots, pull to refresh, delete, "Mark all read".
export function Inbox() {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[styles.h1, { paddingHorizontal: 16, paddingTop: 16 }]}>Inbox</Text>
      <PusheeInbox
        accentColor={colors.accent}
        colorScheme="light"
        style={{ flex: 1 }}
        onSelect={(message) => {
          log(`inbox: opened ${message.id}`);
          // A Brewly link in the message data (or the push url) opens the product / cart.
          const link = message.data?.url ?? message.data?.deep_link;
          if (typeof link === 'string') void Linking.openURL(link).catch(() => log(`cannot open ${link}`));
        }}
        onError={(error) => update({ lastError: `inbox: ${(error as Error).message}` })}
      />
    </View>
  );
}
