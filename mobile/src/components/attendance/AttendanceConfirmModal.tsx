import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { CloseIcon, RefreshIcon } from '@/components/student/StudentIcons';
import type { AttendanceStudent } from '@/types/attendance';
import { getGridRollNumber } from '@/utils/rollNumber';

interface AttendanceConfirmModalProps {
  visible: boolean;
  student: AttendanceStudent | null;
  confirmationKind: 'unmark_present' | 'unmark_absent' | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export const AttendanceConfirmModal: React.FC<AttendanceConfirmModalProps> = ({
  visible,
  student,
  confirmationKind,
  onCancel,
  onConfirm,
}) => {
  if (!visible || !student || !confirmationKind) return null;

  const gridRoll = getGridRollNumber(student.rollNumber, student.entryType);
  const isAbsent = confirmationKind === 'unmark_absent';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable
          style={styles.card}
          onPress={(e) => e.stopPropagation()}
          accessibilityRole="alert"
        >
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View style={styles.iconBox}>
                <RefreshIcon color="#D97706" size={20} />
              </View>
              <View style={styles.titleWrap}>
                <Text style={styles.title}>
                  {isAbsent ? 'Remove Absent Status?' : 'Remove Present Status?'}
                </Text>
                <Text style={styles.subtitle}>
                  Roll #{gridRoll} ({student.rollNumber})
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel="Close confirmation dialog"
              style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.6 }]}
            >
              <CloseIcon color="#94A3B8" size={18} />
            </Pressable>
          </View>

          <View style={styles.infoBox}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Roll Number:</Text>
              <Text style={styles.infoValueBold}>{student.rollNumber}</Text>
            </View>
            {!!student.name && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Student Name:</Text>
                <Text style={styles.infoValue} numberOfLines={1}>
                  {student.name}
                </Text>
              </View>
            )}
            <View style={[styles.infoRow, styles.infoRowBorder]}>
              <Text style={styles.infoLabel}>Current Status:</Text>
              <View
                style={[
                  styles.statusBadge,
                  isAbsent ? styles.statusBadgeAbsent : styles.statusBadgePresent,
                ]}
              >
                <Text
                  style={[
                    styles.statusBadgeText,
                    isAbsent ? styles.statusTextAbsent : styles.statusTextPresent,
                  ]}
                >
                  {isAbsent ? 'Absent (Ab)' : 'Present (P)'}
                </Text>
              </View>
            </View>
          </View>

          <Text style={styles.bodyText}>
            {isAbsent
              ? `Are you sure you want to unmark Roll #${student.rollNumber}? The student's Absent status will be removed and reset to Unmarked.`
              : `Are you sure you want to unmark Roll #${student.rollNumber}? The student's Present status will be removed and reset to Unmarked.`}
          </Text>

          <View style={styles.actionsRow}>
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              style={({ pressed }) => [styles.cancelBtn, pressed && styles.cancelBtnPressed]}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              accessibilityRole="button"
              accessibilityLabel="Confirm"
              style={({ pressed }) => [styles.confirmBtn, pressed && styles.confirmBtnPressed]}
            >
              <Text style={styles.confirmBtnText}>Confirm</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 20,
    gap: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
    borderRadius: 8,
  },
  infoBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  infoRowBorder: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  infoLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  infoValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
    maxWidth: 180,
  },
  infoValueBold: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 9999,
    borderWidth: 1,
  },
  statusBadgeAbsent: {
    backgroundColor: '#FFE4E6',
    borderColor: '#FECDD3',
  },
  statusBadgePresent: {
    backgroundColor: '#D1FAE5',
    borderColor: '#A7F3D0',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusTextAbsent: {
    color: '#BE123C',
  },
  statusTextPresent: {
    color: '#047857',
  },
  bodyText: {
    fontSize: 13,
    lineHeight: 19,
    color: '#475569',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnPressed: {
    backgroundColor: '#E2E8F0',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#E11D48',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnPressed: {
    backgroundColor: '#BE123C',
  },
  confirmBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
