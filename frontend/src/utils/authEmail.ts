import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

/**
 * Validates whether an email string is a genuine email address.
 * Rejects fake auto-generated emails like *@afterbrakes.com or *@example.com.
 */
export function isValidEmail(email?: any): email is string {
  if (!email || typeof email !== 'string') return false;
  const trimmed = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return false;
  // Reject fake placeholder domains
  if (trimmed.endsWith('@afterbrakes.com') || trimmed.endsWith('@example.com')) {
    return false;
  }
  return true;
}

/**
 * Clean up any legacy fake emails that might have been stored in previous sessions
 */
export function cleanupLegacyFakeEmails() {
  try {
    const authEmail = localStorage.getItem('auth_email');
    if (authEmail && authEmail.toLowerCase().includes('@afterbrakes.com')) {
      localStorage.removeItem('auth_email');
    }

    const userRaw = localStorage.getItem('user');
    if (userRaw) {
      const user = JSON.parse(userRaw);
      if (user?.email && user.email.toLowerCase().includes('@afterbrakes.com')) {
        delete user.email;
        localStorage.setItem('user', JSON.stringify(user));
      }
    }

    const profileRaw = localStorage.getItem('ab_user_profile');
    if (profileRaw) {
      const profile = JSON.parse(profileRaw);
      if (profile?.email && profile.email.toLowerCase().includes('@afterbrakes.com')) {
        delete profile.email;
        localStorage.setItem('ab_user_profile', JSON.stringify(profile));
      }
    }

    const dealerRaw = localStorage.getItem('ab_dealer_profile');
    if (dealerRaw) {
      const dealer = JSON.parse(dealerRaw);
      if (dealer?.email && dealer.email.toLowerCase().includes('@afterbrakes.com')) {
        delete dealer.email;
        localStorage.setItem('ab_dealer_profile', JSON.stringify(dealer));
      }
    }

    const bookingsRaw = localStorage.getItem('ab_bookings');
    if (bookingsRaw) {
      const bookings = JSON.parse(bookingsRaw);
      if (Array.isArray(bookings)) {
        let changed = false;
        bookings.forEach((b: any) => {
          if (b.customerEmail && b.customerEmail.toLowerCase().includes('@afterbrakes.com')) {
            delete b.customerEmail;
            changed = true;
          }
          if (b.renterEmail && b.renterEmail.toLowerCase().includes('@afterbrakes.com')) {
            delete b.renterEmail;
            changed = true;
          }
        });
        if (changed) {
          localStorage.setItem('ab_bookings', JSON.stringify(bookings));
        }
      }
    }
  } catch {}
}

/**
 * Synchronously retrieves the customer's or dealer's authentic logged-in email.
 */
export function getAuthenticatedCustomerEmail(booking?: any): string | null {
  cleanupLegacyFakeEmails();

  // 1. Check explicit authentication email saved during OTP or Google Auth
  const authEmail = localStorage.getItem('auth_email');
  if (isValidEmail(authEmail)) {
    return authEmail.trim();
  }

  // 2. Check authenticated user object in localStorage
  try {
    const userRaw = localStorage.getItem('user');
    if (userRaw) {
      const user = JSON.parse(userRaw);
      if (isValidEmail(user?.email)) {
        return user.email.trim();
      }
    }
  } catch {}

  // 3. Decode JWT auth token payload
  try {
    const token = localStorage.getItem('token');
    if (token && token.includes('.')) {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (isValidEmail(payload?.email)) {
        return payload.email.trim();
      }
    }
  } catch {}

  // 4. Check dealer profile email if user is a dealer
  try {
    const dealerRaw = localStorage.getItem('ab_dealer_profile');
    if (dealerRaw) {
      const dealer = JSON.parse(dealerRaw);
      if (isValidEmail(dealer?.email)) {
        return dealer.email.trim();
      }
    }
  } catch {}

  // 5. Check user profile stored in localStorage
  try {
    const profileRaw = localStorage.getItem('ab_user_profile');
    if (profileRaw) {
      const profile = JSON.parse(profileRaw);
      if (isValidEmail(profile?.email)) {
        return profile.email.trim();
      }
    }
  } catch {}

  // 6. Check direct booking properties
  if (isValidEmail(booking?.customerEmail)) {
    return booking.customerEmail.trim();
  }
  if (isValidEmail(booking?.renterEmail)) {
    return booking.renterEmail.trim();
  }

  return null;
}

/**
 * Asynchronously verifies and retrieves the customer's or dealer's authentic logged-in email.
 * If not present in local credentials, queries the backend session (/api/auth/me or /api/dealer/me).
 * If the user has not logged in with an email in this session, prompts for their genuine email once
 * and securely saves it so future 1-click invoice sends work seamlessly.
 */
export async function fetchAuthenticatedCustomerEmail(booking?: any): Promise<string | null> {
  const syncEmail = getAuthenticatedCustomerEmail(booking);
  if (syncEmail) {
    return syncEmail;
  }

  // Check backend /api/auth/me with active session token
  const token = localStorage.getItem('token');
  if (token) {
    try {
      const res = await axios.get(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (isValidEmail(res.data?.email)) {
        const verified = res.data.email.trim();
        localStorage.setItem('auth_email', verified);
        try {
          const existingUser = JSON.parse(localStorage.getItem('user') || '{}');
          localStorage.setItem('user', JSON.stringify({ ...existingUser, email: verified }));
        } catch {}
        return verified;
      }
    } catch {}
  }

  // Check backend /api/dealer/me if user is a dealer
  try {
    const dealerRes = await axios.get(`${API_URL}/dealer/me`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });
    if (dealerRes.data?.dealer?.email && isValidEmail(dealerRes.data.dealer.email)) {
      const verified = dealerRes.data.dealer.email.trim();
      localStorage.setItem('auth_email', verified);
      return verified;
    }
  } catch {}

  // If no logged-in email exists in session, prompt the user for their genuine email
  const userEnteredEmail = window.prompt(
    "Please enter your email address to receive your booking invoice:"
  );

  if (userEnteredEmail && isValidEmail(userEnteredEmail)) {
    const cleanEmail = userEnteredEmail.trim();
    localStorage.setItem('auth_email', cleanEmail);
    try {
      const existingUser = JSON.parse(localStorage.getItem('user') || '{}');
      localStorage.setItem('user', JSON.stringify({ ...existingUser, email: cleanEmail }));
    } catch {}
    return cleanEmail;
  }

  return null;
}
