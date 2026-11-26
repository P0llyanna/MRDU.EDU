import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { CloseIcon } from '@/components/student/StudentIcons';
import type { CreateTaskInput, Subject } from '@/types/cr';

interface AddTaskModalProps {
  visible: boolean;
  onClose: () => void;
  subjects: Subject[];
  defaultSubjectId?: string | null;
  isSubmitting: boolean;
  onCreateTask: (input: CreateTaskInput) => Promise<void>;
}

export const AddTaskModal: React.FC<AddTaskModalProps> = ({
  visible,
  onClose,
  subjects,
  defaultSubjectId = null,
  isSubmitting,
  onCreateTask,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [subjectId, setSubjectId] = useState<string | null>(defaultSubjectId);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setSubjectId(defaultSubjectId ?? null);
      setError(null);
    }
  }, [visible, defaultSubjectId]);

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setError(null);
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Task name is required.');
      return;
    }
    const cleanDue = dueDate.trim();
    if (cleanDue && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDue)) {
      setError('Due date must be in YYYY-MM-DD format (e.g. 2026-10-25).');
      return;
    }

    try {
      await onCreateTask({
        name: cleanName,
        description: description.trim() || null,
        dueDate: cleanDue || null,
        subjectId: subjectId || null,
        assignedTo: assignedTo.trim() || null,
      });
      setName('');
      setDescription('');
      setDueDate('');
      setAssignedTo('');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create task.');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Create New Task</Text>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <CloseIcon color="#64748B" size={16} />
            </Pressable>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <View style={styles.field}>
              <Text style={styles.label}>TASK NAME *</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Assignment 1: Binary Trees"
                placeholderTextColor="#94A3B8"
                style={styles.input}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>SUBJECT / CATEGORY</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                <Pressable
                  onPress={() => setSubjectId(null)}
                  style={[styles.chip, subjectId === null && styles.chipActive]}
                >
                  <Text style={[styles.chipText, subjectId === null && styles.chipTextActive]}>
                    General / Other
                  </Text>
                </Pressable>
                {subjects.map((subj) => (
                  <Pressable
                    key={subj.id}
                    onPress={() => setSubjectId(subj.id)}
                    style={[styles.chip, subjectId === subj.id && styles.chipActive]}
                  >
                    <Text
                      style={[styles.chipText, subjectId === subj.id && styles.chipTextActive]}
                    >
                      {subj.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>DUE DATE (YYYY-MM-DD)</Text>
              <TextInput
                value={dueDate}
                onChangeText={setDueDate}
                placeholder="e.g. 2026-10-30"
                placeholderTextColor="#94A3B8"
                style={styles.input}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>SUBMIT TO</Text>
              <TextInput
                value={assignedTo}
                onChangeText={setAssignedTo}
                placeholder="Default: Class CR"
                placeholderTextColor="#94A3B8"
                style={styles.input}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>DESCRIPTION</Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="Instructions or notes for students..."
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={3}
                style={[styles.input, styles.textArea]}
              />
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSubmit}
              disabled={isSubmitting}
              style={[styles.submitBtn, isSubmitting && { opacity: 0.6 }]}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitBtnText}>Create Task</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  header: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 18,
    gap: 14,
  },
  errorBox: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  errorText: {
    fontSize: 12,
    color: '#BE123C',
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0F172A',
  },
  textArea: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  chipActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  footer: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  submitBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#059669',
    minWidth: 110,
    alignItems: 'center',
  },
  submitBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
