import express, { Request, Response } from 'express';
import { ObjectId } from 'mongodb';
import jwt from 'jsonwebtoken';
import { getCollection } from '../db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { sendBookingNotifications } from '../utils/email';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

// Optional Authentication helper: identifies authenticated user if token is provided,
// but safely allows guest bookings if no token is provided.
const optionalAuth = (req: AuthRequest, res: Response, next: () => void) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    req.user = {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role,
    };
    next();
  } catch (error) {
    // If an invalid token was explicitly supplied, reject to prevent spoofed/expired sessions
    return res.status(401).json({ success: false, error: 'Session expired or invalid. Please sign in again.' });
  }
};

/**
 * POST /api/bookings
 * Create an appointment to visit/inspect a property.
 * Supports both authenticated users and guest visitors.
 */
router.post('/', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const {
      propertyId,
      name,
      userName,
      email,
      userEmail,
      phone,
      userPhone,
      date,
      visitDate: vDate,
      time,
      visitTime: vTime,
      notes,
    } = req.body;

    // 1. Resolve normalized fields
    const resolvedName = (name || userName || '').trim();
    const resolvedEmail = (email || userEmail || '').trim().toLowerCase();
    const resolvedPhone = (phone || userPhone || '').trim();
    const resolvedDate = (date || vDate || '').trim();
    const resolvedTime = (time || vTime || '').trim();
    const resolvedNotes = (notes || '').trim();

    // 2. Server-side Validations
    if (!propertyId || typeof propertyId !== 'string') {
      return res.status(400).json({ success: false, error: 'A valid propertyId is required.' });
    }

    if (!resolvedName || resolvedName.length < 2) {
      return res.status(400).json({ success: false, error: 'Please provide your full name (minimum 2 characters).' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!resolvedEmail || !emailRegex.test(resolvedEmail)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }

    // Phone validation: allow digits, optional leading +, spaces, parentheses, dashes (min 7 digits)
    const phoneClean = resolvedPhone.replace(/[\s\-\(\)]/g, '');
    const phoneRegex = /^\+?[0-9]{7,15}$/;
    if (!resolvedPhone || !phoneRegex.test(phoneClean)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid phone number (e.g. 08012345678 or +234...).' });
    }

    // Date validation
    if (!resolvedDate) {
      return res.status(400).json({ success: false, error: 'Please select a visit date.' });
    }

    const parsedDate = new Date(`${resolvedDate}T00:00:00`);
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({ success: false, error: 'Invalid date format. Expected YYYY-MM-DD.' });
    }

    // Prevent past dates (allow today and future)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (parsedDate < today) {
      return res.status(400).json({ success: false, error: 'Selected visit date cannot be in the past.' });
    }

    // Time validation
    if (!resolvedTime) {
      return res.status(400).json({ success: false, error: 'Please select an inspection time slot.' });
    }

    // 3. Verify Property Existence in Database
    const propertiesCollection = await getCollection('properties');
    let propertyQuery: any;
    try {
      propertyQuery = { _id: new ObjectId(propertyId) };
    } catch {
      propertyQuery = { _id: propertyId };
    }

    const property = await propertiesCollection.findOne(propertyQuery);
    if (!property) {
      return res.status(404).json({ success: false, error: 'Property not found or is no longer available.' });
    }

    // Check if property is in an eligible status
    if (property.status === 'sold' || property.status === 'suspended') {
      return res.status(400).json({
        success: false,
        error: `This property is currently ${property.status} and cannot be booked for inspection.`,
      });
    }

    // 4. Check for double-booking conflict on the same property and time slot
    const bookingsCollection = await getCollection('bookings');
    const existingConflict = await bookingsCollection.findOne({
      propertyId: String(property._id),
      $or: [{ date: resolvedDate }, { visitDate: resolvedDate }],
      $and: [
        { $or: [{ time: resolvedTime }, { visitTime: resolvedTime }] },
        { status: { $nin: ['cancelled', 'rejected'] } },
      ],
    });

    if (existingConflict) {
      return res.status(409).json({
        success: false,
        error: 'This inspection time slot is already booked for this property. Please choose another time or date.',
      });
    }

    // 5. Construct Dashboard-Compatible Document
    // Maintains both naming conventions so admin dashboards and mobile services share a single source of truth.
    const userId = req.user?.userId || 'guest';
    const now = new Date();

    const bookingDocument = {
      propertyId: String(property._id),
      propertyTitle: property.title || 'Property',
      propertyLocation: property.location || property.address || '',
      propertyPrice: property.price || 0,
      name: resolvedName,
      userName: resolvedName,
      email: resolvedEmail,
      userEmail: resolvedEmail,
      phone: resolvedPhone,
      userPhone: resolvedPhone,
      date: resolvedDate,
      visitDate: resolvedDate,
      time: resolvedTime,
      visitTime: resolvedTime,
      notes: resolvedNotes,
      status: 'pending',
      userId: userId,
      createdAt: now,
      updatedAt: now,
    };

    const insertResult = await bookingsCollection.insertOne(bookingDocument);
    const bookingId = insertResult.insertedId.toString();

    // 6. Asynchronous Email Notification (non-blocking)
    sendBookingNotifications({
      bookingId,
      propertyTitle: bookingDocument.propertyTitle,
      propertyLocation: bookingDocument.propertyLocation,
      propertyPrice: bookingDocument.propertyPrice,
      visitDate: resolvedDate,
      visitTime: resolvedTime,
      clientName: resolvedName,
      clientEmail: resolvedEmail,
      clientPhone: resolvedPhone,
      notes: resolvedNotes,
    }).catch((err) => console.error('Failed to trigger booking emails:', err));

    // 7. Success Response
    return res.status(201).json({
      success: true,
      message: 'Appointment request submitted successfully!',
      booking: {
        id: bookingId,
        bookingRef: bookingId.slice(-6).toUpperCase(),
        propertyId: String(property._id),
        propertyTitle: bookingDocument.propertyTitle,
        propertyLocation: bookingDocument.propertyLocation,
        date: resolvedDate,
        time: resolvedTime,
        clientName: resolvedName,
        clientEmail: resolvedEmail,
        clientPhone: resolvedPhone,
        status: 'pending',
        createdAt: now.toISOString(),
      },
    });
  } catch (error: any) {
    console.error('Error creating booking:', error);
    return res.status(500).json({
      success: false,
      error: 'An unexpected server error occurred while processing your booking. Please try again.',
    });
  }
});

/**
 * GET /api/bookings/my-bookings
 * Get all bookings scheduled by the currently authenticated user.
 */
router.get('/my-bookings', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const bookingsCollection = await getCollection('bookings');
    const userBookings = await bookingsCollection
      .find({ userId: req.user!.userId })
      .sort({ createdAt: -1 })
      .toArray();

    return res.json({
      success: true,
      bookings: userBookings,
    });
  } catch (error: any) {
    console.error('Error fetching user bookings:', error);
    return res.status(500).json({ success: false, error: 'Failed to retrieve your bookings.' });
  }
});

/**
 * GET /api/bookings/:id
 * Retrieve specific booking details by ID
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    let query: any;
    try {
      query = { _id: new ObjectId(id) };
    } catch {
      query = { _id: id };
    }

    const bookingsCollection = await getCollection('bookings');
    const booking = await bookingsCollection.findOne(query);

    if (!booking) {
      return res.status(404).json({ success: false, error: 'Booking not found.' });
    }

    return res.json({
      success: true,
      booking,
    });
  } catch (error: any) {
    console.error('Error fetching booking details:', error);
    return res.status(500).json({ success: false, error: 'Failed to retrieve booking.' });
  }
});

export default router;
