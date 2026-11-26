import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { StudentDashboardStats } from '@/types/student';
import {
  AlertTriangleIcon,
  BookOpenIcon,
  CheckCircleIcon,
  ClipboardIcon,
} from './StudentIcons';

interface StudentStatsProps {
  stats: StudentDashboardStats;
}

export const StudentStats: React.FC<StudentStatsProps> = ({ stats }) => {
  return (
    <View style={styles.grid}>
      {/* Metric 1: Total Subjects */}
      <View style={[styles.card, styles.cardDefault]}>
        <View style={styles.cardBody}>
          <Text style={[styles.label, { color: '#9333EA' }]}>TOTAL SUBJECTS</Text>
          <Text style={styles.value}>{stats.totalSubjects}</Text>
          <Text style={styles.subtext}>Registered Subjects</Text>
        </View>
        <View style={[styles.iconBox, { backgroundColor: '#FAF5FF', borderColor: '#F3E8FF' }]}>
          <BookOpenIcon color="#9333EA" size={22} />
        </View>
      </View>

      {/* Metric 2: Submitted Tasks */}
      <View style={[styles.card, styles.cardDefault]}>
        <View style={styles.cardBody}>
          <Text style={[styles.label, { color: '#059669' }]}>SUBMITTED TASKS</Text>
          <View style={styles.fractionRow}>
            <Text style={styles.value}>{stats.submittedCount}</Text>
            <Text style={styles.fractionTotal}> / {stats.totalAssignments}</Text>
          </View>
          <Text style={[styles.subtext, { color: '#059669', fontWeight: '600' }]}>
            {stats.completionPercentage}% Completed
          </Text>
        </View>
        <View style={[styles.iconBox, { backgroundColor: '#ECFDF5', borderColor: '#D1FAE5' }]}>
          <CheckCircleIcon color="#059669" size={22} />
        </View>
      </View>

      {/* Metric 3: Pending Tasks */}
      <View style={[styles.card, styles.cardDefault]}>
        <View style={styles.cardBody}>
          <Text style={[styles.label, { color: '#64748B' }]}>PENDING TASKS</Text>
          <Text style={styles.value}>{stats.pendingCount}</Text>
          <Text style={styles.subtext}>Requires Submission</Text>
        </View>
        <View style={[styles.iconBox, { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0' }]}>
          <ClipboardIcon color="#475569" size={22} />
        </View>
      </View>

      {/* Metric 4: Urgent Deadlines */}
      <View style={[styles.card, styles.cardUrgent]}>
        <View style={styles.cardBody}>
          <Text style={[styles.label, { color: '#D97706' }]}>URGENT (≤ 3 DAYS)</Text>
          <Text style={[styles.value, { color: '#D97706' }]}>{stats.urgentCount}</Text>
          <Text style={[styles.subtext, { color: 'rgba(180, 83, 9, 0.85)', fontWeight: '500' }]}>
            {stats.overdueCount > 0 ? `${stats.overdueCount} Overdue • ` : ''}
            Immediate attention
          </Text>
        </View>
        <View style={[styles.iconBox, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
          <AlertTriangleIcon color="#D97706" size={22} />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  card: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 150,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  cardDefault: {
    borderColor: 'rgba(226, 232, 240, 0.9)',
  },
  cardUrgent: {
    borderColor: 'rgba(253, 230, 138, 0.9)',
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  fractionRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 4,
  },
  value: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  fractionTotal: {
    fontSize: 15,
    fontWeight: '600',
    color: '#94A3B8',
  },
  subtext: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
