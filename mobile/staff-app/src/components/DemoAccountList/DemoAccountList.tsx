import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import Avatar from '@/components/Avatar';
import { formatMobile } from '@/utils/formatMobile';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { DemoAccountListProps } from './types';

/** Demo builds only: one tap sends the OTP for a demo account. */
const DemoAccountList = ({ accounts, pendingMobile, onSelect }: DemoAccountListProps) => (
  <View style={styles.wrapper}>
    <View style={styles.heading}>
      <Ionicons name="flask-outline" size={Size.iconSm} color={Color.primary} />
      <Text style={styles.title}>Demo accounts</Text>
    </View>
    <Text style={styles.hint}>Tap one to get its OTP. The code can be filled in on the next screen.</Text>
    <View style={styles.list}>
      {accounts.map((account, index) => {
        const pending = pendingMobile === account.mobile;
        return (
          <Pressable
            key={account.mobile}
            accessibilityRole="button"
            accessibilityLabel={`Sign in as ${account.name}, ${account.role}`}
            disabled={pendingMobile !== null}
            onPress={() => onSelect(account.mobile)}
            style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
          >
            <Avatar initials={account.initials} />
            <View style={styles.text}>
              <Text style={styles.name}>{account.name}</Text>
              <Text style={styles.meta}>{account.role}</Text>
              <Text style={styles.meta}>{formatMobile(account.mobile)}</Text>
            </View>
            {pending ? <ActivityIndicator color={Color.primary} /> : <Text style={styles.action}>Get OTP</Text>}
          </Pressable>
        );
      })}
    </View>
  </View>
);

export default DemoAccountList;
