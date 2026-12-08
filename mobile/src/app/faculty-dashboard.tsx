import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlertCircleIcon } from '@/components/AuthPortalShell';
import {
  BookOpenIcon,
  ChevronRightIcon,
  ClipboardIcon,
  LogOutIcon,
  RefreshIcon,
  UsersIcon,
} from '@/components/student/StudentIcons';
import { attendanceApiService } from '@/services/api/attendanceApiService';
import { facultyService } from '@/services/facultyService';
import type { AttendanceClassOption } from '@/types/attendance';
import type { FacultyDashboardData, FacultyProfile } from '@/types/faculty';

const MR_LOGO = require('@/assets/images/MRlogo.png');

export default function FacultyDashboardScreen() {
  const [faculty, setFaculty] = useState<FacultyProfile | null>(null);
  const [dashboardData, setDashboardData] = useState<FacultyDashboardData | null>(null);
  const [attendanceClasses, setAttendanceClasses] = useState<AttendanceClassOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDashboard = useCallback(async (isPullRefresh = false) => {
    try {
      if (isPullRefresh) setIsRefreshing(true);
      else setIsLoading(true);
      setErrorMessage(null);

      const sessionFaculty = await facultyService.getCurrentFacultySession();
      if (!sessionFaculty) {
        router.replace('/sign-in-faculty');
        return;
      }
      setFaculty(sessionFaculty);

      const [dash, classes] = await Promise.all([
        facultyService.getAuthorizedDashboardData(sessionFaculty.id).catch(() => null),
        attendanceApiService.getAuthorizedClasses().catch(() => []),
      ]);
      if (dash) setDashboardData(dash);
      setAttendanceClasses(classes);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load faculty dashboard.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleSignOut = async () => {
    await facultyService.signOut();
    router.replace('/sign-in');
  };

  if (isLoading && !faculty) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#0D9488" />
        <Text style={styles.loadingText}>Loading faculty portal...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <Image source={MR_LOGO} style={styles.logo} contentFit="cover" />
          <View>
            <Text style={styles.brandTitle} numberOfLines={1}>
              {faculty?.name || 'Faculty Portal'}
            </Text>
            <Text style={styles.brandSubtitle} numberOfLines={1}>
              @{faculty?.username || 'faculty'}
            </Text>
          </View>
        </View>

        <View style={styles.topActions}>
          <Pressable
            onPress={() => loadDashboard(true)}
            accessibilityRole="button"
            accessibilityLabel="Refresh"
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
          >
            <RefreshIcon color="#475569" size={18} />
          </Pressable>
          <Pressable
            onPress={handleSignOut}
            accessibilityRole="button"
            accessibilityLabel="Sign Out"
            style={({ pressed }) => [styles.signOutBtn, pressed && { opacity: 0.7 }]}
          >
            <LogOutIcon color="#BE123C" size={16} />
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={() => loadDashboard(true)} />
        }
      >
        {errorMessage && (
          <View style={styles.errorBox}>
            <AlertCircleIcon color="#BE123C" />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        {/* Attendance Management Hero Card */}
        <View style={styles.attendanceHeroCard}>
          <View style={styles.heroBadge}>
            <ClipboardIcon color="#047857" size={14} />
            <Text style={styles.heroBadgeText}>Attendance Management</Text>
          </View>
          <Text style={styles.heroTitle}>Take &amp; Manage Attendance</Text>
          <Text style={styles.heroSubtitle}>
            Mark Forenoon or Afternoon attendance, fetch saved records, and sync in real time across
            web and mobile.
          </Text>

          <View style={styles.heroButtonsRow}>
            <Pressable
              onPress={() => router.push('/faculty-attendance?tab=take' as any)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.takeBtn, pressed && { opacity: 0.9 }]}
            >
              <Text style={styles.takeBtnText}>Take Attendance</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/faculty-attendance?tab=fetch' as any)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.fetchBtn, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.fetchBtnText}>Fetch Attendance</Text>
            </Pressable>
          </View>
        </View>

        {/* Authorized Classes for Attendance */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <UsersIcon color="#0F172A" size={18} />
            <Text style={styles.sectionTitle}>Assigned Classes ({attendanceClasses.length})</Text>
          </View>

          {attendanceClasses.length === 0 ? (
            <Text style={styles.emptyText}>
              No classes are currently assigned to your faculty account.
            </Text>
          ) : (
            <View style={styles.classList}>
              {attendanceClasses.map((cls) => (
                <Pressable
                  key={cls.id}
                  onPress={() =>
                    router.push({
                      pathname: '/faculty-attendance',
                      params: { tab: 'take', classId: cls.id },
                    } as any)
                  }
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.classRow, pressed && { opacity: 0.8 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.className}>{cls.name}</Text>
                    <Text style={styles.classMeta}>
                      {[cls.departmentName, cls.yearName].filter(Boolean).join(' · ') || 'Assigned'}
                      {cls.studentCount ? ` • ${cls.studentCount} students` : ''}
                    </Text>
                  </View>
                  <ChevronRightIcon color="#64748B" size={16} />
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {/* Authorized Subjects Overview */}
        {dashboardData && dashboardData.subjects.length > 0 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <BookOpenIcon color="#0D9488" size={18} />
              <Text style={styles.sectionTitle}>
                Assigned Subjects ({dashboardData.subjects.length})
              </Text>
            </View>
            <View style={styles.subjectWrap}>
              {dashboardData.subjects.map((sub) => (
                <View key={`${sub.id}-${sub.yearId}`} style={styles.subjectChip}>
                  <Text style={styles.subjectChipText}>
                    {sub.name}
                    {sub.code ? ` (${sub.code})` : ''}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  logo: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  brandTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  brandSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    padding: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  signOutText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#BE123C',
  },
  scrollContent: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 14,
    padding: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#BE123C',
  },
  attendanceHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 18,
    gap: 10,
  },
  heroBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  heroBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#047857',
    textTransform: 'uppercase',
  },
  heroTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
  },
  heroButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  takeBtn: {
    flex: 1,
    backgroundColor: '#059669',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  takeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  fetchBtn: {
    flex: 1,
    backgroundColor: '#0F172A',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fetchBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
  },
  classList: {
    gap: 8,
  },
  classRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
  },
  className: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  classMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  subjectWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  subjectChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  subjectChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F766E',
  },
});
