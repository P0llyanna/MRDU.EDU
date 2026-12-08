import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArrowLeftIcon } from '@/components/AuthPortalShell';
import { FacultyAttendanceManager } from '@/components/attendance/FacultyAttendanceManager';
import { facultyService } from '@/services/facultyService';
import type { FacultyProfile } from '@/types/faculty';

export default function FacultyAttendanceScreen() {
  const { tab, classId } = useLocalSearchParams<{ tab?: string; classId?: string }>();
  const initialTab = tab === 'fetch' ? 'fetch' : 'take';
  const defaultClassId = Array.isArray(classId) ? classId[0] : classId;

  const [faculty, setFaculty] = useState<FacultyProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    facultyService
      .getCurrentFacultySession()
      .then((session) => {
        if (!mounted) return;
        if (!session) {
          router.replace('/sign-in-faculty');
          return;
        }
        setFaculty(session);
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (isLoading || !faculty) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#059669" />
        <Text style={styles.loadingText}>Loading attendance...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back to Dashboard"
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
        >
          <ArrowLeftIcon color="#334155" size={16} />
          <Text style={styles.backText}>Dashboard</Text>
        </Pressable>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Attendance
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {faculty.name}
          </Text>
        </View>
      </View>

      <FacultyAttendanceManager
        facultyId={faculty.id}
        facultyName={faculty.name}
        defaultClassId={defaultClassId}
        initialTab={initialTab}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    gap: 10,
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  backText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  headerTitleWrap: {
    alignItems: 'flex-end',
    flex: 1,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
});
