import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Card from '@/components/Card';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import SegmentedControl from '@/components/SegmentedControl';
import StateView from '@/components/StateView';
import { Color, Size, Tone } from '@/utils/Theme';

import { styles } from './styles';
import { useDiaryScreen } from './useDiaryScreen';

const DiaryScreen = () => {
  const {
    tab,
    tabs,
    sections,
    emptyMessage,
    pendingId,
    isLoading,
    errorMessage,
    onRetry,
    onChangeTab,
    onToggleDone,
    onOpenAttachment,
    onReply,
  } = useDiaryScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRetry} />;

  return (
    <ScreenContainer>
      <SegmentedControl options={tabs} value={tab} onChange={onChangeTab} />

      {sections.length === 0 ? (
        <View style={styles.empty}>
          <StateView status="empty" message={emptyMessage} />
        </View>
      ) : null}

      {sections.map((section) => (
        <React.Fragment key={section.key}>
          <Text accessibilityRole="header" style={styles.heading}>
            {section.heading}
          </Text>
          {section.items.map((item) =>
            item.kind === 'homework' ? (
              <Card key={item.id} accent={item.subjectTone}>
                <View style={styles.topRow}>
                  <Pill label={item.subject} tone={item.subjectTone} icon={item.subjectIcon} />
                  <Text style={[styles.dueText, { color: item.dueTone === 'neutral' ? Color.textSecondary : Tone[item.dueTone].text }]}>
                    {item.dueLabel}
                  </Text>
                </View>
                <Text style={[styles.title, item.done && styles.titleDone]}>{item.title}</Text>
                {item.details ? <Text style={styles.details}>{item.details}</Text> : null}
                {item.attachment ? (
                  <Pressable accessibilityRole="button" onPress={onOpenAttachment} style={styles.attachment}>
                    <Ionicons name="attach-outline" size={Size.iconSm + 2} color={Color.textSecondary} />
                    <Text style={styles.attachmentText}>
                      {item.attachment.name} · {item.attachment.sizeLabel}
                    </Text>
                  </Pressable>
                ) : null}
                <View style={styles.footerRow}>
                  <Text style={styles.footer}>{item.footer}</Text>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: item.done, busy: pendingId === item.id }}
                    disabled={pendingId === item.id}
                    onPress={() => onToggleDone(item.id, item.done)}
                    style={[styles.doneButton, item.done && styles.doneButtonActive]}
                  >
                    {pendingId === item.id ? (
                      <ActivityIndicator size="small" color={Color.primary} />
                    ) : (
                      <Ionicons
                        name={item.done ? 'checkbox' : 'square-outline'}
                        size={Size.iconSm + 2}
                        color={item.done ? Color.success : Color.textSecondary}
                      />
                    )}
                    <Text style={[styles.doneLabel, item.done && styles.doneLabelActive]}>
                      {item.done ? 'Done' : 'Mark done'}
                    </Text>
                  </Pressable>
                </View>
              </Card>
            ) : (
              <Card key={item.id} accent="info">
                <View style={styles.noteHeader}>
                  <Ionicons name="information-circle-outline" size={Size.iconSm + 2} color={Color.primary} />
                  <Text style={styles.noteTitle}>{item.title}</Text>
                </View>
                <Text style={styles.noteText}>{item.text}</Text>
                <View style={styles.footerRow}>
                  <Text style={styles.footer}>{item.footer}</Text>
                  <Pressable accessibilityRole="button" onPress={onReply} hitSlop={8}>
                    <Text style={styles.reply}>Reply</Text>
                  </Pressable>
                </View>
              </Card>
            ),
          )}
        </React.Fragment>
      ))}
    </ScreenContainer>
  );
};

export default DiaryScreen;
