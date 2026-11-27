import React from 'react';
import { Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import Avatar from '@/components/Avatar';
import ListRow from '@/components/ListRow';
import ScreenContainer from '@/components/ScreenContainer';

import { styles } from './styles';
import { useMoreScreen } from './useMoreScreen';

const MoreScreen = () => {
  const { user, isSigningOut, onSignOut } = useMoreScreen();

  return (
    <ScreenContainer>
      {user ? (
        <View style={styles.profile}>
          <Avatar initials={user.initials} />
          <View style={styles.profileText}>
            <Text style={styles.name}>{user.name}</Text>
            <Text style={styles.meta}>
              {user.roleLabel} · {user.schoolName}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.list}>
        <ListRow icon="person-outline" label="My account" detail="Soon" />
        <ListRow icon="moon-outline" label="Dark theme" detail="Soon" />
        <ListRow icon="help-circle-outline" label="Help" detail="Soon" />
      </View>

      <AppButton title="Sign out" variant="danger" onPress={onSignOut} loading={isSigningOut} />
    </ScreenContainer>
  );
};

export default MoreScreen;
