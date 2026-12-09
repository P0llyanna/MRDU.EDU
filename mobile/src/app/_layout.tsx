import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const resolvedScheme = Platform.OS === 'web' && !isMounted ? 'light' : colorScheme;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={resolvedScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AnimatedSplashOverlay />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="sign-in-student" />
          <Stack.Screen name="sign-in-faculty" />
          <Stack.Screen name="faculty-dashboard" />
          <Stack.Screen name="sign-in-cr" />
          <Stack.Screen name="cr-dashboard" />
          <Stack.Screen name="faculty-dashboard" />
          <Stack.Screen name="faculty-attendance" />
          <Stack.Screen name="student-dashboard" />
          <Stack.Screen name="task/[taskId]" />
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
