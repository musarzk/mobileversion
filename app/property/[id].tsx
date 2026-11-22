
import React, { useCallback, useEffect, useRef, useState } from 'react';

import {
  View,
  Text,
  ScrollView,
  Image,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Animated,
  Platform,
  Dimensions,
  Modal,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Pressable,
} from 'react-native';

import { StatusBar } from 'expo-status-bar';

import {
  useRoute,
  useNavigation,
} from '@react-navigation/native';

import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import { Ionicons } from '@expo/vector-icons';

import api from '../../services/api';
import { Property } from '../../types';

import ImageGalleryModal from '../../components/properties/ImageGalleryModal';
import { formatPrice } from '../../utils/formatCurrency';

const { width } = Dimensions.get('window');

// IMPORTANT:
// Change this endpoint if your backend uses another inspection route.
const INSPECTION_ENDPOINT = '/inspections';

interface RouteParams {
  id?: string;
}

interface InspectionForm {
  name: string;
  phone: string;
  email: string;
  date: string;
  time: string;
  message: string;
}

const INITIAL_FORM: InspectionForm = {
  name: '',
  phone: '',
  email: '',
  date: '',
  time: '',
  message: '',
};

export default function PropertyDetailsScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();

  const { id } = (route.params || {}) as RouteParams;

  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [galleryVisible, setGalleryVisible] = useState(false);

  const [activeAction, setActiveAction] = useState<'contact' | 'book'>('book');

  const [bookingVisible, setBookingVisible] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);

  const [form, setForm] = useState<InspectionForm>(INITIAL_FORM);

  const scrollY = useRef(new Animated.Value(0)).current;

  // --------------------------------------------------
  // ANIMATED HEADER
  // --------------------------------------------------

  const headerOpacity = scrollY.interpolate({
    inputRange: [0, 200],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const headerTitleOpacity = scrollY.interpolate({
    inputRange: [150, 250],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  // --------------------------------------------------
  // PROPERTY IDENTIFIER
  // --------------------------------------------------

  const propertyId = id;

  // --------------------------------------------------
  // FETCH PROPERTY DETAILS
  // --------------------------------------------------

  const fetchPropertyDetails = useCallback(async () => {
    if (!propertyId) {
      setError('Invalid property ID.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const response = await api.get(`/properties/${propertyId}`);

      const data = response?.data;

      if (data?.property) {
        setProperty(data.property);
      } else if (data?._id || data?.id) {
        // Supports APIs that return the property directly.
        setProperty(data);
      } else {
        setProperty(null);
        setError(data?.message || 'Property not found.');
      }
    } catch (err: any) {
      console.error('Property fetch error:', err);

      setError(
        err?.response?.data?.message ||
        err?.message ||
        'Unable to load property details. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [propertyId]);

  useEffect(() => {
    fetchPropertyDetails();
  }, [fetchPropertyDetails]);

  // --------------------------------------------------
  // CONTACT AGENT
  // --------------------------------------------------

  const handleContactAgent = async () => {
    setActiveAction('contact');

    const phone = property?.agent?.phone;
    const email = property?.agent?.email;

    try {
      if (phone) {
        const phoneUrl = `tel:${phone}`;

        const supported = await Linking.canOpenURL(phoneUrl);

        if (!supported) {
          Alert.alert(
            'Unable to Make Call',
            'Your device cannot open the phone dialler.'
          );
          return;
        }

        await Linking.openURL(phoneUrl);
        return;
      }

      if (email) {
        const emailUrl = `mailto:${email}`;

        const supported = await Linking.canOpenURL(emailUrl);

        if (!supported) {
          Alert.alert(
            'Unable to Open Email',
            'No supported email application was found.'
          );
          return;
        }

        await Linking.openURL(emailUrl);
        return;
      }

      Alert.alert(
        'Agent Contact Unavailable',
        'This property does not currently have an agent phone number or email address.'
      );
    } catch (err) {
      console.error('Agent contact error:', err);

      Alert.alert(
        'Contact Error',
        'Unable to open the contact application. Please try again.'
      );
    }
  };

  // --------------------------------------------------
  // BOOKING FORM HANDLERS
  // --------------------------------------------------

  const updateForm = (
    field: keyof InspectionForm,
    value: string
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const openBookingForm = () => {
    setActiveAction('book');
    setBookingVisible(true);
  };

  const closeBookingForm = () => {
    if (bookingLoading) return;

    setBookingVisible(false);
  };

  // --------------------------------------------------
  // DATE AND TIME VALIDATION
  // --------------------------------------------------

  const isValidDate = (date: string): boolean => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return false;
    }

    const parsed = new Date(`${date}T00:00:00`);

    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === date
    );
  };

  const isValidTime = (time: string): boolean => {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  };

  const validateBookingForm = (): boolean => {
    const {
      name,
      phone,
      email,
      date,
      time,
    } = form;

    if (!name.trim()) {
      Alert.alert('Required Field', 'Please enter your full name.');
      return false;
    }

    if (!phone.trim()) {
      Alert.alert('Required Field', 'Please enter your phone number.');
      return false;
    }

    if (phone.replace(/\D/g, '').length < 7) {
      Alert.alert(
        'Invalid Phone Number',
        'Please enter a valid phone number.'
      );
      return false;
    }

    if (
      email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      Alert.alert(
        'Invalid Email',
        'Please enter a valid email address.'
      );
      return false;
    }

    if (!date.trim()) {
      Alert.alert(
        'Required Field',
        'Please enter your preferred inspection date in YYYY-MM-DD format.'
      );
      return false;
    }

    if (!isValidDate(date)) {
      Alert.alert(
        'Invalid Date',
        'Use a valid date in YYYY-MM-DD format.'
      );
      return false;
    }

    if (!time.trim()) {
      Alert.alert(
        'Required Field',
        'Please enter your preferred inspection time.'
      );
      return false;
    }

    if (!isValidTime(time)) {
      Alert.alert(
        'Invalid Time',
        'Enter time in 24-hour format, for example 10:30 or 14:00.'
      );
      return false;
    }

    const selectedDateTime = new Date(`${date}T${time}:00`);
    const now = new Date();

    if (selectedDateTime <= now) {
      Alert.alert(
        'Invalid Appointment',
        'Please select a future inspection date and time.'
      );
      return false;
    }

    return true;
  };

  // --------------------------------------------------
  // SUBMIT INSPECTION BOOKING
  // --------------------------------------------------

  const handleBookInspection = async () => {
    if (!property) {
      Alert.alert(
        'Property Unavailable',
        'Property details could not be verified.'
      );
      return;
    }

    if (!validateBookingForm()) {
      return;
    }

    try {
      setBookingLoading(true);

      const propertyData = property as any;

      const inspectionPayload = {
        propertyId:
          propertyData._id ||
          propertyData.id ||
          propertyId,

        propertyTitle: property.title,

        customerName: form.name.trim(),
        name: form.name.trim(),

        phone: form.phone.trim(),
        email: form.email.trim(),

        inspectionDate: form.date,
        preferredDate: form.date,

        inspectionTime: form.time,
        preferredTime: form.time,

        message: form.message.trim(),
        notes: form.message.trim(),
      };

      const response = await api.post(
        INSPECTION_ENDPOINT,
        inspectionPayload
      );

      const result = response?.data;

      if (
        result?.success === false ||
        result?.status === 'error'
      ) {
        throw new Error(
          result?.message || 'Inspection booking failed.'
        );
      }

      setBookingVisible(false);
      setForm(INITIAL_FORM);

      Alert.alert(
        'Inspection Request Submitted',
        result?.message ||
          'Your inspection request has been submitted successfully. Our team will contact you to confirm your appointment.',
        [
          {
            text: 'OK',
            onPress: () => setActiveAction('book'),
          },
        ]
      );
    } catch (err: any) {
      console.error('Inspection booking error:', err);

      const message =
        err?.response?.data?.message ||
        err?.message ||
        'Unable to submit your inspection request. Please try again.';

      Alert.alert(
        'Booking Failed',
        message
      );
    } finally {
      setBookingLoading(false);
    }
  };

  // --------------------------------------------------
  // LOADING STATE
  // --------------------------------------------------

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar style="dark" />

        <ActivityIndicator
          animating
          size="large"
          color="#0096DC"
        />

        <Text style={styles.loadingText}>
          Loading property...
        </Text>
      </View>
    );
  }

  // --------------------------------------------------
  // ERROR STATE
  // --------------------------------------------------

  if (error || !property) {
    return (
      <View style={styles.errorContainer}>
        <StatusBar style="dark" />

        <Ionicons
          name="alert-circle-outline"
          size={48}
          color="#EF4444"
        />

        <Text style={styles.errorText}>
          {error || 'Property not found.'}
        </Text>

        <TouchableOpacity
          style={styles.retryButton}
          onPress={fetchPropertyDetails}
        >
          <Text style={styles.backButtonText}>
            Try Again
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>
            Go Back
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // --------------------------------------------------
  // MAIN SCREEN
  // --------------------------------------------------

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Animated Header */}

      <Animated.View
        style={[
          styles.header,
          {
            backgroundColor: '#FFFFFF',
            opacity: headerOpacity,
          },
        ]}
      />

      <View style={styles.headerContainer}>
        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color="#111827"
          />
        </TouchableOpacity>

        <Animated.Text
          style={[
            styles.headerTitle,
            {
              opacity: headerTitleOpacity,
            },
          ]}
        >
          Property Details
        </Animated.Text>

        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => {
            Alert.alert(
              'Coming Soon',
              'Property favourites will be available soon.'
            );
          }}
        >
          <Ionicons
            name="heart-outline"
            size={24}
            color="#111827"
          />
        </TouchableOpacity>
      </View>

      {/* Property Content */}

      <Animated.ScrollView
        style={styles.content}
        onScroll={Animated.event(
          [
            {
              nativeEvent: {
                contentOffset: {
                  y: scrollY,
                },
              },
            },
          ],
          {
            useNativeDriver: true,
          }
        )}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
      >
        {/* Image Gallery */}

        {property.images?.length > 0 ? (
          <View style={styles.imageGallery}>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onScroll={(event) => {
                const index = Math.round(
                  event.nativeEvent.contentOffset.x / width
                );

                setCurrentImageIndex(index);
              }}
              scrollEventThrottle={16}
            >
              {property.images.map((image, index) => (
                <TouchableOpacity
                  key={`${image}-${index}`}
                  activeOpacity={0.9}
                  onPress={() => setGalleryVisible(true)}
                >
                  <Image
                    source={{ uri: image }}
                    style={styles.propertyImage}
                    resizeMode="cover"
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.imagePagination}>
              <Text style={styles.paginationText}>
                {currentImageIndex + 1} / {property.images.length}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.placeholderImage}>
            <Ionicons
              name="image-outline"
              size={48}
              color="#9CA3AF"
            />

            <Text style={styles.placeholderText}>
              No Images Available
            </Text>
          </View>
        )}

        {/* Property Information */}

        <View style={styles.infoSection}>
          <View style={styles.priceRow}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'baseline',
                flex: 1,
                flexWrap: 'wrap',
              }}
            >
              <Text style={styles.price}>
                ₦{formatPrice(property.price)}
              </Text>

              {property.priceUsd && (
                <Text style={styles.priceUsd}>
                  {' '}/ ${formatPrice(property.priceUsd)}
                </Text>
              )}
            </View>

            <View style={styles.statusBadge}>
              <Text style={styles.statusText}>
                {property.status?.toUpperCase() || 'AVAILABLE'}
              </Text>
            </View>
          </View>

          <Text style={styles.title}>
            {property.title}
          </Text>

          <View style={styles.locationContainer}>
            <Ionicons
              name="location"
              size={16}
              color="#6B7280"
            />

            <Text style={styles.locationText}>
              {property.address
                ? `${property.address}, `
                : ''}
              {property.location}
            </Text>
          </View>

          {/* Property Specifications */}

          <View style={styles.specs}>
            <View style={styles.specItem}>
              <Ionicons
                name="bed"
                size={20}
                color="#0096DC"
              />

              <Text style={styles.specText}>
                {property.bedrooms || property.beds || 0} Beds
              </Text>
            </View>

            <View style={styles.specItem}>
              <Ionicons
                name="water"
                size={20}
                color="#0096DC"
              />

              <Text style={styles.specText}>
                {property.bathrooms || property.baths || 0} Baths
              </Text>
            </View>

            <View style={styles.specItem}>
              <Ionicons
                name="resize"
                size={20}
                color="#0096DC"
              />

              <Text style={styles.specText}>
                {property.sqft || 0} sqft
              </Text>
            </View>
          </View>

          {/* Description */}

          {property.description ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                Description
              </Text>

              <Text style={styles.description}>
                {property.description}
              </Text>
            </View>
          ) : null}

          {/* Property Details */}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Property Details
            </Text>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                Type:
              </Text>

              <Text style={styles.detailValue}>
                {property.propertyType || 'N/A'}
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                Listing Type:
              </Text>

              <Text style={styles.detailValue}>
                {property.listingType === 'sale'
                  ? 'For Sale'
                  : 'For Rent'}
              </Text>
            </View>

            {property.yearBuilt && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>
                  Year Built:
                </Text>

                <Text style={styles.detailValue}>
                  {property.yearBuilt}
                </Text>
              </View>
            )}
          </View>

          {/* Agent Information */}

          {property.agent && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                Listed By
              </Text>

              <View style={styles.agentCard}>
                <View style={styles.agentAvatar}>
                  <Text style={styles.agentAvatarText}>
                    {property.agent.name
                      ?.charAt(0)
                      ?.toUpperCase() || 'A'}
                  </Text>
                </View>

                <View style={styles.agentInfo}>
                  <Text style={styles.agentName}>
                    {property.agent.name || 'Agent'}
                  </Text>

                  <Text style={styles.agentRole}>
                    {property.agent.role || 'Real Estate Agent'}
                  </Text>

                  {property.agent.phone && (
                    <Text style={styles.agentContact}>
                      {property.agent.phone}
                    </Text>
                  )}
                </View>
              </View>
            </View>
          )}
        </View>
      </Animated.ScrollView>

      {/* ACTION FOOTER */}

      <SafeAreaView
        edges={['bottom']}
        style={styles.footer}
      >
        <View style={styles.footerContent}>
          <TouchableOpacity
            style={[
              styles.actionButton,
              activeAction === 'contact'
                ? styles.primaryButton
                : styles.secondaryButton,
            ]}
            onPress={handleContactAgent}
            activeOpacity={0.8}
          >
            <Ionicons
              name="call-outline"
              size={20}
              color={
                activeAction === 'contact'
                  ? '#FFFFFF'
                  : '#0096DC'
              }
            />

            <Text
              style={[
                styles.actionButtonText,
                {
                  color:
                    activeAction === 'contact'
                      ? '#FFFFFF'
                      : '#0096DC',
                },
              ]}
            >
              Contact Agent
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionButton,
              activeAction === 'book'
                ? styles.primaryButton
                : styles.secondaryButton,
            ]}
            onPress={openBookingForm}
            activeOpacity={0.8}
          >
            <Ionicons
              name="calendar-outline"
              size={20}
              color={
                activeAction === 'book'
                  ? '#FFFFFF'
                  : '#0096DC'
              }
            />

            <Text
              style={[
                styles.actionButtonText,
                {
                  color:
                    activeAction === 'book'
                      ? '#FFFFFF'
                      : '#0096DC',
                },
              ]}
            >
              Book Inspection
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* FULL SCREEN IMAGE GALLERY */}

      <ImageGalleryModal
        visible={galleryVisible}
        images={property.images || []}
        initialIndex={currentImageIndex}
        onClose={() => setGalleryVisible(false)}
      />

      {/* BOOK INSPECTION MODAL */}

      <Modal
        visible={bookingVisible}
        animationType="slide"
        transparent
        onRequestClose={closeBookingForm}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={closeBookingForm}
          />

          <View style={styles.bookingModal}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleContainer}>
                <Text style={styles.modalTitle}>
                  Book Property Inspection
                </Text>

                <Text style={styles.modalSubtitle}>
                  Submit your preferred inspection schedule.
                </Text>
              </View>

              <TouchableOpacity
                onPress={closeBookingForm}
                disabled={bookingLoading}
                style={styles.closeButton}
              >
                <Ionicons
                  name="close"
                  size={24}
                  color="#374151"
                />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Selected Property */}

              <View style={styles.selectedProperty}>
                <Ionicons
                  name="home-outline"
                  size={22}
                  color="#0096DC"
                />

                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedPropertyLabel}>
                    Inspection Property
                  </Text>

                  <Text style={styles.selectedPropertyName}>
                    {property.title}
                  </Text>
                </View>
              </View>

              {/* Full Name */}

              <Text style={styles.inputLabel}>
                Full Name *
              </Text>

              <TextInput
                style={styles.input}
                placeholder="Enter your full name"
                placeholderTextColor="#9CA3AF"
                value={form.name}
                onChangeText={(value) =>
                  updateForm('name', value)
                }
                autoCapitalize="words"
                editable={!bookingLoading}
              />

              {/* Phone */}

              <Text style={styles.inputLabel}>
                Phone Number *
              </Text>

              <TextInput
                style={styles.input}
                placeholder="Enter your phone number"
                placeholderTextColor="#9CA3AF"
                value={form.phone}
                onChangeText={(value) =>
                  updateForm('phone', value)
                }
                keyboardType="phone-pad"
                editable={!bookingLoading}
              />

              {/* Email */}

              <Text style={styles.inputLabel}>
                Email Address
              </Text>

              <TextInput
                style={styles.input}
                placeholder="Enter your email address"
                placeholderTextColor="#9CA3AF"
                value={form.email}
                onChangeText={(value) =>
                  updateForm('email', value)
                }
                keyboardType="email-address"
                autoCapitalize="none"
                editable={!bookingLoading}
              />

              {/* Inspection Date */}

              <Text style={styles.inputLabel}>
                Preferred Inspection Date *
              </Text>

              <View style={styles.inputWithIcon}>
                <Ionicons
                  name="calendar-outline"
                  size={19}
                  color="#6B7280"
                />

                <TextInput
                  style={styles.iconInput}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#9CA3AF"
                  value={form.date}
                  onChangeText={(value) =>
                    updateForm('date', value)
                  }
                  keyboardType="numbers-and-punctuation"
                  editable={!bookingLoading}
                />
              </View>

              {/* Inspection Time */}

              <Text style={styles.inputLabel}>
                Preferred Inspection Time *
              </Text>

              <View style={styles.inputWithIcon}>
                <Ionicons
                  name="time-outline"
                  size={19}
                  color="#6B7280"
                />

                <TextInput
                  style={styles.iconInput}
                  placeholder="HH:MM (e.g. 10:30)"
                  placeholderTextColor="#9CA3AF"
                  value={form.time}
                  onChangeText={(value) =>
                    updateForm('time', value)
                  }
                  keyboardType="numbers-and-punctuation"
                  editable={!bookingLoading}
                />
              </View>

              {/* Additional Message */}

              <Text style={styles.inputLabel}>
                Additional Message
              </Text>

              <TextInput
                style={[
                  styles.input,
                  styles.messageInput,
                ]}
                placeholder="Any additional information or requests..."
                placeholderTextColor="#9CA3AF"
                value={form.message}
                onChangeText={(value) =>
                  updateForm('message', value)
                }
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                editable={!bookingLoading}
              />

              {/* Submit Button */}

              <TouchableOpacity
                style={[
                  styles.submitButton,
                  bookingLoading && styles.disabledButton,
                ]}
                onPress={handleBookInspection}
                disabled={bookingLoading}
                activeOpacity={0.8}
              >
                {bookingLoading ? (
                  <ActivityIndicator
                    color="#FFFFFF"
                    size="small"
                  />
                ) : (
                  <>
                    <Ionicons
                    name="calendar-clear-outline"
                      size={20}
                      color="#FFFFFF"
                    />

                    <Text style={styles.submitButtonText}>
                      Submit Inspection Request
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <Text style={styles.bookingDisclaimer}>
                Your inspection request will be subject to
                confirmation by our property team.
              </Text>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

// ==================================================
// STYLES
// ==================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 90,
    zIndex: 9,
  },

  headerContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop:
      Platform.OS === 'android'
        ? 34
        : 44,
    paddingBottom: 10,
    zIndex: 10,
  },

  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 3,
  },

  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
  },

  content: {
    flex: 1,
  },

  imageGallery: {
    position: 'relative',
  },

  propertyImage: {
    width,
    height: 300,
  },

  placeholderImage: {
    width,
    height: 300,
    backgroundColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },

  placeholderText: {
    color: '#9CA3AF',
    fontSize: 16,
    marginTop: 8,
  },

  imagePagination: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },

  paginationText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },

  infoSection: {
    padding: 20,
    paddingBottom: 40,
  },

  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },

  price: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#0096DC',
  },

  priceUsd: {
    fontSize: 16,
    fontWeight: '600',
    color: '#6B7280',
  },

  statusBadge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },

  statusText: {
    color: '#0096DC',
    fontSize: 12,
    fontWeight: '700',
  },

  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 8,
  },

  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 4,
  },

  locationText: {
    fontSize: 15,
    color: '#6B7280',
    flex: 1,
  },

  specs: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 16,
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    marginBottom: 24,
  },

  specItem: {
    alignItems: 'center',
  },

  specText: {
    fontSize: 14,
    color: '#374151',
    marginTop: 4,
    fontWeight: '600',
  },

  section: {
    marginBottom: 24,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 12,
  },

  description: {
    fontSize: 15,
    color: '#374151',
    lineHeight: 24,
    textAlign: 'justify',
  },

  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },

  detailLabel: {
    fontSize: 15,
    color: '#6B7280',
  },

  detailValue: {
    fontSize: 15,
    color: '#111827',
    fontWeight: '500',
    textTransform: 'capitalize',
  },

  agentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
  },

  agentAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#0096DC',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },

  agentAvatarText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },

  agentInfo: {
    flex: 1,
  },

  agentName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },

  agentRole: {
    fontSize: 14,
    color: '#6B7280',
    textTransform: 'capitalize',
  },

  agentContact: {
    fontSize: 13,
    color: '#0096DC',
    marginTop: 4,
  },

  footer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },

  footerContent: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
  },

  actionButton: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },

  primaryButton: {
    backgroundColor: '#0096DC',
    borderColor: '#0096DC',
  },

  secondaryButton: {
    backgroundColor: '#FFFFFF',
    borderColor: '#0096DC',
  },

  actionButtonText: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },

  loadingText: {
    marginTop: 16,
    color: '#6B7280',
  },

  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 20,
  },

  errorText: {
    fontSize: 16,
    color: '#EF4444',
    textAlign: 'center',
    marginVertical: 20,
  },

  backButton: {
    backgroundColor: '#0096DC',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 10,
  },

  retryButton: {
    backgroundColor: '#374151',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },

  backButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },

  // BOOKING MODAL

  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },

  modalBackdrop: {
    // WHERE MAJOR BUG CAME FROM IS THE USE OF ...StyleSheet.absoluteFillObject, INSTEAD OF THE ...StyleSheet.absoluteFill,
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },

  bookingModal: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: Platform.OS === 'ios' ? 30 : 20,
    maxHeight: '90%',
  },

  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },

  modalTitleContainer: {
    flex: 1,
    paddingRight: 10,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },

  modalSubtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 5,
  },

  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },

  selectedProperty: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    padding: 14,
    borderRadius: 10,
    marginBottom: 20,
    gap: 12,
  },

  selectedPropertyLabel: {
    fontSize: 12,
    color: '#6B7280',
  },

  selectedPropertyName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    marginTop: 3,
  },

  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 7,
    marginTop: 12,
  },

  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 9,
    paddingHorizontal: 13,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#FFFFFF',
  },

  inputWithIcon: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 9,
    paddingHorizontal: 13,
  },

  iconInput: {
    flex: 1,
    paddingVertical: 12,
    paddingLeft: 10,
    fontSize: 14,
    color: '#111827',
  },

  messageInput: {
    minHeight: 100,
    paddingTop: 12,
  },

  submitButton: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0096DC',
    borderRadius: 10,
    marginTop: 24,
    gap: 10,
  },

  disabledButton: {
    opacity: 0.6,
  },

  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  bookingDisclaimer: {
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 14,
    marginBottom: 10,
  },
});
