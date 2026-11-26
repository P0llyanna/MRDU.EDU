import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BookOpenIcon,
  ChevronRightIcon,
  CloseIcon,
  FolderKanbanIcon,
  LogOutIcon,
} from '@/components/student/StudentIcons';
import type { Subject, Task, UserProfile } from '@/types/cr';

interface CrSidebarModalProps {
  visible: boolean;
  onClose: () => void;
  profile: UserProfile;
  subjects: Subject[];
  tasks: Task[];
  currentView: 'dashboard' | 'profile' | 'task' | 'subject' | 'general';
  selectedSubjectId: string | null;
  selectedTaskId: string | null;
  onSelectOverview: () => void;
  onSelectGeneral: () => void;
  onSelectSubject: (subjectId: string) => void;
  onSelectTask: (taskId: string) => void;
  onSelectProfile: () => void;
  onOpenAddTask: () => void;
  onSignOut: () => void;
}

export const CrSidebarModal: React.FC<CrSidebarModalProps> = ({
  visible,
  onClose,
  profile,
  subjects,
  tasks,
  currentView,
  selectedSubjectId,
  selectedTaskId,
  onSelectOverview,
  onSelectGeneral,
  onSelectSubject,
  onSelectTask,
  onSelectProfile,
  onOpenAddTask,
  onSignOut,
}) => {
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [isGeneralExpanded, setIsGeneralExpanded] = useState(false);

  const generalTasks = tasks.filter((t) => !t.subjectId);

  const toggleSubject = (id: string) => {
    setExpandedSubjects((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <SafeAreaView style={styles.drawer} edges={['top', 'bottom', 'left']}>
          <View style={styles.drawerHeader}>
            <Text style={styles.drawerHeaderTitle}>CR Navigation</Text>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close Menu">
              <CloseIcon color="#64748B" size={16} />
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            {/* CR Identity Card */}
            <View style={styles.identityCard}>
              <Text style={styles.identityLabel}>CLASS REPRESENTATIVE</Text>
              <Text style={styles.identityName}>{profile.name}</Text>
              <Text style={styles.identitySub}>
                {[profile.department_name, profile.class_name].filter(Boolean).join(' • ') ||
                  'CR Portal'}
              </Text>
              <Text style={styles.identityUsername}>@{profile.username}</Text>
            </View>

            {/* Quick Add Task */}
            <Pressable
              onPress={() => {
                onClose();
                onOpenAddTask();
              }}
              style={({ pressed }) => [styles.addTaskBtn, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.addTaskBtnText}>+ Create New Task</Text>
            </Pressable>

            {/* Primary Links */}
            <View style={styles.navGroup}>
              <Pressable
                onPress={() => {
                  onClose();
                  onSelectOverview();
                }}
                style={[styles.navItem, currentView === 'dashboard' && styles.navItemActive]}
              >
                <Text
                  style={[
                    styles.navItemText,
                    currentView === 'dashboard' && styles.navItemTextActive,
                  ]}
                >
                  Department Overview
                </Text>
                <Text
                  style={[
                    styles.navCount,
                    currentView === 'dashboard' && { color: '#FFFFFF' },
                  ]}
                >
                  {tasks.length}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  onClose();
                  onSelectProfile();
                }}
                style={[styles.navItem, currentView === 'profile' && styles.navItemActive]}
              >
                <Text
                  style={[
                    styles.navItemText,
                    currentView === 'profile' && styles.navItemTextActive,
                  ]}
                >
                  CR Account Profile
                </Text>
              </Pressable>
            </View>

            {/* Subjects */}
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionHeading}>SUBJECTS ({subjects.length})</Text>
              {subjects.length === 0 ? (
                <Text style={styles.emptyNote}>No subjects found</Text>
              ) : (
                subjects.map((subj) => {
                  const subjTasks = tasks.filter((t) => t.subjectId === subj.id);
                  const isExpanded = !!expandedSubjects[subj.id];
                  const isSelected = currentView === 'subject' && selectedSubjectId === subj.id;
                  return (
                    <View key={subj.id} style={styles.accordionBlock}>
                      <View style={styles.accordionRow}>
                        <Pressable
                          onPress={() => toggleSubject(subj.id)}
                          style={styles.chevronBtn}
                        >
                          <ChevronRightIcon color="#64748B" size={14} rotated={isExpanded} />
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            onClose();
                            onSelectSubject(subj.id);
                          }}
                          style={[
                            styles.subjectTrigger,
                            isSelected && { backgroundColor: '#ECFDF5' },
                          ]}
                        >
                          <BookOpenIcon color="#059669" size={14} />
                          <Text
                            style={[
                              styles.accordionTitle,
                              isSelected && { color: '#047857' },
                            ]}
                            numberOfLines={1}
                          >
                            {subj.name}
                          </Text>
                          <View style={styles.countBadge}>
                            <Text style={styles.countBadgeText}>{subjTasks.length}</Text>
                          </View>
                        </Pressable>
                      </View>

                      {isExpanded && (
                        <View style={styles.accordionContent}>
                          {subjTasks.length === 0 ? (
                            <Text style={styles.emptyNote}>No tasks</Text>
                          ) : (
                            subjTasks.map((task) => (
                              <Pressable
                                key={task.id}
                                onPress={() => {
                                  onClose();
                                  onSelectTask(task.id);
                                }}
                                style={[
                                  styles.taskLink,
                                  selectedTaskId === task.id && styles.taskLinkActive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.taskLinkText,
                                    selectedTaskId === task.id && { color: '#047857', fontWeight: '700' },
                                  ]}
                                  numberOfLines={1}
                                >
                                  {task.name}
                                </Text>
                              </Pressable>
                            ))
                          )}
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </View>

            {/* General Tasks */}
            <View style={[styles.sectionBlock, styles.topBorder]}>
              <Text style={styles.sectionHeading}>GENERAL TASKS ({generalTasks.length})</Text>
              <View style={styles.accordionBlock}>
                <View style={styles.accordionRow}>
                  <Pressable
                    onPress={() => setIsGeneralExpanded((p) => !p)}
                    style={styles.chevronBtn}
                  >
                    <ChevronRightIcon color="#64748B" size={14} rotated={isGeneralExpanded} />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      onClose();
                      onSelectGeneral();
                    }}
                    style={[
                      styles.subjectTrigger,
                      currentView === 'general' && { backgroundColor: '#ECFDF5' },
                    ]}
                  >
                    <FolderKanbanIcon color="#4F46E5" size={14} />
                    <Text
                      style={[
                        styles.accordionTitle,
                        currentView === 'general' && { color: '#047857' },
                      ]}
                    >
                      Other / General
                    </Text>
                    <View style={styles.countBadge}>
                      <Text style={styles.countBadgeText}>{generalTasks.length}</Text>
                    </View>
                  </Pressable>
                </View>

                {isGeneralExpanded && (
                  <View style={styles.accordionContent}>
                    {generalTasks.length === 0 ? (
                      <Text style={styles.emptyNote}>No general tasks</Text>
                    ) : (
                      generalTasks.map((task) => (
                        <Pressable
                          key={task.id}
                          onPress={() => {
                            onClose();
                            onSelectTask(task.id);
                          }}
                          style={[
                            styles.taskLink,
                            selectedTaskId === task.id && styles.taskLinkActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.taskLinkText,
                              selectedTaskId === task.id && { color: '#047857', fontWeight: '700' },
                            ]}
                            numberOfLines={1}
                          >
                            {task.name}
                          </Text>
                        </Pressable>
                      ))
                    )}
                  </View>
                )}
              </View>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={() => {
                onClose();
                onSignOut();
              }}
              style={({ pressed }) => [styles.signOutBtn, pressed && { opacity: 0.8 }]}
            >
              <LogOutIcon color="#DC2626" size={15} />
              <Text style={styles.signOutText}>Sign Out</Text>
            </Pressable>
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
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    gap: 14,
  },
  identityCard: {
    backgroundColor: '#F8FAFC',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 3,
  },
  identityLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  identityName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  identitySub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#047857',
  },
  identityUsername: {
    fontSize: 11,
    color: '#64748B',
  },
  addTaskBtn: {
    backgroundColor: '#059669',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  addTaskBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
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
    borderRadius: 10,
  },
  navItemActive: {
    backgroundColor: '#059669',
  },
  navItemText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  navItemTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  navCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  sectionBlock: {
    gap: 6,
  },
  topBorder: {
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
    gap: 2,
  },
  accordionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chevronBtn: {
    padding: 6,
  },
  subjectTrigger: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  accordionTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  countBadge: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  accordionContent: {
    marginLeft: 24,
    paddingLeft: 10,
    borderLeftWidth: 1,
    borderLeftColor: '#E2E8F0',
    gap: 4,
    paddingVertical: 4,
  },
  taskLink: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  taskLinkActive: {
    backgroundColor: '#ECFDF5',
  },
  taskLinkText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  footer: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: 'rgba(254, 242, 242, 0.7)',
  },
  signOutText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#DC2626',
  },
});
