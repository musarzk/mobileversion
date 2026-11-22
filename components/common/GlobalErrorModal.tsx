import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, Dimensions, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DeviceEventEmitter, Platform } from 'react-native';
import { GLOBAL_ERROR_EVENT, GlobalErrorPayload } from '../../utils/errorHandler';

const { width } = Dimensions.get('window');

export default function GlobalErrorModal() {
  const [visible, setVisible] = useState(false);
  const [errorData, setErrorData] = useState<GlobalErrorPayload | null>(null);
  const [scaleValue] = useState(new Animated.Value(0.9));
  const [opacityValue] = useState(new Animated.Value(0));

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(
      GLOBAL_ERROR_EVENT,
      (payload: GlobalErrorPayload) => {
        setErrorData(payload);
        setVisible(true);
        Animated.parallel([
          Animated.spring(scaleValue, {
            toValue: 1,
            useNativeDriver: true,
            bounciness: 12,
          }),
          Animated.timing(opacityValue, {
            toValue: 1,
            duration: 200,
            useNativeDriver: true,
          }),
        ]).start();
      }
    );

    return () => {
      subscription.remove();
    };
  }, []);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(scaleValue, {
        toValue: 0.9,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(opacityValue, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setVisible(false);
      setErrorData(null);
    });
  };

  const handleRetry = () => {
    handleClose();
    if (errorData?.retryAction) {
      setTimeout(() => {
        errorData.retryAction && errorData.retryAction();
      }, 300);
    }
  };

  if (!visible) return null;

  return (
    <Modal transparent visible={visible} animationType="none" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <Animated.View
          style={[
            styles.modalContainer,
            {
              opacity: opacityValue,
              transform: [{ scale: scaleValue }],
            },
          ]}
        >
          <View style={styles.iconContainer}>
            <Ionicons name="alert-circle" size={48} color="#EF4444" />
          </View>
          
          <Text style={styles.title}>{errorData?.title || 'Oops! Something went wrong'}</Text>
          <Text style={styles.message}>
            {errorData?.message || 'An unexpected error occurred. Please try again later.'}
          </Text>

          <View style={styles.actionContainer}>
            <TouchableOpacity 
              style={[styles.button, errorData?.retryAction ? styles.secondaryButton : styles.primaryButton]} 
              onPress={handleClose}
            >
              <Text style={errorData?.retryAction ? styles.secondaryButtonText : styles.primaryButtonText}>
                Dismiss
              </Text>
            </TouchableOpacity>

            {errorData?.retryAction && (
              <TouchableOpacity style={[styles.button, styles.primaryButton]} onPress={handleRetry}>
                 <Ionicons name="refresh" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.primaryButtonText}>Retry</Text>
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContainer: {
    width: width - 40,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FEE2E2', // Light red background for emphasis
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontSize: 15,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  actionContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    gap: 12,
  },
  button: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  primaryButton: {
    backgroundColor: '#0096DC', // Brand color
  },
  secondaryButton: {
    backgroundColor: '#F3F4F6',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryButtonText: {
    color: '#374151',
    fontSize: 15,
    fontWeight: '600',
  },
});
