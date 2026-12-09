import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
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
  UserIcon,
} from '@/components/AuthPortalShell';
import { studentService } from '@/services/studentService';

export default function StudentSignInScreen() {
  const [rollNumber, setRollNumber] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (isLoading) return;
    setErrorMessage(null);

    const cleanRoll = rollNumber.trim().toUpperCase();
    if (!cleanRoll) {
      setErrorMessage('Please enter your complete roll number.');
      return;
    }
    if (/^\d+$/.test(cleanRoll) || !/^[A-Z0-9]*[A-Z]\d+$/.test(cleanRoll)) {
      setErrorMessage('Please enter your complete roll number (e.g. 25EU05R0001). Partial or digit-only roll numbers are not accepted.');
      return;
    }

    try {
      setIsLoading(true);
      const data = await studentService.getStudentDashboardData(cleanRoll);

      await studentService.setStudentSession({
        rollNumber: data.student.rollNumber,
        name: data.student.name,
        className: data.student.className,
        departmentName: data.student.departmentName,
        lastActive: new Date().toISOString(),
      });

      router.replace(`/student-dashboard?roll=${encodeURIComponent(data.student.rollNumber)}`);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Student not found. Please check your roll number and try again.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthPortalShell>
      {/* Top Row: Change Role + Student Access Badge */}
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
          <Text style={styles.roleBadgeText}>Student Access</Text>
        </View>
      </View>

      {/* Heading & Description */}
      <View style={styles.headingBlock}>
        <Text style={styles.title}>Student Sign In</Text>
        <Text style={styles.subtitle}>
          Enter your university roll number to view your coursework dashboard.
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
          <Text style={styles.label}>ROLL NUMBER</Text>
          <View
            style={[
              styles.inputWrapper,
              isFocused && styles.inputWrapperFocused,
            ]}
          >
            <View style={styles.inputIconLeft}>
              <UserIcon color="#94A3B8" />
            </View>
            <TextInput
              value={rollNumber}
              onChangeText={(text) => setRollNumber(text.toUpperCase())}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder="e.g. 25EU05R0001"
              placeholderTextColor="#94A3B8"
              autoCapitalize="characters"
              autoCorrect={false}
              autoFocus
              editable={!isLoading}
              returnKeyType="done"
              onSubmitEditing={handleSubmit}
              style={styles.input}
            />
          </View>
          <Text style={styles.helperText}>
            Enter your complete assigned roll number (e.g. 25EU05R0001).
          </Text>
        </View>

        <Pressable
          onPress={handleSubmit}
          disabled={isLoading}
          accessibilityRole="button"
          accessibilityLabel="Continue to Dashboard"
          style={({ pressed }) => [
            styles.submitBtn,
            pressed && !isLoading && styles.submitBtnPressed,
            isLoading && styles.submitBtnDisabled,
          ]}
        >
          {isLoading ? (
            <>
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text style={styles.submitBtnText}>Verifying Roll Number...</Text>
            </>
          ) : (
            <>
              <Text style={styles.submitBtnText}>Continue to Dashboard</Text>
              <ArrowRightIcon color="#FFFFFF" size={16} />
            </>
          )}
        </Pressable>
      </View>

      {/* Footer Switcher Links */}
      <View style={styles.switcherRow}>
        <Pressable
          onPress={() => router.replace('/sign-in-faculty')}
          accessibilityRole="button"
          style={({ pressed }) => pressed && { opacity: 0.7 }}
        >
          <Text style={styles.switcherTeal}>Sign In as Faculty →</Text>
        </Pressable>
        <Pressable
          onPress={() => router.replace('/sign-in-cr')}
          accessibilityRole="button"
          style={({ pressed }) => pressed && { opacity: 0.7 }}
        >
          <Text style={styles.switcherEmerald}>Sign In as CR →</Text>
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
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: '#059669',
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
    fontFamily: Platform.select({
      ios: 'Courier',
      android: 'monospace',
      web: 'monospace',
    }),
  },
  helperText: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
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
  switcherTeal: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0D9488',
  },
  switcherEmerald: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
  },
});
