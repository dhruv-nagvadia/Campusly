import React from 'react';
import { Text, View } from 'react-native';

import Card from '@/components/Card';
import ResultCard from '@/components/ResultCard';
import ScreenContainer from '@/components/ScreenContainer';
import StateView from '@/components/StateView';

import { CHART, styles } from './styles';
import { useResultsScreen } from './useResultsScreen';

const ResultsScreen = () => {
  const { results, trend, isLoading, refreshing, errorMessage, onRefresh, onOpen } = useResultsScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage) return <StateView status="error" message={errorMessage} onRetry={onRefresh} />;
  if (results.length === 0) return <StateView status="empty" title="No results yet" message="Results show here when the school publishes them." icon="ribbon-outline" />;

  return (
    <ScreenContainer edges={['bottom']} refreshing={refreshing} onRefresh={onRefresh}>
      {trend.length > 1 ? (
        <Card>
          <Text style={styles.chartTitle}>Progress this year</Text>
          <View style={styles.chart}>
            {trend.map((bar) => (
              <View key={bar.id} style={styles.barCol}>
                <Text style={styles.barValue}>{bar.percent}%</Text>
                <View style={[styles.bar, { height: (bar.percent / 100) * CHART.height }]} />
                <Text style={styles.barLabel} numberOfLines={1}>
                  {bar.label}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      ) : null}
      {results.map((result) => (
        <ResultCard key={result.id} result={result} onPress={() => onOpen(result.id)} />
      ))}
    </ScreenContainer>
  );
};

export default ResultsScreen;
