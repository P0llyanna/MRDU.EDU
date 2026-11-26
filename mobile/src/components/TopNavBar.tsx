import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const MR_LOGO = require('@/assets/images/MRlogo.png');

/**
 * Crisp white login/enter icon (`->|`) matching the website's Lucide LogIn icon,
 * implemented with pure React Native views to avoid extra icon dependencies.
 */
const LogInIcon: React.FC = () => (
  <View style={styles.iconContainer} accessible={false}>
    <View style={styles.iconArrowShaft} />
    <View style={styles.iconArrowHead} />
    <View style={styles.iconDoorBracket} />
  </View>
);

export const TopNavBar: React.FC = () => {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <View style={styles.bar}>
        {/* Left Section: University Crest Logo + CR Tracker */}
        <View style={styles.brandSection}>
          <View style={styles.logoCircle}>
            <Image
              source={MR_LOGO}
              style={styles.logoImage}
              contentFit="cover"
              accessibilityLabel="Malla Reddy University Logo"
            />
          </View>
          <Text style={styles.brandTitle} numberOfLines={1}>
            CR Tracker
          </Text>
        </View>

        {/* Right Section: Pill-shaped Sign In Button */}
        <Pressable
          onPress={() => router.push('/sign-in')}
          accessibilityRole="button"
          accessibilityLabel="Sign In"
          style={({ pressed }) => [
            styles.signInButton,
            pressed && styles.signInButtonPressed,
          ]}
        >
          <LogInIcon />
          <Text style={styles.signInText}>Sign In</Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    elevation: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  bar: {
    height: 64,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brandSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexShrink: 1,
  },
  logoCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: '#0F172A',
  },
  signInButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 9999,
    backgroundColor: '#059669',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
    flexShrink: 0,
  },
  signInButtonPressed: {
    backgroundColor: '#047857',
  },
  signInText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  iconContainer: {
    width: 14,
    height: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconArrowShaft: {
    position: 'absolute',
    left: 1,
    width: 7,
    height: 1.75,
    backgroundColor: '#FFFFFF',
    borderRadius: 1,
  },
  iconArrowHead: {
    position: 'absolute',
    left: 4.5,
    width: 4.5,
    height: 4.5,
    borderTopWidth: 1.75,
    borderRightWidth: 1.75,
    borderColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
  },
  iconDoorBracket: {
    position: 'absolute',
    right: 1,
    width: 5.5,
    height: 11,
    borderTopWidth: 1.75,
    borderRightWidth: 1.75,
    borderBottomWidth: 1.75,
    borderColor: '#FFFFFF',
    borderTopRightRadius: 2.5,
    borderBottomRightRadius: 2.5,
  },
});
