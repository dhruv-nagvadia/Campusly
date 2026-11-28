import React from 'react';

import HomeworkCard from '@/components/HomeworkCard';
import ScreenContainer from '@/components/ScreenContainer';
import SegmentedControl from '@/components/SegmentedControl';
import StateView from '@/components/StateView';

import { useStudentHomeworkScreen } from './useStudentHomeworkScreen';

const StudentHomeworkScreen = () => {
  const { filter, filters, cards, pendingId, isLoading, refreshing, errorMessage, onRefresh, onChangeFilter, onToggleDone, onOpen, onOpenAttachment } =
    useStudentHomeworkScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRefresh} />;

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRefresh}>
      <SegmentedControl options={filters} value={filter} onChange={onChangeFilter} />
      {cards.length === 0 ? (
        <StateView
          status="empty"
          title={filter === 'todo' ? 'All caught up!' : 'Nothing finished yet'}
          message={filter === 'todo' ? 'You have no homework left. Enjoy your day.' : 'Homework you finish shows here.'}
          icon={filter === 'todo' ? 'happy-outline' : 'checkmark-done-outline'}
          inline
        />
      ) : null}
      {cards.map((card) => (
        <HomeworkCard
          key={card.id}
          item={card}
          pending={pendingId === card.id}
          onToggleDone={() => onToggleDone(card.id, card.done)}
          onPress={() => onOpen(card.id)}
          onOpenAttachment={() => card.attachment && onOpenAttachment(card.attachment.name)}
        />
      ))}
    </ScreenContainer>
  );
};

export default StudentHomeworkScreen;
