import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { SearchIcon } from '@/components/student/StudentIcons';
import type { AttendanceFilter, AttendanceStatus, AttendanceStudent } from '@/types/attendance';
import {
  getGridRollNumber,
  matchesRollNumberSearch,
  sortStudentsByRollNumberGridOrder,
} from '@/utils/rollNumber';

interface AttendanceGridProps {
  students: AttendanceStudent[];
  statusMap: Record<string, AttendanceStatus>;
  isReadOnly: boolean;
  onTileClick?: (student: AttendanceStudent) => void;
  classNameLabel?: string;
  ListHeaderComponent?: React.ReactElement | null;
  ListFooterComponent?: React.ReactElement | null;
}

export const AttendanceGrid: React.FC<AttendanceGridProps> = ({
  students,
  statusMap,
  isReadOnly,
  onTileClick,
  classNameLabel,
  ListHeaderComponent,
  ListFooterComponent,
}) => {
  const { width } = useWindowDimensions();
  const [filter, setFilter] = useState<AttendanceFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Responsive column count so tiles remain large and readable across phones and tablets
  const horizontalPadding = 32;
  const tileGap = 10;
  const minTileSize = 68;
  const availableWidth = Math.max(240, Math.min(width, 760) - horizontalPadding);
  const numColumns = Math.max(3, Math.floor((availableWidth + tileGap) / (minTileSize + tileGap)));
  const tileSize = Math.floor((availableWidth - tileGap * (numColumns - 1)) / numColumns);

  const sortedStudents = useMemo(
    () => sortStudentsByRollNumberGridOrder(students),
    [students]
  );

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    for (const s of sortedStudents) {
      const st = statusMap[s.id] ?? 'absent';
      if (st === 'present') present++;
      else absent++;
    }
    return {
      total: sortedStudents.length,
      present,
      absent,
    };
  }, [sortedStudents, statusMap]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedStudents.filter((student) => {
      if (q !== '') {
        const rollMatch = matchesRollNumberSearch(student.rollNumber, searchQuery);
        const nameMatch = (student.name || '').toLowerCase().includes(q);
        if (!rollMatch && !nameMatch) return false;
      }
      const st = statusMap[student.id] ?? 'absent';
      if (filter === 'present') return st === 'present';
      if (filter === 'absent') return st === 'absent';
      return true;
    });
  }, [sortedStudents, statusMap, filter, searchQuery]);

  const showStudentInfo = (student: AttendanceStudent, status: AttendanceStatus) => {
    const gridRoll = getGridRollNumber(student.rollNumber, student.entryType);
    const statusText = status === 'present' ? 'Present (P)' : 'Absent (Ab)';
    const details = [
      `Roll #: ${gridRoll}`,
      `Full ID: ${student.rollNumber}`,
      student.name ? `Name: ${student.name}` : null,
      `Status: ${statusText}`,
    ]
      .filter(Boolean)
      .join('\n');
    Alert.alert('Student Details', details);
  };

  const renderControlsHeader = () => (
    <View style={styles.headerWrapper}>
      {ListHeaderComponent}

      {/* Counts & Legend Card */}
      <View style={styles.countsCard}>
        <View style={styles.countsRow}>
          <View style={styles.countChipNeutral}>
            <Text style={styles.countTextDark}>Total: {counts.total}</Text>
          </View>
          <View style={styles.countChipPresent}>
            <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
            <Text style={styles.countTextPresent}>Present (P): {counts.present}</Text>
          </View>
          <View style={styles.countChipAbsent}>
            <View style={[styles.dot, { backgroundColor: '#F43F5E' }]} />
            <Text style={styles.countTextAbsent}>Absent (Ab): {counts.absent}</Text>
          </View>
        </View>

        {/* Search Input */}
        <View style={styles.searchBox}>
          <SearchIcon color="#94A3B8" size={16} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search roll # or name..."
            placeholderTextColor="#94A3B8"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.searchInput}
          />
        </View>

        {/* Filter Pills */}
        <View style={styles.filterBar}>
          <Pressable
            onPress={() => setFilter('all')}
            accessibilityRole="button"
            style={[styles.filterBtn, filter === 'all' && styles.filterBtnAllActive]}
          >
            <Text style={[styles.filterBtnText, filter === 'all' && styles.filterBtnTextAllActive]}>
              All ({counts.total})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setFilter('present')}
            accessibilityRole="button"
            style={[styles.filterBtn, filter === 'present' && styles.filterBtnPresentActive]}
          >
            <Text
              style={[
                styles.filterBtnText,
                filter === 'present' && styles.filterBtnTextWhite,
              ]}
            >
              Present ({counts.present})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setFilter('absent')}
            accessibilityRole="button"
            style={[styles.filterBtn, filter === 'absent' && styles.filterBtnAbsentActive]}
          >
            <Text
              style={[
                styles.filterBtnText,
                filter === 'absent' && styles.filterBtnTextWhite,
              ]}
            >
              Absent ({counts.absent})
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Grid Info Header */}
      <View style={styles.gridMetaRow}>
        <Text style={styles.gridMetaText}>
          Showing <Text style={styles.bold}>{filteredStudents.length}</Text> of{' '}
          <Text style={styles.bold}>{counts.total}</Text>
          {classNameLabel ? ` in ${classNameLabel}` : ''}
        </Text>
        <Text style={styles.gridHintText}>
          {isReadOnly ? 'Read-only' : 'Tap tile to mark • Hold for details'}
        </Text>
      </View>
    </View>
  );

  return (
    <FlatList
      key={`attendance-grid-cols-${numColumns}`}
      data={filteredStudents}
      keyExtractor={(item) => item.id}
      numColumns={numColumns}
      columnWrapperStyle={numColumns > 1 ? styles.columnWrapper : undefined}
      contentContainerStyle={styles.listContent}
      ListHeaderComponent={renderControlsHeader}
      ListFooterComponent={ListFooterComponent ?? undefined}
      ListEmptyComponent={
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No students match the selected filter.</Text>
        </View>
      }
      initialNumToRender={60}
      maxToRenderPerBatch={60}
      windowSize={7}
      removeClippedSubviews={Platform.OS !== 'web'}
      keyboardShouldPersistTaps="handled"
      renderItem={({ item }) => {
        const status = statusMap[item.id] ?? 'absent';
        const gridRoll = getGridRollNumber(item.rollNumber, item.entryType);
        const isPresent = status === 'present';
        const isAbsent = !isPresent;

        return (
          <Pressable
            onPress={() => {
              if (!isReadOnly && onTileClick) {
                onTileClick(item);
              } else {
                showStudentInfo(item, status);
              }
            }}
            onLongPress={() => showStudentInfo(item, status)}
            accessibilityRole="button"
            accessibilityLabel={`Roll ${gridRoll} (${item.rollNumber}), ${
              isPresent ? 'Present' : 'Absent'
            }`}
            style={({ pressed }) => [
              styles.tile,
              {
                width: tileSize,
                height: tileSize,
                borderRadius: Math.round(tileSize / 2),
              },
              isPresent ? styles.tilePresent : styles.tileAbsent,
              !isReadOnly && pressed && styles.tilePressed,
            ]}
          >
            <Text style={[styles.tileRoll, styles.tileRollLight]} numberOfLines={1}>
              {gridRoll}
            </Text>
            {isAbsent ? (
              <View style={styles.badgeAbsent}>
                <Text style={styles.badgeText}>Ab</Text>
              </View>
            ) : (
              <View style={styles.badgePresent}>
                <Text style={styles.badgeText}>P</Text>
              </View>
            )}
          </Pressable>
        );
      }}
    />
  );
};

