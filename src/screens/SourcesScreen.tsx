import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { Focusable } from '../components/atoms/Focusable/Focusable';
import { Glow } from '../components/atoms/Glow/Glow';
import { EditModal } from '../components/organisms/EditModal/EditModal';
import { PhoneSetupModal } from '../components/organisms/PhoneSetupModal';
import { useApp } from '../state/AppState';
import { colors } from '../theme';
import { Editing, SECTIONS, useSourceRows } from './sourceRows';
import { childrenAt, crumbsForPage, Navigate, nodeAt } from './iptvRows';

export { SECTIONS };

/**
 * Left-hand menu on the Settings screen. Level one is the sections; "IPTV sources" opens a tree of its own
 * (IPTV_TREE). `trail` is the branches entered (starting with 'iptv'; [] = the sections), `cur` the highlighted item.
 * OK on a branch enters it; OK on anything else moves into that page's rows (`onOpenPage`), like OK on the main menu
 * does. Back goes up one level (see App).
 */
export function SourcesNav({ section, onSection, trail = [], cur = '', onCur = () => {}, onEnter = () => {}, onOpenPage, preferNav = true }: { section: string; onSection: (k: string) => void; trail?: string[]; cur?: string; onCur?: (k: string) => void; onEnter?: (key: string) => void; onOpenPage?: () => void; preferNav?: boolean }) {
  const inTree = trail.length > 0;
  const rel = trail.slice(1);
  const nodes = inTree ? childrenAt(rel) : [];
  const title = !inTree ? 'Settings' : rel.length ? (nodeAt(rel.slice(0, -1), rel[rel.length - 1])?.label ?? 'IPTV sources') : 'IPTV sources';
  return (
    <>
      <T size={30} weight={500} style={{ position: 'absolute', left: 40, top: 348 }}>{title}</T>
      <View style={{ position: 'absolute', left: 40, top: inTree ? 396 : 400 }}>
        {inTree
          ? nodes.map((n) => {
              const on = (f: boolean) => f || n.key === cur;
              return (
                <Focusable key={n.key} hasTVPreferredFocus={preferNav && n.key === cur} onFocusChange={(f) => f && onCur(n.key)} onPress={n.children ? () => onEnter(n.key) : onOpenPage} style={{ height: 34, justifyContent: 'center' }}>
                  {(f) => <T size={on(f) ? 21 : 18} weight={on(f) ? 600 : 400} color={on(f) ? colors.white : colors.textSoft}>{n.label}{n.children ? '  ›' : ''}</T>}
                </Focusable>
              );
            })
          : SECTIONS.map((s) => (
              <Focusable key={s.key} hasTVPreferredFocus={preferNav && s.key === section} onFocusChange={(f) => f && onSection(s.key)} onPress={s.key === 'iptv' ? () => onEnter('iptv') : onOpenPage} style={{ height: 36, justifyContent: 'center' }}>
                {(f) => <T size={f || s.key === section ? 22 : 18} weight={f || s.key === section ? 600 : 400} color={f || s.key === section ? colors.white : colors.textSoft}>{s.label}{s.key === 'iptv' ? '  ›' : ''}</T>}
              </Focusable>
            ))}
      </View>
    </>
  );
}

export function SourcesScreen({ section, page = 'status', navigate, onRowFocus }: { section: string; page?: string; navigate?: Navigate; /** A row took focus: the viewer is in the page, not the menu beside it. */ onRowFocus?: () => void }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const { settings, update, sources, addSource, connectJellyfin, disconnectJellyfin } = useApp();
  const [phoneSetup, setPhoneSetup] = useState(false);
  // Sign in only after the address, username and server type from the same save have been applied.
  const [pendingPassword, setPendingPassword] = useState<string | null>(null);
  useEffect(() => {
    if (pendingPassword === null) return;
    setPendingPassword(null);
    connectJellyfin(pendingPassword);
  }, [pendingPassword, connectJellyfin]);
  const openPhoneSetup = useCallback(() => setPhoneSetup(true), []);
  const rows = useSourceRows(section, setEditing, page, navigate, openPhoneSetup);

  const here = SECTIONS.find((x) => x.key === section)?.label ?? '';
  // A source's own page adds its name (the Name row) to the trail.
  const source = rows[0]?.id === 'b' ? rows.find((r) => r.id === 'n')?.value : undefined;
  const crumbs = ['Settings', ...(section === 'iptv' ? crumbsForPage(page) : [here]), ...(source ? [source] : [])];

  return (
    <>
      <Breadcrumb crumbs={crumbs} />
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
            <Focusable key={r.id} onPress={r.onPress} onFocusChange={(f) => { if (f) onRowFocus?.(); }} hasTVPreferredFocus={r.preferred} style={base} focusedStyle={{ backgroundColor: 'rgba(8,36,160,0.55)', borderColor: '#8fb0ff' }}>
              {body}
            </Focusable>
          );
        })}
        </View>
      </ScrollView>
      {editing && <EditModal {...editing} onCancel={() => setEditing(null)} />}
      {phoneSetup && <PhoneSetupModal settings={settings} sources={sources} onChange={update} onAddSource={addSource} onSignIn={setPendingPassword} onDisconnect={disconnectJellyfin} onClose={() => setPhoneSetup(false)} />}
    </>
  );
}

/** Where you are in Settings: "Settings › IPTV sources › Sources …", the last step brightest. */
export function Breadcrumb({ crumbs }: { crumbs: string[] }) {
  return (
    <View style={{ position: 'absolute', left: 398, top: 48, width: 790, flexDirection: 'row', alignItems: 'center', flexWrap: 'nowrap', overflow: 'hidden' }}>
      {crumbs.map((c, i) => {
        const last = i === crumbs.length - 1;
        return (
          <React.Fragment key={`${i}:${c}`}>
            {i > 0 && <T size={17} weight={300} color={colors.textSoft} style={{ marginHorizontal: 10 }}>›</T>}
            <T size={last ? 19 : 17} weight={last ? 600 : 300} color={last ? colors.white : colors.textSoft} numberOfLines={1} style={{ flexShrink: last ? 1 : 0 }}>{c}</T>
          </React.Fragment>
        );
      })}
    </View>
  );
}
