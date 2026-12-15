import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Modal,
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
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { User } from '@supabase/supabase-js';

import { AlertCircleIcon, ArrowLeftIcon } from '@/components/AuthPortalShell';
import { AddTaskModal } from '@/components/cr/AddTaskModal';
import { CrSidebarModal } from '@/components/cr/CrSidebarModal';
import {
  BookOpenIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  ClipboardIcon,
  CloseIcon,
  FolderKanbanIcon,
  LogOutIcon,
  MenuIcon,
  RefreshIcon,
  SearchIcon,
  UsersIcon,
} from '@/components/student/StudentIcons';
import { crAuthService } from '@/services/crAuthService';
import {
  crDashboardService,
  doesTaskMatchClass,
  mapRowToSubmission,
  mapRowToTask,
} from '@/services/crDashboardService';
import { supabase } from '@/services/supabase';
import type {
  CreateTaskInput,
  DepartmentStudent,
  Student,
  Subject,
  Task,
  TaskOverviewStats,
  TaskSubmission,
  UserProfile,
} from '@/types/cr';
import { formatDisplayDate, getCurrentDateFormatted } from '@/utils/date';
import {
  formatRollNumber,
  generateRollNumbersList,
  getGridRollNumber,
  matchesRollNumberSearch,
  sortRollNumbersByGridOrder,
  sortStudentsByRollNumberGridOrder,
} from '@/utils/rollNumber';
import { getSubmitTo } from '@/utils/submitTo';

const MR_LOGO = require('@/assets/images/MRlogo.png');

type DashboardView = 'dashboard' | 'profile' | 'task' | 'subject' | 'general';

