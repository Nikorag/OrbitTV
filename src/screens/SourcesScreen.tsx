import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { Focusable } from '../components/atoms/Focusable/Focusable';
import { Glow } from '../components/atoms/Glow/Glow';
import { EditModal } from '../components/organisms/EditModal/EditModal';
import { colors } from '../theme';
import { Editing, SECTIONS, useSourceRows } from './sourceRows';

export { SECTIONS };

/** Left-hand section list shown in the sidebar on the Settings screen. */
export function SourcesNav({ section, onSection, preferNav = true }: { section: string; onSection: (k: string) => void; preferNav?: boolean }) {
  return (
    <>
      <T size={30} weight={500} style={{ position: 'absolute', left: 40, top: 348 }}>Settings</T>
      <View style={{ position: 'absolute', left: 40, top: 400 }}>
        {SECTIONS.map((s) => (
          <Focusable key={s.key} hasTVPreferredFocus={preferNav && s.key === section} onFocusChange={(f) => f && onSection(s.key)} style={{ height: 36, justifyContent: 'center' }}>
            {(f) => <T size={f || s.key === section ? 22 : 18} weight={f || s.key === section ? 600 : 400} color={f || s.key === section ? colors.white : colors.textSoft}>{s.label}</T>}
          </Focusable>
        ))}
      </View>
    </>
  );
}

export function SourcesScreen({ section }: { section: string }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const rows = useSourceRows(section, setEditing);

  return (
    <>
      {/* The list scrolls inside its own full-height box (starting 110px down, rows slide up to the top edge as before). If it were allowed to overflow, focusing a row near the bottom scrolled the
          whole stage (sidebar included) and exposed the empty strip below it. */}
      <ScrollView style={{ position: 'absolute', left: 380, top: 0, width: 820, height: 720 }} contentContainerStyle={{ paddingTop: 110, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <View style={{ borderTopWidth: 1, borderTopColor: colors.line }}>
        {rows.map((r) => {
          const body = (f: boolean) => (
            <>
              <View style={{ gap: 6, flex: 1, paddingRight: 16 }}>
                <T size={20} weight={f || r.hint ? 600 : 400}>{r.label}</T>
                {r.hint ? <T size={16} weight={300} style={{ lineHeight: 22 }}>{r.hint}</T> : null}
              </View>
              <T size={19} weight={f ? 600 : 300} color={r.tone === 'error' ? colors.errorText : r.tone === 'ok' ? colors.ok : f ? colors.white : colors.textSoft} style={{ maxWidth: 380, textAlign: 'right' }} numberOfLines={2} ellipsizeMode="middle">{r.value}</T>
              {f && <Glow />}
            </>
          );
          const base = { minHeight: r.hint ? 84 : 56, paddingHorizontal: 18, paddingVertical: r.hint ? 12 : 0, flexDirection: 'row' as const, alignItems: 'center' as const, borderWidth: 1, borderColor: 'transparent', borderBottomColor: colors.line };
          return r.info ? (
            <View key={r.id} style={base}>{body(false)}</View>
          ) : (
            <Focusable key={r.id} onPress={r.onPress} style={base} focusedStyle={{ backgroundColor: 'rgba(8,36,160,0.55)', borderColor: '#8fb0ff' }}>
              {body}
            </Focusable>
          );
        })}
        </View>
      </ScrollView>
      {editing && <EditModal {...editing} onCancel={() => setEditing(null)} />}
    </>
  );
}
