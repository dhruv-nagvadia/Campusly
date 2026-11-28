import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';

import AppButton from '@/components/AppButton';
import BottomSheet from '@/components/BottomSheet';
import IconCircle from '@/components/IconCircle';
import { Color, Size } from '@/utils/Theme';

import { styles } from './styles';
import type { PaymentOption, PaymentSheetProps } from './types';
import { usePaymentSheet } from './usePaymentSheet';

const OPTIONS: PaymentOption[] = [
  { key: 'upi', label: 'UPI', detail: 'Google Pay, PhonePe, Paytm, BHIM', icon: 'phone-portrait-outline' },
  { key: 'card', label: 'Debit or credit card', detail: 'Visa, Mastercard, RuPay', icon: 'card-outline' },
  { key: 'netbanking', label: 'Net banking', detail: 'All major Indian banks', icon: 'business-outline' },
];

/** Choose how to pay, then a short "contacting your bank" step. */
const PaymentSheet = ({ visible, amount, forWhat, processing, onPay, onClose }: PaymentSheetProps) => {
  const { method, setMethod } = usePaymentSheet(visible);
  return (
    <BottomSheet visible={visible} title={processing ? undefined : 'Pay fees'} onClose={processing ? () => undefined : onClose}>
      {processing ? (
        <View style={styles.processing} accessibilityLiveRegion="polite">
          <ActivityIndicator size="large" color={Color.primary} />
          <Text style={styles.processingTitle}>Contacting your bank…</Text>
          <Text style={styles.processingText}>Please do not close the app.</Text>
        </View>
      ) : (
        <>
          <View style={styles.summary}>
            <View>
              <Text style={styles.summaryLabel}>Paying for</Text>
              <Text style={styles.summaryFor}>{forWhat}</Text>
            </View>
            <Text style={styles.amount}>{amount}</Text>
          </View>
          <View style={styles.options} accessibilityRole="radiogroup">
            {OPTIONS.map((option) => {
              const selected = option.key === method;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => setMethod(option.key)}
                  style={[styles.option, selected && styles.optionSelected]}
                >
                  <IconCircle icon={option.icon} tone={selected ? 'info' : 'neutral'} />
                  <View style={styles.optionText}>
                    <Text style={styles.optionLabel}>{option.label}</Text>
                    <Text style={styles.optionDetail}>{option.detail}</Text>
                  </View>
                  <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={Size.icon} color={selected ? Color.primary : Color.borderStrong} />
                </Pressable>
              );
            })}
          </View>
          <AppButton title={`Pay ${amount}`} icon="lock-closed" onPress={() => onPay(method)} />
          <View style={styles.secure}>
            <Ionicons name="shield-checkmark-outline" size={Size.iconXs} color={Color.success} />
            <Text style={styles.secureText}>Secure payment · Receipt sent by SMS and email</Text>
          </View>
        </>
      )}
    </BottomSheet>
  );
};

export default PaymentSheet;
