import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';

import {
  AlertCircleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  AuthPortalShell,
  LockIcon,
  UserIcon,
} from '@/components/AuthPortalShell';
import { crAuthService } from '@/services/crAuthService';

export default function CrSignInScreen() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [focusedField, setFocusedField] = useState<'username' | 'password' | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (isLoading) return;
    setErrorMessage(null);

    if (!username.trim() || !password) {
      setErrorMessage('Please enter both username and password.');
      return;
    }

    try {
      setIsLoading(true);
      const data = await crAuthService.signIn(username, password);
      const userId = data?.user?.id;

      if (!userId) {
        await crAuthService.signOut();
        throw new Error(
          'Unable to retrieve CR account profile. Please check your network connection or contact an administrator.'
        );
      }

      const userProfile = await crAuthService.getUserProfile(userId);
      if (!userProfile) {
        await crAuthService.signOut();
        throw new Error(
          'Unable to retrieve CR account profile. Please check your network connection or contact an administrator.'
        );
      }

      if (userProfile.role !== 'cr') {
        await crAuthService.signOut();
        throw new Error('Access denied: This portal is exclusively for Class Representatives.');
      }

      router.replace('/cr-dashboard');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid username or password.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthPortalShell>
      {/* Top Row: Change Role + CR Portal Badge */}
      <View style={styles.topRow}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Change Role"
          style={({ pressed }) => [styles.changeRoleBtn, pressed && { opacity: 0.7 }]}
        >
          <ArrowLeftIcon color="#64748B" size={14} />
          <Text style={styles.changeRoleText}>Change Role</Text>
        </Pressable>

        <View style={styles.roleBadge}>
          <Text style={styles.roleBadgeText}>CR Portal</Text>
        </View>
      </View>

      {/* Heading & Description */}
      <View style={styles.headingBlock}>
        <Text style={styles.title}>Class Representative Sign In</Text>
        <Text style={styles.subtitle}>
          Enter your CR credentials to access task management.
        </Text>
      </View>

      {/* Error Alert */}
      {errorMessage && (
        <View style={styles.errorBox}>
          <View style={styles.errorIconWrap}>
            <AlertCircleIcon color="#BE123C" />
          </View>
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      )}

      {/* Form */}
      <View style={styles.form}>
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>USERNAME</Text>
          <View
            style={[
              styles.inputWrapper,
              focusedField === 'username' && styles.inputWrapperFocused,
            ]}
          >
            <View style={styles.inputIconLeft}>
              <UserIcon color="#94A3B8" />
            </View>
            <TextInput
              value={username}
              onChangeText={setUsername}
              onFocus={() => setFocusedField('username')}
              onBlur={() => setFocusedField(null)}
              placeholder="Username"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              editable={!isLoading}
              returnKeyType="next"
              style={styles.input}
            />
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>PASSWORD</Text>
          <View
            style={[
              styles.inputWrapper,
              focusedField === 'password' && styles.inputWrapperFocused,
            ]}
          >
            <View style={styles.inputIconLeft}>
              <LockIcon color="#94A3B8" />
            </View>
            <TextInput
              value={password}
              onChangeText={setPassword}
              onFocus={() => setFocusedField('password')}
              onBlur={() => setFocusedField(null)}
              placeholder="••••••••"
              placeholderTextColor="#94A3B8"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              editable={!isLoading}
              returnKeyType="done"
              onSubmitEditing={handleSubmit}
              style={styles.input}
            />
          </View>
        </View>

        <Pressable
          onPress={handleSubmit}
          disabled={isLoading}
          accessibilityRole="button"
          accessibilityLabel="Sign In"
          style={({ pressed }) => [
            styles.submitBtn,
            pressed && !isLoading && styles.submitBtnPressed,
            isLoading && styles.submitBtnDisabled,
          ]}
        >
          {isLoading ? (
            <>
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text style={styles.submitBtnText}>Signing In...</Text>
            </>
          ) : (
            <>
              <Text style={styles.submitBtnText}>Sign In</Text>
              <ArrowRightIcon color="#FFFFFF" size={16} />
            </>
          )}
        </Pressable>
      </View>

      {/* Footer Switcher Links */}
      <View style={styles.switcherRow}>
        <Pressable
          onPress={() => router.replace('/sign-in-student')}
          accessibilityRole="button"
          style={({ pressed }) => pressed && { opacity: 0.7 }}
        >
          <Text style={styles.switcherSlate}>← Student Sign In</Text>
        </Pressable>
        <Pressable
          onPress={() => router.replace('/sign-in-faculty')}
          accessibilityRole="button"
          style={({ pressed }) => pressed && { opacity: 0.7 }}
        >
          <Text style={styles.switcherTeal}>Sign In as Faculty →</Text>
        </Pressable>
      </View>
    </AuthPortalShell>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  changeRoleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  changeRoleText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  roleBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: '#475569',
  },
  headingBlock: {
    marginTop: 24,
    alignItems: 'center',
    gap: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  errorBox: {
    marginTop: 20,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  errorIconWrap: {
    marginTop: 2,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    color: '#BE123C',
  },
  form: {
    marginTop: 24,
    gap: 20,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: '#334155',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(248, 250, 252, 0.5)',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  inputWrapperFocused: {
    borderWidth: 2,
    borderColor: '#10B981',
  },
  inputIconLeft: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#059669',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  submitBtnPressed: {
    backgroundColor: '#047857',
  },
  submitBtnDisabled: {
    opacity: 0.55,
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  switcherRow: {
    marginTop: 24,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switcherSlate: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  switcherTeal: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0D9488',
  },
});
