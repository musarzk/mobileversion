import express from 'express';
import { getCollection } from '../db';
import { ObjectId } from 'mongodb';
import { authenticate, AuthRequest } from '../middleware/auth';
import multer from 'multer';
import { uploadToCloudinary } from '../utils/cloudinary';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// Get Properties (with filtering and pagination)
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 10, listingType, propertyType, minPrice, maxPrice, location, category, beds, baths } = req.query;
    console.log('🔍 DEBUG: Server received query params:', JSON.stringify(req.query, null, 2));

    const properties = await getCollection('properties');

    // Start with status filter - Support both approved and active
    const query: any = {
      status: { $in: ['active', 'approved'] }
    };

    // We will build an array of conditions to AND together
    const andConditions: any[] = [];

    // 1. Listing Type - Case-insensitive regex for reliability
    if (listingType) {
      andConditions.push({ listingType: { $regex: `^${listingType}$`, $options: 'i' } });
    }

    // 2. Property Type / Category
    const typeValue = (propertyType || category) as string;
    if (typeValue && typeValue !== 'All') {
      andConditions.push({
        $or: [
          { propertyType: { $regex: typeValue, $options: 'i' } },
          { type: { $regex: typeValue, $options: 'i' } }
        ]
      });
    }

    // 3. Location & Address Search
    if (location) {
      andConditions.push({
        $or: [
          { location: { $regex: location as string, $options: 'i' } },
          { address: { $regex: location as string, $options: 'i' } },
          { title: { $regex: location as string, $options: 'i' } }
        ]
      });
    }

    // 4. Price
    if (minPrice || maxPrice) {
      const priceQuery: any = {};
      const min = parseInt(minPrice as string);
      const max = parseInt(maxPrice as string);
      if (!isNaN(min)) priceQuery.$gte = min;
      if (!isNaN(max)) priceQuery.$lte = max;
      if (Object.keys(priceQuery).length > 0) {
        andConditions.push({ price: priceQuery });
      }
    }

    // 5. Beds (Schema can be 'beds' or 'bedrooms')
    if (beds) {
      const val = parseInt(beds as string);
      if (!isNaN(val)) {
        andConditions.push({
          $or: [
            { beds: { $gte: val } },
            { bedrooms: { $gte: val } }
          ]
        });
      }
    }

    // 6. Baths (Schema can be 'baths' or 'bathrooms')
    if (baths) {
      const val = parseInt(baths as string);
      if (!isNaN(val)) {
        andConditions.push({
          $or: [
            { baths: { $gte: val } },
            { bathrooms: { $gte: val } }
          ]
        });
      }
    }

    // Combine all conditions
    if (andConditions.length > 0) {
      query.$and = andConditions;
    }

    console.log('🔍 DEBUG: Final MongoDB Query:', JSON.stringify(query, null, 2));

    const skip = (Number(page) - 1) * Number(limit);
    
    // Optimization: Use projection to skip large fields not needed for the listing cards
    const results = await properties.find(query)
      .project({
        description: 0,
        amenities: 0,
        contact: 0,
        agent: 0,
        views: 0,
        favorites: 0
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .toArray();

    // Set cache control for 5 minutes
    res.setHeader('Cache-Control', 'public, max-age=300');
    
    res.json({
      success: true,
      properties: results,
      page: Number(page),
    });
  } catch (error) {
    console.error('Fetch properties error:', error);
    res.status(500).json({ error: 'Failed to fetch properties' });
  }
});

// Get Single Property
router.get('/:id', async (req, res) => {
  try {
    const properties = await getCollection('properties');
    const property = await properties.findOne({ _id: new ObjectId(req.params.id) });
    if (!property) {
      return res.status(404).json({ error: 'Property not found' });
    }
    res.json({ success: true, property });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch property' });
  }
});

// Create Property (requires auth)
router.post('/', authenticate, upload.array('images'), async (req: AuthRequest, res) => {
  try {
    const properties = await getCollection('properties');
    const users = await getCollection('users');

    const agent = await users.findOne({ _id: new ObjectId(req.user!.userId) });

    let images: string[] = [];

    // Handle files from multer if any
    if (req.files && Array.isArray(req.files)) {
      const uploadPromises = (req.files as any[]).map(file => {
        const b64 = Buffer.from(file.buffer).toString('base64');
        const dataURI = `data:${file.mimetype};base64,${b64}`;
        return uploadToCloudinary(dataURI, 'dwelas/properties');
      });
      images = await Promise.all(uploadPromises);
    }
    // Handle base64 strings in body if any
    else if (req.body.images && Array.isArray(req.body.images)) {
      const uploadPromises = req.body.images.map((img: string) => {
        if (img.startsWith('http')) return img;
        return uploadToCloudinary(img, 'dwelas/properties');
      });
      images = await Promise.all(uploadPromises);
    }

    const newProperty = {
      ...req.body,
      price: parseInt(req.body.price),
      bedrooms: parseInt(req.body.bedrooms) || 0,
      bathrooms: parseInt(req.body.bathrooms) || 0,
      sqft: parseInt(req.body.sqft) || 0,
      yearBuilt: req.body.yearBuilt ? parseInt(req.body.yearBuilt) : undefined,
      images,
      agent: {
        _id: agent!._id,
        name: agent!.name,
        email: agent!.email,
      },
      verified: false,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await properties.insertOne(newProperty);
    res.status(201).json({ success: true, propertyId: result.insertedId });
  } catch (error) {
    console.error('Create property error:', error);
    res.status(500).json({ error: 'Failed to create property' });
  }
});

// Approve Property (Admin only)
router.put('/approval/:id', authenticate, async (req: AuthRequest, res) => {
  if (req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  try {
    const properties = await getCollection('properties');
    const { verified } = req.body;

    await properties.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { verified, updatedAt: new Date() } }
    );

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update property status' });
  }
});

export default router;
