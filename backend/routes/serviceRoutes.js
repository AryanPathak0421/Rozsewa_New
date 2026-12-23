const express = require('express');
const router = express.Router();
const { getMyServices, createService, updateService, deleteService, createCombo, updateCombo, deleteCombo } = require('../controllers/serviceController');
const { protect } = require('../middleware/authMiddleware');

// A partner's own services, waiting for admin's approval
const ownServices = require('../controllers/serviceRequestController');
router.get('/requests', protect, ownServices.getMyServiceRequests);
router.post('/requests', protect, ownServices.createServiceRequest);
router.delete('/requests/:id', protect, ownServices.withdrawServiceRequest);

router.get('/', protect, getMyServices);
router.post('/', protect, createService);
router.put('/:id', protect, updateService);
router.delete('/:id', protect, deleteService);

// Combos
router.post('/combos', protect, createCombo);
router.put('/combos/:id', protect, updateCombo);
router.delete('/combos/:id', protect, deleteCombo);

module.exports = router;
