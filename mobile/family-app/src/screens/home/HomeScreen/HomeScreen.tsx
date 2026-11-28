import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import CountBadge from '@/components/CountBadge';
import DateBlock from '@/components/DateBlock';
import IconCircle from '@/components/IconCircle';
import InfoCard from '@/components/InfoCard';
import Pill from '@/components/Pill';
import QuickAction from '@/components/QuickAction';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import { useHomeScreen } from './useHomeScreen';

const HomeScreen = () => {
  const {
    home,
    greeting,
    feesAmount,
    feesLine,
    quickActions,
    upcoming,
    isLoading,
    refreshing,
    errorMessage,
    onRefresh,
    onOpen,
    onOpenCard,
    onPayFees,
    onOpenPickup,
    onOpenChild,
    onOpenNotifications,
    onOpenProfile,
    onOpenCalendar,
  } = useHomeScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !home) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRefresh} />;

  return (
    <ScreenContainer edges={['top']} refreshing={refreshing} onRefresh={onRefresh}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.greeting}>
            {greeting}, {home.greetingName}
          </Text>
          <Text style={styles.school}>{home.schoolName}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={home.unreadCount > 0 ? `Notifications, ${home.unreadCount} unread` : 'Notifications'}
          onPress={onOpenNotifications}
          style={styles.bell}
          hitSlop={8}
        >
          <Ionicons name="notifications-outline" size={Size.iconLg - 2} color={Color.textPrimary} />
          <View style={styles.bellBadge}>
            <CountBadge count={home.unreadCount} />
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="My account" onPress={onOpenProfile}>
          <Avatar initials={home.initials} />
        </Pressable>
      </View>

      {home.pickup ? (
        <View style={styles.pickup} accessibilityRole="alert">
          <Ionicons name="hand-left-outline" size={Size.iconLg - 2} color={Color.warning} />
          <View style={styles.pickupText}>
            <Text style={styles.pickupTitle}>Early pickup needs your OK</Text>
            <Text style={styles.pickupDetail}>
              {home.pickup.personName} ({home.pickup.relation}) · {home.pickup.time}
            </Text>
          </View>
          <AppButton title="Review" size="sm" onPress={onOpenPickup} />
        </View>
      ) : null}

      <Card onPress={onOpenChild}>
        <View style={styles.child}>
          <Avatar initials={home.child.initials} />
          <View style={styles.childText}>
            <Text style={styles.childName}>{home.child.name}</Text>
            <Text style={styles.childDetail}>{home.child.detail}</Text>
          </View>
          <View>
            <Pill label={home.child.status.label} tone={home.child.status.tone} icon={home.child.status.icon} />
          </View>
        </View>
      </Card>

      {home.feesDue ? (
        <View style={styles.hero}>
          <View style={styles.heroCircle} />
          <Text style={styles.heroLabel}>Fees due</Text>
          <Text style={styles.heroAmount}>{feesAmount}</Text>
          <Text style={styles.heroLine}>{feesLine}</Text>
          <Pressable accessibilityRole="button" onPress={onPayFees} style={({ pressed }) => [styles.heroButton, pressed && styles.pressed]}>
            <Text style={styles.heroButtonText}>Pay {feesAmount} now</Text>
          </Pressable>
        </View>
      ) : (
        <Card>
          <View style={styles.paid}>
            <IconCircle icon="checkmark-done-outline" tone="success" />
            <View style={styles.paidText}>
              <Text style={styles.childName}>All fees are paid</Text>
              <Text style={styles.childDetail}>Thank you! Nothing is due right now.</Text>
            </View>
          </View>
        </Card>
      )}

      <View style={styles.actions}>
        {quickActions.map((action) => (
          <QuickAction key={action.id} label={action.label} icon={action.icon} tone={action.tone} badge={action.badge} onPress={() => onOpen(action.target)} />
        ))}
      </View>

      <Card onPress={() => onOpen('BusTracking')}>
        <View style={styles.bus}>
          <IconCircle icon="bus" tone="success" shape="square" size="lg" />
          <View style={styles.busText}>
            <View style={styles.busTop}>
              <Text style={styles.busTitle}>School bus</Text>
              {home.bus.live ? <Pill label="LIVE" tone="success" icon="radio-button-on" /> : null}
            </View>
            <Text style={styles.busEta}>Arriving in {home.bus.etaMinutes} min</Text>
            <Text style={styles.busMeta}>At {home.bus.stopName}</Text>
          </View>
          <Ionicons name="chevron-forward" size={Size.icon} color={Color.textMuted} />
        </View>
      </Card>

      <SectionHeader title="Today" />
      <View style={styles.grid}>
        {home.cards.map((card) => (
          <InfoCard key={card.id} title={card.title} value={card.value} detail={card.detail} tone={card.tone} icon={card.icon} onPress={onOpenCard(card.target)} />
        ))}
      </View>

      <SectionHeader title="Coming up" actionLabel="Calendar" onAction={onOpenCalendar} />
      <Card padded={false}>
        {upcoming.map((event, index) => (
          <Pressable
            key={event.id}
            accessibilityRole="button"
            onPress={onOpenCalendar}
            style={({ pressed }) => [styles.eventRow, index > 0 && styles.eventDivider, pressed && styles.pressed]}
          >
            <DateBlock iso={event.startsAt} />
            <View style={styles.eventText}>
              <Text style={styles.eventTitle}>{event.title}</Text>
              <Text style={styles.eventWhen}>{event.when}</Text>
            </View>
            <Ionicons name="chevron-forward" size={Size.iconSm + 2} color={Color.textMuted} />
          </Pressable>
        ))}
      </Card>
    </ScreenContainer>
  );
};

export default HomeScreen;
