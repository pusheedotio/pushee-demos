import { Pushee, SDK_VERSION } from '@pushee/react-native-expo';
import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';

import { run, useDebug } from '../debug';
import { Button, Card, Row, colors, styles } from '../ui';

export function Status() {
  const debug = useDebug();
  const [subscriberId, setSubscriberId] = useState(Pushee.getSubscriberId());
  const refresh = () => setSubscriberId(Pushee.getSubscriberId());

  useEffect(refresh, [debug]);

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.h1}>Status</Text>
      <Card>
        <Row label="SDK" value={`@pushee/react-native-expo ${SDK_VERSION}`} />
        <Row label="Subscriber id" value={subscriberId ?? 'not registered yet'} />
        {/* The SDK keeps the APNs / FCM token internal; a subscriber id means it was registered with one. */}
        <Row label="Push token" value={subscriberId ? 'present (device registered)' : 'not registered (SDK does not expose the token)'} />
        <Row label="Permission" value={debug.permission === 'unknown' ? 'unknown (not asked this launch)' : debug.permission} />
        <Row label="Consent" value={Pushee.isConsentGiven() ? 'given' : 'not given (SDK sends nothing)'} />
      </Card>

      <Card>
        <Text style={styles.h2}>Last SDK error</Text>
        <Text style={[styles.p, { color: debug.lastError ? colors.danger : colors.muted }]} selectable>
          {debug.lastError ?? 'none'}
        </Text>
      </Card>

      <Card>
        <Text style={styles.h2}>Last notification</Text>
        <Text style={[styles.muted, { fontFamily: 'Courier' }]} selectable>
          {debug.lastNotification ? JSON.stringify(debug.lastNotification, null, 2) : 'none received or opened yet'}
        </Text>
      </Card>

      <Button
        title="Flush queue and refresh"
        kind="secondary"
        onPress={async () => {
          await run('flush', () => Pushee.flush());
          refresh();
        }}
      />

      <Card>
        <Text style={styles.h2}>Log</Text>
        {debug.log.map((line, i) => (
          <Text key={i} style={styles.muted} selectable>
            {line}
          </Text>
        ))}
      </Card>
    </ScrollView>
  );
}
