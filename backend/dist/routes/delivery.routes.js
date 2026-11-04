"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateDistanceKm = calculateDistanceKm;
const express_1 = require("express");
const router = (0, express_1.Router)();
// Haversine distance formula in kilometers
function calculateDistanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth's radius in km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 10) / 10;
}
// Known dealer locations for fallback/lookup
const DEALER_COORDINATES = {
    d1: { lat: 13.0418, lng: 80.2341 }, // T Nagar, Chennai
    d2: { lat: 13.0850, lng: 80.2101 }, // Anna Nagar, Chennai
};
router.post('/validate', (req, res) => {
    const { customerLat, customerLng, deliveryLat = customerLat, deliveryLng = customerLng, pickupLat, pickupLng, dealerId, dealerLat, dealerLng } = req.body;
    // Validate delivery coordinates
    if (deliveryLat === undefined || deliveryLng === undefined || isNaN(Number(deliveryLat)) || isNaN(Number(deliveryLng))) {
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
        const known = DEALER_COORDINATES[dealerId];
        if (known) {
            targetDealerLat = known.lat;
            targetDealerLng = known.lng;
        }
    }
    if (targetDealerLat === undefined || targetDealerLng === undefined || isNaN(Number(targetDealerLat)) || isNaN(Number(targetDealerLng))) {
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
    const deliveryDistanceKm = calculateDistanceKm(Number(deliveryLat), Number(deliveryLng), Number(targetDealerLat), Number(targetDealerLng));
    // If pickup location is provided, calculate pickup distance; otherwise default to same as delivery
    const actualPickupLat = pickupLat !== undefined && !isNaN(Number(pickupLat)) ? Number(pickupLat) : Number(deliveryLat);
    const actualPickupLng = pickupLng !== undefined && !isNaN(Number(pickupLng)) ? Number(pickupLng) : Number(deliveryLng);
    const pickupDistanceKm = calculateDistanceKm(actualPickupLat, actualPickupLng, Number(targetDealerLat), Number(targetDealerLng));
    const deliveryEligible = deliveryDistanceKm <= 5.0;
    const pickupEligible = pickupDistanceKm <= 5.0;
    const eligible = deliveryEligible && pickupEligible;
    const maxDistanceKm = 5.0;
    const fee = eligible ? 350 : 0;
    let message = 'Available within 5 km of dealer.';
    if (!deliveryEligible && !pickupEligible) {
        message = `Exceeds 5 km limit (${deliveryDistanceKm} km)`;
    }
    else if (!deliveryEligible) {
        message = `Delivery exceeds 5 km limit (${deliveryDistanceKm} km)`;
    }
    else if (!pickupEligible) {
        message = `Return exceeds 5 km limit (${pickupDistanceKm} km)`;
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
