import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Card from '@/components/Card';
import DateBlock from '@/components/DateBlock';
import FilterChips from '@/components/FilterChips';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import { useCalendarScreen } from './useCalendarScreen';

const CalendarScreen = () => {
  const { filter, filters, groups, isLoading, refreshing, errorMessage, onRefresh, onChangeFilter, onAddToCalendar } = useCalendarScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRefresh} />;

  return (
    <ScreenContainer edges={['bottom']} refreshing={refreshing} onRefresh={onRefresh}>
      <FilterChips options={filters} value={filter} onChange={onChangeFilter} />
      {groups.length === 0 ? <StateView status="empty" title="Nothing coming up" message="No events of this type in the school calendar." icon="calendar-outline" inline /> : null}
      {groups.map((group) => (
        <React.Fragment key={group.key}>
          <Text style={styles.month} accessibilityRole="header">
            {group.label}
          </Text>
          {group.events.map((event) => (
            <Card key={event.id} accent={event.tone}>
              <View style={styles.event}>
                <DateBlock iso={event.startsAt} tone={event.tone} />
                <View style={styles.text}>
                  <View style={styles.topRow}>
                    <Text style={styles.title}>{event.title}</Text>
                    <Pill label={event.categoryLabel} tone={event.tone} />
                  </View>
                  <View style={styles.meta}>
                    <Ionicons name="time-outline" size={Size.iconXs} color={Color.textSecondary} />
                    <Text style={styles.metaText}>{event.when}</Text>
                  </View>
                  <View style={styles.meta}>
                    <Ionicons name="location-outline" size={Size.iconXs} color={Color.textSecondary} />
                    <Text style={styles.metaText}>{event.location}</Text>
                  </View>
                  {event.note ? <Text style={styles.note}>{event.note}</Text> : null}
                  <Text style={styles.add} accessibilityRole="button" onPress={() => onAddToCalendar(event.title)}>
                    + Add to my calendar
                  </Text>
                </View>
              </View>
            </Card>
          ))}
        </React.Fragment>
      ))}
    </ScreenContainer>
  );
};

export default CalendarScreen;
