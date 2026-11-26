import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { CheckMarkIcon, CloseIcon, InfoIcon } from './StudentIcons';

interface StudentGuidelinesProps {
  rollNumber: string;
  sectionName: string;
}

export const StudentGuidelines: React.FC<StudentGuidelinesProps> = ({
  rollNumber,
  sectionName,
}) => {
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);

  return (
    <>
      <View style={styles.card}>
        <View style={styles.infoRow}>
          <View style={styles.iconBox}>
            <InfoIcon color="#059669" size={20} />
          </View>
          <View style={styles.textCol}>
            <Text style={styles.title}>Format Instructions &amp; Class Guidelines</Text>
            <Text style={styles.subtitle}>
              Files must be named{' '}
              <Text style={styles.code}>{rollNumber}_Subject_AssgnX.pdf</Text> or shared via
              verified cloud link before the due date.
            </Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => setShowRulesModal(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.75 }]}
          >
            <Text style={styles.secondaryBtnText}>View Portal Rules</Text>
          </Pressable>
          <Pressable
            onPress={() => setShowHelpModal(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.primaryBtnText}>Ask CR Representative</Text>
          </Pressable>
        </View>
      </View>

      {/* Rules Modal */}
      <Modal
        visible={showRulesModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRulesModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <InfoIcon color="#059669" size={20} />
                <Text style={styles.modalTitle}>Academic Submission Rules</Text>
              </View>
              <Pressable
                onPress={() => setShowRulesModal(false)}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={styles.closeBtn}
              >
                <CloseIcon color="#64748B" size={16} />
              </Pressable>
            </View>

            <View style={styles.rulesList}>
              <View style={styles.ruleItem}>
                <View style={styles.ruleCheck}>
                  <CheckMarkIcon color="#059669" size={14} />
                </View>
                <Text style={styles.ruleText}>
                  Submissions recorded by the Class Representative (CR) reflect in real time.
                </Text>
              </View>
              <View style={styles.ruleItem}>
                <View style={styles.ruleCheck}>
                  <CheckMarkIcon color="#059669" size={14} />
                </View>
                <Text style={styles.ruleText}>
                  All assignments must follow the standard naming format:{' '}
                  <Text style={styles.code}>RollNo_Subject_AssgnX.pdf</Text>.
                </Text>
              </View>
              <View style={styles.ruleItem}>
                <View style={styles.ruleCheck}>
                  <CheckMarkIcon color="#059669" size={14} />
                </View>
                <Text style={styles.ruleText}>
                  Overdue assignments require explicit faculty permission before CR validation.
                </Text>
              </View>
            </View>

            <View style={styles.modalFooter}>
              <Pressable
                onPress={() => setShowRulesModal(false)}
                style={({ pressed }) => [styles.closePillBtn, pressed && { opacity: 0.8 }]}
              >
                <Text style={styles.closePillText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Help Modal */}
      <Modal
        visible={showHelpModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowHelpModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <InfoIcon color="#059669" size={20} />
                <Text style={styles.modalTitle}>Contact Class Representative</Text>
              </View>
              <Pressable
                onPress={() => setShowHelpModal(false)}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={styles.closeBtn}
              >
                <CloseIcon color="#64748B" size={16} />
              </Pressable>
            </View>

            <Text style={styles.helpBody}>
              Your class representative manages assignment logs and submissions for section{' '}
              <Text style={{ fontWeight: '700', color: '#0F172A' }}>{sectionName}</Text>. If your
              submission has not been recorded, verify your file submission with your CR during
              regular lab or class hours.
            </Text>

            <View style={styles.deskStatusBox}>
              <Text style={styles.deskStatusText}>
                CR Desk Status: <Text style={{ fontWeight: '700' }}>Active &amp; Online</Text>
              </Text>
            </View>

            <View style={styles.modalFooter}>
              <Pressable
                onPress={() => setShowHelpModal(false)}
                style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.primaryBtnText}>Understood</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textCol: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },
  code: {
    backgroundColor: '#F1F5F9',
    fontFamily: Platform.select({
      ios: 'Courier',
      android: 'monospace',
      web: 'monospace',
    }),
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  primaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#059669',
  },
  primaryBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 6,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
  },
  rulesList: {
    gap: 10,
  },
  ruleItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  ruleCheck: {
    marginTop: 2,
  },
  ruleText: {
    flex: 1,
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  helpBody: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  deskStatusBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  deskStatusText: {
    fontSize: 12,
    color: '#065F46',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingTop: 4,
  },
  closePillBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  closePillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
  },
});
