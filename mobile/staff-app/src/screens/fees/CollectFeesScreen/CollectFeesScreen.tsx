import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import AppTextInput from '@/components/AppTextInput';
import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import Checkbox from '@/components/Checkbox';
import ChoiceTile from '@/components/ChoiceTile';
import Pill from '@/components/Pill';
import ScreenContainer from '@/components/ScreenContainer';
import SearchInput from '@/components/SearchInput';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import { MODES, useCollectFeesScreen } from './useCollectFeesScreen';

const CollectFeesScreen = () => {
  const {
    search,
    student,
    studentMeta,
    parentLine,
    resultRows,
    isSearching,
    noResults,
    showHint,
    dueRows,
    isLoadingDues,
    duesError,
    onRetryDues,
    mode,
    modeOption,
    amountText,
    reference,
    amountError,
    referenceError,
    cashInHand,
    total,
    hasTotal,
    receiptNote,
    isCollecting,
    onSearch,
    onPickStudent,
    onChangeStudent,
    onToggleDue,
    onChangeMode,
    onChangeAmount,
    onChangeReference,
    onCollect,
  } = useCollectFeesScreen();

  return (
    <ScreenContainer>
      <SearchInput value={search} onChangeText={onSearch} placeholder="Student name, admission no. or parent mobile" />

      {showHint ? <Text style={styles.hint}>Find a student to see their dues and collect a payment.</Text> : null}
      {isSearching ? <ActivityIndicator color={Color.primary} /> : null}
      {noResults ? <Text style={styles.hint}>No student matches "{search}".</Text> : null}

      {!student && resultRows.length > 0 ? (
        <Card padded={false}>
          {resultRows.map((row, index) => (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              onPress={() => onPickStudent(row.id)}
              style={({ pressed }) => [styles.row, index > 0 && styles.rowDivider, pressed && styles.pressed]}
            >
              <Avatar initials={row.initials} />
              <View style={styles.rowText}>
                <Text style={styles.name}>{row.name}</Text>
                <Text style={styles.meta}>{row.meta}</Text>
              </View>
              <Ionicons name="chevron-forward" size={Size.iconSm + 2} color={Color.textMuted} />
            </Pressable>
          ))}
        </Card>
      ) : null}

      {isLoadingDues ? <StateView status="loading" /> : null}
      {duesError ? <StateView status="error" message={duesError} onRetry={onRetryDues} /> : null}

      {student ? (
        <>
          <Card padded={false}>
            <View style={styles.row}>
              <Avatar initials={student.initials} />
              <View style={styles.rowText}>
                <Text style={styles.name}>{student.name}</Text>
                <Text style={styles.meta}>{studentMeta}</Text>
                <Text style={styles.meta}>{parentLine}</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={onChangeStudent} hitSlop={8}>
                <Text style={styles.change}>Change</Text>
              </Pressable>
            </View>
          </Card>

          <SectionHeader title="Dues" />
          <Card padded={false}>
            {dueRows.length === 0 ? <Text style={styles.hint}>No dues. All fees are paid.</Text> : null}
            {dueRows.map((due, index) => (
              <View key={due.id} style={[styles.row, index > 0 && styles.rowDivider]}>
                <Checkbox checked={due.selected} onPress={() => onToggleDue(due.id)} accessibilityLabel={due.title} />
                <View style={styles.rowText}>
                  <Text style={styles.dueTitle}>{due.title}</Text>
                  <Text style={styles.meta}>{due.meta}</Text>
                </View>
                <View style={styles.rowEnd}>
                  <Text style={styles.amount}>{due.amount}</Text>
                  <View>
                    <Pill label={due.statusLabel} tone={due.tone} />
                  </View>
                </View>
              </View>
            ))}
          </Card>

          {dueRows.length > 0 ? (
            <>
              <SectionHeader title="Payment mode" />
              <View style={styles.modes} accessibilityRole="radiogroup">
                {MODES.map((option) => (
                  <ChoiceTile
                    key={option.key}
                    label={option.label}
                    icon={option.icon}
                    selected={mode === option.key}
                    onPress={() => onChangeMode(option.key)}
                  />
                ))}
              </View>

              <AppTextInput
                label="Amount received"
                prefix="₹"
                keyboardType="number-pad"
                value={amountText}
                onChangeText={onChangeAmount}
                error={amountError}
              />
              {mode === 'cash' ? <Text style={styles.cashLine}>{cashInHand}</Text> : null}
              {modeOption.referenceLabel ? (
                <AppTextInput
                  label={modeOption.referenceLabel}
                  value={reference}
                  onChangeText={onChangeReference}
                  autoCapitalize="characters"
                  error={referenceError}
                />
              ) : null}

              <Card>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Total</Text>
                  <Text style={styles.totalValue}>{total}</Text>
                </View>
              </Card>
              <AppButton
                title={hasTotal ? `Collect ${total} and print receipt` : 'Choose a due to collect'}
                onPress={onCollect}
                disabled={!hasTotal}
                loading={isCollecting}
              />
              <View style={styles.receiptNote}>
                <Ionicons name="print-outline" size={Size.iconSm + 2} color={Color.textSecondary} />
                <Text style={styles.receiptText}>{receiptNote}</Text>
              </View>
            </>
          ) : null}
        </>
      ) : null}
    </ScreenContainer>
  );
};

export default CollectFeesScreen;
