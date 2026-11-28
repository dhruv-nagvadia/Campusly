import React from 'react';
import { Text } from 'react-native';

import HomeworkCard from '@/components/HomeworkCard';
import NoteCard from '@/components/NoteCard';
import ReplySheet from '@/components/ReplySheet';
import ScreenContainer from '@/components/ScreenContainer';
import SegmentedControl from '@/components/SegmentedControl';
import StateView from '@/components/StateView';

import { styles } from './styles';
import { useDiaryScreen } from './useDiaryScreen';

const DiaryScreen = () => {
  const {
    tab,
    tabs,
    sections,
    emptyTitle,
    emptyMessage,
    pendingId,
    replyNoteTitle,
    replyVisible,
    isReplying,
    isLoading,
    refreshing,
    errorMessage,
    onRefresh,
    onChangeTab,
    onToggleDone,
    onOpenHomework,
    onOpenAttachment,
    onReply,
    onCloseReply,
    onSendReply,
  } = useDiaryScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRefresh} />;

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRefresh}>
      <SegmentedControl options={tabs} value={tab} onChange={onChangeTab} />

      {sections.length === 0 ? <StateView status="empty" title={emptyTitle} message={emptyMessage} icon="book-outline" inline /> : null}

      {sections.map((section) => (
        <React.Fragment key={section.key}>
          <Text accessibilityRole="header" style={styles.heading}>
            {section.heading}
          </Text>
          {section.items.map((item) =>
            item.kind === 'homework' ? (
              <HomeworkCard
                key={item.id}
                item={item}
                pending={pendingId === item.id}
                onToggleDone={() => onToggleDone(item.id, item.done)}
                onPress={() => onOpenHomework(item.id)}
                onOpenAttachment={() => item.attachment && onOpenAttachment(item.attachment.name)}
              />
            ) : (
              <NoteCard key={item.id} title={item.title} text={item.text} footer={item.footer} onReply={() => onReply(item.id)} />
            ),
          )}
        </React.Fragment>
      ))}

      <ReplySheet
        visible={replyVisible}
        title="Reply to note"
        subtitle={replyNoteTitle}
        placeholder="Write your reply"
        submitLabel="Send reply"
        sending={isReplying}
        onSubmit={onSendReply}
        onClose={onCloseReply}
      />
    </ScreenContainer>
  );
};

export default DiaryScreen;
