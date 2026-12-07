// Native builds play Jellyfin media through expo-video; this is only used on web.
type Props = { url: string; hls: boolean; onElement: (el: any) => void; onReady: () => void; onLoading: () => void; onError: (msg: string) => void };
export function WebVodVideo(_: Props) {
  return null;
}
