import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import IconCircle from '@/components/IconCircle';
import InfoCard from '@/components/InfoCard';
import Pill from '@/components/Pill';
import ProgressBar from '@/components/ProgressBar';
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
    timetable,
    greeting,
    isLoading,
    errorMessage,
    onRetry,
    onOpenTarget,
    onOpenNotifications,
    onOpenProfile,
    onFullWeek,
    onOpenPunch,
    onOpen,
    refreshing,
  } = useHomeScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !home) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  const alertAction = home.alert ? onOpenTarget(home.alert.target) : undefined;

  return (
    <ScreenContainer edges={['top']} refreshing={refreshing} onRefresh={onRetry}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.greeting}>
            {greeting}, {home.greetingName}
          </Text>
          <Text style={styles.subtitle}>{home.subtitle}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={home.unreadCount > 0 ? `Notifications, ${home.unreadCount} unread` : 'Notifications'}
          onPress={onOpenNotifications}
          style={styles.bell}
          hitSlop={8}
        >
          <Ionicons name="notifications-outline" size={Size.iconLg - 2} color={Color.textPrimary} />
          {home.unreadCount > 0 ? <View style={styles.bellDot} /> : null}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="My account" onPress={onOpenProfile}>
          <Avatar initials={home.initials} />
        </Pressable>
      </View>

      {home.alert ? (
        <View style={styles.alert} accessibilityRole="alert">
          <Ionicons name="alert-circle-outline" size={Size.iconLg - 2} color={Color.danger} />
          <View style={styles.alertText}>
            <Text style={styles.alertTitle}>{home.alert.title}</Text>
            <Text style={styles.alertDetail}>{home.alert.detail}</Text>
          </View>
          {alertAction ? <AppButton title={home.alert.actionLabel} size="sm" onPress={alertAction} /> : null}
        </View>
      ) : null}

      {home.actions.length > 0 ? (
        <View style={styles.actions}>
          {home.actions.map((action) => (
            <QuickAction key={action.id} label={action.label} icon={action.icon} tone={action.tone} badge={action.badge} onPress={() => onOpen(action.target)} />
          ))}
        </View>
      ) : null}

      <Card onPress={onOpenPunch}>
        <View style={styles.punch}>
          <IconCircle icon="finger-print" tone="info" shape="square" />
          <View style={styles.personText}>
            <Text style={styles.personName}>My attendance</Text>
            <Text style={styles.personDetail}>Punch in and out, leave and this month</Text>
          </View>
          <Ionicons name="chevron-forward" size={Size.icon} color={Color.textMuted} />
        </View>
      </Card>

      {home.people.length > 0 ? <SectionHeader title={home.peopleTitle} /> : null}
      {home.people.map((person) => (
        <Card key={person.id}>
          <View style={styles.person}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{person.badge}</Text>
            </View>
            <View style={styles.personText}>
              <Text style={styles.personName}>{person.name}</Text>
              <Text style={styles.personDetail}>{person.detail}</Text>
            </View>
            {person.pills.length > 0 ? (
              <View style={styles.pills}>
                {person.pills.map((pill) => (
                  <Pill key={pill.label} label={pill.label} tone={pill.tone} />
                ))}
              </View>
            ) : null}
          </View>
        </Card>
      ))}

      <SectionHeader title="Today" />
      <View style={styles.grid}>
        {home.cards.map((card) => (
          <InfoCard
            key={card.id}
            title={card.title}
            value={card.value}
            detail={card.detail}
            tone={card.tone}
            icon={card.icon}
            onPress={onOpenTarget(card.target)}
          />
        ))}
      </View>

      {home.progress.length > 0 ? (
        <>
          <SectionHeader title="This term" />
          <Card>
            {home.progress.map((goal, index) => (
              <View key={goal.id} style={[styles.goal, index > 0 && styles.goalDivider]}>
                <Text style={styles.goalTitle}>{goal.title}</Text>
                <Text style={styles.goalValue}>{goal.value}</Text>
                <ProgressBar value={goal.ratio} tone={goal.tone} />
                <Text style={styles.personDetail}>{goal.detail}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {home.lists.map((list) => (
        <React.Fragment key={list.id}>
          <SectionHeader title={list.title} />
          <Card padded={false}>
            {list.items.map((item, index) => {
              const action = onOpenTarget(item.target);
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole={action ? 'button' : undefined}
                  disabled={!action}
                  onPress={action}
                  style={({ pressed }) => [styles.listRow, index > 0 && styles.slotDivider, pressed && action && styles.pressed]}
                >
                  <IconCircle icon={item.icon} tone={item.tone} />
                  <View style={styles.personText}>
                    <Text style={styles.listTitle}>{item.title}</Text>
                    <Text style={styles.personDetail}>{item.detail}</Text>
                  </View>
                  {item.trailing ? <Text style={styles.trailing}>{item.trailing}</Text> : null}
                  {action ? <Ionicons name="chevron-forward" size={Size.iconSm + 2} color={Color.textMuted} /> : null}
                </Pressable>
              );
            })}
          </Card>
        </React.Fragment>
      ))}

      {timetable.length > 0 ? (
        <>
          <SectionHeader title="Timetable" actionLabel="Full week" onAction={onFullWeek} />
          <Card padded={false}>
            {timetable.map((slot, index) => (
              <View key={slot.id} style={[styles.slot, index > 0 && styles.slotDivider, slot.marker === 'Now' && styles.slotNow]}>
                <View style={styles.slotTime}>
                  <Text style={styles.slotStart}>{slot.start}</Text>
                  <Text style={styles.slotEnd}>{slot.end}</Text>
                </View>
                <View style={styles.slotText}>
                  <Text style={styles.slotSubject}>{slot.subject}</Text>
                  <Text style={styles.slotDetail}>{slot.detail}</Text>
                </View>
                {slot.marker ? <Pill label={slot.marker} tone={slot.marker === 'Now' ? 'info' : 'neutral'} /> : null}
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </ScreenContainer>
  );
};

export default HomeScreen;