export default function CrDashboardScreen() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<TaskSubmission[]>([]);
  const [taskSubmissions, setTaskSubmissions] = useState<TaskSubmission[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classSavedStudents, setClassSavedStudents] = useState<DepartmentStudent[]>([]);

  const [currentView, setCurrentView] = useState<DashboardView>('dashboard');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingTaskSubmissions, setIsLoadingTaskSubmissions] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Drawer & Modals
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);
  const [addTaskDefaultSubjectId, setAddTaskDefaultSubjectId] = useState<string | null>(null);
  const [isCreatingTask, setIsCreatingTask] = useState(false);

  // Task Editing & Deletion
  const [isEditTaskOpen, setIsEditTaskOpen] = useState(false);
  const [editTaskName, setEditTaskName] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editAssignedTo, setEditAssignedTo] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [isSavingTask, setIsSavingTask] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [isDeletingTask, setIsDeletingTask] = useState(false);

  // Grid & Student Detail
  const [gridMode, setGridMode] = useState<'view' | 'edit'>('view');
  const [selectedDate, setSelectedDate] = useState<string>(() => getCurrentDateFormatted());
  const [rollSearch, setRollSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [confirmUnmarkStudent, setConfirmUnmarkStudent] = useState<Student | null>(null);
  const [updatingRoll, setUpdatingRoll] = useState<string | null>(null);

  // Password Prompt
  const [isPasswordPromptDismissed, setIsPasswordPromptDismissed] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Toast
  const [toastText, setToastText] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    setTimeout(() => setToastText((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const selectedTaskIdRef = useRef<string | null>(selectedTaskId);
  useEffect(() => {
    selectedTaskIdRef.current = selectedTaskId;
  }, [selectedTaskId]);

  const crClassIdRef = useRef<string | null>(null);
  const crClassAliasesRef = useRef<string[]>([]);
  const subjectIdsRef = useRef<string[]>([]);

  useEffect(() => {
    subjectIdsRef.current = subjects.map((s) => s.id);
  }, [subjects]);

  // 1. Verify CR Authentication Session on Mount
  useEffect(() => {
    let cancelled = false;

    const verifySession = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.user) {
          if (!cancelled) router.replace('/sign-in-cr');
          return;
        }

        const userProfile = await crAuthService.getUserProfile(session.user.id);
        if (!userProfile || userProfile.role !== 'cr') {
          await crAuthService.signOut();
          if (!cancelled) router.replace('/sign-in-cr');
          return;
        }

        if (!cancelled) {
          setUser(session.user);
          setProfile(userProfile);
          setIsAuthChecking(false);
        }
      } catch {
        if (!cancelled) router.replace('/sign-in-cr');
      }
    };

    verifySession();
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Load Complete CR Dashboard Data (mirrors DashboardPage.tsx)
  const loadDashboardData = useCallback(
    async (isPullRefresh = false) => {
      if (!user?.id || !profile) return;

      try {
        if (isPullRefresh) {
          setIsRefreshing(true);
        } else {
          setIsLoading(true);
        }
        setErrorMessage(null);

        const loadedSubjects = await crDashboardService.getSubjects(
          profile.department_id || undefined
        );
        const subjectIds = loadedSubjects.map((s) => s.id);

        let crClassId: string | null = profile.section_id || null;
        const crClassAliases: string[] = [];
        if (profile.section_id) crClassAliases.push(profile.section_id);
        if (profile.class_name) crClassAliases.push(profile.class_name);

        let savedClassStudents: DepartmentStudent[] = [];
        if (profile.department_id && profile.class_name) {
          try {
            const cls = await crDashboardService.getClassByName(
              profile.department_id,
              profile.class_name
            );
            if (cls) {
              crClassId = cls.id;
              crClassAliases.push(cls.id);
              savedClassStudents = await crDashboardService.getStudentsForClass(
                profile.department_id,
                cls.id
              );
            }
          } catch (err) {
            console.warn('[CR Dashboard] Could not load saved class students:', err);
          }
        }

        crClassIdRef.current = crClassId;
        crClassAliasesRef.current = crClassAliases;
        subjectIdsRef.current = subjectIds;

        const loadedTasks = await crDashboardService.getTasksForSubjects(
          subjectIds,
          user.id,
          crClassId,
          crClassAliases
        );
        const taskIds = loadedTasks.map((t) => t.id);
        const loadedSubmissions = await crDashboardService.getAllSubmissionsForTasks(taskIds);

        setSubjects(loadedSubjects);
        setClassSavedStudents(savedClassStudents);
        setTasks(loadedTasks);
        setAllSubmissions(loadedSubmissions);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to load CR dashboard data.';
        setErrorMessage(msg);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [user?.id, profile]
  );

  useEffect(() => {
    if (user?.id && profile) {
      loadDashboardData();
    }
  }, [user?.id, profile, loadDashboardData]);

  // 3. Fetch task-specific submissions when a task is selected
  useEffect(() => {
    setGridMode('view');
    setRollSearch('');
    if (!selectedTaskId) {
      setTaskSubmissions([]);
      setSelectedStudent(null);
      return;
    }

    let cancelled = false;
    const fetchSubs = async () => {
      try {
        setIsLoadingTaskSubmissions(true);
        const subs = await crDashboardService.getTaskSubmissions(selectedTaskId);
        if (!cancelled) {
          setTaskSubmissions(subs);
          setSelectedStudent(null);
        }
      } catch (err) {
        console.warn('Error fetching task submissions:', err);
      } finally {
        if (!cancelled) setIsLoadingTaskSubmissions(false);
      }
    };
    fetchSubs();
    return () => {
      cancelled = true;
    };
  }, [selectedTaskId]);

  // 4. Realtime Synchronization (browser & native only, gated by focus + AppState)
  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const [isAppActive, setIsAppActive] = useState(() => AppState.currentState === 'active');
  const needsReconcileRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      return () => {
        setIsScreenFocused(false);
        needsReconcileRef.current = true;
      };
    }, [])
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const active = nextState === 'active';
      setIsAppActive(active);
      if (!active) {
        needsReconcileRef.current = true;
      }
    });
    return () => {
      subscription.remove();
    };
  }, []);

  const MAX_REALTIME_IN_IDS = 25;
  const channelSeqRef = useRef(0);

  const cappedTaskIdsSignature = useMemo(() => {
    const ids: string[] = [];
    if (selectedTaskId && tasks.some((t) => t.id === selectedTaskId)) {
      ids.push(selectedTaskId);
    }
    const sorted = [...tasks].sort((a, b) => {
      const aTime = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const bTime = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return bTime - aTime;
    });
    for (const t of sorted) {
      if (ids.length >= MAX_REALTIME_IN_IDS) break;
      if (!ids.includes(t.id)) ids.push(t.id);
    }
    return ids.sort().join(',');
  }, [tasks, selectedTaskId]);

  const cappedSubjectIdsSignature = useMemo(() => {
    return subjects
      .map((s) => s.id)
      .sort()
      .slice(0, MAX_REALTIME_IN_IDS)
      .join(',');
  }, [subjects]);

  useEffect(() => {
    if (!user?.id || !isScreenFocused || !isAppActive) return;

    if (needsReconcileRef.current) {
      needsReconcileRef.current = false;
      loadDashboardData(true);
      if (selectedTaskIdRef.current) {
        crDashboardService
          .getTaskSubmissions(selectedTaskIdRef.current)
          .then((subs) => setTaskSubmissions(subs))
          .catch(() => {});
      }
    }
  }, [user?.id, isScreenFocused, isAppActive, loadDashboardData]);

  useEffect(() => {
    if (!user?.id || !isScreenFocused || !isAppActive || typeof WebSocket === 'undefined') return;

    let isSubscribed = true;
    const seenTaskEvents = new Map<string, number>();
    channelSeqRef.current += 1;
    const channel = supabase.channel(`cr-mobile-realtime-${user.id}-${channelSeqRef.current}`);

    const handleSubmissionChange = (payload: any) => {
      if (!isSubscribed) return;

      if (payload.eventType === 'DELETE') {
        const oldRow = payload.old || payload.new;
        if (!oldRow) return;
        const tId = oldRow.task_id;
        const rollNum =
          oldRow.roll_number !== undefined ? formatRollNumber(oldRow.roll_number) : undefined;

        setAllSubmissions((prev) =>
          prev.filter((s) =>
            tId && rollNum !== undefined
              ? !(s.taskId === tId && s.rollNumber === rollNum)
              : s.id !== oldRow.id
          )
        );
        if (tId && selectedTaskIdRef.current === tId) {
          setTaskSubmissions((prev) =>
            prev.filter((s) => s.rollNumber !== rollNum && s.id !== oldRow.id)
          );
        }
      } else {
        const newRow = payload.new;
        if (!newRow || !newRow.task_id) return;
        const mapped = mapRowToSubmission(newRow);

        setAllSubmissions((prev) => [
          ...prev.filter(
            (s) => !(s.taskId === mapped.taskId && s.rollNumber === mapped.rollNumber)
          ),
          mapped,
        ]);
        if (selectedTaskIdRef.current === mapped.taskId) {
          setTaskSubmissions((prev) => [
            ...prev.filter((s) => s.rollNumber !== mapped.rollNumber),
            mapped,
          ]);
        }
      }
    };

    const handleTaskChange = (payload: any) => {
      if (!isSubscribed) return;
      const rowId = (payload.new?.id ?? payload.old?.id) as string | undefined;
      if (rowId) {
        const dedupeKey = `${payload.eventType}:${rowId}:${payload.commit_timestamp ?? ''}`;
        const now = Date.now();
        const prevTs = seenTaskEvents.get(dedupeKey);
        if (prevTs && now - prevTs < 2000) return;
        seenTaskEvents.set(dedupeKey, now);
        if (seenTaskEvents.size > 100) {
          const oldestKey = seenTaskEvents.keys().next().value;
          if (oldestKey) seenTaskEvents.delete(oldestKey);
        }
      }
      if (payload.eventType === 'DELETE') {
        const oldRow = payload.old || payload.new;
        if (!oldRow?.id) return;
        setTasks((prev) => prev.filter((t) => t.id !== oldRow.id));
        setAllSubmissions((prev) => prev.filter((s) => s.taskId !== oldRow.id));
        if (selectedTaskIdRef.current === oldRow.id) {
          setSelectedTaskId(null);
          setCurrentView('dashboard');
        }
      } else {
        const newRow = payload.new;
        if (!newRow?.id) return;
        const mapped = mapRowToTask(newRow);
        const belongs =
          mapped.crId === user.id ||
          (mapped.subjectId != null &&
            subjectIdsRef.current.includes(mapped.subjectId) &&
            doesTaskMatchClass(mapped, crClassIdRef.current, crClassAliasesRef.current));
        if (!belongs) return;
        setTasks((prev) => {
          const exists = prev.some((t) => t.id === mapped.id);
          return exists ? prev.map((t) => (t.id === mapped.id ? mapped : t)) : [mapped, ...prev];
        });
      }
    };

    if (cappedTaskIdsSignature) {
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'task_submissions',
          filter: `task_id=in.(${cappedTaskIdsSignature})`,
        },
        handleSubmissionChange
      );
    }

    channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'tasks',
        filter: `cr_id=eq.${user.id}`,
      },
      handleTaskChange
    );

    if (cappedSubjectIdsSignature) {
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tasks',
          filter: `subject_id=in.(${cappedSubjectIdsSignature})`,
        },
        handleTaskChange
      );
    }

    channel.subscribe();

    return () => {
      isSubscribed = false;
      supabase.removeChannel(channel);
    };
  }, [user?.id, isScreenFocused, isAppActive, cappedTaskIdsSignature, cappedSubjectIdsSignature]);

  // Derived Roll Numbers (saved class students OR CR profile roll range fallback)
  const rollNumbers = useMemo<(number | string)[]>(() => {
    if (classSavedStudents.length > 0) {
      return sortStudentsByRollNumberGridOrder(classSavedStudents).map((s) => s.rollNumber);
    }

    if (profile?.dept_code) {
      const generated = generateRollNumbersList({
        deptCode: profile.dept_code,
        startingRollNo: profile.starting_roll_no ?? '091',
        endingRollNo: profile.ending_roll_no ?? '180',
        leDeptCode: profile.le_dept_code ?? null,
        leStartingRollNo: profile.le_starting_roll_no ?? null,
        leEndingRollNo: profile.le_ending_roll_no ?? null,
      });
      return sortRollNumbersByGridOrder(generated);
    }

    const list: string[] = [];
    const start = Number(profile?.starting_roll_no ?? 91);
    const end = Number(profile?.ending_roll_no ?? 180);
    if (!isNaN(start) && !isNaN(end) && start <= end) {
      for (let r = start; r <= end; r++) list.push(String(r));
    }
    return sortRollNumbersByGridOrder(list);
  }, [profile, classSavedStudents]);

  const classStrength = rollNumbers.length;

  const taskStats: TaskOverviewStats[] = useMemo(() => {
    return tasks.map((task) => {
      const subsForTask = allSubmissions.filter((s) => s.taskId === task.id && s.submitted);
      const submittedCount = subsForTask.length;
      const notSubmittedCount = Math.max(0, classStrength - submittedCount);
      const completionPercentage =
        classStrength > 0 ? Math.round((submittedCount / classStrength) * 100) : 0;
      const dates = subsForTask
        .map((s) => s.submissionDate)
        .filter((d): d is string => Boolean(d))
        .sort()
        .reverse();
      return {
        task,
        totalStudents: classStrength,
        submittedCount,
        notSubmittedCount,
        completionPercentage,
        latestSubmissionDate: dates[0] || null,
      };
    });
  }, [tasks, allSubmissions, classStrength]);

  const selectedTask = useMemo(
    () => (selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) || null : null),
    [tasks, selectedTaskId]
  );

  const selectedSubject = useMemo(
    () => (selectedSubjectId ? subjects.find((s) => s.id === selectedSubjectId) || null : null),
    [subjects, selectedSubjectId]
  );

  const studentsForSelectedTask: Student[] = useMemo(() => {
    const subMap = new Map<string, TaskSubmission>();
    for (const s of taskSubmissions) {
      subMap.set(String(s.rollNumber).toUpperCase(), s);
    }
    const savedMap = new Map<string, DepartmentStudent>();
    for (const st of classSavedStudents) {
      savedMap.set(String(st.rollNumber).toUpperCase(), st);
    }

    return rollNumbers.map((roll) => {
      const key = String(roll).toUpperCase();
      const sub = subMap.get(key);
      const saved = savedMap.get(key);
      return {
        id: sub?.id || saved?.id || String(roll),
        classId: crClassIdRef.current,
        rollNumber: roll,
        entryType: saved?.entryType,
        name: saved?.name,
        contact: saved?.contact,
        submitted: Boolean(sub?.submitted),
        submissionDate: sub?.submissionDate || null,
        createdAt: sub?.createdAt || '',
        updatedAt: sub?.updatedAt || '',
      };
    });
  }, [rollNumbers, taskSubmissions, classSavedStudents]);

  const filteredGridStudents = useMemo(() => {
    if (!rollSearch.trim()) return studentsForSelectedTask;
    return studentsForSelectedTask.filter((st) =>
      matchesRollNumberSearch(st.rollNumber, rollSearch, st.entryType, profile?.le_dept_code)
    );
  }, [studentsForSelectedTask, rollSearch, profile?.le_dept_code]);

  // Actions
  const handleSignOut = async () => {
    await crAuthService.signOut();
    router.replace('/sign-in-cr');
  };

  const handleCreateTask = async (input: CreateTaskInput) => {
    if (!user?.id) return;
    setIsCreatingTask(true);
    try {
      const created = await crDashboardService.createTask(
        {
          ...input,
          classId: crClassIdRef.current,
          classIds: crClassIdRef.current ? [crClassIdRef.current] : [],
        },
        user.id
      );
      setTasks((prev) => [created, ...prev]);
      showToast(`Task "${created.name}" created.`);
    } finally {
      setIsCreatingTask(false);
    }
  };

  const handleOpenEditTask = (task: Task) => {
    setEditTaskName(task.name);
    setEditDueDate(task.dueDate || '');
    setEditAssignedTo(task.assignedTo || '');
    setEditDescription(task.description || '');
    setIsEditTaskOpen(true);
  };

  const handleSaveTaskEdits = async () => {
    if (!selectedTask || isSavingTask) return;
    const cleanName = editTaskName.trim();
    if (!cleanName) {
      showToast('Task name cannot be empty.');
      return;
    }
    const cleanDue = editDueDate.trim();
    if (cleanDue && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDue)) {
      showToast('Due date must be YYYY-MM-DD.');
      return;
    }

    try {
      setIsSavingTask(true);
      const updated = await crDashboardService.updateTask(selectedTask.id, {
        name: cleanName,
        dueDate: cleanDue || null,
        assignedTo: editAssignedTo.trim() || null,
        description: editDescription.trim() || null,
      });
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setIsEditTaskOpen(false);
      showToast('Task details updated.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update task.');
    } finally {
      setIsSavingTask(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!taskToDelete || isDeletingTask) return;
    try {
      setIsDeletingTask(true);
      await crDashboardService.deleteTask(taskToDelete.id);
      setTasks((prev) => prev.filter((t) => t.id !== taskToDelete.id));
      setAllSubmissions((prev) => prev.filter((s) => s.taskId !== taskToDelete.id));
      setTaskToDelete(null);
      setSelectedTaskId(null);
      setCurrentView('dashboard');
      showToast('Task deleted.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete task.');
    } finally {
      setIsDeletingTask(false);
    }
  };

  const performMarkSubmitted = async (student: Student) => {
    if (!selectedTask) return;
    const rollKey = String(student.rollNumber);
    try {
      setUpdatingRoll(rollKey);
      const res = await crDashboardService.recordSubmission(
        selectedTask.id,
        student.rollNumber,
        selectedDate
      );
      const updatedSub: TaskSubmission = {
        id: student.id,
        taskId: selectedTask.id,
        rollNumber: formatRollNumber(student.rollNumber),
        status: 'completed',
        submitted: true,
        submissionDate: res.submissionDate,
        createdAt: student.createdAt,
        updatedAt: new Date().toISOString(),
      };
      setTaskSubmissions((prev) => [
        ...prev.filter((s) => String(s.rollNumber) !== rollKey),
        updatedSub,
      ]);
      setAllSubmissions((prev) => [
        ...prev.filter((s) => !(s.taskId === selectedTask.id && String(s.rollNumber) === rollKey)),
        updatedSub,
      ]);
      setSelectedStudent((prev) =>
        prev && String(prev.rollNumber) === rollKey
          ? { ...prev, submitted: true, submissionDate: res.submissionDate }
          : prev
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to record submission.');
    } finally {
      setUpdatingRoll(null);
    }
  };

  const performUnmark = async (student: Student) => {
    if (!selectedTask) return;
    const rollKey = String(student.rollNumber);
    try {
      setUpdatingRoll(rollKey);
      await crDashboardService.unmarkSubmission(selectedTask.id, student.rollNumber);
      setTaskSubmissions((prev) => prev.filter((s) => String(s.rollNumber) !== rollKey));
      setAllSubmissions((prev) =>
        prev.filter((s) => !(s.taskId === selectedTask.id && String(s.rollNumber) === rollKey))
      );
      setSelectedStudent((prev) =>
        prev && String(prev.rollNumber) === rollKey
          ? { ...prev, submitted: false, submissionDate: null }
          : prev
      );
      setConfirmUnmarkStudent(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to unmark submission.');
    } finally {
      setUpdatingRoll(null);
    }
  };

  const handleStudentTilePress = (student: Student) => {
    if (gridMode === 'view') {
      setSelectedStudent(student);
      return;
    }
    if (student.submitted) {
      setConfirmUnmarkStudent(student);
    } else {
      void performMarkSubmitted(student);
    }
  };

  const handlePasswordChangeSubmit = async () => {
    if (isUpdatingPassword || !user?.id) return;
    setPasswordError(null);
    if (newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }
    try {
      setIsUpdatingPassword(true);
      await crAuthService.updatePassword(newPassword);
      await crAuthService.clearMustChangePassword(user.id);
      setProfile((prev) => (prev ? { ...prev, must_change_password: false } : prev));
      setIsPasswordModalOpen(false);
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated successfully.');
    } catch (err: unknown) {
      setPasswordError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // Loading Screen
  if (isAuthChecking || (isLoading && !profile)) {
    return (
      <SafeAreaView style={styles.centerScreen} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.loadingLogoBox}>
          <Image source={MR_LOGO} style={styles.logoFull} contentFit="contain" />
        </View>
        <ActivityIndicator size="large" color="#059669" style={{ marginBottom: 12 }} />
        <Text style={styles.loadingTitle}>Loading CR Dashboard...</Text>
        <Text style={styles.loadingSubtitle}>
          Fetching subjects, class roster, tasks, and real-time submissions.
        </Text>
      </SafeAreaView>
    );
  }

  if (!profile) return null;

  const generalTaskStats = taskStats.filter((item) => !item.task.subjectId);
  const subjectTasksStats = selectedSubjectId
    ? taskStats.filter((item) => item.task.subjectId === selectedSubjectId)
    : [];

  const taskSubmittedCount = studentsForSelectedTask.filter((s) => s.submitted).length;
  const taskPendingCount = Math.max(0, classStrength - taskSubmittedCount);
  const taskCompletionPct =
    classStrength > 0 ? Math.round((taskSubmittedCount / classStrength) * 100) : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerBrandRow}>
          <View style={styles.headerLogoBox}>
            <Image source={MR_LOGO} style={styles.logoFull} contentFit="contain" />
          </View>
          <View style={styles.headerTitleCol}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              MRDU.EDU
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {[profile.department_name, profile.class_name].filter(Boolean).join(' • ') ||
                profile.name}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={handleSignOut}
          style={({ pressed }) => [styles.signOutBtn, pressed && { opacity: 0.8 }]}
        >
          <LogOutIcon color="#DC2626" size={14} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      </View>

      {/* Mobile Navigation Bar */}
      <View style={styles.mobileBar}>
        <Pressable
          onPress={() => setIsSidebarOpen(true)}
          style={({ pressed }) => [styles.menuBtn, pressed && { opacity: 0.8 }]}
        >
          <MenuIcon color="#334155" size={15} />
          <Text style={styles.menuBtnText}>CR Menu</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setAddTaskDefaultSubjectId(currentView === 'subject' ? selectedSubjectId : null);
            setIsAddTaskOpen(true);
          }}
          style={({ pressed }) => [styles.quickAddBtn, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.quickAddText}>+ Add Task</Text>
        </Pressable>
      </View>

      {/* Toast Notification */}
      {toastText && (
        <View style={styles.toastBar}>
          <Text style={styles.toastText}>{toastText}</Text>
        </View>
      )}

      {/* Main Content */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => loadDashboardData(true)}
            tintColor="#059669"
          />
        }
      >
        {/* First-login Password Prompt Banner */}
        {profile.must_change_password && !isPasswordPromptDismissed && (
          <View style={styles.passwordBanner}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.passwordBannerTitle}>Default Password Active</Text>
              <Text style={styles.passwordBannerSub}>
                Update your temporary password for account security.
              </Text>
            </View>
            <View style={styles.passwordBannerActions}>
              <Pressable
                onPress={() => setIsPasswordModalOpen(true)}
                style={styles.passwordBannerBtn}
              >
                <Text style={styles.passwordBannerBtnText}>Change</Text>
              </Pressable>
              <Pressable
                onPress={() => setIsPasswordPromptDismissed(true)}
                style={styles.passwordDismissBtn}
              >
                <CloseIcon color="#92400E" size={14} />
              </Pressable>
            </View>
          </View>
        )}

        {/* Error Alert */}
        {errorMessage && (
          <View style={styles.errorBox}>
            <AlertCircleIcon color="#BE123C" />
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Pressable onPress={() => loadDashboardData(true)}>
              <RefreshIcon color="#BE123C" size={15} />
            </Pressable>
          </View>
        )}

        {/* ======================================================= */}
        {/* VIEW 1: OVERVIEW DASHBOARD                              */}
        {/* ======================================================= */}
        {currentView === 'dashboard' && (
          <View style={styles.viewStack}>
            <View style={styles.bannerCard}>
              <View style={styles.badgeRow}>
                <View style={styles.emeraldBadge}>
                  <Text style={styles.emeraldBadgeText}>CR Dashboard</Text>
                </View>
                {(profile.department_name || profile.class_name) && (
                  <View style={styles.slateBadge}>
                    <Text style={styles.slateBadgeText}>
                      {[profile.department_name, profile.class_name].filter(Boolean).join(' • ')}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={styles.pageTitle}>Department Overview</Text>
              <Text style={styles.pageSubtitle}>
                Manage your department subjects, general tasks, and real-time student roll-number
                submissions.
              </Text>
            </View>

            {/* 4 Summary Cards */}
            <View style={styles.statsGrid}>
              <View style={[styles.statCard, { borderColor: '#E9D5FF' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.statLabel, { color: '#7E22CE' }]}>YOUR SUBJECTS</Text>
                  <Text style={styles.statValue}>{subjects.length}</Text>
                </View>
                <View style={[styles.statIcon, { backgroundColor: '#FAF5FF' }]}>
                  <BookOpenIcon color="#7E22CE" size={20} />
                </View>
              </View>

              <Pressable
                onPress={() => setCurrentView('general')}
                style={[styles.statCard, { borderColor: '#A7F3D0' }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.statLabel, { color: '#047857' }]}>GENERAL TASKS</Text>
                  <Text style={styles.statValue}>{generalTaskStats.length}</Text>
                </View>
                <View style={[styles.statIcon, { backgroundColor: '#ECFDF5' }]}>
                  <FolderKanbanIcon color="#047857" size={20} />
                </View>
              </Pressable>

              <View style={[styles.statCard, { borderColor: '#E2E8F0' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.statLabel, { color: '#475569' }]}>TOTAL TASKS</Text>
                  <Text style={styles.statValue}>{taskStats.length}</Text>
                </View>
                <View style={[styles.statIcon, { backgroundColor: '#F1F5F9' }]}>
                  <ClipboardIcon color="#475569" size={20} />
                </View>
              </View>

              <View style={[styles.statCard, { borderColor: '#BAE6FD' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.statLabel, { color: '#0369A1' }]}>
                    {profile.class_name
                      ? `${profile.class_name.toUpperCase()} STRENGTH`
                      : 'CLASS STRENGTH'}
                  </Text>
                  <Text style={styles.statValue}>{classStrength}</Text>
                </View>
                <View style={[styles.statIcon, { backgroundColor: '#F0F9FF' }]}>
                  <UsersIcon color="#0369A1" size={20} />
                </View>
              </View>
            </View>

            {/* Subjects Section */}
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionHeading}>SUBJECTS ({subjects.length})</Text>
              {subjects.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>No subjects configured for your department.</Text>
                </View>
              ) : (
                subjects.map((subj) => {
                  const sTasks = taskStats.filter((ts) => ts.task.subjectId === subj.id);
                  return (
                    <Pressable
                      key={subj.id}
                      onPress={() => {
                        setSelectedSubjectId(subj.id);
                        setCurrentView('subject');
                      }}
                      style={({ pressed }) => [styles.listCard, pressed && { opacity: 0.85 }]}
                    >
                      <View style={styles.listCardLeft}>
                        <View style={styles.subjectIconBadge}>
                          <BookOpenIcon color="#059669" size={16} />
                        </View>
                        <View style={{ flex: 1 }}>
                          {subj.code && subj.code !== subj.name ? (
                            <Text style={styles.codeText}>{subj.code}</Text>
                          ) : null}
                          <Text style={styles.listCardTitle}>{subj.name}</Text>
                          <Text style={styles.listCardSub}>
                            {sTasks.length} {sTasks.length === 1 ? 'Task' : 'Tasks'}
                          </Text>
                        </View>
                      </View>
                      <ChevronRightIcon color="#94A3B8" size={16} />
                    </Pressable>
                  );
                })
              )}
            </View>

            {/* All Tasks Quick List */}
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionHeading}>ALL TASKS ({taskStats.length})</Text>
              {taskStats.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>
                    No tasks created yet. Tap &quot;+ Add Task&quot; to create one.
                  </Text>
                </View>
              ) : (
                taskStats.map((item) => (
                  <Pressable
                    key={item.task.id}
                    onPress={() => {
                      setSelectedTaskId(item.task.id);
                      setCurrentView('task');
                    }}
                    style={({ pressed }) => [styles.taskCard, pressed && { opacity: 0.85 }]}
                  >
                    <View style={styles.taskCardTop}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.taskCardTitle}>{item.task.name}</Text>
                        <Text style={styles.taskCardMeta}>
                          {item.task.subjectName || 'Other / General'} • Submit to:{' '}
                          {getSubmitTo(item.task.assignedTo)}
                        </Text>
                      </View>
                      <View style={styles.pctBadge}>
                        <Text style={styles.pctBadgeText}>{item.completionPercentage}%</Text>
                      </View>
                    </View>
                    <View style={styles.taskCardBottom}>
                      <Text style={styles.taskCardDue}>
                        {item.task.dueDate
                          ? `Due: ${formatDisplayDate(item.task.dueDate)}`
                          : 'No due date'}
                      </Text>
                      <Text style={styles.taskCardCount}>
                        {item.submittedCount}/{item.totalStudents} Submitted
                      </Text>
                    </View>
                  </Pressable>
                ))
              )}
            </View>
          </View>
        )}

        {/* ======================================================= */}
        {/* VIEW 2: SUBJECT OR GENERAL TASKS LIST                   */}
        {/* ======================================================= */}
        {(currentView === 'subject' || currentView === 'general') && (
          <View style={styles.viewStack}>
            <Pressable
              onPress={() => {
                setSelectedSubjectId(null);
                setCurrentView('dashboard');
              }}
              style={styles.backBtn}
            >
              <ArrowLeftIcon color="#475569" size={14} />
              <Text style={styles.backBtnText}>Back to Overview</Text>
            </Pressable>

            <View style={styles.bannerCard}>
              <Text style={styles.pageTitle}>
                {currentView === 'general' ? 'General Tasks (Other)' : selectedSubject?.name}
              </Text>
              <Text style={styles.pageSubtitle}>
                {currentView === 'general'
                  ? 'Class-wide tasks not tied to a specific subject.'
                  : selectedSubject?.code
                  ? `Subject Code: ${selectedSubject.code}`
                  : 'Subject coursework tasks'}
              </Text>
            </View>

            {(currentView === 'general' ? generalTaskStats : subjectTasksStats).length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No tasks in this section yet.</Text>
              </View>
            ) : (
              (currentView === 'general' ? generalTaskStats : subjectTasksStats).map((item) => (
                <Pressable
                  key={item.task.id}
                  onPress={() => {
                    setSelectedTaskId(item.task.id);
                    setCurrentView('task');
                  }}
                  style={({ pressed }) => [styles.taskCard, pressed && { opacity: 0.85 }]}
                >
                  <View style={styles.taskCardTop}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.taskCardTitle}>{item.task.name}</Text>
                      <Text style={styles.taskCardMeta}>
                        Submit to: {getSubmitTo(item.task.assignedTo)}
                      </Text>
                    </View>
                    <View style={styles.pctBadge}>
                      <Text style={styles.pctBadgeText}>{item.completionPercentage}%</Text>
                    </View>
                  </View>
                  <View style={styles.taskCardBottom}>
                    <Text style={styles.taskCardDue}>
                      {item.task.dueDate
                        ? `Due: ${formatDisplayDate(item.task.dueDate)}`
                        : 'No due date'}
                    </Text>
                    <Text style={styles.taskCardCount}>
                      {item.submittedCount}/{item.totalStudents} Submitted
                    </Text>
                  </View>
                </Pressable>
              ))
            )}
          </View>
        )}

        {/* ======================================================= */}
        {/* VIEW 3: TASK DETAIL & ROLL NUMBER GRID                  */}
        {/* ======================================================= */}
        {currentView === 'task' && selectedTask && (
          <View style={styles.viewStack}>
            <Pressable
              onPress={() => {
                setSelectedTaskId(null);
                setCurrentView(selectedSubjectId ? 'subject' : 'dashboard');
              }}
              style={styles.backBtn}
            >
              <ArrowLeftIcon color="#475569" size={14} />
              <Text style={styles.backBtnText}>
                Back to {selectedSubject ? selectedSubject.name : 'Overview'}
              </Text>
            </Pressable>

            {/* Task Header Card */}
            <View style={styles.bannerCard}>
              <View style={styles.taskHeaderRow}>
                <Text style={[styles.pageTitle, { flex: 1 }]}>{selectedTask.name}</Text>
                <View style={styles.taskHeaderActions}>
                  <Pressable
                    onPress={() => handleOpenEditTask(selectedTask)}
                    style={styles.editBtn}
                  >
                    <Text style={styles.editBtnText}>Edit</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setTaskToDelete(selectedTask)}
                    style={styles.deleteBtn}
                  >
                    <Text style={styles.deleteBtnText}>Delete</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.metaRow}>
                <View style={styles.metaChip}>
                  <CalendarIcon color="#64748B" size={13} />
                  <Text style={styles.metaChipText}>
                    {selectedTask.dueDate
                      ? `Due: ${formatDisplayDate(selectedTask.dueDate)}`
                      : 'No due date'}
                  </Text>
                </View>
                <View style={styles.metaChip}>
                  <Text style={styles.metaChipText}>
                    Submit to: {getSubmitTo(selectedTask.assignedTo)}
                  </Text>
                </View>
              </View>

              {selectedTask.description ? (
                <Text style={styles.taskDesc}>{selectedTask.description}</Text>
              ) : null}

              {/* Task Stats */}
              <View style={styles.taskStatsRow}>
                <View style={[styles.miniStat, { backgroundColor: '#F8FAFC' }]}>
                  <Text style={styles.miniStatLabel}>TOTAL</Text>
                  <Text style={styles.miniStatVal}>{classStrength}</Text>
                </View>
                <View style={[styles.miniStat, { backgroundColor: '#ECFDF5' }]}>
                  <Text style={[styles.miniStatLabel, { color: '#047857' }]}>SUBMITTED</Text>
                  <Text style={[styles.miniStatVal, { color: '#047857' }]}>
                    {taskSubmittedCount}
                  </Text>
                </View>
                <View style={[styles.miniStat, { backgroundColor: '#FFFBEB' }]}>
                  <Text style={[styles.miniStatLabel, { color: '#B45309' }]}>PENDING</Text>
                  <Text style={[styles.miniStatVal, { color: '#B45309' }]}>
                    {taskPendingCount}
                  </Text>
                </View>
              </View>

              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${taskCompletionPct}%` }]} />
              </View>
            </View>

            {/* Mode & Date Controls */}
            <View style={styles.controlsCard}>
              <View style={styles.modeRow}>
                <Pressable
                  onPress={() => setGridMode('view')}
                  style={[styles.modeBtn, gridMode === 'view' && styles.modeBtnActive]}
                >
                  <Text
                    style={[styles.modeBtnText, gridMode === 'view' && styles.modeBtnTextActive]}
                  >
                    View Mode
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setGridMode('edit')}
                  style={[styles.modeBtn, gridMode === 'edit' && styles.modeBtnEditActive]}
                >
                  <Text
                    style={[styles.modeBtnText, gridMode === 'edit' && styles.modeBtnTextActive]}
                  >
                    Edit Mode (Tap to Mark)
                  </Text>
                </Pressable>
              </View>

              <View style={styles.dateSearchRow}>
                <View style={styles.dateBox}>
                  <Text style={styles.dateLabel}>Submission Date:</Text>
                  <TextInput
                    value={selectedDate}
                    onChangeText={setSelectedDate}
                    placeholder="YYYY-MM-DD"
                    style={styles.dateInput}
                  />
                </View>
                <View style={styles.searchBox}>
                  <SearchIcon color="#94A3B8" size={14} />
                  <TextInput
                    value={rollSearch}
                    onChangeText={setRollSearch}
                    placeholder="Find roll..."
                    placeholderTextColor="#94A3B8"
                    style={styles.rollSearchInput}
                  />
                </View>
              </View>
            </View>

            {/* Roll Number Grid */}
            <View style={styles.gridCard}>
              <View style={styles.gridHeader}>
                <Text style={styles.sectionHeading}>
                  ROLL NUMBER GRID ({filteredGridStudents.length})
                </Text>
                {isLoadingTaskSubmissions && (
                  <ActivityIndicator size="small" color="#059669" />
                )}
              </View>

              {filteredGridStudents.length === 0 ? (
                <Text style={styles.emptyText}>No matching roll numbers found.</Text>
              ) : (
                <View style={styles.rollGrid}>
                  {filteredGridStudents.map((student) => {
                    const rollStr = String(student.rollNumber);
                    const gridLabel = getGridRollNumber(
                      student.rollNumber,
                      student.entryType,
                      profile.le_dept_code
                    );
                    const isUpdating = updatingRoll === rollStr;
                    return (
                      <Pressable
                        key={rollStr}
                        onPress={() => handleStudentTilePress(student)}
                        disabled={isUpdating}
                        style={({ pressed }) => [
                          styles.rollCell,
                          student.submitted ? styles.rollCellSubmitted : styles.rollCellPending,
                          pressed && { opacity: 0.75 },
                        ]}
                      >
                        {isUpdating ? (
                          <ActivityIndicator
                            size="small"
                            color={student.submitted ? '#047857' : '#475569'}
                          />
                        ) : (
                          <Text
                            style={[
                              styles.rollCellText,
                              student.submitted
                                ? styles.rollCellTextSubmitted
                                : styles.rollCellTextPending,
                            ]}
                          >
                            {gridLabel}
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        )}

        {/* ======================================================= */}
        {/* VIEW 4: CR PROFILE                                      */}
        {/* ======================================================= */}
        {currentView === 'profile' && (
          <View style={styles.viewStack}>
            <Pressable onPress={() => setCurrentView('dashboard')} style={styles.backBtn}>
              <ArrowLeftIcon color="#475569" size={14} />
              <Text style={styles.backBtnText}>Back to Overview</Text>
            </Pressable>

            <View style={styles.bannerCard}>
              <Text style={styles.pageTitle}>CR Account Profile</Text>
              <View style={styles.profileRow}>
                <Text style={styles.profileKey}>Name</Text>
                <Text style={styles.profileVal}>{profile.name}</Text>
              </View>
              <View style={styles.profileRow}>
                <Text style={styles.profileKey}>Username</Text>
                <Text style={styles.profileVal}>@{profile.username}</Text>
              </View>
              <View style={styles.profileRow}>
                <Text style={styles.profileKey}>Department</Text>
                <Text style={styles.profileVal}>{profile.department_name || '—'}</Text>
              </View>
              <View style={styles.profileRow}>
                <Text style={styles.profileKey}>Class / Section</Text>
                <Text style={styles.profileVal}>{profile.class_name || '—'}</Text>
              </View>
              <View style={styles.profileRow}>
                <Text style={styles.profileKey}>Regular Roll Range</Text>
                <Text style={styles.profileVal}>
                  {profile.dept_code
                    ? `${profile.dept_code}${profile.starting_roll_no} - ${profile.dept_code}${profile.ending_roll_no}`
                    : `${profile.starting_roll_no || '—'} - ${profile.ending_roll_no || '—'}`}
                </Text>
              </View>
              {profile.le_dept_code ? (
                <View style={styles.profileRow}>
                  <Text style={styles.profileKey}>Lateral Entry Range</Text>
                  <Text style={styles.profileVal}>
                    {`${profile.le_dept_code}${profile.le_starting_roll_no} - ${profile.le_dept_code}${profile.le_ending_roll_no}`}
                  </Text>
                </View>
              ) : null}

              <Pressable
                onPress={() => setIsPasswordModalOpen(true)}
                style={styles.changePwdBtn}
              >
                <Text style={styles.changePwdBtnText}>Change Password</Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Sidebar Drawer */}
      <CrSidebarModal
        visible={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        profile={profile}
        subjects={subjects}
        tasks={tasks}
        currentView={currentView}
        selectedSubjectId={selectedSubjectId}
        selectedTaskId={selectedTaskId}
        onSelectOverview={() => {
          setSelectedSubjectId(null);
          setSelectedTaskId(null);
          setCurrentView('dashboard');
        }}
        onSelectGeneral={() => {
          setSelectedSubjectId(null);
          setSelectedTaskId(null);
          setCurrentView('general');
        }}
        onSelectSubject={(id) => {
          setSelectedSubjectId(id);
          setSelectedTaskId(null);
          setCurrentView('subject');
        }}
        onSelectTask={(id) => {
          setSelectedTaskId(id);
          setCurrentView('task');
        }}
        onSelectProfile={() => setCurrentView('profile')}
        onOpenAddTask={() => {
          setAddTaskDefaultSubjectId(currentView === 'subject' ? selectedSubjectId : null);
          setIsAddTaskOpen(true);
        }}
        onSignOut={handleSignOut}
      />

      {/* Add Task Modal */}
      <AddTaskModal
        visible={isAddTaskOpen}
        onClose={() => setIsAddTaskOpen(false)}
        subjects={subjects}
        defaultSubjectId={addTaskDefaultSubjectId}
        isSubmitting={isCreatingTask}
        onCreateTask={handleCreateTask}
      />

      {/* Student Detail Modal (View Mode) */}
      <Modal
        visible={Boolean(selectedStudent)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedStudent(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Student Details</Text>
              <Pressable onPress={() => setSelectedStudent(null)}>
                <CloseIcon color="#64748B" size={16} />
              </Pressable>
            </View>
            {selectedStudent && (
              <View style={{ gap: 12 }}>
                <View style={styles.profileRow}>
                  <Text style={styles.profileKey}>Roll Number</Text>
                  <Text style={styles.profileVal}>{String(selectedStudent.rollNumber)}</Text>
                </View>
                {selectedStudent.name ? (
                  <View style={styles.profileRow}>
                    <Text style={styles.profileKey}>Name</Text>
                    <Text style={styles.profileVal}>{selectedStudent.name}</Text>
                  </View>
                ) : null}
                {selectedStudent.contact ? (
                  <View style={styles.profileRow}>
                    <Text style={styles.profileKey}>Contact</Text>
                    <Text style={styles.profileVal}>{selectedStudent.contact}</Text>
                  </View>
                ) : null}
                <View style={styles.profileRow}>
                  <Text style={styles.profileKey}>Status</Text>
                  <Text
                    style={[
                      styles.profileVal,
                      { color: selectedStudent.submitted ? '#059669' : '#D97706' },
                    ]}
                  >
                    {selectedStudent.submitted
                      ? `Submitted (${selectedStudent.submissionDate || 'Verified'})`
                      : 'Pending'}
                  </Text>
                </View>

                <Pressable
                  onPress={() =>
                    selectedStudent.submitted
                      ? void performUnmark(selectedStudent)
                      : void performMarkSubmitted(selectedStudent)
                  }
                  disabled={updatingRoll === String(selectedStudent.rollNumber)}
                  style={[
                    styles.modalActionBtn,
                    {
                      backgroundColor: selectedStudent.submitted ? '#E11D48' : '#059669',
                    },
                  ]}
                >
                  <Text style={styles.modalActionBtnText}>
                    {selectedStudent.submitted ? 'Unmark Submission' : 'Mark as Submitted'}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Confirm Unmark Modal (Edit Mode) */}
      <Modal
        visible={Boolean(confirmUnmarkStudent)}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmUnmarkStudent(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Unmark Submission?</Text>
            <Text style={styles.pageSubtitle}>
              Are you sure you want to unmark{' '}
              <Text style={{ fontWeight: '700' }}>
                {String(confirmUnmarkStudent?.rollNumber || '')}
              </Text>
              ?
            </Text>
            <View style={styles.modalFooterRow}>
              <Pressable
                onPress={() => setConfirmUnmarkStudent(null)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => confirmUnmarkStudent && void performUnmark(confirmUnmarkStudent)}
                style={[styles.modalActionBtn, { backgroundColor: '#E11D48', paddingHorizontal: 16 }]}
              >
                <Text style={styles.modalActionBtnText}>Unmark</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Task Modal */}
      <Modal
        visible={isEditTaskOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsEditTaskOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Task</Text>
              <Pressable onPress={() => setIsEditTaskOpen(false)}>
                <CloseIcon color="#64748B" size={16} />
              </Pressable>
            </View>
            <View style={{ gap: 10 }}>
              <TextInput
                value={editTaskName}
                onChangeText={setEditTaskName}
                placeholder="Task Name"
                style={styles.modalInput}
              />
              <TextInput
                value={editDueDate}
                onChangeText={setEditDueDate}
                placeholder="Due Date (YYYY-MM-DD)"
                style={styles.modalInput}
              />
              <TextInput
                value={editAssignedTo}
                onChangeText={setEditAssignedTo}
                placeholder="Submit To"
                style={styles.modalInput}
              />
              <TextInput
                value={editDescription}
                onChangeText={setEditDescription}
                placeholder="Description"
                multiline
                style={[styles.modalInput, { minHeight: 68 }]}
              />
            </View>
            <View style={styles.modalFooterRow}>
              <Pressable onPress={() => setIsEditTaskOpen(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveTaskEdits}
                disabled={isSavingTask}
                style={[styles.modalActionBtn, { backgroundColor: '#059669', paddingHorizontal: 16 }]}
              >
                <Text style={styles.modalActionBtnText}>
                  {isSavingTask ? 'Saving...' : 'Save Changes'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Task Confirmation Modal */}
      <Modal
        visible={Boolean(taskToDelete)}
        transparent
        animationType="fade"
        onRequestClose={() => setTaskToDelete(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete Task?</Text>
            <Text style={styles.pageSubtitle}>
              This will permanently delete &quot;{taskToDelete?.name}&quot; and all its submission
              records.
            </Text>
            <View style={styles.modalFooterRow}>
              <Pressable onPress={() => setTaskToDelete(null)} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleDeleteTask}
                disabled={isDeletingTask}
                style={[styles.modalActionBtn, { backgroundColor: '#E11D48', paddingHorizontal: 16 }]}
              >
                <Text style={styles.modalActionBtnText}>
                  {isDeletingTask ? 'Deleting...' : 'Delete'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Change Password Modal */}
      <Modal
        visible={isPasswordModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsPasswordModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Change Password</Text>
              <Pressable onPress={() => setIsPasswordModalOpen(false)}>
                <CloseIcon color="#64748B" size={16} />
              </Pressable>
            </View>
            {passwordError && <Text style={styles.errorText}>{passwordError}</Text>}
            <View style={{ gap: 10 }}>
              <TextInput
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="New Password (min 6 chars)"
                secureTextEntry
                style={styles.modalInput}
              />
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm New Password"
                secureTextEntry
                style={styles.modalInput}
              />
            </View>
            <View style={styles.modalFooterRow}>
              <Pressable
                onPress={() => setIsPasswordModalOpen(false)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handlePasswordChangeSubmit}
                disabled={isUpdatingPassword}
                style={[styles.modalActionBtn, { backgroundColor: '#059669', paddingHorizontal: 16 }]}
              >
                <Text style={styles.modalActionBtnText}>
                  {isUpdatingPassword ? 'Updating...' : 'Update'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
    marginBottom: 16,
  },
  logoFull: {
    width: '100%',
    height: '100%',
  },
  loadingTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  loadingSubtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 280,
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
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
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
  quickAddBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  quickAddText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  toastBar: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 16,
  },
  passwordBanner: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  passwordBannerTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
  },
  passwordBannerSub: {
    fontSize: 11,
    color: '#B45309',
  },
  passwordBannerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  passwordBannerBtn: {
    backgroundColor: '#D97706',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  passwordBannerBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  passwordDismissBtn: {
    padding: 4,
  },
  errorBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#BE123C',
  },
  viewStack: {
    gap: 16,
  },
  bannerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  emeraldBadge: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 9999,
  },
  emeraldBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#047857',
  },
  slateBadge: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 9999,
  },
  slateBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  pageTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  pageSubtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCard: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 145,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    letterSpacing: 0.6,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
  },
  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  listCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  subjectIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  listCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  listCardSub: {
    fontSize: 12,
    color: '#64748B',
  },
  taskCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  taskCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  taskCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  taskCardMeta: {
    fontSize: 12,
    color: '#64748B',
  },
  pctBadge: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
  },
  pctBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#047857',
  },
  taskCardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  taskCardDue: {
    fontSize: 11,
    color: '#64748B',
  },
  taskCardCount: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: 4,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  taskHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  taskHeaderActions: {
    flexDirection: 'row',
    gap: 6,
  },
  editBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  editBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  deleteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECDD3',
    backgroundColor: '#FFF1F2',
  },
  deleteBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#BE123C',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  metaChipText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '500',
  },
  taskDesc: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  taskStatsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  miniStat: {
    flex: 1,
    padding: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  miniStatLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  miniStatVal: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  progressTrack: {
    width: '100%',
    height: 7,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 4,
  },
  controlsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  modeBtnActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  modeBtnEditActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  modeBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  modeBtnTextActive: {
    color: '#FFFFFF',
  },
  dateSearchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dateBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dateLabel: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
  },
  dateInput: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    paddingVertical: 2,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
  },
  rollSearchInput: {
    flex: 1,
    fontSize: 12,
    color: '#0F172A',
    paddingVertical: 8,
  },
  gridCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  gridHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rollGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rollCell: {
    width: '22.8%',
    minWidth: 64,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rollCellSubmitted: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  rollCellPending: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
  },
  rollCellText: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: Platform.select({
      ios: 'Courier',
      android: 'monospace',
      web: 'monospace',
    }),
  },
  rollCellTextSubmitted: {
    color: '#047857',
  },
  rollCellTextPending: {
    color: '#334155',
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  profileKey: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  profileVal: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '700',
  },
  changePwdBtn: {
    marginTop: 8,
    backgroundColor: '#059669',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  changePwdBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    gap: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0F172A',
  },
  modalActionBtn: {
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  modalActionBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  modalFooterRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
});
