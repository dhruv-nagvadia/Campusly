import React from 'react';
import { Switch, Text, TextInput, View } from 'react-native';

import AppButton from '@/components/AppButton';
import AppTextInput from '@/components/AppTextInput';
import Card from '@/components/Card';
import FilterChips from '@/components/FilterChips';
import ScreenContainer from '@/components/ScreenContainer';
import { Color } from '@/utils/Theme';

import { styles } from './styles';
import { useGiveHomeworkScreen } from './useGiveHomeworkScreen';

const GiveHomeworkScreen = () => {
  const {
    classes,
    subjects,
    dueOptions,
    classLabel,
    subject,
    title,
    details,
    due,
    hasAttachment,
    titleError,
    isSaving,
    onClass,
    onSubject,
    onTitle,
    onDetails,
    onDue,
    onToggleAttachment,
    onSubmit,
  } = useGiveHomeworkScreen();

  return (
    <ScreenContainer edges={['bottom']} footer={<View style={styles.switchText}><AppButton title="Send homework" icon="send" onPress={onSubmit} loading={isSaving} /></View>}>
      <View style={styles.field}>
        <Text style={styles.label}>Class</Text>
        <FilterChips options={classes} value={classLabel} onChange={onClass} />
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>Subject</Text>
        <FilterChips options={subjects} value={subject} onChange={onSubject} />
      </View>
      <AppTextInput label="Title" value={title} onChangeText={onTitle} placeholder="For example: Worksheet 7, questions 1 to 10" error={titleError} maxLength={120} />
      <View style={styles.field}>
        <Text style={styles.label}>Details for parents and students</Text>
        <TextInput
          accessibilityLabel="Details"
          style={styles.details}
          value={details}
          onChangeText={onDetails}
          placeholder="What to do, pages, how to submit"
          placeholderTextColor={Color.textMuted}
          multiline
          maxLength={600}
        />
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>Due</Text>
        <FilterChips options={dueOptions} value={due} onChange={onDue} />
      </View>
      <Card>
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={styles.label}>Attach a worksheet</Text>
            <Text style={styles.hint}>A PDF or photo from your phone</Text>
          </View>
          <Switch value={hasAttachment} onValueChange={onToggleAttachment} trackColor={{ true: Color.primary, false: Color.borderStrong }} thumbColor={Color.white} />
        </View>
      </Card>
    </ScreenContainer>
  );
};

export default GiveHomeworkScreen;
