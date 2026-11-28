import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Avatar from '@/components/Avatar';
import Card from '@/components/Card';
import DateBlock from '@/components/DateBlock';
import IconCircle from '@/components/IconCircle';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';
import StateView from '@/components/StateView';
import { formatTime } from '@/utils/formatDate';
import { Color, Size, Tone } from '@/utils/Theme';

import { styles } from './styles';
import { useStudentHomeScreen } from './useStudentHomeScreen';

const StudentHomeScreen = () => {
  const {
    home,
    greeting,
    nextExamWhen,
    nextExamCountdown,
    stats,
    notices,
    isLoading,
    refreshing,
    errorMessage,
    onRefresh,
    onOpenExams,
    onOpenNotices,
    onOpenNotice,
    onOpenProfile,
  } = useStudentHomeScreen();

  if (isLoading) return <StateView status="loading" />;
  if (errorMessage || !home) return <StateView status="error" message={errorMessage ?? undefined} onRetry={onRefresh} />;

  return (
    <ScreenContainer edges={['top']} refreshing={refreshing} onRefresh={onRefresh}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.greeting}>
            {greeting}, {home.greetingName}
          </Text>
          <Text style={styles.subtitle}>
            {home.classLabel} · {home.schoolName}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="My profile" onPress={onOpenProfile}>
          <Avatar initials={home.initials} />
        </Pressable>
      </View>

      {home.nextExam ? (
        <Pressable accessibilityRole="button" onPress={onOpenExams} style={({ pressed }) => [styles.hero, pressed && styles.pressed]}>
          <View style={styles.heroTop}>
            <Ionicons name="calendar-outline" size={Size.iconSm + 2} color={Color.white} />
            <Text style={styles.heroLabel}>Next exam · {home.examName}</Text>
            {nextExamCountdown ? <Text style={styles.heroCountdown}>{nextExamCountdown}</Text> : null}
          </View>
          <Text style={styles.heroSubject}>{home.nextExam.subject}</Text>
          <Text style={styles.heroMeta}>
            {nextExamWhen} · {home.nextExam.room}
          </Text>
          <Text style={styles.heroSyllabus}>Syllabus: {home.nextExam.syllabus}</Text>
        </Pressable>
      ) : null}

      <View style={styles.stats}>
        {stats.map((stat) => (
          <Pressable key={stat.id} accessibilityRole="button" onPress={stat.onPress} style={({ pressed }) => [styles.stat, pressed && styles.pressed]}>
            <Ionicons name={stat.icon} size={Size.icon} color={Tone[stat.tone].solid} />
            <Text style={styles.statValue}>{stat.value}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
          </Pressable>
        ))}
      </View>

      <SectionHeader title={`Date sheet · ${home.examName}`} actionLabel="All exams" onAction={onOpenExams} />
      <Card padded={false}>
        {home.dateSheet.map((entry, index) => (
          <View key={entry.id} style={[styles.row, index > 0 && styles.divider]}>
            <DateBlock iso={entry.startsAt} tone="purple" />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{entry.subject}</Text>
              <Text style={styles.rowMeta}>
                {formatTime(entry.startsAt)} · {entry.room}
              </Text>
            </View>
          </View>
        ))}
      </Card>

      <SectionHeader title="Notices" actionLabel="See all" onAction={onOpenNotices} />
      <Card padded={false}>
        {notices.map((notice, index) => (
          <Pressable
            key={notice.id}
            accessibilityRole="button"
            onPress={() => onOpenNotice(notice.id)}
            style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
          >
            <IconCircle icon={notice.icon} tone={notice.tone} />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {notice.title}
              </Text>
              <Text style={styles.rowMeta}>{notice.when}</Text>
            </View>
            <Ionicons name="chevron-forward" size={Size.iconSm + 2} color={Color.textMuted} />
          </Pressable>
        ))}
      </Card>
    </ScreenContainer>
  );
};

export default StudentHomeScreen;