const styles = StyleSheet.create({
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  headerWrapper: {
    gap: 12,
    marginBottom: 12,
  },
  countsCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 10,
  },
  countsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  countChipNeutral: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  countChipPresent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  countChipAbsent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  countChipUnmarked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotOutline: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#94A3B8',
  },
  countTextDark: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  countTextPresent: {
    fontSize: 12,
    fontWeight: '700',
    color: '#047857',
  },
  countTextAbsent: {
    fontSize: 12,
    fontWeight: '700',
    color: '#BE123C',
  },
  countTextUnmarked: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0F172A',
  },
  filterBar: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  filterBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtnAllActive: {
    backgroundColor: '#FFFFFF',
  },
  filterBtnPresentActive: {
    backgroundColor: '#059669',
  },
  filterBtnAbsentActive: {
    backgroundColor: '#E11D48',
  },
  filterBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  filterBtnTextAllActive: {
    color: '#0F172A',
    fontWeight: '700',
  },
  filterBtnTextWhite: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  gridMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  gridMetaText: {
    fontSize: 12,
    color: '#64748B',
  },
  bold: {
    fontWeight: '700',
    color: '#1E293B',
  },
  gridHintText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  columnWrapper: {
    gap: 10,
    marginBottom: 10,
  },
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    paddingHorizontal: 4,
  },
  tileUnmarked: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
  },
  tilePresent: {
    backgroundColor: '#10B981',
    borderColor: '#059669',
  },
  tileAbsent: {
    backgroundColor: '#F43F5E',
    borderColor: '#E11D48',
  },
  tilePressed: {
    transform: [{ scale: 0.94 }],
    opacity: 0.9,
  },
  tileRoll: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  tileRollDark: {
    color: '#1E293B',
  },
  tileRollLight: {
    color: '#FFFFFF',
  },
  badgeAbsent: {
    marginTop: 3,
    backgroundColor: 'rgba(159, 18, 57, 0.55)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 9999,
  },
  badgePresent: {
    marginTop: 3,
    backgroundColor: 'rgba(6, 95, 70, 0.45)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 9999,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 28,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
});
