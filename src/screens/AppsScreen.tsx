import React, { useEffect, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';
import { AppTile } from '../components/molecules/AppTile/AppTile';
import { FocusStrip } from '../components/molecules/FocusStrip/FocusStrip';
import { SectionTitle } from '../components/molecules/SectionTitle/SectionTitle';
import { T } from '../components/atoms/T/T';
import { colors } from '../theme';
import { launchApp } from '../lib/launcher';
import { useApps } from '../lib/useApps';

const COLS = 4;

/** Apps: a carousel of the apps you've chosen (plus the streaming apps found on the TV); All Apps adds or removes them. */
export function AppsScreen() {
  const { installed, shown, isShown, add, remove } = useApps();
  const [all, setAll] = useState(false);
  const [cameBack, setCameBack] = useState(false);
  const [note, setNote] = useState('');

  // Back from All Apps returns to the carousel rather than leaving the Apps screen.
  useEffect(() => {
    if (!all) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setAll(false); setCameBack(true); return true; });
    return () => sub.remove();
  }, [all]);

  const open = async (id: string, label: string) => {
    setNote('');
    if (!(await launchApp(id))) setNote(`Couldn't open ${label}.`);
  };

  if (!installed || !shown) {
    return (
      <View style={{ position: 'absolute', left: 320, top: 0, width: 960, height: 720 }}>
        <T size={22} weight={300} color={colors.textSoft} style={{ marginLeft: 36, marginTop: 130 }}>Loading apps…</T>
      </View>
    );
  }

  if (all) {
    return (
      <ScrollView key="all" style={{ position: 'absolute', left: 320, top: 0, width: 960, height: 720 }} contentContainerStyle={{ paddingTop: 70, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <SectionTitle>All apps</SectionTitle>
        <T size={18} weight={300} color={colors.textSoft} style={{ marginLeft: 36, marginTop: 6, marginBottom: 14 }}>Select an app to add it to, or remove it from, your Apps. Back to return.</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingHorizontal: 36, width: 36 * 2 + COLS * 200 + (COLS - 1) * 16 }}>
          {installed.map((a) => (
            <AppTile key={a.id} id={a.id} label={a.label} labelAlways checked={isShown(a.id)} onPress={() => (isShown(a.id) ? remove(a.id) : add(a.id))} />
          ))}
        </View>
        {installed.length === 0 ? <T size={20} weight={300} color={colors.textSoft} style={{ marginLeft: 36 }}>No apps were found on this device.</T> : null}
      </ScrollView>
    );
  }

  // Stacked rows with light headings, like Sky's Apps page: your apps, then a row to find more.
  return (
    <ScrollView key="carousel" style={{ position: 'absolute', left: 320, top: 0, width: 960, height: 720 }} contentContainerStyle={{ paddingTop: 100, paddingBottom: 30 }} showsVerticalScrollIndicator={false}>
      <SectionTitle weight={400} top={0}>My apps</SectionTitle>
      {shown.length ? (
        <FocusStrip style={{ marginTop: 10 }} contentStyle={{ gap: 24 }}>
          {shown.map((a) => <AppTile key={a.id} id={a.id} label={a.label} onPress={() => open(a.id, a.label)} onLongPress={() => remove(a.id)} />)}
        </FocusStrip>
      ) : (
        <T size={20} weight={300} color={colors.textSoft} style={{ marginLeft: 36, marginTop: 14, marginBottom: 14 }}>Nothing here yet. Open All Apps to choose the apps you want.</T>
      )}
      <T size={16} weight={300} color={colors.textSoft} style={{ marginLeft: 36, marginTop: 2 }}>{note || (shown.length ? 'Hold OK on an app to remove it.' : '')}</T>
      <SectionTitle weight={400} top={26}>More</SectionTitle>
      <FocusStrip style={{ marginTop: 10 }} contentStyle={{ gap: 24 }}>
        <AppTile key="__all" label="All Apps" preferred={cameBack} onPress={() => { setAll(true); setCameBack(false); }} />
      </FocusStrip>
    </ScrollView>
  );
}
