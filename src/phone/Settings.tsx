import React, { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { Editing, SECTIONS, useSourceRows } from '../screens/sourceRows';
import { childrenAt, pageFor } from '../screens/iptvRows';
import { colors, fonts } from '../theme';
import { Chip, PAD, Sheet, Title } from './ui';

/** The same settings as the Settings screen on the TV (the rows come from the same code), as a list: tap a row to change it. */
export function PhoneSettings() {
  const [section, setSection] = useState('jellyfin');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [trail, setTrail] = useState<string[]>([]); // IPTV sources menu: branches entered
  const [cur, setCur] = useState('status');
  const goTo = (rel: string[], key: string) => { setTrail(rel); setCur(key); };
  const rows = useSourceRows(section, setEditing, pageFor(trail, cur), goTo);

  return (
    <View style={{ flex: 1 }}>
      <Title>Settings</Title>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: PAD, gap: 8, paddingBottom: 12 }}>
        {SECTIONS.map((s) => <Chip key={s.key} label={s.label} active={s.key === section} onPress={() => { setSection(s.key); setTrail([]); setCur('status'); }} />)}
      </ScrollView>
      {section === 'iptv' && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: PAD, gap: 8, paddingBottom: 12 }}>
          {trail.length > 0 && <Chip label="‹ Back" active={false} onPress={() => { setCur(trail[trail.length - 1]); setTrail(trail.slice(0, -1)); }} />}
          {childrenAt(trail).map((n) => <Chip key={n.key} label={n.label + (n.children ? ' ›' : '')} active={n.key === cur} onPress={() => { if (n.children) { setTrail([...trail, n.key]); setCur(n.children[0].key); } else setCur(n.key); }} />)}
        </ScrollView>
      )}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ borderTopWidth: 1, borderTopColor: colors.line }}>
          {rows.map((r) => {
            const body = (
              <>
                <View style={{ flex: 1, gap: 4 }}>
                  <T size={16} weight={500}>{r.label}</T>
                  {r.hint ? <T size={13} weight={300} color={colors.textSoft} style={{ lineHeight: 18 }}>{r.hint}</T> : null}
                </View>
                {r.value ? <T size={14} weight={300} color={r.tone === 'error' ? colors.errorText : r.tone === 'ok' ? colors.ok : colors.textSoft} style={{ maxWidth: '45%', textAlign: 'right' }} numberOfLines={3} ellipsizeMode="middle">{r.value}</T> : null}
              </>
            );
            const style = { minHeight: 56, paddingHorizontal: PAD, paddingVertical: 10, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line };
            return r.info ? <View key={r.id} style={style}>{body}</View> : <Pressable key={r.id} onPress={r.onPress} style={style}>{body}</Pressable>;
          })}
        </View>
        <T size={12} weight={300} color={colors.textSoft} style={{ padding: PAD, lineHeight: 17 }}>
          In a browser, your servers must allow this page to reach them: an HTTPS page can only call HTTPS servers, and playlists and guides need CORS.
        </T>
      </ScrollView>
      {editing && <EditSheet {...editing} onCancel={() => setEditing(null)} />}
    </View>
  );
}

function EditSheet({ title, initial, secret, placeholder, onSubmit, onCancel }: Editing & { onCancel: () => void }) {
  const [v, setV] = useState(initial);
  return (
    <Sheet onClose={onCancel}>
      <View style={{ padding: PAD, gap: 12 }}>
        <T size={18} weight={500}>{title}</T>
        <TextInput
          autoFocus
          value={v}
          onChangeText={setV}
          secureTextEntry={secret}
          placeholder={placeholder}
          placeholderTextColor="rgba(255,255,255,0.45)"
          autoCapitalize="none"
          autoCorrect={false}
          onSubmitEditing={() => onSubmit(v.trim())}
          style={{ height: 46, paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,0.16)', color: colors.white, fontFamily: fonts[400], fontSize: 16 } as any}
        />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable onPress={onCancel} style={{ flex: 1, height: 46, borderRadius: 23, borderWidth: 1, borderColor: colors.outline, alignItems: 'center', justifyContent: 'center' }}><T size={16} weight={600}>Cancel</T></Pressable>
          <Pressable onPress={() => onSubmit(v.trim())} style={{ flex: 1, height: 46, borderRadius: 23, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}><T size={16} weight={600} color={colors.bgB}>Save</T></Pressable>
        </View>
      </View>
    </Sheet>
  );
}
