import React from 'react';
import { Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import BottomSheet from '@/components/BottomSheet';
import ListRow from '@/components/ListRow';
import ScreenContainer from '@/components/ScreenContainer';
import SectionHeader from '@/components/SectionHeader';

import { styles } from './styles';
import { useMoreScreen } from './useMoreScreen';

const MoreScreen = () => {
  const { user, sections, confirmOpen, isSigningOut, onAskSignOut, onCancelSignOut, onSignOut } = useMoreScreen();

  return (
    <ScreenContainer>
      {user ? (
        <View style={styles.profile}>
          <View style={styles.avatar}>
            <Text style={styles.initials}>{user.initials}</Text>
          </View>
          <View style={styles.profileText}>
            <Text style={styles.name}>{user.name}</Text>
            <Text style={styles.meta}>
              {user.roleLabel} · {user.detail}
            </Text>
            <Text style={styles.meta}>{user.schoolName}</Text>
          </View>
        </View>
      ) : null}

      {sections.map((section) => (
        <React.Fragment key={section.title}>
          <SectionHeader title={section.title} />
          <View style={styles.list}>
            {section.items.map((item, index) => (
              <React.Fragment key={item.key}>
                {index > 0 ? <View style={styles.divider} /> : null}
                <ListRow icon={item.icon} label={item.label} detail={item.detail} onPress={item.onPress} />
              </React.Fragment>
            ))}
          </View>
        </React.Fragment>
      ))}

      <AppButton title="Sign out" variant="danger" icon="log-out-outline" onPress={onAskSignOut} />
      <Text style={styles.footer}>Campusly · Demo School Bopal</Text>

      <BottomSheet visible={confirmOpen} title="Sign out?" onClose={onCancelSignOut}>
        <Text style={styles.sheetText}>You will need your mobile number and an OTP to sign in again. To use another profile, sign out and choose it after the OTP.</Text>
        <View style={styles.sheetActions}>
          <View style={styles.sheetAction}>
            <AppButton title="Cancel" variant="secondary" onPress={onCancelSignOut} />
          </View>
          <View style={styles.sheetAction}>
            <AppButton title="Sign out" variant="danger" onPress={onSignOut} loading={isSigningOut} />
          </View>
        </View>
      </BottomSheet>
    </ScreenContainer>
  );
};

export default MoreScreen;
