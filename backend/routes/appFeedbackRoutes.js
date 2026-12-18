const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { createAppFeedback } = require('../controllers/appFeedbackController');

// General feedback about RozSewa from a signed-in user (home page form).
router.post('/', protect, createAppFeedback);

module.exports = router;
