import React, { useState } from 'react';
import { BackHandler, TextInput, View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Focusable } from '../../atoms/Focusable/Focusable';
import { colors } from '../../../theme';

type Props = { title: string; initial: string; secret?: boolean; placeholder?: string; onSubmit: (v: string) => void; onCancel: () => void };

/** Full-screen text entry. The Android TV on-screen keyboard opens when the field is focused. */
export function EditModal({ title, initial, secret, placeholder, onSubmit, onCancel }: Props) {
  const [value, setValue] = useState(initial);

  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onCancel();
      return true;
    });
    return () => sub.remove();
  }, [onCancel]);

  return (
    <View {...({ dataSet: { modal: '1' } } as any)} style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 720, backgroundColor: 'rgba(3,12,60,0.92)', zIndex: 100, elevation: 100, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 860, gap: 20 }}>
        <T size={30} weight={500}>{title}</T>
        <TextInput
          autoFocus
          value={value}
          onChangeText={setValue}
          secureTextEntry={secret}
          placeholder={placeholder}
          placeholderTextColor="#8fa6e8"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={secret ? 'default' : 'url'}
          returnKeyType="done"
          onSubmitEditing={() => onSubmit(value.trim())}
          style={{ height: 60, paddingHorizontal: 18, fontSize: 22, color: '#fff', backgroundColor: 'rgba(8,36,160,0.7)', borderWidth: 2, borderColor: '#8fb0ff' }}
        />
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <Focusable onPress={() => onSubmit(value.trim())} style={{ height: 48, paddingHorizontal: 30, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' }} focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}>
            <T size={19} weight={500}>Save</T>
          </Focusable>
          <Focusable onPress={onCancel} style={{ height: 48, paddingHorizontal: 30, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' }} focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}>
            <T size={19} weight={500}>Cancel</T>
          </Focusable>
        </View>
      </View>
    </View>
  );
}
