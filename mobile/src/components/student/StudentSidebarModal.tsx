import React, { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatAcademicDate, isAssignmentOverdue } from '@/services/studentService';
import type {
  StudentDashboardStats,
  StudentInfo,
  StudentOtherData,
  StudentSubjectData,
  StudentTask,
} from '@/types/student';
import { getSubmitTo } from '@/utils/submitTo';
import {
  AlertTriangleIcon,
  CheckMarkIcon,
  ChevronRightIcon,
  ClockIcon,
  CloseIcon,
} from './StudentIcons';

interface StudentSidebarModalProps {
  visible: boolean;
  onClose: () => void;
  student: StudentInfo;
  subjects: StudentSubjectData[];
  other?: StudentOtherData;
  stats: StudentDashboardStats;
  activeFilter: string;
  onSelectFilter: (filter: string) => void;
  onSelectTask: (taskId: string) => void;
}

export const StudentSidebarModal: React.FC<StudentSidebarModalProps> = ({
  visible,
  onClose,
  student,
  subjects,
  other,
  stats,
  activeFilter,
  onSelectFilter,
  onSelectTask,
}) => {
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [isOtherExpanded, setIsOtherExpanded] = useState(false);

  const toggleSubject = (subjectId: string) => {
    setExpandedSubjects((prev) => ({
      ...prev,
      [subjectId]: !prev[subjectId],
    }));
  };

  const handleFilterPress = (filter: string) => {
    onSelectFilter(filter);
    onClose();
  };

  const handleTaskPress = (taskId: string) => {
    onClose();
    onSelectTask(taskId);
  };

  const renderSidebarTask = (task: StudentTask) => {
    const isSubmitted = task.isSubmitted;
    const isOverdue =
      !isSubmitted && (task.status === 'overdue' || isAssignmentOverdue(task.dueDate));

    const theme = isSubmitted
      ? {
          bg: 'rgba(236, 253, 245, 0.7)',
          border: '#A7F3D0',
          dateColor: '#047857',
          dateText: task.submissionDate
            ? `Submitted: ${formatAcademicDate(task.submissionDate)}`
            : 'Submitted: Verified',
        }
      : isOverdue
      ? {
          bg: 'rgba(255, 241, 242, 0.7)',
          border: '#FECDD3',
          dateColor: '#E11D48',
          dateText: task.dueDate
            ? `Due: ${formatAcademicDate(task.dueDate)}`
            : 'Due: Deadline passed',
        }
      : {
          bg: '#F8FAFC',
          border: '#E2E8F0',
          dateColor: '#64748B',
          dateText: task.dueDate ? `Due: ${formatAcademicDate(task.dueDate)}` : 'Due: No deadline',
        };

    return (
      <Pressable
        key={task.id}
        onPress={() => handleTaskPress(task.id)}
        style={({ pressed }) => [
          styles.sidebarTaskCard,
          { backgroundColor: theme.bg, borderColor: theme.border },
          pressed && { opacity: 0.75 },
        ]}
      >
        <View style={styles.sidebarTaskTitleRow}>
          {isSubmitted ? (
            <CheckMarkIcon color="#059669" size={13} />
          ) : isOverdue ? (
            <AlertTriangleIcon color="#F43F5E" size={13} />
          ) : (
            <View style={styles.pendingDot} />
          )}
          <Text style={styles.sidebarTaskName} numberOfLines={1}>
            {task.name}
          </Text>
        </View>
        <Text style={[styles.sidebarTaskDate, { color: theme.dateColor }]}>{theme.dateText}</Text>
        <Text style={styles.sidebarTaskSubmitTo} numberOfLines={1}>
          Submit to: {getSubmitTo(task.assignedTo)}
        </Text>
      </Pressable>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <SafeAreaView style={styles.drawer} edges={['top', 'bottom', 'left']}>
          {/* Drawer Top Bar */}
          <View style={styles.drawerHeader}>
            <Text style={styles.drawerHeaderTitle}>Navigation</Text>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close Menu">
              <CloseIcon color="#64748B" size={16} />
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            {/* Student Identity Card */}
            <View style={styles.identityCard}>
              <Text style={styles.identityLabel}>STUDENT IDENTITY</Text>
              <Text style={styles.identityDept}>{student.departmentName}</Text>
              <Text style={styles.identitySection}>{student.sectionName || student.className}</Text>
              <View style={styles.identityRollRow}>
                <Text style={styles.identityRollLabel}>Roll Number:</Text>
                <View style={styles.identityRollPill}>
                  <Text style={styles.identityRollText}>{student.rollNumber}</Text>
                </View>
              </View>
            </View>

            {/* Primary Navigation Filters */}
            <View style={styles.navGroup}>
              <Pressable
                onPress={() => handleFilterPress('all')}
                style={[
                  styles.navItem,
                  activeFilter === 'all' && styles.navItemAllActive,
                ]}
              >
                <Text
                  style={[
                    styles.navItemText,
                    activeFilter === 'all' && { color: '#FFFFFF', fontWeight: '700' },
                  ]}
                >
                  My Dashboard
                </Text>
                <View
                  style={[
                    styles.navBadge,
                    activeFilter === 'all'
                      ? { backgroundColor: 'rgba(255,255,255,0.2)' }
                      : { backgroundColor: '#F1F5F9' },
                  ]}
                >
                  <Text
                    style={[
                      styles.navBadgeText,
                      activeFilter === 'all' ? { color: '#FFFFFF' } : { color: '#475569' },
                    ]}
                  >
                    {stats.totalSubjects}
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => handleFilterPress('due-soon')}
                style={[
                  styles.navItem,
                  activeFilter === 'due-soon' && { backgroundColor: '#FEF3C7' },
                ]}
              >
                <View style={styles.navItemLeft}>
                  <ClockIcon color="#F59E0B" size={15} />
                  <Text
                    style={[
                      styles.navItemText,
                      activeFilter === 'due-soon' && { color: '#92400E', fontWeight: '700' },
                    ]}
                  >
                    Upcoming Deadlines
                  </Text>
                </View>
                <View style={[styles.navBadge, { backgroundColor: '#FEF3C7', borderColor: '#FDE68A', borderWidth: 1 }]}>
                  <Text style={[styles.navBadgeText, { color: '#92400E' }]}>
                    {stats.urgentCount} Urgent
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => handleFilterPress('overdue')}
                style={[
                  styles.navItem,
                  activeFilter === 'overdue' && {
                    backgroundColor: '#FFE4E6',
                    borderWidth: 1,
                    borderColor: '#FECDD3',
                  },
                ]}
              >
                <View style={styles.navItemLeft}>
                  <AlertTriangleIcon color="#E11D48" size={15} />
                  <Text
                    style={[
                      styles.navItemText,
                      activeFilter === 'overdue' && { color: '#9F1239', fontWeight: '700' },
                    ]}
                  >
                    Overdue Tasks
                  </Text>
                </View>
                <View
                  style={[
                    styles.navBadge,
                    stats.overdueCount > 0
                      ? { backgroundColor: '#FFE4E6', borderColor: '#FECDD3', borderWidth: 1 }
                      : { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0', borderWidth: 1 },
                  ]}
                >
                  <Text
                    style={[
                      styles.navBadgeText,
                      stats.overdueCount > 0 ? { color: '#9F1239' } : { color: '#64748B' },
                    ]}
                  >
                    {stats.overdueCount} Overdue
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => handleFilterPress('submitted')}
                style={[
                  styles.navItem,
                  activeFilter === 'submitted' && { backgroundColor: '#D1FAE5' },
                ]}
              >
                <View style={styles.navItemLeft}>
                  <CheckMarkIcon color="#059669" size={15} />
                  <Text
                    style={[
                      styles.navItemText,
                      activeFilter === 'submitted' && { color: '#065F46', fontWeight: '700' },
                    ]}
                  >
                    Submission History
                  </Text>
                </View>
                <Text style={styles.historyCount}>{stats.submittedCount}</Text>
              </Pressable>
            </View>

            {/* Expandable Department Subjects */}
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionHeading}>
                DEPARTMENT SUBJECTS ({subjects.length})
              </Text>
              {subjects.length === 0 ? (
                <Text style={styles.emptyNote}>No subjects registered yet</Text>
              ) : (
                subjects.map((subj) => {
                  const isExpanded = !!expandedSubjects[subj.id];
                  const displayName = subj.name || subj.code || 'Subject';
                  return (
                    <View key={subj.id} style={styles.accordionBlock}>
                      <Pressable
                        onPress={() => toggleSubject(subj.id)}
                        style={styles.accordionTrigger}
                      >
                        <View style={styles.accordionLeft}>
                          <ChevronRightIcon color="#64748B" size={14} rotated={isExpanded} />
                          <Text style={styles.accordionTitle} numberOfLines={1}>
                            {displayName}
                          </Text>
                        </View>
                        <View style={styles.accordionBadge}>
                          <Text style={styles.accordionBadgeText}>
                            {subj.submittedCount}/{subj.totalCount}
                          </Text>
                        </View>
                      </Pressable>

                      {isExpanded && (
                        <View style={styles.accordionContent}>
                          {subj.tasks.length === 0 ? (
                            <Text style={styles.emptyNote}>No assignments</Text>
                          ) : (
                            subj.tasks.map(renderSidebarTask)
                          )}
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </View>

            {/* Expandable Other Section */}
            <View style={[styles.sectionBlock, styles.otherSectionBorder]}>
              <Text style={styles.sectionHeading}>OTHER ({other?.totalCount || 0})</Text>
              <View style={styles.accordionBlock}>
                <Pressable
                  onPress={() => setIsOtherExpanded((prev) => !prev)}
                  style={styles.accordionTrigger}
                >
                  <View style={styles.accordionLeft}>
                    <ChevronRightIcon color="#64748B" size={14} rotated={isOtherExpanded} />
                    <Text style={styles.accordionTitle}>Other</Text>
                  </View>
                  <View style={styles.accordionBadge}>
                    <Text style={styles.accordionBadgeText}>
                      {other?.submittedCount || 0}/{other?.totalCount || 0}
                    </Text>
                  </View>
                </Pressable>

                {isOtherExpanded && (
                  <View style={styles.accordionContent}>
                    {!other || other.tasks.length === 0 ? (
                      <Text style={styles.emptyNote}>No other tasks</Text>
                    ) : (
                      other.tasks.map(renderSidebarTask)
                    )}
                  </View>
                )}
              </View>
            </View>
          </ScrollView>

          {/* Footer */}
          <View style={styles.drawerFooter}>
            <View style={styles.deskRow}>
              <View style={styles.greenDot} />
              <Text style={styles.deskText}>CR Desk Active</Text>
            </View>
            <Text style={styles.sectionFooterText}>Section {student.sectionName}</Text>
          </View>
        </SafeAreaView>

        <Pressable style={styles.backdrop} onPress={onClose} />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  backdrop: {
    flex: 1,
  },
  drawer: {
    width: '82%',
    maxWidth: 310,
    backgroundColor: '#FFFFFF',
    height: '100%',
    shadowColor: '#000000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  drawerHeader: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  drawerHeaderTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 4,
    borderRadius: 8,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    gap: 16,
  },
  identityCard: {
    backgroundColor: '#F8FAFC',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  identityLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  identityDept: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  identitySection: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  identityRollRow: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  identityRollLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  identityRollPill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  identityRollText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    fontFamily: Platform.select({
      ios: 'Courier',
      android: 'monospace',
      web: 'monospace',
    }),
  },
  navGroup: {
    gap: 4,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  navItemAllActive: {
    backgroundColor: '#059669',
  },
  navItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  navItemText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  navBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999,
  },
  navBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  historyCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  sectionBlock: {
    gap: 6,
  },
  otherSectionBorder: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
    paddingHorizontal: 4,
  },
  emptyNote: {
    fontSize: 11,
    color: '#94A3B8',
    fontStyle: 'italic',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  accordionBlock: {
    gap: 4,
  },
  accordionTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 8,
  },
  accordionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  accordionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
    flex: 1,
  },
  accordionBadge: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  accordionBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  accordionContent: {
    marginLeft: 14,
    paddingLeft: 10,
    borderLeftWidth: 1,
    borderLeftColor: '#E2E8F0',
    gap: 6,
    paddingVertical: 4,
  },
  sidebarTaskCard: {
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    gap: 2,
  },
  sidebarTaskTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pendingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#94A3B8',
  },
  sidebarTaskName: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  sidebarTaskDate: {
    fontSize: 11,
    fontWeight: '500',
    paddingLeft: 18,
  },
  sidebarTaskSubmitTo: {
    fontSize: 10,
    color: '#64748B',
    paddingLeft: 18,
  },
  drawerFooter: {
    margin: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  deskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  greenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  deskText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#475569',
  },
  sectionFooterText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
  },
});
