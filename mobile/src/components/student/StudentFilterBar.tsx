import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

interface StudentFilterBarProps {
  activeFilter: string;
  onFilterChange: (filter: string) => void;
}

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'due-soon', label: 'Due Soon' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'submitted', label: 'Submitted' },
] as const;

export const StudentFilterBar: React.FC<StudentFilterBarProps> = ({
  activeFilter,
  onFilterChange,
}) => {
  const getTabStyle = (id: string, isActive: boolean) => {
    switch (id) {
      case 'all':
        return {
          bg: isActive ? '#059669' : '#F8FAFC',
          border: isActive ? '#059669' : '#E2E8F0',
          text: isActive ? '#FFFFFF' : '#475569',
        };
      case 'pending':
        return {
          bg: isActive ? '#1E293B' : '#F8FAFC',
          border: isActive ? '#1E293B' : '#E2E8F0',
          text: isActive ? '#FFFFFF' : '#475569',
        };
      case 'due-soon':
        return {
          bg: isActive ? '#D97706' : '#FFFBEB',
          border: isActive ? '#D97706' : '#FDE68A',
          text: isActive ? '#FFFFFF' : '#92400E',
        };
      case 'overdue':
        return {
          bg: isActive ? '#E11D48' : '#FFF1F2',
          border: isActive ? '#E11D48' : '#FECDD3',
          text: isActive ? '#FFFFFF' : '#BE123C',
        };
      case 'submitted':
      default:
        return {
          bg: isActive ? '#047857' : '#ECFDF5',
          border: isActive ? '#047857' : '#A7F3D0',
          text: isActive ? '#FFFFFF' : '#065F46',
        };
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabsRow}
      >
        {FILTER_TABS.map((tab) => {
          const isActive = activeFilter === tab.id;
          const colors = getTabStyle(tab.id, isActive);
          return (
            <Pressable
              key={tab.id}
              onPress={() => onFilterChange(tab.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              style={({ pressed }) => [
                styles.tabBtn,
                {
                  backgroundColor: colors.bg,
                  borderColor: colors.border,
                },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: colors.text },
                  isActive && tab.id === 'overdue' && { fontWeight: '700' },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Color Indicator Legend */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.legendRow}
      >
        <Text style={styles.legendTitle}>LEGEND:</Text>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
          <Text style={styles.legendText}>Submitted</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: '#FBBF24' }]} />
          <Text style={styles.legendText}>Due Soon</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: '#F43F5E' }]} />
          <Text style={styles.legendText}>Overdue</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dotSquare, { backgroundColor: '#CBD5E1' }]} />
          <Text style={styles.legendText}>Pending</Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 2,
  },
  legendTitle: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  dotSquare: {
    width: 9,
    height: 9,
    borderRadius: 2,
  },
  legendText: {
    fontSize: 11,
    color: '#475569',
  },
});
