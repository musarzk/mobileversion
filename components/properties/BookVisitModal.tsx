import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  Pressable,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useAuth } from '../../context/AuthContext';
import { Property, Booking } from '../../types';
import bookingService from '../../services/bookingService';
import { COLORS } from '../../constants/theme';
import { formatPrice } from '../../utils/formatCurrency';

export interface BookVisitModalProps {
  visible: boolean;
  onClose: () => void;
  propertyId?: string;
  initialProperty?: Property | null;
  onSuccess?: (booking: Booking) => void;
}

const TIME_SLOTS = [
  { label: '09:00 AM', value: '09:00' },
  { label: '10:30 AM', value: '10:30' },
  { label: '12:00 PM', value: '12:00' },
  { label: '02:00 PM', value: '14:00' },
  { label: '03:30 PM', value: '15:30' },
  { label: '05:00 PM', value: '17:00' },
];

export const BookVisitModal: React.FC<BookVisitModalProps> = ({
  visible,
  onClose,
  propertyId,
  initialProperty,
  onSuccess,
}) => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  // Selected Property
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(initialProperty || null);
  const [availableProperties, setAvailableProperties] = useState<Property[]>([]);
  const [showPropertyPicker, setShowPropertyPicker] = useState(false);
  const [propertySearchQuery, setPropertySearchQuery] = useState('');
  const [loadingProperties, setLoadingProperties] = useState(false);

  // Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');

  // Date & Time
  const tomorrow = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d;
  }, []);

  const [selectedDate, setSelectedDate] = useState<Date>(tomorrow);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>('10:30');
  const [showNativeDatePicker, setShowNativeDatePicker] = useState(false);
  const [showNativeTimePicker, setShowNativeTimePicker] = useState(false);

  // Submission & State
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completedBooking, setCompletedBooking] = useState<Booking | null>(null);

  // Reset or pre-fill on modal visibility change
  useEffect(() => {
    if (visible) {
      setErrorMessage(null);
      setCompletedBooking(null);

      // Pre-fill user data if authenticated
      if (user) {
        setName(user.name || '');
        setEmail(user.email || '');
        setPhone(user.phone || '');
      } else {
        setName('');
        setEmail('');
        setPhone('');
      }

      // Pre-select property
      if (initialProperty) {
        setSelectedProperty(initialProperty);
      } else if (propertyId && !selectedProperty) {
        loadPropertiesAndSelect(propertyId);
      }
    }
  }, [visible, user, initialProperty, propertyId]);

  // Load properties list if needed
  const loadPropertiesAndSelect = async (targetId?: string) => {
    try {
      setLoadingProperties(true);
      const props = await bookingService.getAvailableProperties();
      setAvailableProperties(props);

      if (targetId) {
        const found = props.find((p) => p._id === targetId);
        if (found) setSelectedProperty(found);
      }
    } catch {
      // Non-fatal
    } finally {
      setLoadingProperties(false);
    }
  };

  const handleOpenPropertyPicker = () => {
    if (availableProperties.length === 0) {
      loadPropertiesAndSelect();
    }
    setShowPropertyPicker(true);
  };

  // Date Formatting Helpers
  const formatDateForApi = (d: Date): string => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const formatDisplayDate = (d: Date): string => {
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  // Quick date presets
  const setDatePreset = (daysFromToday: number) => {
    const d = new Date();
    d.setDate(d.getDate() + daysFromToday);
    setSelectedDate(d);
  };

  const onDateChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowNativeDatePicker(false);
    }
    if (date) {
      // Disallow past date
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (date >= today) {
        setSelectedDate(date);
        setErrorMessage(null);
      } else {
        setErrorMessage('Inspection date cannot be in the past.');
      }
    }
  };

  const onTimeChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowNativeTimePicker(false);
    }
    if (date) {
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      setSelectedTimeSlot(`${hours}:${minutes}`);
    }
  };

  // Form Validation
  const validateForm = (): boolean => {
    setErrorMessage(null);

    if (!selectedProperty) {
      setErrorMessage('Please choose a property to inspect.');
      return false;
    }

    if (!name.trim() || name.trim().length < 2) {
      setErrorMessage('Please enter your full name (at least 2 characters).');
      return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim() || !emailRegex.test(email.trim())) {
      setErrorMessage('Please enter a valid email address.');
      return false;
    }

    const cleanPhone = phone.trim().replace(/[\s\-\(\)]/g, '');
    const phoneRegex = /^\+?[0-9]{7,15}$/;
    if (!cleanPhone || !phoneRegex.test(cleanPhone)) {
      setErrorMessage('Please enter a valid phone number (e.g. 08012345678 or +234...).');
      return false;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (selectedDate < today) {
      setErrorMessage('Inspection date cannot be in the past.');
      return false;
    }

    if (!selectedTimeSlot) {
      setErrorMessage('Please choose a preferred inspection time.');
      return false;
    }

    return true;
  };

  // Submit Handler
  const handleSubmitBooking = async () => {
    if (submitting) return;

    if (!validateForm()) return;

    try {
      setSubmitting(true);
      setErrorMessage(null);

      const payload = {
        propertyId: selectedProperty!._id,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        date: formatDateForApi(selectedDate),
        time: selectedTimeSlot,
        notes: notes.trim() || undefined,
      };

      const result = await bookingService.createBooking(payload);

      if (result.success && result.booking) {
        setCompletedBooking(result.booking);
        if (onSuccess) {
          onSuccess(result.booking);
        }
      } else {
        setErrorMessage(result.error || result.message || 'Failed to schedule appointment. Please try again.');
      }
    } catch (err: any) {
      const serverMsg =
        err.response?.data?.error ||
        err.response?.data?.message ||
        err.message ||
        'Network error. Please check your connection and try again.';
      setErrorMessage(serverMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProperties = useMemo(() => {
    if (!propertySearchQuery.trim()) return availableProperties;
    const q = propertySearchQuery.toLowerCase();
    return availableProperties.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.location && p.location.toLowerCase().includes(q))
    );
  }, [availableProperties, propertySearchQuery]);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardContainer}
        >
          <View
            style={[
              styles.modalCard,
              {
                paddingBottom: Math.max(insets.bottom, 20),
              },
            ]}
          >
            {/* Modal Header */}
            <View style={styles.headerRow}>
              <View style={styles.headerLeft}>
                <View style={styles.iconCircle}>
                  <Ionicons name="calendar" size={22} color="#07648f" />
                </View>
                <View>
                  <Text style={styles.headerTitle}>
                    {completedBooking ? 'Booking Confirmed' : 'Schedule a Visit'}
                  </Text>
                  <Text style={styles.headerSubtitle}>
                    {completedBooking
                      ? 'Your physical inspection is booked'
                      : 'Choose your preferred date and time'}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel="Close schedule visit modal"
              >
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {/* Error Banner */}
            {errorMessage && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={18} color="#DC2626" />
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            )}

            {/* SUCCESS CONFIRMATION VIEW */}
            {completedBooking ? (
              <ScrollView
                style={styles.scrollContent}
                contentContainerStyle={styles.successContainer}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.successIconBadge}>
                  <Ionicons name="checkmark-circle" size={64} color="#10B981" />
                </View>

                <Text style={styles.successTitle}>Inspection Scheduled!</Text>
                <Text style={styles.successMessage}>
                  We have logged your inspection request and sent a confirmation acknowledgement to{' '}
                  <Text style={{ fontWeight: '600', color: '#111827' }}>
                    {completedBooking.email || email}
                  </Text>.
                </Text>

                <View style={styles.confirmationCard}>
                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmLabel}>Booking Reference:</Text>
                    <View style={styles.refBadge}>
                      <Text style={styles.refBadgeText}>
                        #{completedBooking.bookingRef || completedBooking.id?.slice(-6).toUpperCase() || 'CONFIRMED'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.divider} />

                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmLabel}>Property:</Text>
                    <Text style={styles.confirmValueBold} numberOfLines={1}>
                      {selectedProperty?.title || completedBooking.propertyTitle}
                    </Text>
                  </View>

                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmLabel}>Location:</Text>
                    <Text style={styles.confirmValue}>
                      {selectedProperty?.location || completedBooking.propertyLocation || 'On-site'}
                    </Text>
                  </View>

                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmLabel}>Visit Date:</Text>
                    <Text style={[styles.confirmValue, { color: '#07648f', fontWeight: '600' }]}>
                      {completedBooking.date || formatDateForApi(selectedDate)}
                    </Text>
                  </View>

                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmLabel}>Visit Time:</Text>
                    <Text style={[styles.confirmValue, { color: '#07648f', fontWeight: '600' }]}>
                      {completedBooking.time || selectedTimeSlot}
                    </Text>
                  </View>

                  <View style={styles.confirmRow}>
                    <Text style={styles.confirmLabel}>Contact:</Text>
                    <Text style={styles.confirmValue}>
                      {completedBooking.name || name} ({completedBooking.phone || phone})
                    </Text>
                  </View>
                </View>

                <View style={styles.noticeBox}>
                  <Ionicons name="information-circle-outline" size={18} color="#0284C7" />
                  <Text style={styles.noticeText}>
                    Our property agent will phone you prior to the appointment to provide secure access details and gate directions.
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.primaryButton, { marginTop: 24 }]}
                  onPress={onClose}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Done"
                >
                  <Text style={styles.primaryButtonText}>Done</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : (
              /* FORM ENTRY VIEW */
              <ScrollView
                style={styles.scrollContent}
                contentContainerStyle={styles.formContainer}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {/* 1. PROPERTY PREVIEW / SELECTOR */}
                <Text style={styles.fieldLabel}>Selected Property</Text>
                {selectedProperty ? (
                  <View style={styles.propertyCardPreview}>
                    {selectedProperty.images && selectedProperty.images.length > 0 ? (
                      <Image
                        source={{ uri: selectedProperty.images[0] }}
                        style={styles.propertyThumb}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={[styles.propertyThumb, styles.propertyThumbEmpty]}>
                        <Ionicons name="business-outline" size={24} color="#9CA3AF" />
                      </View>
                    )}
                    <View style={styles.propertyPreviewDetails}>
                      <Text style={styles.propertyPreviewTitle} numberOfLines={1}>
                        {selectedProperty.title}
                      </Text>
                      <View style={styles.propertyLocationRow}>
                        <Ionicons name="location-outline" size={13} color="#6B7280" />
                        <Text style={styles.propertyPreviewLoc} numberOfLines={1}>
                          {selectedProperty.location}
                        </Text>
                      </View>
                      <Text style={styles.propertyPreviewPrice}>
                        ₦{formatPrice(selectedProperty.price)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={handleOpenPropertyPicker}
                      style={styles.changePropertyBtn}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Text style={styles.changePropertyText}>Change</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.selectPropertyPlaceholder}
                    onPress={handleOpenPropertyPicker}
                  >
                    <Ionicons name="search" size={18} color="#07648f" />
                    <Text style={styles.selectPropertyPlaceholderText}>
                      Select a property to inspect...
                    </Text>
                  </TouchableOpacity>
                )}

                {/* 2. VISIT DATE SELECTION */}
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.fieldLabel}>Inspection Date</Text>
                  <TouchableOpacity
                    onPress={() => setShowNativeDatePicker(true)}
                    style={styles.customPickerLink}
                  >
                    <Ionicons name="calendar-outline" size={14} color="#07648f" />
                    <Text style={styles.customPickerLinkText}>Pick Calendar Date</Text>
                  </TouchableOpacity>
                </View>

                {/* Date Display Pill */}
                <TouchableOpacity
                  style={styles.datePickerTrigger}
                  onPress={() => setShowNativeDatePicker(true)}
                  activeOpacity={0.8}
                >
                  <View style={styles.dateDisplayLeft}>
                    <Ionicons name="calendar" size={18} color="#07648f" />
                    <Text style={styles.dateDisplayText}>
                      {formatDisplayDate(selectedDate)}
                    </Text>
                  </View>
                  <Text style={styles.tapToChangeText}>Tap to change</Text>
                </TouchableOpacity>

                {/* Quick Date Chips */}
                <View style={styles.chipsRow}>
                  <TouchableOpacity
                    style={[
                      styles.chip,
                      formatDateForApi(selectedDate) === formatDateForApi(new Date()) &&
                        styles.chipActive,
                    ]}
                    onPress={() => setDatePreset(0)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        formatDateForApi(selectedDate) === formatDateForApi(new Date()) &&
                          styles.chipTextActive,
                      ]}
                    >
                      Today
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.chip,
                      formatDateForApi(selectedDate) === formatDateForApi(tomorrow) &&
                        styles.chipActive,
                    ]}
                    onPress={() => setDatePreset(1)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        formatDateForApi(selectedDate) === formatDateForApi(tomorrow) &&
                          styles.chipTextActive,
                      ]}
                    >
                      Tomorrow
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.chip}
                    onPress={() => setDatePreset(2)}
                  >
                    <Text style={styles.chipText}>+2 Days</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.chip}
                    onPress={() => setDatePreset(3)}
                  >
                    <Text style={styles.chipText}>+3 Days</Text>
                  </TouchableOpacity>
                </View>

                {/* Native Date Picker Modal/Component */}
                {showNativeDatePicker && (
                  <DateTimePicker
                    value={selectedDate}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    minimumDate={new Date()}
                    onChange={onDateChange}
                  />
                )}

                {/* 3. VISIT TIME SELECTION */}
                <View style={[styles.sectionHeaderRow, { marginTop: 18 }]}>
                  <Text style={styles.fieldLabel}>Inspection Time Slot</Text>
                  <TouchableOpacity
                    onPress={() => setShowNativeTimePicker(true)}
                    style={styles.customPickerLink}
                  >
                    <Ionicons name="time-outline" size={14} color="#07648f" />
                    <Text style={styles.customPickerLinkText}>Custom Time</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.timeSlotsGrid}>
                  {TIME_SLOTS.map((slot) => {
                    const isSelected = selectedTimeSlot === slot.value;
                    return (
                      <TouchableOpacity
                        key={slot.value}
                        style={[
                          styles.timeSlotCard,
                          isSelected && styles.timeSlotCardActive,
                        ]}
                        onPress={() => setSelectedTimeSlot(slot.value)}
                        activeOpacity={0.7}
                      >
                        <Ionicons
                          name={isSelected ? 'time' : 'time-outline'}
                          size={14}
                          color={isSelected ? '#FFFFFF' : '#07648f'}
                        />
                        <Text
                          style={[
                            styles.timeSlotText,
                            isSelected && styles.timeSlotTextActive,
                          ]}
                        >
                          {slot.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {showNativeTimePicker && (
                  <DateTimePicker
                    value={selectedDate}
                    mode="time"
                    is24Hour={false}
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    onChange={onTimeChange}
                  />
                )}

                {/* 4. CONTACT DETAILS */}
                <View style={[styles.sectionHeaderRow, { marginTop: 20 }]}>
                  <Text style={styles.fieldLabel}>Visitor Contact Information</Text>
                  {user && (
                    <View style={styles.authBadge}>
                      <Ionicons name="shield-checkmark" size={12} color="#10B981" />
                      <Text style={styles.authBadgeText}>Signed In</Text>
                    </View>
                  )}
                </View>

                {/* Full Name */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputSubLabel}>Full Name *</Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="person-outline" size={18} color="#9CA3AF" style={styles.inputIcon} />
                    <TextInput
                      style={styles.textInput}
                      value={name}
                      onChangeText={setName}
                      placeholder="e.g. Musa Abdool"
                      placeholderTextColor="#9CA3AF"
                      autoCapitalize="words"
                      editable={!submitting}
                    />
                  </View>
                </View>

                {/* Email Address */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputSubLabel}>Email Address *</Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="mail-outline" size={18} color="#9CA3AF" style={styles.inputIcon} />
                    <TextInput
                      style={styles.textInput}
                      value={email}
                      onChangeText={setEmail}
                      placeholder="e.g. musa@example.com"
                      placeholderTextColor="#9CA3AF"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      editable={!submitting}
                    />
                  </View>
                </View>

                {/* Phone Number */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputSubLabel}>Phone Number *</Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="call-outline" size={18} color="#9CA3AF" style={styles.inputIcon} />
                    <TextInput
                      style={styles.textInput}
                      value={phone}
                      onChangeText={setPhone}
                      placeholder="e.g. 0803 256 9854"
                      placeholderTextColor="#9CA3AF"
                      keyboardType="phone-pad"
                      editable={!submitting}
                    />
                  </View>
                </View>

                {/* Optional Notes */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputSubLabel}>Special Requests or Notes (Optional)</Text>
                  <View style={[styles.inputWrapper, { height: 75, alignItems: 'flex-start', paddingTop: 8 }]}>
                    <Ionicons name="chatbox-outline" size={18} color="#9CA3AF" style={[styles.inputIcon, { marginTop: 2 }]} />
                    <TextInput
                      style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]}
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="Any specific questions or accessibility needs..."
                      placeholderTextColor="#9CA3AF"
                      multiline={true}
                      editable={!submitting}
                    />
                  </View>
                </View>

                {/* Submit Button */}
                <TouchableOpacity
                  style={[
                    styles.primaryButton,
                    submitting && styles.primaryButtonDisabled,
                  ]}
                  onPress={handleSubmitBooking}
                  disabled={submitting}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Book Appointment"
                >
                  {submitting ? (
                    <View style={styles.buttonLoadingRow}>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                      <Text style={[styles.primaryButtonText, { marginLeft: 8 }]}>
                        Booking Appointment...
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.buttonLoadingRow}>
                      <Ionicons name="calendar-outline" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
                      <Text style={styles.primaryButtonText}>Book Appointment</Text>
                    </View>
                  )}
                </TouchableOpacity>

                <Text style={styles.termsNote}>
                  By booking, you agree to inspect the property respectfully. No booking fee is required.
                </Text>
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>
      </View>

      {/* PROPERTY SELECTION SUB-MODAL */}
      <Modal
        visible={showPropertyPicker}
        animationType="slide"
        onRequestClose={() => setShowPropertyPicker(false)}
      >
        <SafeAreaView style={styles.pickerSafeContainer}>
          <View style={styles.pickerHeader}>
            <TouchableOpacity
              onPress={() => setShowPropertyPicker(false)}
              style={styles.pickerBackBtn}
            >
              <Ionicons name="arrow-back" size={24} color="#111827" />
            </TouchableOpacity>
            <Text style={styles.pickerTitle}>Choose Property to Inspect</Text>
            <View style={{ width: 40 }} />
          </View>

          <View style={styles.searchContainer}>
            <Ionicons name="search" size={18} color="#9CA3AF" style={{ marginRight: 8 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by title or location..."
              placeholderTextColor="#9CA3AF"
              value={propertySearchQuery}
              onChangeText={setPropertySearchQuery}
            />
            {propertySearchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setPropertySearchQuery('')}>
                <Ionicons name="close-circle" size={18} color="#9CA3AF" />
              </TouchableOpacity>
            )}
          </View>

          {loadingProperties ? (
            <View style={styles.pickerLoading}>
              <ActivityIndicator size="large" color="#07648f" />
              <Text style={styles.pickerLoadingText}>Loading properties...</Text>
            </View>
          ) : (
            <ScrollView style={{ flex: 1, paddingHorizontal: 16 }}>
              {filteredProperties.map((p) => {
                const isCurrent = selectedProperty?._id === p._id;
                return (
                  <TouchableOpacity
                    key={p._id}
                    style={[
                      styles.propertyPickerItem,
                      isCurrent && styles.propertyPickerItemActive,
                    ]}
                    onPress={() => {
                      setSelectedProperty(p);
                      setShowPropertyPicker(false);
                    }}
                  >
                    {p.images && p.images.length > 0 ? (
                      <Image source={{ uri: p.images[0] }} style={styles.pickerItemImg} />
                    ) : (
                      <View style={[styles.pickerItemImg, styles.propertyThumbEmpty]}>
                        <Ionicons name="business" size={20} color="#9CA3AF" />
                      </View>
                    )}
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.pickerItemTitle} numberOfLines={1}>
                        {p.title}
                      </Text>
                      <Text style={styles.pickerItemLoc} numberOfLines={1}>
                        {p.location}
                      </Text>
                      <Text style={styles.pickerItemPrice}>₦{formatPrice(p.price)}</Text>
                    </View>
                    {isCurrent && (
                      <Ionicons name="checkmark-circle" size={24} color="#07648f" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>
    </Modal>
  );
};

export default BookVisitModal;

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  keyboardContainer: {
    width: '100%',
    maxHeight: '92%',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E0F2FE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  errorBannerText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '500',
    marginLeft: 8,
    flex: 1,
  },
  scrollContent: {
    maxHeight: 520,
  },
  formContainer: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 24,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 8,
  },
  propertyCardPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  propertyThumb: {
    width: 60,
    height: 60,
    borderRadius: 8,
  },
  propertyThumbEmpty: {
    backgroundColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  propertyPreviewDetails: {
    flex: 1,
    marginLeft: 12,
  },
  propertyPreviewTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  propertyLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  propertyPreviewLoc: {
    fontSize: 12,
    color: '#6B7280',
    marginLeft: 3,
  },
  propertyPreviewPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: '#07648f',
    marginTop: 3,
  },
  changePropertyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#E0F2FE',
  },
  changePropertyText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#07648f',
  },
  selectPropertyPlaceholder: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    padding: 14,
    marginBottom: 16,
  },
  selectPropertyPlaceholderText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#07648f',
    fontWeight: '500',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  customPickerLink: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  customPickerLinkText: {
    fontSize: 12,
    color: '#07648f',
    fontWeight: '600',
    marginLeft: 4,
  },
  datePickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
  },
  dateDisplayLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateDisplayText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0369A1',
    marginLeft: 10,
  },
  tapToChangeText: {
    fontSize: 12,
    color: '#0284C7',
    fontWeight: '500',
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipActive: {
    backgroundColor: '#07648f',
    borderColor: '#07648f',
  },
  chipText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  timeSlotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  timeSlotCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    minWidth: '30%',
    justifyContent: 'center',
  },
  timeSlotCardActive: {
    backgroundColor: '#07648f',
    borderColor: '#07648f',
  },
  timeSlotText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginLeft: 6,
  },
  timeSlotTextActive: {
    color: '#FFFFFF',
  },
  authBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  authBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#065F46',
    marginLeft: 3,
  },
  inputGroup: {
    marginBottom: 12,
  },
  inputSubLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
    marginBottom: 4,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 46,
  },
  inputIcon: {
    marginRight: 8,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: '#111827',
  },
  primaryButton: {
    backgroundColor: '#07648f',
    borderRadius: 12,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 14,
    shadowColor: '#07648f',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonDisabled: {
    opacity: 0.65,
  },
  buttonLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  termsNote: {
    fontSize: 11,
    color: '#9CA3AF',
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 16,
  },
  successContainer: {
    paddingHorizontal: 20,
    paddingVertical: 24,
    alignItems: 'center',
  },
  successIconBadge: {
    marginBottom: 12,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 6,
  },
  successMessage: {
    fontSize: 14,
    color: '#4B5563',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  confirmationCard: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  confirmRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  confirmLabel: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  confirmValue: {
    fontSize: 13,
    color: '#1E293B',
    fontWeight: '500',
  },
  confirmValueBold: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '700',
    maxWidth: '65%',
  },
  refBadge: {
    backgroundColor: '#07648f',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  refBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 8,
  },
  noticeBox: {
    flexDirection: 'row',
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 10,
    padding: 12,
    marginTop: 16,
    width: '100%',
  },
  noticeText: {
    fontSize: 12,
    color: '#0369A1',
    lineHeight: 18,
    marginLeft: 8,
    flex: 1,
  },
  pickerSafeContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  pickerBackBtn: {
    padding: 8,
  },
  pickerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    marginHorizontal: 16,
    marginVertical: 12,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#111827',
  },
  pickerLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pickerLoadingText: {
    marginTop: 10,
    fontSize: 14,
    color: '#6B7280',
  },
  propertyPickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  propertyPickerItemActive: {
    backgroundColor: '#F0F9FF',
    borderRadius: 10,
    paddingHorizontal: 8,
  },
  pickerItemImg: {
    width: 54,
    height: 54,
    borderRadius: 8,
  },
  pickerItemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  pickerItemLoc: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  pickerItemPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: '#07648f',
    marginTop: 2,
  },
});
