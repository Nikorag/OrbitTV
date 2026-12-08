import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { usePreventHideSplashScreen, useHideSplashScreenCallback } from '@amazon-devices/react-native-kepler';
import { useReportFullyDrawn } from '@amazon-devices/kepler-performance-api';

/** Vega keeps its splash screen up until told otherwise, and wants to be told when the app is fully drawn. */
export function useAppStartup(): () => void {
  usePreventHideSplashScreen();
  const hideSplashScreen = useHideSplashScreenCallback();
  const reportFullyDrawn = useReportFullyDrawn();
  const appState = useRef(AppState.currentState ?? 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      const was = appState.current;
      appState.current = next;
      if ((was === 'inactive' || was === 'background') && next === 'active') reportFullyDrawn();
    });
    return () => sub.remove();
  }, [reportFullyDrawn]);
  return useCallback(() => {
    hideSplashScreen(); // must come before reportFullyDrawn
    reportFullyDrawn();
  }, [hideSplashScreen, reportFullyDrawn]);
}
