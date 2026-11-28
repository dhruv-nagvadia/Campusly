import React from 'react';
import { Pressable, Text, View } from 'react-native';

import Card from '@/components/Card';
import FilterChips from '@/components/FilterChips';
import IconCircle from '@/components/IconCircle';
import ScreenContainer from '@/components/ScreenContainer';
import SearchInput from '@/components/SearchInput';
import StateView from '@/components/StateView';

import { styles } from './styles';
import { useReceiptsScreen } from './useReceiptsScreen';

const ReceiptsScreen = () => {
  const { rows, search, mode, modes, total, isLoading, refreshing, errorMessage, onRefresh, onSearch, onMode, onOpen } = useReceiptsScreen();

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={onRefresh}>
      <SearchInput value={search} onChangeText={onSearch} placeholder="Receipt no., student or parent" />
      <FilterChips options={modes} value={mode} onChange={onMode} />
      {isLoading ? <StateView status="loading" /> : null}
      {errorMessage ? <StateView status="error" message={errorMessage} onRetry={onRefresh} inline /> : null}
      {!isLoading && !errorMessage && rows.length === 0 ? (
        <StateView status="empty" title="No receipts found" message="Try another name or payment mode." icon="receipt-outline" inline />
      ) : null}
      {rows.length > 0 ? (
        <>
          <View style={styles.totalRow}>
            <Text style={styles.meta}>{rows.length} receipts</Text>
            <Text style={styles.total}>{total}</Text>
          </View>
          <Card padded={false}>
            {rows.map((row, index) => (
              <Pressable key={row.id} accessibilityRole="button" onPress={() => onOpen(row.id)} style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}>
                <IconCircle icon={row.icon} tone={row.tone} />
                <View style={styles.text}>
                  <Text style={styles.who}>{row.who}</Text>
                  <Text style={styles.small}>{row.meta}</Text>
                </View>
                <Text style={styles.amount}>{row.amount}</Text>
              </Pressable>
            ))}
          </Card>
        </>
      ) : null}
    </ScreenContainer>
  );
};

export default ReceiptsScreen;
