import { Pushee } from '@pushee/react-native-expo';
import { useEffect, useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';

import { app } from '../data';
import { run, update, useDebug } from '../debug';
import { Button, Card, colors, styles } from '../ui';

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { permission, ready } = useDebug();
  const [consent, setConsent] = useState(Pushee.isConsentGiven());
  // Before init() has loaded the stored consent the getter says false: read it again once ready.
  useEffect(() => {
    if (ready) setConsent(Pushee.isConsentGiven());
  }, [ready]);

  const toggleConsent = async (given: boolean) => {
    setConsent(given);
    await run(`setConsentGiven(${given})`, () => Pushee.setConsentGiven(given));
  };

  const allow = async () => {
    const granted = await run('requestPermission', () => Pushee.requestPermission());
    if (granted !== undefined) update({ permission: granted ? 'granted' : 'denied' });
  };

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.h1}>Welcome to {app.name}</Text>
      <Text style={styles.p}>{app.tagline}</Text>

      <Card>
        <Text style={styles.h2}>Why notifications?</Text>
        <Text style={styles.p}>We tell you when your order is ready, when fresh beans land at your store and when happy hour starts. No spam, promise.</Text>
      </Card>

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.h2}>Share data with Pushee</Text>
            <Text style={styles.muted}>Until you switch this on, the SDK sends nothing (Pushee.setConsentGiven).</Text>
          </View>
          <Switch value={consent} onValueChange={toggleConsent} trackColor={{ true: colors.accent }} />
        </View>
      </Card>

      <Button title={permission === 'granted' ? 'Notifications allowed' : 'Allow notifications'} onPress={allow} />
      {permission === 'denied' && <Text style={styles.muted}>Permission denied. You can change it in the system settings.</Text>}
      <Button title="Continue to the menu" kind="secondary" onPress={onDone} />
    </ScrollView>
  );
}
