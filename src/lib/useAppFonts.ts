import { useFonts, Figtree_300Light, Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold } from '@expo-google-fonts/figtree';

/** True once the app's fonts are loaded. */
export function useAppFonts(): boolean {
  const [loaded] = useFonts({ Figtree_300Light, Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold });
  return loaded;
}
