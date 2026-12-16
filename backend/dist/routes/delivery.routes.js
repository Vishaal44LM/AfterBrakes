"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const handover_1 = require("../utils/handover");
const dealer_routes_1 = require("./dealer.routes");
const router = (0, express_1.Router)();
// Known dealer locations for fallback/lookup
const DEALER_COORDINATES = {
    d1: { lat: 13.0418, lng: 80.2341 }, // T Nagar, Chennai
    d2: { lat: 13.0850, lng: 80.2101 }, // Anna Nagar, Chennai
};
router.post('/validate', (req, res) => {
    const { customerLat, customerLng, deliveryLat = customerLat, deliveryLng = customerLng, pickupLat, pickupLng, dealerId, dealerLat, dealerLng } = req.body;
    if (req.body.vehicleType === 'bike' && !(0, handover_1.fullDayBikeRental)(req.body, req.body.isHourly)) {
        return res.json({ success: true, eligible: false, fee: 0, maxDistanceKm: 2, distanceKm: null,
            message: 'Bike delivery requires a rental of at least 24 hours.' });
    }
    const validCoordinate = (value, limit) => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) && Math.abs(Number(value)) <= limit;
    // Validate delivery coordinates
    if (!validCoordinate(deliveryLat, 90) || !validCoordinate(deliveryLng, 180)) {
        return res.status(400).json({
            success: false,
            eligible: false,
            distanceKm: null,
            deliveryDistanceKm: null,
            pickupDistanceKm: null,
            fee: 0,
            message: 'Select a delivery location to check availability.'
        });
    }
    let targetDealerLat = dealerLat;
    let targetDealerLng = dealerLng;
    if ((targetDealerLat === undefined || targetDealerLng === undefined) && dealerId) {
        const cleanDealerId = String(dealerId);
        const known = DEALER_COORDINATES[cleanDealerId] || dealer_routes_1.memoryDealers.get(cleanDealerId);
        if (known) {
            targetDealerLat = 'latitude' in known ? known.latitude : known.lat;
            targetDealerLng = 'longitude' in known ? known.longitude : known.lng;
        }
    }
    if (!validCoordinate(targetDealerLat, 90) || !validCoordinate(targetDealerLng, 180)) {
        return res.status(400).json({
            success: false,
            eligible: false,
            distanceKm: null,
            deliveryDistanceKm: null,
            pickupDistanceKm: null,
            fee: 0,
            message: 'Dealer coordinates unavailable.'
        });
    }
    // Calculate delivery distance
    const deliveryDistanceKm = (0, handover_1.calculateDistanceKm)(Number(deliveryLat), Number(deliveryLng), Number(targetDealerLat), Number(targetDealerLng));
    // If pickup location is provided, calculate pickup distance; otherwise default to same as delivery
    const separatePickup = (pickupLat !== undefined && pickupLat !== null && pickupLat !== '') || (pickupLng !== undefined && pickupLng !== null && pickupLng !== '');
    if (separatePickup && (!validCoordinate(pickupLat, 90) || !validCoordinate(pickupLng, 180))) {
        return res.status(400).json({ success: false, eligible: false, fee: 0, message: 'Select a valid return pickup location.' });
    }
    const actualPickupLat = Number(separatePickup ? pickupLat : deliveryLat);
    const actualPickupLng = Number(separatePickup ? pickupLng : deliveryLng);
    const pickupDistanceKm = (0, handover_1.calculateDistanceKm)(actualPickupLat, actualPickupLng, Number(targetDealerLat), Number(targetDealerLng));
    const { radiusKm: maxDistanceKm, fee: serviceFee } = (0, handover_1.deliveryTerms)(req.body.vehicleType);
    const deliveryEligible = deliveryDistanceKm <= maxDistanceKm;
    const pickupEligible = pickupDistanceKm <= maxDistanceKm;
    const eligible = deliveryEligible && pickupEligible;
    const fee = eligible ? serviceFee : 0;
    let message = `Available within ${maxDistanceKm} km of dealer.`;
    if (!deliveryEligible && !pickupEligible) {
        message = `Exceeds ${maxDistanceKm} km limit (${deliveryDistanceKm.toFixed(1)} km)`;
    }
    else if (!deliveryEligible) {
        message = `Delivery exceeds ${maxDistanceKm} km limit (${deliveryDistanceKm.toFixed(1)} km)`;
    }
    else if (!pickupEligible) {
        message = `Return exceeds ${maxDistanceKm} km limit (${pickupDistanceKm.toFixed(1)} km)`;
    }
    return res.json({
        success: true,
        eligible,
        distanceKm: Math.max(deliveryDistanceKm, pickupDistanceKm),
        deliveryDistanceKm,
        pickupDistanceKm,
        deliveryEligible,
        pickupEligible,
        maxDistanceKm,
        fee,
        message
    });
});
exports.default = router;
