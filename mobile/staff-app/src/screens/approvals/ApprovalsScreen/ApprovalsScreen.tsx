import React from 'react';
import { Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import FilterChips from '@/components/FilterChips';
import Pill from '@/components/Pill';
import RemarkModal from '@/components/RemarkModal';
import ScreenContainer from '@/components/ScreenContainer';
import SegmentedControl from '@/components/SegmentedControl';
import StateView from '@/components/StateView';

import { styles } from './styles';
import { REMARK_MAX, REMARK_MIN, useApprovalsScreen } from './useApprovalsScreen';

const ApprovalsScreen = () => {
  const {
    tab,
    tabs,
    filter,
    filters,
    cards,
    emptyMessage,
    pendingId,
    returning,
    returnError,
    isReturning,
    isLoading,
    refreshing,
    onOpen,
    errorMessage,
    onRetry,
    onChangeTab,
    onChangeFilter,
    onApprove,
    onStartReturn,
    onCancelReturn,
    onConfirmReturn,
  } = useApprovalsScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRetry} />;

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRetry}>
      <SegmentedControl options={tabs} value={tab} onChange={onChangeTab} />
      <FilterChips options={filters} value={filter} onChange={onChangeFilter} />
      {tab === 'waiting' ? <Text style={styles.note}>You cannot approve your own requests.</Text> : null}

      {cards.length === 0 ? <StateView status="empty" message={emptyMessage} /> : null}

      {cards.map((card) => (
        <Card key={card.id} onPress={() => onOpen(card.id)}>
          <View style={styles.topRow}>
            <Pill label={card.typeLabel} tone={card.typeTone} />
            <Text style={styles.time}>{card.time}</Text>
          </View>
          <Text style={styles.title}>{card.title}</Text>
          <Text style={styles.detail}>{card.detail}</Text>
          <View style={styles.requester}>
            <Avatar initials={card.requester.initials} />
            <View style={styles.requesterText}>
              <Text style={styles.requesterLabel}>Requested by</Text>
              <Text style={styles.requesterName}>
                <Text style={styles.requesterStrong}>{card.requester.name}</Text> · {card.requester.role}
              </Text>
            </View>
          </View>
          {card.outcome ? (
            <>
              <Pill label={card.outcome.label} tone={card.outcome.tone} />
              {card.remark ? <Text style={styles.remark}>"{card.remark}"</Text> : null}
            </>
          ) : (
            <View style={styles.actions}>
              <View style={styles.action}>
                <AppButton
                  title="Return"
                  variant="secondary"
                  size="compact"
                  disabled={pendingId === card.id}
                  onPress={() => onStartReturn({ id: card.id, title: card.title })}
                />
              </View>
              <View style={styles.action}>
                <AppButton title="Approve" size="compact" loading={pendingId === card.id} onPress={() => onApprove(card.id)} />
              </View>
            </View>
          )}
        </Card>
      ))}

      <RemarkModal
        visible={returning !== null}
        title="Return with a remark"
        subtitle={returning?.title}
        confirmLabel="Return"
        minLength={REMARK_MIN}
        maxLength={REMARK_MAX}
        loading={isReturning}
        error={returnError}
        onConfirm={onConfirmReturn}
        onCancel={onCancelReturn}
      />
    </ScreenContainer>
  );
};

export default ApprovalsScreen;
