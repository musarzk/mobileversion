import api from './api';
import { CreateBookingPayload, BookingResponse, Booking, Property } from '../types';

/**
 * Service to handle booking / visit appointment operations
 */
export const bookingService = {
  /**
   * Submit a new appointment booking request
   */
  async createBooking(payload: CreateBookingPayload): Promise<BookingResponse> {
    try {
      const response = await api.post<BookingResponse>('/bookings', payload);
      return response.data;
    } catch (error: any) {
      if (error.response?.data) {
        return error.response.data;
      }
      throw error;
    }
  },

  /**
   * Fetch current user's booked appointments
   */
  async getUserBookings(): Promise<Booking[]> {
    const response = await api.get<{ success: boolean; bookings: Booking[] }>('/bookings/my-bookings');
    return response.data.bookings || [];
  },

  /**
   * Fetch available properties for dynamic dropdown selector
   */
  async getAvailableProperties(): Promise<Property[]> {
    try {
      const response = await api.get<{ success: boolean; properties: Property[] }>('/properties?limit=50');
      return response.data.properties || [];
    } catch (error) {
      console.warn('Failed to fetch available properties for booking:', error);
      return [];
    }
  },
};

export default bookingService;
