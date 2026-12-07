import React, { useState } from 'react';
import { BackHandler, TextInput, View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Button } from '../../atoms/Button/Button';
import { colors } from '../../../theme';
import { ModalScrim } from '../../atoms/ModalScrim/ModalScrim';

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
    <ModalScrim tint={colors.scrimSoft}>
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
          style={{ height: 60, paddingHorizontal: 18, fontSize: 22, color: colors.white, backgroundColor: 'rgba(8,36,160,0.7)', borderWidth: 2, borderColor: '#8fb0ff' }}
        />
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <Button label="Save" onPress={() => onSubmit(value.trim())} paddingX={30} />
          <Button label="Cancel" onPress={onCancel} paddingX={30} />
        </View>
      </View>
    </ModalScrim>
  );
}
