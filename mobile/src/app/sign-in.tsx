import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

const MR_LOGO = require('@/assets/images/MRlogo.png');

const BookOpenIcon: React.FC<{ color: string }> = ({ color }) => (
  <View style={styles.icon24} accessible={false}>
    {/* Left page */}
    <View
      style={{
        position: 'absolute',
        left: 2,
        top: 4,
        width: 9.5,
        height: 15,
        borderWidth: 2,
        borderColor: color,
        borderTopLeftRadius: 2,
        borderBottomLeftRadius: 2,
        borderRightWidth: 1,
      }}
    />
    {/* Right page */}
    <View
      style={{
        position: 'absolute',
        right: 2,
        top: 4,
        width: 9.5,
        height: 15,
        borderWidth: 2,
        borderColor: color,
        borderTopRightRadius: 2,
        borderBottomRightRadius: 2,
        borderLeftWidth: 1,
      }}
    />
  </View>
);

const GraduationCapIcon: React.FC<{ color: string }> = ({ color }) => (
  <View style={styles.icon24} accessible={false}>
    {/* Mortarboard top diamond */}
    <View
      style={{
        position: 'absolute',
        top: 4,
        width: 12,
        height: 12,
        borderWidth: 2,
        borderColor: color,
        transform: [{ rotate: '45deg' }, { scaleY: 0.55 }],
      }}
    />
    {/* Cap base */}
    <View
      style={{
        position: 'absolute',
        bottom: 4,
        width: 12,
        height: 6,
        borderLeftWidth: 2,
        borderRightWidth: 2,
        borderBottomWidth: 2,
        borderColor: color,
        borderBottomLeftRadius: 4,
        borderBottomRightRadius: 4,
      }}
    />
    {/* Tassel */}
    <View
      style={{
        position: 'absolute',
        right: 3,
        top: 10,
        width: 2,
        height: 7,
        backgroundColor: color,
        borderRadius: 1,
      }}
    />
  </View>
);

const ShieldCheckIcon: React.FC<{ color: string }> = ({ color }) => (
  <View style={styles.icon24} accessible={false}>
    {/* Shield outline */}
    <View
      style={{
        width: 16,
        height: 18,
        borderWidth: 2,
        borderColor: color,
        borderTopLeftRadius: 3,
        borderTopRightRadius: 3,
        borderBottomLeftRadius: 9,
        borderBottomRightRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Checkmark */}
      <View
        style={{
          width: 7,
          height: 4,
          borderLeftWidth: 2,
          borderBottomWidth: 2,
          borderColor: color,
          transform: [{ rotate: '-45deg' }, { translateY: -1 }],
        }}
      />
    </View>
  </View>
);

const ArrowRightIcon: React.FC<{ color: string }> = ({ color }) => (
  <View style={styles.icon20} accessible={false}>
    <View
      style={{
        position: 'absolute',
        left: 3,
        width: 12,
        height: 2,
        backgroundColor: color,
        borderRadius: 1,
      }}
    />
    <View
      style={{
        position: 'absolute',
        right: 3.5,
        width: 7,
        height: 7,
        borderTopWidth: 2,
        borderRightWidth: 2,
        borderColor: color,
        transform: [{ rotate: '45deg' }],
      }}
    />
  </View>
);

interface RoleOption {
  id: 'student' | 'faculty' | 'cr';
  route: '/sign-in-student' | '/sign-in-faculty' | '/sign-in-cr';
  title: string;
  description: string;
  badgeBg: string;
  iconColor: string;
  renderIcon: (color: string) => React.ReactNode;
}

const ROLE_OPTIONS: RoleOption[] = [
  {
    id: 'student',
    route: '/sign-in-student',
    title: 'Sign In as Student',
    description: 'Use your Roll Number to track tasks & deadlines',
    badgeBg: '#D1FAE5',
    iconColor: '#047857',
    renderIcon: (color) => <BookOpenIcon color={color} />,
  },
  {
    id: 'faculty',
    route: '/sign-in-faculty',
    title: 'Sign In as Faculty',
    description: 'Faculty credentials to access assigned coursework & classes',
    badgeBg: '#CCFBF1',
    iconColor: '#0F766E',
    renderIcon: (color) => <GraduationCapIcon color={color} />,
  },
  {
    id: 'cr',
    route: '/sign-in-cr',
    title: 'Sign In as CR',
    description: 'Class Representative login with username & password',
    badgeBg: '#F1F5F9',
    iconColor: '#334155',
    renderIcon: (color) => <ShieldCheckIcon color={color} />,
  },
];

export default function SignInScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.innerContainer}>
          {/* Top Header Logo */}
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Return to Home"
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

          {/* Role Selection Card */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Welcome to Academic Portal</Text>
              <Text style={styles.cardSubtitle}>
                Please select your role to proceed to the appropriate portal.
              </Text>
            </View>

            <View style={styles.optionsList}>
              {ROLE_OPTIONS.map((option) => (
                <Pressable
                  key={option.id}
                  onPress={() => router.push(option.route)}
                  accessibilityRole="button"
                  accessibilityLabel={option.title}
                  style={({ pressed }) => [
                    styles.optionCard,
                    pressed && styles.optionCardPressed,
                  ]}
                >
                  {({ pressed }) => (
                    <View style={styles.optionRow}>
                      <View style={styles.optionLeft}>
                        <View
                          style={[
                            styles.iconBadge,
                            { backgroundColor: option.badgeBg },
                          ]}
                        >
                          {option.renderIcon(option.iconColor)}
                        </View>
                        <View style={styles.optionTextCol}>
                          <Text
                            style={[
                              styles.optionTitle,
                              pressed && styles.optionTitlePressed,
                            ]}
                          >
                            {option.title}
                          </Text>
                          <Text style={styles.optionDescription}>
                            {option.description}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.arrowWrapper}>
                        <ArrowRightIcon color={pressed ? '#059669' : '#94A3B8'} />
                      </View>
                    </View>
                  )}
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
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
  cardHeader: {
    alignItems: 'center',
    gap: 4,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  optionsList: {
    marginTop: 28,
    gap: 16,
  },
  optionCard: {
    width: '100%',
    padding: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  optionCardPressed: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(236, 253, 245, 0.3)',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    flex: 1,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  optionTextCol: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  optionTitlePressed: {
    color: '#047857',
  },
  optionDescription: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  arrowWrapper: {
    marginTop: 8,
    flexShrink: 0,
  },
  icon24: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon20: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
