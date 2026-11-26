import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { StudentOtherData } from '@/types/student';
import { FolderKanbanIcon } from './StudentIcons';
import { TaskItem } from './SubjectCard';

interface OtherCardProps {
  other: StudentOtherData;
  filter: string;
  onSelectTask?: (taskId: string) => void;
}

export const OtherCard: React.FC<OtherCardProps> = ({ other, filter, onSelectTask }) => {
  const filteredTasks = other.tasks.filter((t) => {
    if (filter === 'pending') return !t.isSubmitted;
    if (filter === 'submitted') return t.isSubmitted;
    if (filter === 'due-soon') return !t.isSubmitted && t.status === 'due-soon';
    if (filter === 'overdue') return !t.isSubmitted && t.status === 'overdue';
    return true;
  });

  const isAllComplete = other.totalCount > 0 && other.submittedCount === other.totalCount;

  const badgeColors = isAllComplete
    ? { bg: '#ECFDF5', border: '#A7F3D0', text: '#047857' }
    : other.submittedCount > 0
    ? { bg: '#FFFBEB', border: '#FDE68A', text: '#B45309' }
    : { bg: '#F8FAFC', border: '#E2E8F0', text: '#475569' };

  const progressColor = isAllComplete || other.submittedCount > 0 ? '#10B981' : '#FB7185';

  return (
    <View style={styles.card}>
      {/* Card Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.iconBox}>
            <FolderKanbanIcon color="#4338CA" size={16} />
          </View>
          <View style={styles.titleCol}>
            <Text style={styles.categoryLabel}>GENERAL TASKS</Text>
            <Text style={styles.title}>Other</Text>
          </View>
        </View>

        <View
          style={[
            styles.countPill,
            { backgroundColor: badgeColors.bg, borderColor: badgeColors.border },
          ]}
        >
          <Text style={[styles.countPillText, { color: badgeColors.text }]}>
            {other.submittedCount} / {other.totalCount} Submitted
          </Text>
        </View>
      </View>

      {/* Tasks List */}
      <View style={styles.taskList}>
        {other.tasks.length === 0 ? (
          <View style={styles.emptyDashed}>
            <Text style={styles.emptyText}>No other tasks posted yet</Text>
          </View>
        ) : filteredTasks.length === 0 ? (
          <View style={styles.emptySolid}>
            <Text style={styles.emptyText}>No other tasks matching current filter</Text>
          </View>
        ) : (
          filteredTasks.map((task) => (
            <TaskItem key={task.id} task={task} onSelectTask={onSelectTask} />
          ))
        )}
      </View>

      {/* Card Footer Progress Bar */}
      <View style={styles.footer}>
        <View style={styles.progressRow}>
          <Text style={styles.progressLabel}>Overall Progress</Text>
          <Text
            style={[
              styles.progressValue,
              {
                color: isAllComplete
                  ? '#059669'
                  : other.submittedCount > 0
                  ? '#334155'
                  : '#E11D48',
              },
            ]}
          >
            {other.totalCount === 0
              ? 'No tasks'
              : isAllComplete
              ? '100% (Completed)'
              : `${other.completionPercentage}%`}
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: progressColor,
                width: `${other.totalCount === 0 ? 0 : other.completionPercentage}%`,
              },
            ]}
          />
        </View>
      </View>
    </View>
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
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    flexShrink: 0,
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
  },
  categoryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  title: {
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
