import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlertCircleIcon, ArrowLeftIcon } from '@/components/AuthPortalShell';
import {
  BookOpenIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  FileTextIcon,
  RefreshIcon,
  UsersIcon,
} from '@/components/student/StudentIcons';
import {
  formatAcademicDate,
  formatFullAcademicDate,
  studentService,
} from '@/services/studentService';
import { supabase } from '@/services/supabase';
import type { TaskDashboardData } from '@/types/student';
import { getSubmitTo } from '@/utils/submitTo';

const MR_LOGO = require('@/assets/images/MRlogo.png');

export default function TaskDetailScreen() {
  const { taskId, roll } = useLocalSearchParams<{ taskId?: string; roll?: string }>();
  const resolvedTaskId = Array.isArray(taskId) ? taskId[0] : taskId;
  const rollParam = Array.isArray(roll) ? roll[0] : roll;

  const [activeRollNumber, setActiveRollNumber] = useState<string | null>(
    rollParam ? rollParam.trim() : null
  );
  const [data, setData] = useState<TaskDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDatabaseError, setIsDatabaseError] = useState<boolean>(false);

  const loadTask = useCallback(
    async (id: string, rollNo: string | null, isPullRefresh = false) => {
      try {
        if (isPullRefresh) {
          setIsRefreshing(true);
        } else {
          setIsLoading(true);
        }
        setErrorMessage(null);
        setIsDatabaseError(false);
        const res = await studentService.getTaskDashboardData(id, rollNo);
        setData(res);
      } catch (err: any) {
        const msg = err?.message || 'Unable to load task dashboard.';
        const isDb = err?.type === 'database_error';
        setErrorMessage(msg);
        setIsDatabaseError(isDb);
        if (!isPullRefresh) {
          setData(null);
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      if (!resolvedTaskId) {
        setErrorMessage('Task ID is missing.');
        setIsDatabaseError(false);
        setIsLoading(false);
        return;
      }

      let resolvedRoll = rollParam ? rollParam.trim() : null;
      if (!resolvedRoll) {
        const session = await studentService.getStudentSession();
        resolvedRoll = session?.rollNumber || null;
      }

      if (cancelled) return;
      setActiveRollNumber(resolvedRoll);
      await loadTask(resolvedTaskId, resolvedRoll);
    };

    init();

    return () => {
      cancelled = true;
    };
  }, [resolvedTaskId, rollParam, loadTask]);

  // Targeted Realtime sync for mobile task detail (browser & native only, skipped in SSR)
  useEffect(() => {
    if (!resolvedTaskId || typeof WebSocket === 'undefined') return;

    let isSubscribed = true;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleSilentRefresh = () => {
      if (!isSubscribed) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(async () => {
        if (!isSubscribed) return;
        try {
          const fresh = await studentService.getTaskDashboardData(resolvedTaskId, activeRollNumber);
          if (isSubscribed) setData(fresh);
        } catch {
          // Keep current view if background refresh fails
        }
      }, 250);
    };

    const channel = supabase
      .channel(`mobile-task-detail-${resolvedTaskId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'task_submissions', filter: `task_id=eq.${resolvedTaskId}` },
        () => scheduleSilentRefresh()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks', filter: `id=eq.${resolvedTaskId}` },
        () => scheduleSilentRefresh()
      )
      .subscribe();

    return () => {
      isSubscribed = false;
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [resolvedTaskId, activeRollNumber]);

  const handleBackToDashboard = () => {
    if (router.canGoBack()) {
      router.back();
    } else if (activeRollNumber) {
      router.replace(`/student-dashboard?roll=${encodeURIComponent(activeRollNumber)}`);
    } else {
      router.replace('/student-dashboard');
    }
  };

  // Loading State
  if (isLoading && !data) {
    return (
      <SafeAreaView style={styles.centerScreen} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.loadingLogoBox}>
          <Image source={MR_LOGO} style={styles.logoFull} contentFit="contain" />
        </View>
        <ActivityIndicator size="large" color="#059669" style={{ marginBottom: 12 }} />
        <Text style={styles.loadingTitle}>Loading task details...</Text>
        <Text style={styles.loadingSubtitle}>
          Fetching assignment specifications, deadlines, and real-time class statistics.
        </Text>
      </SafeAreaView>
    );
  }

  // Error State
  if (errorMessage || !data) {
    return (
      <SafeAreaView style={styles.centerScreen} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.errorCard}>
          <View
            style={[
              styles.errorIconBadge,
              isDatabaseError
                ? { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }
                : { backgroundColor: '#FFF1F2', borderColor: '#FECDD3' },
            ]}
          >
            <AlertCircleIcon color={isDatabaseError ? '#D97706' : '#E11D48'} />
          </View>

          <View style={styles.errorTextCenter}>
            <Text style={styles.errorHeading}>
              {isDatabaseError ? 'Database Connection Error' : 'Task Not Found'}
            </Text>
            <Text
              style={[
                styles.errorBody,
                { color: isDatabaseError ? '#92400E' : '#E11D48' },
              ]}
            >
              {errorMessage ||
                (isDatabaseError
                  ? 'Unable to connect to academic database. Please try again.'
                  : 'Task not found.')}
            </Text>
          </View>

          <View style={styles.errorActions}>
            {resolvedTaskId && (
              <Pressable
                onPress={() => loadTask(resolvedTaskId, activeRollNumber)}
                style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.85 }]}
              >
                <RefreshIcon color="#FFFFFF" size={14} />
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            )}
            <Pressable
              onPress={handleBackToDashboard}
              style={({ pressed }) => [styles.altBtn, pressed && { opacity: 0.8 }]}
            >
              <ArrowLeftIcon color="#334155" size={14} />
              <Text style={styles.altBtnText}>Back to Student Dashboard</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const { task, studentStatus, stats } = data;
  const completionPercentage =
    stats.totalStudents > 0 ? Math.round((stats.submittedCount / stats.totalStudents) * 100) : 0;

  const subjectDisplay =
    task.subjectName && !task.subjectName.toLowerCase().includes('general')
      ? task.subjectName
      : 'Other';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Top Application Header */}
      <View style={styles.header}>
        <View style={styles.headerBrandRow}>
          <View style={styles.headerLogoBox}>
            <Image source={MR_LOGO} style={styles.logoFull} contentFit="contain" />
          </View>
          <View style={styles.headerTitleCol}>
            <View style={styles.headerTitleRow}>
              <Text style={styles.headerTitle}>Task Dashboard</Text>
              {task.className ? (
                <View style={styles.classPill}>
                  <Text style={styles.classPillText}>{task.className}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.headerSubtitle}>Student Academic Portal • Task Detail</Text>
          </View>
        </View>

        {activeRollNumber ? (
          <View style={styles.rollPill}>
            <Text style={styles.rollPillText}>{activeRollNumber}</Text>
          </View>
        ) : null}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              if (resolvedTaskId) void loadTask(resolvedTaskId, activeRollNumber, true);
            }}
            tintColor="#059669"
          />
        }
      >
        {/* Back Button */}
        <Pressable
          onPress={handleBackToDashboard}
          accessibilityRole="button"
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
        >
          <ArrowLeftIcon color="#475569" size={15} />
          <Text style={styles.backBtnText}>Back to Student Dashboard</Text>
        </Pressable>

        {/* Task Header & Subject Metadata Card */}
        <View style={styles.card}>
          <View style={styles.metaRow}>
            <View style={styles.subjectChip}>
              <BookOpenIcon color="#059669" size={14} />
              <Text style={styles.subjectChipText}>
                {task.subjectCode ? `${task.subjectCode} — ` : ''}
                {subjectDisplay}
              </Text>
            </View>
            {task.className ? (
              <View style={styles.classChip}>
                <Text style={styles.classChipText}>{task.className}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.metaRow}>
            <View style={styles.infoChip}>
              <CalendarIcon color="#64748B" size={14} />
              <Text style={styles.infoChipText}>
                {task.dueDate
                  ? `Due: ${formatFullAcademicDate(task.dueDate)}`
                  : 'Due: No deadline specified'}
              </Text>
            </View>

            <View style={styles.infoChip}>
              <Text style={styles.infoChipText}>
                Submit to:{' '}
                <Text style={{ fontWeight: '700', color: '#0F172A' }}>
                  {getSubmitTo(task.assignedTo)}
                </Text>
              </Text>
            </View>
          </View>

          <Text style={styles.taskTitle}>{task.name}</Text>

          {/* Personal Submission Status Banner */}
          <View style={styles.statusSection}>
            <Text style={styles.statusSectionLabel}>YOUR SUBMISSION STATUS</Text>

            {studentStatus.isSubmitted ? (
              <View style={[styles.statusBanner, styles.bannerSubmitted]}>
                <View style={[styles.bannerIconBox, { backgroundColor: '#D1FAE5' }]}>
                  <CheckCircleIcon color="#059669" size={18} />
                </View>
                <View style={styles.bannerTextCol}>
                  <Text style={[styles.bannerTitle, { color: '#064E3B' }]}>
                    Submitted on{' '}
                    {formatAcademicDate(studentStatus.submissionDate) || 'Record Verified'}
                  </Text>
                  <Text style={[styles.bannerDesc, { color: '#065F46' }]}>
                    Your submission has been verified and registered by your Class Representative.
                  </Text>
                </View>
              </View>
            ) : studentStatus.status === 'overdue' ? (
              <View style={[styles.statusBanner, styles.bannerOverdue]}>
                <View style={[styles.bannerIconBox, { backgroundColor: '#FFE4E6' }]}>
                  <AlertCircleIcon color="#E11D48" />
                </View>
                <View style={styles.bannerTextCol}>
                  <Text style={[styles.bannerTitle, { color: '#881337' }]}>Overdue</Text>
                  <Text style={[styles.bannerDesc, { color: '#9F1239' }]}>
                    The deadline for this task was {formatAcademicDate(task.dueDate)} and has passed
                    without a recorded submission. Contact your CR if you have submitted outside
                    the portal.
                  </Text>
                </View>
              </View>
            ) : (
              <View style={[styles.statusBanner, styles.bannerPending]}>
                <View style={[styles.bannerIconBox, { backgroundColor: '#E2E8F0' }]}>
                  <ClockIcon color="#475569" size={18} />
                </View>
                <View style={styles.bannerTextCol}>
                  <Text style={[styles.bannerTitle, { color: '#0F172A' }]}>Pending</Text>
                  <Text style={[styles.bannerDesc, { color: '#475569' }]}>
                    You have not submitted this task yet. Please submit your coursework before the
                    due date ({formatAcademicDate(task.dueDate) || 'deadline'}).
                  </Text>
                </View>
              </View>
            )}
          </View>
        </View>

        {/* Task Description Card */}
        <View style={styles.card}>
          <View style={styles.cardSectionHeader}>
            <FileTextIcon color="#059669" size={16} />
            <Text style={styles.cardSectionTitle}>DESCRIPTION</Text>
          </View>

          {task.description && task.description.trim() ? (
            <Text style={styles.descriptionText}>{task.description}</Text>
          ) : (
            <View style={styles.emptyDashed}>
              <Text style={styles.emptyDashedText}>No description provided.</Text>
            </View>
          )}
        </View>

        {/* Class Statistics Card */}
        <View style={styles.card}>
          <View style={styles.statsHeader}>
            <View style={styles.cardSectionHeaderRow}>
              <UsersIcon color="#059669" size={16} />
              <Text style={styles.cardSectionTitle}>TASK STATISTICS</Text>
            </View>
            <Text style={styles.scopeText}>
              Class Scope: {task.className || 'Assigned Section'}
            </Text>
          </View>

          {stats.totalStudents === 0 ? (
            <View style={styles.emptyDashed}>
              <Text style={styles.emptyDashedText}>
                No students are currently assigned to this task.
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.statsGrid}>
                <View style={[styles.statBox, styles.statTotal]}>
                  <Text style={[styles.statLabel, { color: '#64748B' }]}>TOTAL STUDENTS</Text>
                  <Text style={[styles.statValue, { color: '#0F172A' }]}>
                    {stats.totalStudents}
                  </Text>
                  <Text style={[styles.statSub, { color: '#94A3B8' }]}>Eligible Students</Text>
                </View>

                <View style={[styles.statBox, styles.statSubmitted]}>
                  <Text style={[styles.statLabel, { color: '#047857' }]}>SUBMITTED</Text>
                  <Text style={[styles.statValue, { color: '#047857' }]}>
                    {stats.submittedCount}
                  </Text>
                  <Text style={[styles.statSub, { color: '#059669' }]}>
                    {completionPercentage}% of Class
                  </Text>
                </View>

                <View style={[styles.statBox, styles.statPending]}>
                  <Text style={[styles.statLabel, { color: '#B45309' }]}>PENDING</Text>
                  <Text style={[styles.statValue, { color: '#B45309' }]}>
                    {stats.pendingCount}
                  </Text>
                  <Text style={[styles.statSub, { color: '#D97706' }]}>Awaiting Submission</Text>
                </View>
              </View>

              <View style={styles.progressSection}>
                <View style={styles.progressRow}>
                  <Text style={styles.progressLabel}>Class Submission Rate</Text>
                  <Text style={styles.progressValue}>
                    {stats.submittedCount} / {stats.totalStudents} ({completionPercentage}%)
                  </Text>
                </View>
                <View style={styles.progressTrack}>
                  <View
                    style={[styles.progressFill, { width: `${completionPercentage}%` }]}
                  />
                </View>
              </View>
            </>
          )}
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
  centerScreen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingLogoBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 8,
    marginBottom: 16,
  },
  logoFull: {
    width: '100%',
    height: '100%',
  },
  loadingTitle: {
    fontSize: 16,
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
    borderWidth: 1,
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
  altBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  altBtnText: {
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
    width: 36,
    height: 36,
    borderRadius: 10,
    overflow: 'hidden',
    flexShrink: 0,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  classPill: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 9999,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  classPillText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#047857',
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  rollPill: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    flexShrink: 0,
  },
  rollPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F172A',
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
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  subjectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  subjectChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  classChip: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  classChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#065F46',
  },
  infoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  infoChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#475569',
  },
  taskTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 26,
  },
  statusSection: {
    gap: 8,
    paddingTop: 2,
  },
  statusSectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.6,
  },
  statusBanner: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  bannerSubmitted: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  bannerOverdue: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
  },
  bannerPending: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  bannerIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bannerTextCol: {
    flex: 1,
    gap: 3,
  },
  bannerTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  bannerDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  cardSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 10,
  },
  cardSectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: 0.6,
  },
  descriptionText: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 20,
  },
  emptyDashed: {
    paddingVertical: 20,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(248, 250, 252, 0.6)',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  emptyDashedText: {
    fontSize: 12,
    color: '#94A3B8',
    fontStyle: 'italic',
  },
  statsHeader: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 10,
    gap: 4,
  },
  scopeText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statBox: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 100,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    gap: 2,
  },
  statTotal: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  statSubmitted: {
    backgroundColor: 'rgba(236, 253, 245, 0.7)',
    borderColor: '#A7F3D0',
  },
  statPending: {
    backgroundColor: 'rgba(255, 251, 235, 0.7)',
    borderColor: '#FDE68A',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
  },
  statSub: {
    fontSize: 10,
    fontWeight: '500',
    textAlign: 'center',
  },
  progressSection: {
    gap: 6,
    paddingTop: 4,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#475569',
  },
  progressValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  progressTrack: {
    width: '100%',
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 4,
  },
});
