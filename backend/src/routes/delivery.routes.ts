import { Router, Request, Response } from 'express';

const router = Router();

// Haversine distance formula in kilometers
export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

// Known dealer locations for fallback/lookup
const DEALER_COORDINATES: Record<string, { lat: number; lng: number }> = {
  d1: { lat: 13.0418, lng: 80.2341 }, // T Nagar, Chennai
  d2: { lat: 13.0850, lng: 80.2101 }, // Anna Nagar, Chennai
};

router.post('/validate', (req: Request, res: Response) => {
  const { 
    customerLat, 
    customerLng, 
    deliveryLat = customerLat, 
    deliveryLng = customerLng,
    pickupLat,
    pickupLng,
    dealerId, 
    dealerLat, 
    dealerLng 
  } = req.body;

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
  const deliveryDistanceKm = calculateDistanceKm(
    Number(deliveryLat),
    Number(deliveryLng),
    Number(targetDealerLat),
    Number(targetDealerLng)
  );

  // If pickup location is provided, calculate pickup distance; otherwise default to same as delivery
  const actualPickupLat = pickupLat !== undefined && !isNaN(Number(pickupLat)) ? Number(pickupLat) : Number(deliveryLat);
  const actualPickupLng = pickupLng !== undefined && !isNaN(Number(pickupLng)) ? Number(pickupLng) : Number(deliveryLng);

  const pickupDistanceKm = calculateDistanceKm(
    actualPickupLat,
    actualPickupLng,
    Number(targetDealerLat),
    Number(targetDealerLng)
  );

  const deliveryEligible = deliveryDistanceKm <= 5.0;
  const pickupEligible = pickupDistanceKm <= 5.0;
  const eligible = deliveryEligible && pickupEligible;
  const maxDistanceKm = 5.0;
  const fee = eligible ? 350 : 0;

  let message = 'Delivery & Pickup Available within 0–5 km of the rental dealer.';
  if (!deliveryEligible && !pickupEligible) {
    message = `Range exceeded: Both delivery (${deliveryDistanceKm} km) and return pickup (${pickupDistanceKm} km) are more than 5 km from dealer.`;
  } else if (!deliveryEligible) {
    message = `Range exceeded: Delivery location is ${deliveryDistanceKm} km from dealer (more than 5 km).`;
  } else if (!pickupEligible) {
    message = `Range exceeded: Return pickup location is ${pickupDistanceKm} km from dealer (more than 5 km).`;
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

export default router;
