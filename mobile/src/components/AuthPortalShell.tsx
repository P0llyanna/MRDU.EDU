import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

const MR_LOGO = require('@/assets/images/MRlogo.png');

export const ArrowLeftIcon: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 14,
}) => (
  <View style={[styles.iconBox, { width: size, height: size }]} accessible={false}>
    <View
      style={{
        position: 'absolute',
        right: 2,
        width: size * 0.62,
        height: 1.75,
        backgroundColor: color,
        borderRadius: 1,
      }}
    />
    <View
      style={{
        position: 'absolute',
        left: 2.5,
        width: size * 0.36,
        height: size * 0.36,
        borderBottomWidth: 1.75,
        borderLeftWidth: 1.75,
        borderColor: color,
        transform: [{ rotate: '45deg' }],
      }}
    />
  </View>
);

export const ArrowRightIcon: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 16,
}) => (
  <View style={[styles.iconBox, { width: size, height: size }]} accessible={false}>
    <View
      style={{
        position: 'absolute',
        left: 2,
        width: size * 0.62,
        height: 1.75,
        backgroundColor: color,
        borderRadius: 1,
      }}
    />
    <View
      style={{
        position: 'absolute',
        right: 2.5,
        width: size * 0.36,
        height: size * 0.36,
        borderTopWidth: 1.75,
        borderRightWidth: 1.75,
        borderColor: color,
        transform: [{ rotate: '45deg' }],
      }}
    />
  </View>
);

export const UserIcon: React.FC<{ color?: string }> = ({ color = '#94A3B8' }) => (
  <View style={[styles.iconBox, { width: 16, height: 16 }]} accessible={false}>
    <View
      style={{
        width: 6,
        height: 6,
        borderRadius: 3,
        borderWidth: 1.6,
        borderColor: color,
        marginBottom: 1.5,
      }}
    />
    <View
      style={{
        width: 11,
        height: 5.5,
        borderTopLeftRadius: 5.5,
        borderTopRightRadius: 5.5,
        borderWidth: 1.6,
        borderBottomWidth: 0,
        borderColor: color,
      }}
    />
  </View>
);

export const LockIcon: React.FC<{ color?: string }> = ({ color = '#94A3B8' }) => (
  <View style={[styles.iconBox, { width: 16, height: 16 }]} accessible={false}>
    <View
      style={{
        width: 7,
        height: 5,
        borderTopLeftRadius: 3.5,
        borderTopRightRadius: 3.5,
        borderWidth: 1.6,
        borderBottomWidth: 0,
        borderColor: color,
        marginBottom: -1,
      }}
    />
    <View
      style={{
        width: 11,
        height: 7.5,
        borderRadius: 2,
        borderWidth: 1.6,
        borderColor: color,
      }}
    />
  </View>
);

export const AlertCircleIcon: React.FC<{ color?: string }> = ({ color = '#BE123C' }) => (
  <View
    style={[
      styles.iconBox,
      {
        width: 16,
        height: 16,
        borderRadius: 8,
        borderWidth: 1.6,
        borderColor: color,
      },
    ]}
    accessible={false}
  >
    <View
      style={{
        width: 1.75,
        height: 5,
        backgroundColor: color,
        borderRadius: 1,
        marginBottom: 1.5,
      }}
    />
    <View
      style={{
        width: 2,
        height: 2,
        borderRadius: 1,
        backgroundColor: color,
      }}
    />
  </View>
);

interface AuthPortalShellProps {
  children: React.ReactNode;
}

/**
 * Shared Academic Portal shell matching SignInPage.tsx on mobile:
 * slate-50 background, top MR University logo header, white card slot, and Return to Landing Page link.
 */
export const AuthPortalShell: React.FC<AuthPortalShellProps> = ({ children }) => {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.innerContainer}>
            {/* Top Header Logo */}
            <Pressable
              onPress={() => router.replace('/')}
              accessibilityRole="button"
              accessibilityLabel="Return to Landing Page"
              style={({ pressed }) => [styles.headerLogoRow, pressed && { opacity: 0.85 }]}
            >
              <View style={styles.logoBox}>
                <Image
                  source={MR_LOGO}
                  style={styles.logoImage}
                  contentFit="contain"
                  accessibilityLabel="Malla Reddy University Logo"
                />
              </View>
              <View style={styles.headerTextCol}>
                <Text style={styles.portalTitle}>Academic Portal</Text>
                <Text style={styles.portalSubtitle}>Assignment &amp; Task Manager</Text>
              </View>
            </Pressable>

            {/* Card Content */}
            <View style={styles.card}>{children}</View>

            {/* Bottom Return to Landing Page Link */}
            <View style={styles.footerLinkWrapper}>
              <Pressable
                onPress={() => router.replace('/')}
                accessibilityRole="button"
                accessibilityLabel="Return to Landing Page"
                style={({ pressed }) => pressed && { opacity: 0.7 }}
              >
                <Text style={styles.footerLinkText}>← Return to Landing Page</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  flex1: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: 16,
  },
  innerContainer: {
    width: '100%',
    maxWidth: 448,
    alignSelf: 'center',
  },
  headerLogoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  logoBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  headerTextCol: {
    alignItems: 'flex-start',
  },
  portalTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: '#0F172A',
    lineHeight: 24,
  },
  portalSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  card: {
    marginTop: 32,
    backgroundColor: '#FFFFFF',
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.8)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  footerLinkWrapper: {
    marginTop: 24,
    alignItems: 'center',
  },
  footerLinkText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  iconBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
