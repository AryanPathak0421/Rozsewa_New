const express = require('express');
const router = express.Router();
const { createTicket, getProviderTickets, getAllTickets, replyTicket, createPublicTicket, getTicket, addMessage, requestCall, updateCallRequest, updateTicketStatus } = require('../controllers/supportController');
const { protect, admin } = require('../middleware/authMiddleware');

router.post('/tickets', protect, createTicket);
router.get('/tickets', protect, getProviderTickets);
router.get('/admin/tickets', protect, admin, getAllTickets);
router.patch('/tickets/:id/reply', protect, admin, replyTicket);
// No login here, so each number and each visitor gets a few an hour.
const limitPer = require('../middleware/limitPer');
const HOUR = 60 * 60 * 1000;
const SLOW_DOWN = 'You have sent several requests already. Our team will contact you soon.';
router.post('/public-tickets',
    limitPer(req => String(req.body?.mobile || '').replace(/\D/g, '').slice(-10) || req.ip, 5, HOUR, SLOW_DOWN),
    limitPer(req => req.ip, 30, HOUR, SLOW_DOWN),
    createPublicTicket);
// One ticket: its conversation (Live Chat) and call request. Owner or admin.
router.get('/tickets/:id', protect, getTicket);
router.post('/tickets/:id/messages', protect, addMessage);
router.post('/tickets/:id/call-request', protect, requestCall);
router.patch('/tickets/:id/call-request', protect, updateCallRequest);
router.patch('/tickets/:id/status', protect, admin, updateTicketStatus);

module.exports = router;
