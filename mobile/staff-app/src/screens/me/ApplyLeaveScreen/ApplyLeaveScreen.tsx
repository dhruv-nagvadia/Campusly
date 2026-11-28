import React from 'react';
import { Switch, Text, TextInput, View } from 'react-native';

import AppButton from '@/components/AppButton';
import Card from '@/components/Card';
import FilterChips from '@/components/FilterChips';
import ScreenContainer from '@/components/ScreenContainer';
import { Color } from '@/utils/Theme';

import { styles } from './styles';
import { useApplyLeaveScreen } from './useApplyLeaveScreen';

const ApplyLeaveScreen = () => {
  const {
    types,
    type,
    fromDays,
    toDays,
    from,
    to,
    halfDay,
    reason,
    datesError,
    reasonError,
    isSaving,
    onType,
    onFrom,
    onTo,
    onToggleHalf,
    onReason,
    onSubmit,
  } = useApplyLeaveScreen();

  return (
    <ScreenContainer edges={['bottom']} footer={<View style={styles.grow}><AppButton title="Send request" icon="send" onPress={onSubmit} loading={isSaving} /></View>}>
      <View style={styles.field}>
        <Text style={styles.label}>Type (days left)</Text>
        <FilterChips options={types} value={type} onChange={onType} />
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>First day</Text>
        <FilterChips options={fromDays} value={from} onChange={onFrom} />
      </View>
      <Card>
        <View style={styles.switchRow}>
          <Text style={[styles.label, styles.grow]}>Half day only</Text>
          <Switch value={halfDay} onValueChange={onToggleHalf} trackColor={{ true: Color.primary, false: Color.borderStrong }} thumbColor={Color.white} />
        </View>
      </Card>
      {!halfDay ? (
        <View style={styles.field}>
          <Text style={styles.label}>Last day</Text>
          <FilterChips options={toDays} value={to} onChange={onTo} />
          {datesError ? <Text style={styles.error}>{datesError}</Text> : null}
        </View>
      ) : null}
      <View style={styles.field}>
        <Text style={styles.label}>Reason</Text>
        <TextInput
          accessibilityLabel="Reason"
          style={[styles.reason, reasonError ? styles.reasonError : null]}
          value={reason}
          onChangeText={onReason}
          placeholder="For example: family function in Rajkot. Classes covered by …"
          placeholderTextColor={Color.textMuted}
          multiline
          maxLength={300}
        />
        {reasonError ? <Text style={styles.error}>{reasonError}</Text> : null}
      </View>
      <Text style={styles.note}>The Principal gets your request in Approvals. You will see the answer here.</Text>
    </ScreenContainer>
  );
};

export default ApplyLeaveScreen;
