import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatAcademicDate } from '@/services/studentService';
import type { StudentSubjectData, StudentTask } from '@/types/student';
import { getSubmitTo } from '@/utils/submitTo';
import { BookOpenIcon, ChevronRightIcon } from './StudentIcons';

interface SubjectCardProps {
  subject: StudentSubjectData;
  filter: string;
  onSelectTask?: (taskId: string) => void;
}

export const SubjectCard: React.FC<SubjectCardProps> = ({ subject, filter, onSelectTask }) => {
  const filteredTasks = subject.tasks.filter((t) => {
    if (filter === 'pending') return !t.isSubmitted;
    if (filter === 'submitted') return t.isSubmitted;
    if (filter === 'due-soon') return !t.isSubmitted && t.status === 'due-soon';
    if (filter === 'overdue') return !t.isSubmitted && t.status === 'overdue';
    return true;
  });

  const isAllComplete = subject.totalCount > 0 && subject.submittedCount === subject.totalCount;

  const badgeColors = isAllComplete
    ? { bg: '#ECFDF5', border: '#A7F3D0', text: '#047857' }
    : subject.submittedCount > 0
    ? { bg: '#FFFBEB', border: '#FDE68A', text: '#B45309' }
    : { bg: '#F8FAFC', border: '#E2E8F0', text: '#475569' };

  const progressColor =
    isAllComplete || subject.submittedCount > 0 ? '#10B981' : '#FB7185';

  return (
    <View style={styles.card}>
      {/* Subject Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.subjectIconBox}>
            <BookOpenIcon color="#047857" size={16} />
          </View>
          <View style={styles.subjectTitleCol}>
            {subject.code && subject.code !== subject.name ? (
              <Text style={styles.subjectCode}>{subject.code}</Text>
            ) : null}
            <Text style={styles.subjectName} numberOfLines={2}>
              {subject.name}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.countPill,
            { backgroundColor: badgeColors.bg, borderColor: badgeColors.border },
          ]}
        >
          <Text style={[styles.countPillText, { color: badgeColors.text }]}>
            {subject.submittedCount} / {subject.totalCount} Submitted
          </Text>
        </View>
      </View>

      {/* Tasks List */}
      <View style={styles.taskList}>
        {subject.tasks.length === 0 ? (
          <View style={styles.emptyDashed}>
            <Text style={styles.emptyText}>No assignments posted yet</Text>
          </View>
        ) : filteredTasks.length === 0 ? (
          <View style={styles.emptySolid}>
            <Text style={styles.emptyText}>No assignments matching current filter</Text>
          </View>
        ) : (
          filteredTasks.map((task) => (
            <TaskItem key={task.id} task={task} onSelectTask={onSelectTask} />
          ))
        )}
      </View>

      {/* Footer Progress */}
      <View style={styles.footer}>
        <View style={styles.progressRow}>
          <Text style={styles.progressLabel}>Overall Progress</Text>
          <Text
            style={[
              styles.progressValue,
              {
                color: isAllComplete
                  ? '#059669'
                  : subject.submittedCount > 0
                  ? '#334155'
                  : '#E11D48',
              },
            ]}
          >
            {subject.totalCount === 0
              ? 'No assignments'
              : isAllComplete
              ? '100% (Completed)'
              : `${subject.completionPercentage}%`}
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: progressColor,
                width: `${subject.totalCount === 0 ? 0 : subject.completionPercentage}%`,
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
};

export const TaskItem: React.FC<{
  task: StudentTask;
  onSelectTask?: (taskId: string) => void;
}> = ({ task, onSelectTask }) => {
  const itemTheme = task.isSubmitted
    ? { bg: 'rgba(236, 253, 245, 0.5)', border: 'rgba(167, 243, 208, 0.9)' }
    : task.status === 'overdue'
    ? { bg: 'rgba(255, 241, 242, 0.5)', border: 'rgba(254, 205, 211, 0.9)' }
    : { bg: 'rgba(248, 250, 252, 0.8)', border: 'rgba(226, 232, 240, 0.9)' };

  return (
    <Pressable
      onPress={() => onSelectTask?.(task.id)}
      accessibilityRole="button"
      accessibilityLabel={`View Task Dashboard for ${task.name}`}
      style={({ pressed }) => [
        styles.taskItem,
        { backgroundColor: itemTheme.bg, borderColor: itemTheme.border },
        pressed && { opacity: 0.8 },
      ]}
    >
      <View style={styles.taskHeaderRow}>
        <Text style={styles.taskTitle}>{task.name}</Text>
        <ChevronRightIcon color="#94A3B8" size={14} />
      </View>

      <Text style={styles.taskDue}>
        {task.dueDate ? `Due: ${formatAcademicDate(task.dueDate)}` : 'Due: No deadline'}
      </Text>

      <Text style={styles.taskSubmitTo}>
        Submit to: <Text style={styles.taskSubmitToBold}>{getSubmitTo(task.assignedTo)}</Text>
      </Text>

      {task.description && task.description.trim() ? (
        <Text style={styles.taskDesc} numberOfLines={2}>
          {task.description}
        </Text>
      ) : null}

      <View style={styles.statusWrap}>
        {task.isSubmitted ? (
          <View style={[styles.statusBadge, styles.statusSubmitted]}>
            <Text style={styles.statusSubmittedText}>
              Submitted on: {formatAcademicDate(task.submissionDate) || 'Verified'}
            </Text>
          </View>
        ) : task.status === 'overdue' ? (
          <View style={[styles.statusBadge, styles.statusOverdue]}>
            <Text style={styles.statusOverdueText}>Overdue</Text>
          </View>
        ) : (
          <View style={[styles.statusBadge, styles.statusPending]}>
            <Text style={styles.statusPendingText}>Pending</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
    overflow: 'hidden',
  },
  header: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  subjectIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    flexShrink: 0,
  },
  subjectTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  subjectCode: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  subjectName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 20,
  },
  countPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1,
    flexShrink: 0,
  },
  countPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  taskList: {
    padding: 16,
    gap: 10,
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
  emptySolid: {
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(248, 250, 252, 0.6)',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 12,
    color: '#94A3B8',
  },
  taskItem: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  taskHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  taskTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    lineHeight: 18,
  },
  taskDue: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  taskSubmitTo: {
    fontSize: 12,
    fontWeight: '500',
    color: '#475569',
  },
  taskSubmitToBold: {
    fontWeight: '600',
    color: '#1E293B',
  },
  taskDesc: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
    marginTop: 2,
  },
  statusWrap: {
    flexDirection: 'row',
    marginTop: 4,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusSubmitted: {
    backgroundColor: 'rgba(209, 250, 229, 0.9)',
    borderColor: '#6EE7B7',
  },
  statusSubmittedText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#065F46',
  },
  statusOverdue: {
    backgroundColor: 'rgba(255, 228, 230, 0.9)',
    borderColor: '#FDA4AF',
  },
  statusOverdueText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#9F1239',
  },
  statusPending: {
    backgroundColor: 'rgba(254, 243, 199, 0.9)',
    borderColor: '#FCD34D',
  },
  statusPendingText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#92400E',
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: 'rgba(248, 250, 252, 0.7)',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 5,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  progressValue: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressTrack: {
    width: '100%',
    height: 6,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
});
