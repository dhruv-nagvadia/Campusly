import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import MarkToggle from '@/components/MarkToggle';
import ScreenContainer from '@/components/ScreenContainer';
import SearchInput from '@/components/SearchInput';
import StateView from '@/components/StateView';
import { Color, Size, Tone } from '@/utils/Theme';

import { styles } from './styles';
import { MARK_OPTIONS, useAttendanceScreen } from './useAttendanceScreen';

const AttendanceScreen = () => {
  const {
    attendance,
    title,
    dateLabel,
    statusLine,
    submitted,
    counts,
    rows,
    searchOpen,
    search,
    summary,
    submitLabel,
    canSubmit,
    isSubmitting,
    isLoading,
    errorMessage,
    onRetry,
    onPickClass,
    onMarkAllPresent,
    onToggleSearch,
    onSearch,
    onMark,
    onSubmit,
  } = useAttendanceScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !attendance) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRetry} />;

  return (
    <ScreenContainer
      footer={
        <>
          <Text style={styles.summary}>{summary}</Text>
          <View style={styles.submit}>
            <AppButton title={submitLabel} onPress={onSubmit} loading={isSubmitting} disabled={!canSubmit} />
          </View>
        </>
      }
    >
      <Pressable accessibilityRole="button" accessibilityLabel="Choose a class or period" onPress={onPickClass} style={styles.classBar}>
        <Ionicons name="people-outline" size={Size.icon - 2} color={Color.textPrimary} />
        <Text style={styles.classLabel}>{title}</Text>
        <Ionicons name="chevron-down" size={Size.icon - 2} color={Color.textPrimary} />
      </Pressable>

      <View style={styles.dateRow}>
        <View style={styles.dateChip}>
          <Ionicons name="calendar-outline" size={Size.iconSm} color={Color.textPrimary} />
          <Text style={styles.dateText}>{dateLabel}</Text>
        </View>
        <Text style={[styles.status, submitted && styles.statusDone]}>{statusLine}</Text>
      </View>

      <View style={styles.counts}>
        {counts.map((tile) => (
          <View key={tile.key} style={[styles.count, { backgroundColor: Tone[tile.tone].faint, borderColor: Tone[tile.tone].border }]}>
            <Text style={styles.countLabel}>{tile.label}</Text>
            <Text style={[styles.countValue, { color: Tone[tile.tone].text }]}>{tile.value}</Text>
          </View>
        ))}
      </View>

      <View style={styles.tools}>
        <View style={styles.toolMain}>
          <AppButton title="Mark all present" variant="secondary" icon="checkmark" onPress={onMarkAllPresent} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={searchOpen ? 'Close search' : 'Search students'}
          onPress={onToggleSearch}
          style={[styles.searchButton, searchOpen && styles.searchButtonActive]}
        >
          <Ionicons name={searchOpen ? 'close' : 'search-outline'} size={Size.icon} color={Color.textPrimary} />
        </Pressable>
      </View>

      {searchOpen ? <SearchInput value={search} onChangeText={onSearch} placeholder="Search by name or roll number" /> : null}

      <Card padded={false}>
        {rows.length === 0 ? <Text style={styles.empty}>No student matches "{search}".</Text> : null}
        {rows.map((row, index) => (
          <View key={row.id} style={[styles.row, index > 0 && styles.rowDivider]}>
            <View style={styles.roll}>
              <Text style={styles.rollText}>{row.roll}</Text>
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {row.name}
            </Text>
            <MarkToggle options={MARK_OPTIONS} value={row.mark} onChange={(mark) => onMark(row.id, mark)} />
          </View>
        ))}
      </Card>
    </ScreenContainer>
  );
};

export default AttendanceScreen;
