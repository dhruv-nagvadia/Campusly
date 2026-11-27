import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import InfoCard from '@/components/InfoCard';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import { useHomeScreen } from './useHomeScreen';

const HomeScreen = () => {
  const {
    home,
    upcoming,
    greeting,
    isLoading,
    errorMessage,
    onRetry,
    onOpenCard,
    onOpenNotifications,
    onOpenProfile,
    onSeeAllEvents,
    onOpenEvent,
  } = useHomeScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !home) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <ScreenContainer edges={['top']}>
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
          {home.unreadCount > 0 ? <View style={styles.bellDot} /> : null}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="My account" onPress={onOpenProfile}>
          <Avatar initials={home.initials} />
        </Pressable>
      </View>

      {home.people.length > 0 ? <SectionHeader title={home.peopleTitle} /> : null}
      {home.people.map((person) => (
        <Card key={person.id}>
          <View style={styles.person}>
            <Avatar initials={person.initials} />
            <View style={styles.personText}>
              <Text style={styles.personName}>{person.name}</Text>
              <Text style={styles.personDetail}>{person.detail}</Text>
            </View>
            {person.status ? (
              <View style={styles.personStatus}>
                <Pill label={person.status.label} tone={person.status.tone} icon={person.status.icon} />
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
            onPress={onOpenCard(card.target)}
          />
        ))}
      </View>

      <SectionHeader title="Coming up" actionLabel="See all" onAction={onSeeAllEvents} />
      <Card padded={false}>
        {upcoming.length === 0 ? <Text style={styles.empty}>No events in the next few weeks.</Text> : null}
        {upcoming.map((event, index) => (
          <Pressable
            key={event.id}
            accessibilityRole="button"
            onPress={onOpenEvent}
            style={({ pressed }) => [styles.eventRow, index > 0 && styles.eventDivider, pressed && styles.pressed]}
          >
            <View style={styles.dateBlock}>
              <Text style={styles.dateMonth}>{event.monthTag}</Text>
              <Text style={styles.dateDay}>{event.day}</Text>
            </View>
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
