import React from 'react';
import { Text, View } from 'react-native';

import Card from '@/components/Card';
import FilterChips from '@/components/FilterChips';
import ScreenContainer from '@/components/ScreenContainer';
import StateView from '@/components/StateView';

import { styles } from './styles';
import { useTimetableScreen } from './useTimetableScreen';

const TimetableScreen = () => {
  const { chips, day, dateLabel, periods, summary, isLoading, errorMessage, onRetry, onDay } = useTimetableScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRetry} />;

  return (
    <ScreenContainer edges={['bottom']}>
      <FilterChips options={chips} value={day} onChange={onDay} />
      <View style={styles.heading}>
        <Text style={styles.date}>{dateLabel}</Text>
        <Text style={styles.meta}>{summary}</Text>
      </View>
      <Card padded={false}>
        {periods.map((period, index) => (
          <View key={period.id} style={[styles.row, index > 0 && styles.divider, period.kind === 'break' && styles.breakRow]}>
            <View style={styles.time}>
              <Text style={styles.start}>{period.start.replace(/ (am|pm)$/, '')}</Text>
              <Text style={styles.end}>{period.end.replace(/ (am|pm)$/, '')}</Text>
            </View>
            <View style={styles.text}>
              <Text style={[styles.subject, period.kind !== 'class' && styles.muted]}>{period.subject}</Text>
              {period.kind === 'class' ? (
                <Text style={styles.meta}>
                  {period.classLabel} · {period.room}
                </Text>
              ) : period.room ? (
                <Text style={styles.meta}>{period.room}</Text>
              ) : null}
            </View>
            {period.kind === 'class' ? <View style={styles.dot} /> : null}
          </View>
        ))}
      </Card>
    </ScreenContainer>
  );
};

export default TimetableScreen;
