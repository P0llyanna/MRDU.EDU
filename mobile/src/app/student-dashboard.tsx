import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlertCircleIcon } from '@/components/AuthPortalShell';
import { OtherCard } from '@/components/student/OtherCard';
import { StudentFilterBar } from '@/components/student/StudentFilterBar';
import { StudentGuidelines } from '@/components/student/StudentGuidelines';
import {
  BookOpenIcon,
  CloseIcon,
  FolderKanbanIcon,
  LogOutIcon,
  MenuIcon,
  RefreshIcon,
  SearchIcon,
} from '@/components/student/StudentIcons';
import { StudentSidebarModal } from '@/components/student/StudentSidebarModal';
import { StudentStats } from '@/components/student/StudentStats';
import { SubjectCard } from '@/components/student/SubjectCard';
import { studentService } from '@/services/studentService';
import { supabase } from '@/services/supabase';
import type {
  StudentDashboardData,
  StudentSubjectData,
  StudentTask,
} from '@/types/student';

const MR_LOGO = require('@/assets/images/MRlogo.png');

export default function StudentDashboardScreen() {
  const { roll } = useLocalSearchParams<{ roll?: string }>();
  const rollParam = Array.isArray(roll) ? roll[0] : roll;

  const [activeRollNumber, setActiveRollNumber] = useState<string | null>(
    rollParam ? rollParam.trim() : null
  );
  const [dashboardData, setDashboardData] = useState<StudentDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);

  const loadData = useCallback(async (rollToLoad: string, isPullRefresh = false) => {
    try {
      if (isPullRefresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setErrorMessage(null);

      const data = await studentService.getStudentDashboardData(rollToLoad);
      setDashboardData(data);
      setActiveRollNumber(data.student.rollNumber);

      await studentService.setStudentSession({
        rollNumber: data.student.rollNumber,
        name: data.student.name,
        className: data.student.className,
        departmentName: data.student.departmentName,
        lastActive: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to load dashboard data. Please try again.';
      setErrorMessage(msg);
      if (!isPullRefresh) {
        setDashboardData(null);
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      let resolvedRoll = rollParam ? rollParam.trim() : '';
      if (!resolvedRoll) {
        const session = await studentService.getStudentSession();
        resolvedRoll = session?.rollNumber || '';
      }

      if (cancelled) return;

      if (!resolvedRoll) {
        router.replace('/sign-in-student');
        return;
      }

      setActiveRollNumber(resolvedRoll);
      await loadData(resolvedRoll);
    };

    bootstrap();

    return () => {
      cancelled = true;
    };
  }, [rollParam, loadData]);

  const dashboardRef = useRef<StudentDashboardData | null>(null);
  dashboardRef.current = dashboardData;

  // Targeted Realtime sync for mobile student dashboard (browser & native only, skipped in SSR)
  useEffect(() => {
    const rollToWatch = dashboardData?.student?.rollNumber || activeRollNumber;
    if (!rollToWatch || typeof WebSocket === 'undefined') return;

    let isSubscribed = true;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleSilentRefresh = () => {
      if (!isSubscribed) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(async () => {
        if (!isSubscribed) return;
        try {
          const fresh = await studentService.getStudentDashboardData(rollToWatch);
          if (isSubscribed) setDashboardData(fresh);
        } catch {
          // Keep current view if background refresh fails
        }
      }, 250);
    };

    const canonicalUpper = rollToWatch.trim().toUpperCase();
    const channel = supabase
      .channel(`mobile-student-dashboard-${canonicalUpper}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'task_submissions' },
        (payload: any) => {
          const row = payload.new || payload.old || {};
          const rowRoll = row.roll_number ? String(row.roll_number).trim().toUpperCase() : null;
          const currentTasks = dashboardRef.current?.allTasks || [];
          const isRelevantTask = row.task_id ? currentTasks.some((t) => t.id === row.task_id) : false;
          if (rowRoll === canonicalUpper || (payload.eventType === 'DELETE' && (isRelevantTask || !rowRoll))) {
            scheduleSilentRefresh();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks' },
        (payload: any) => {
          const row = payload.new || payload.old || {};
          const current = dashboardRef.current;
          if (!current) return;
          const subjectMatch = row.subject_id && current.subjects.some((s) => s.id === row.subject_id);
          const taskMatch = row.id && current.allTasks.some((t) => t.id === row.id);
          const crMatch = row.cr_id && current.allTasks.some((t) => t.crId === row.cr_id);
          if (subjectMatch || taskMatch || crMatch || payload.eventType === 'DELETE') {
            scheduleSilentRefresh();
          }
        }
      )
      .subscribe();

    return () => {
      isSubscribed = false;
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [dashboardData?.student?.rollNumber, activeRollNumber]);

  const handleSignOut = async () => {
    await studentService.clearStudentSession();
    router.replace('/sign-in-student');
  };

  const handleSelectTask = (taskId: string) => {
    setIsSidebarOpen(false);
    const query = activeRollNumber ? `?roll=${encodeURIComponent(activeRollNumber)}` : '';
    router.push(`/task/${taskId}${query}` as any);
  };

  const displayedSubjects = useMemo(() => {
    if (!dashboardData) return [];
    let list: StudentSubjectData[] = dashboardData.subjects;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (s: StudentSubjectData) =>
          s.name.toLowerCase().includes(q) ||
          (s.code && s.code.toLowerCase().includes(q)) ||
          s.tasks.some(
            (t: StudentTask) =>
              t.name.toLowerCase().includes(q) ||
              (t.description && t.description.toLowerCase().includes(q))
          )
      );
    }

    if (activeFilter === 'pending') {
      list = list.filter((s) => s.tasks.some((t) => !t.isSubmitted));
    } else if (activeFilter === 'submitted') {
      list = list.filter((s) => s.tasks.some((t) => t.isSubmitted));
    } else if (activeFilter === 'due-soon') {
      list = list.filter((s) => s.tasks.some((t) => !t.isSubmitted && t.status === 'due-soon'));
    } else if (activeFilter === 'overdue') {
      list = list.filter((s) => s.tasks.some((t) => !t.isSubmitted && t.status === 'overdue'));
    }

    return list;
  }, [dashboardData, searchQuery, activeFilter]);

  const displayedOther = useMemo(() => {
    if (!dashboardData?.other) return null;
    let list: StudentTask[] = dashboardData.other.tasks;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          (t.description && t.description.toLowerCase().includes(q))
      );
    }

    if (activeFilter === 'pending') {
      list = list.filter((t) => !t.isSubmitted);
    } else if (activeFilter === 'submitted') {
      list = list.filter((t) => t.isSubmitted);
    } else if (activeFilter === 'due-soon') {
      list = list.filter((t) => !t.isSubmitted && t.status === 'due-soon');
    } else if (activeFilter === 'overdue') {
      list = list.filter((t) => !t.isSubmitted && t.status === 'overdue');
    }

    const submittedCount = list.filter((t) => t.isSubmitted).length;
    const totalCount = list.length;
    const completionPercentage =
      totalCount > 0 ? Math.round((submittedCount / totalCount) * 100) : 0;

    return {
      id: 'other',
      name: 'Other',
      tasks: list,
      submittedCount,
      totalCount,
      completionPercentage,
    };
  }, [dashboardData, searchQuery, activeFilter]);

  // Loading State
  if (isLoading && !dashboardData) {
    return (
      <SafeAreaView style={styles.centerScreen} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.loadingLogoBox}>
          <Image source={MR_LOGO} style={styles.logoFull} contentFit="contain" />
        </View>
        <ActivityIndicator size="large" color="#059669" style={{ marginBottom: 12 }} />
        <Text style={styles.loadingTitle}>Loading your dashboard...</Text>
        <Text style={styles.loadingSubtitle}>
          Fetching subjects, coursework assignments, and real-time submission records.
        </Text>
      </SafeAreaView>
    );
  }

  // Error State
  if (errorMessage && !dashboardData) {
    return (
      <SafeAreaView style={styles.centerScreen} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.errorCard}>
          <View style={styles.errorIconBadge}>
            <AlertCircleIcon color="#E11D48" />
          </View>
          <View style={styles.errorTextCenter}>
            <Text style={styles.errorHeading}>Unable to Load Dashboard</Text>
            <Text style={styles.errorBody}>{errorMessage}</Text>
          </View>
          <View style={styles.errorActions}>
            {activeRollNumber && (
              <Pressable
                onPress={() => loadData(activeRollNumber)}
                style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.85 }]}
              >
                <RefreshIcon color="#FFFFFF" size={14} />
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            )}
            <Pressable
              onPress={handleSignOut}
              style={({ pressed }) => [styles.altLoginBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.altLoginBtnText}>Sign In with different Roll No</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (!dashboardData) return null;

  const { student, stats } = dashboardData;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Top Application Header */}
      <View style={styles.header}>
        <View style={styles.headerBrandRow}>
          <View style={styles.headerLogoBox}>
            <Image source={MR_LOGO} style={styles.logoFull} contentFit="contain" />
          </View>
          <View style={styles.headerTitleCol}>
            <View style={styles.headerTitleLine}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                Student Academic Portal
              </Text>
            </View>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {student.departmentName} Department • Assignment Manager
            </Text>
          </View>
        </View>

        <Pressable
          onPress={handleSignOut}
          accessibilityRole="button"
          accessibilityLabel="Sign Out"
          style={({ pressed }) => [styles.signOutBtn, pressed && { opacity: 0.8 }]}
        >
          <LogOutIcon color="#DC2626" size={14} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      </View>

      {/* Mobile Top Bar with Student Menu Toggle & Roll Pill */}
      <View style={styles.mobileBar}>
        <Pressable
          onPress={() => setIsSidebarOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Open Student Menu"
          style={({ pressed }) => [styles.menuBtn, pressed && { opacity: 0.8 }]}
        >
          <MenuIcon color="#334155" size={15} />
          <Text style={styles.menuBtnText}>Student Menu</Text>
        </Pressable>

        <Text style={styles.mobileBarIdentity} numberOfLines={1}>
          {student.sectionName} • {student.rollNumber}
        </Text>
      </View>

      {/* Main Scrollable Content */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              if (activeRollNumber) void loadData(activeRollNumber, true);
            }}
            tintColor="#059669"
          />
        }
      >
        {/* Search Bar */}
        <View style={styles.searchBar}>
          <SearchIcon color="#94A3B8" size={16} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search tasks, subjects..."
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')} accessibilityLabel="Clear search">
              <CloseIcon color="#94A3B8" size={14} />
            </Pressable>
          )}
        </View>

        {/* Department Overview & Greeting Header */}
        <View style={styles.greetingSection}>
          <View style={styles.badgeRow}>
            <View style={styles.emeraldBadge}>
              <Text style={styles.emeraldBadgeText}>Student Dashboard</Text>
            </View>
            <View style={styles.slateBadge}>
              <Text style={styles.slateBadgeText}>
                {student.departmentName} • {student.sectionName}
              </Text>
            </View>
          </View>

          <View style={styles.greetingTitleRow}>
            <View style={styles.greetingTextCol}>
              <Text style={styles.greetingTitle}>Department Overview &amp; Task Submissions</Text>
              <Text style={styles.greetingSubtitle}>
                Track your coursework assignments, other tasks, submissions, and approaching
                deadlines in real time.
              </Text>
            </View>

            <Pressable
              onPress={() => activeRollNumber && loadData(activeRollNumber, true)}
              disabled={isLoading || isRefreshing}
              accessibilityRole="button"
              accessibilityLabel="Refresh dashboard"
              style={({ pressed }) => [styles.refreshBtn, pressed && { opacity: 0.75 }]}
            >
              <RefreshIcon color="#475569" size={14} />
              <Text style={styles.refreshBtnText}>Refresh</Text>
            </Pressable>
          </View>
        </View>

        {/* 4 Summary Metric Cards */}
        <StudentStats stats={stats} />

        {/* Filter Bar and Status Legend */}
        <StudentFilterBar activeFilter={activeFilter} onFilterChange={setActiveFilter} />

        {/* Combined Tasks Content: Subjects and Other */}
        {displayedSubjects.length === 0 && (!displayedOther || displayedOther.tasks.length === 0) ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              {searchQuery.trim()
                ? `No subjects, coursework, or other tasks matched "${searchQuery}"`
                : 'No subjects, coursework, or other tasks available for the selected filter.'}
            </Text>
            <Text style={styles.emptySubtitle}>
              Try clearing the search query or switching back to &quot;All&quot;.
            </Text>
            <Pressable
              onPress={() => {
                setSearchQuery('');
                setActiveFilter('all');
              }}
              style={({ pressed }) => [styles.resetBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.resetBtnText}>Reset Filters</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.sectionsStack}>
            {/* SECTION 1: SUBJECTS */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeader}>
                <BookOpenIcon color="#059669" size={16} />
                <Text style={styles.sectionHeaderTitle}>
                  SUBJECTS ({displayedSubjects.length})
                </Text>
              </View>

              {displayedSubjects.length === 0 ? (
                <View style={styles.emptySectionCard}>
                  <Text style={styles.emptySectionText}>
                    No subject assignments match the selected filter.
                  </Text>
                </View>
              ) : (
                <View style={styles.cardsStack}>
                  {displayedSubjects.map((subject) => (
                    <SubjectCard
                      key={subject.id}
                      subject={subject}
                      filter={activeFilter}
                      onSelectTask={handleSelectTask}
                    />
                  ))}
                </View>
              )}
            </View>

            {/* SECTION 2: OTHER */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeader}>
                <FolderKanbanIcon color="#4F46E5" size={16} />
                <Text style={styles.sectionHeaderTitle}>
                  OTHER ({displayedOther?.totalCount || 0})
                </Text>
              </View>

              {displayedOther && (
                <OtherCard
                  other={displayedOther}
                  filter={activeFilter}
                  onSelectTask={handleSelectTask}
                />
              )}
            </View>
          </View>
        )}

        {/* Guidelines Footer Section */}
        <StudentGuidelines rollNumber={student.rollNumber} sectionName={student.sectionName} />
      </ScrollView>

      {/* Slide-over Navigation Drawer */}
      <StudentSidebarModal
        visible={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        student={student}
        subjects={dashboardData.subjects}
        other={dashboardData.other}
        stats={stats}
        activeFilter={activeFilter}
        onSelectFilter={setActiveFilter}
        onSelectTask={handleSelectTask}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  centerScreen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingLogoBox: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 8,
    marginBottom: 18,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  logoFull: {
    width: '100%',
    height: '100%',
  },
  loadingTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  loadingSubtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 280,
    lineHeight: 18,
  },
  errorCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 28,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 16,
  },
  errorIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorTextCenter: {
    alignItems: 'center',
    gap: 6,
  },
  errorHeading: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  errorBody: {
    fontSize: 12,
    fontWeight: '500',
    color: '#E11D48',
    textAlign: 'center',
    lineHeight: 18,
  },
  errorActions: {
    width: '100%',
    gap: 10,
    paddingTop: 4,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#059669',
  },
  retryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  altLoginBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  altLoginBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  header: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerLogoBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    flexShrink: 0,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 1,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: 'rgba(254, 242, 242, 0.7)',
    flexShrink: 0,
  },
  signOutText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
  },
  mobileBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  menuBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  menuBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  mobileBarIdentity: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
    fontFamily: Platform.select({
      ios: 'Courier',
      android: 'monospace',
      web: 'monospace',
    }),
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 16,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 9 : 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    paddingVertical: 4,
  },
  greetingSection: {
    gap: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  emeraldBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 9999,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  emeraldBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#047857',
  },
  slateBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 9999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  slateBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  greetingTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  greetingTextCol: {
    flex: 1,
    gap: 4,
  },
  greetingTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  greetingSubtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexShrink: 0,
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
  },
  resetBtn: {
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
  },
  resetBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
  },
  sectionsStack: {
    gap: 20,
  },
  sectionBlock: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionHeaderTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: 0.6,
  },
  emptySectionCard: {
    padding: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  emptySectionText: {
    fontSize: 12,
    color: '#94A3B8',
    fontStyle: 'italic',
  },
  cardsStack: {
    gap: 14,
  },
});
