export interface User {
  _id: string;
  name: string;
  email: string;
  role: 'user' | 'agent' | 'admin' | 'investor';
  avatar?: string;
  phone?: string;
  createdAt: string;
}

export interface AuthResponse {
  success: boolean;
  token?: string;
  user?: User;
  message?: string;
}

export interface Property {
  _id: string;
  title: string;
  description: string;
  price: number;
  priceUsd?: number | null;
  listingType: "sale" | "rent";
  location: string;
  address?: string;
  type: "residential" | "commercial" | "land";
  propertyType?: string;
  beds?: number;
  bedrooms?: number;
  baths?: number;
  bathrooms?: number;
  sqft?: number;
  yearBuilt?: number;
  images: string[];
  ownerId: string;
  agentId?: string;
  status: "pending" | "approved" | "rejected" | "suspended" | "sold";
  verified?: boolean;
  approvedAt?: string | Date; // Allow string for JSON response
  approvedBy?: string;
  rejectionReason?: string;
  amenities: string[];
  contact: {
    name: string;
    email: string;
    phone: string;
  };
  views: number;
  favorites: number;
  createdAt: string | Date;
  updatedAt: string | Date;
  
  // Legacy fields (optional support if needed, but schema is strict now)
  agent?: User; // Keeping agent for compatibility with existing UI that uses property.agent
  // New field to control booking method
  whatsappEnabled?: boolean;
}

export interface ApiError {
  message: string;
  status: number;
}

export interface Booking {
  _id?: string;
  id?: string;
  bookingRef?: string;
  propertyId: string;
  propertyTitle: string;
  propertyLocation?: string;
  propertyPrice?: number;
  name: string;
  userName?: string;
  email: string;
  userEmail?: string;
  phone: string;
  userPhone?: string;
  date: string;
  visitDate?: string;
  time: string;
  visitTime?: string;
  notes?: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  userId?: string;
  createdAt: string | Date;
  updatedAt?: string | Date;
}

export interface CreateBookingPayload {
  propertyId: string;
  name: string;
  email: string;
  phone: string;
  date: string;
  time: string;
  notes?: string;
}

export interface BookingResponse {
  success: boolean;
  message?: string;
  error?: string;
  booking?: Booking;
}
