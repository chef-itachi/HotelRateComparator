import { Router } from 'express';
import { searchHotelsController } from '../controllers/hotelController';
import { mockSupplierAHandler } from '../suppliers/supplierA';
import { mockSupplierBHandler } from '../suppliers/supplierB';

const router = Router();

router.get('/api/search-hotels', searchHotelsController);
router.post('/api/search-hotels', searchHotelsController);

// Mock external supplier endpoints
router.get('/supplierA/hotels', mockSupplierAHandler);
router.get('/supplierB/hotels', mockSupplierBHandler);

export default router;
