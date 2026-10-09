"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_controller_1 = require("../controllers/auth.controller");
const router = (0, express_1.Router)();
router.post('/send-otp', auth_controller_1.requestOTP);
router.post('/verify-otp', auth_controller_1.verifyOTP);
// Google OAuth stub
router.get('/google', (req, res) => {
    res.status(501).json({ message: 'Google Auth not fully implemented yet' });
});
exports.default = router;
