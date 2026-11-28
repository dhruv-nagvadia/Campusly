import React from 'react';
import { Text, View } from 'react-native';

import Card from '@/components/Card';
import DateBlock from '@/components/DateBlock';
import Pill from '@/components/Pill';
import ResultCard from '@/components/ResultCard';
import ScreenContainer from '@/components/ScreenContainer';
import SegmentedControl from '@/components/SegmentedControl';
import StateView from '@/components/StateView';
import { formatTime } from '@/utils/formatDate';

import { styles } from './styles';
import { useExamsScreen } from './useExamsScreen';

const ExamsScreen = () => {
  const { tab, tabs, examName, dateSheet, results, isLoading, refreshing, errorMessage, onRefresh, onChangeTab, onOpenResult } =
    useExamsScreen();

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRefresh}>
      <SegmentedControl options={tabs} value={tab} onChange={onChangeTab} />
      {isLoading ? <StateView status="loading" /> : null}
      {errorMessage ? <StateView status="error" message={errorMessage} onRetry={onRefresh} inline /> : null}

      {!isLoading && !errorMessage && tab === 'datesheet' ? (
        <>
          <Text style={styles.heading}>{examName} · 9:00 to 10:30 am</Text>
          {dateSheet.map((entry) => (
            <Card key={entry.id}>
              <View style={styles.entry}>
                <DateBlock iso={entry.startsAt} tone="purple" />
                <View style={styles.text}>
                  <View style={styles.topRow}>
                    <Text style={styles.subject}>{entry.subject}</Text>
                    {entry.countdown ? <Pill label={entry.countdown} tone="purple" /> : null}
                  </View>
                  <Text style={styles.meta}>
                    {formatTime(entry.startsAt)} · {entry.room}
                  </Text>
                  <Text style={styles.syllabus}>{entry.syllabus}</Text>
                </View>
              </View>
            </Card>
          ))}
        </>
      ) : null}

      {!isLoading && !errorMessage && tab === 'results' ? (
        results.length === 0 ? (
          <StateView status="empty" title="No results yet" message="Results show here when the school publishes them." icon="ribbon-outline" inline />
        ) : (
          results.map((result) => <ResultCard key={result.id} result={result} onPress={() => onOpenResult(result.id)} />)
        )
      ) : null}
    </ScreenContainer>
  );
};

export default ExamsScreen;
