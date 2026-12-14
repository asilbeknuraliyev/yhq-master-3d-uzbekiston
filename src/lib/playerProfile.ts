export interface PlayerProfile {
  playerId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  createdAt: string;
}

const PROFILE_STORAGE_KEY = 'yhq_player_profile_v1';

export function sanitizePersonName(raw: string): string {
  return raw
    .replace(/[^A-Za-zÀ-ÿА-Яа-яЁёЎўҚқҒғҲҳ'‘’ʼ`\-\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28);
}

export function detectDeviceAndBrowser(): { deviceType: 'Mobil' | 'Kompyuter' | 'Planshet'; browser: string } {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  let deviceType: 'Mobil' | 'Kompyuter' | 'Planshet' = 'Kompyuter';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    deviceType = 'Planshet';
  } else if (/Mobile|iPhone|iPod|Android|webOS|BlackBerry|IEMobile/i.test(ua)) {
    deviceType = 'Mobil';
  }

  let browser = 'Boshqa';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  return { deviceType, browser };
}

function generateUuid(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // Fallback below
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function loadPlayerProfile(): PlayerProfile | null {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const firstName = sanitizePersonName(parsed.firstName ?? '');
    const lastName = sanitizePersonName(parsed.lastName ?? '');
    const playerId = typeof parsed.playerId === 'string' && parsed.playerId.length >= 6 ? parsed.playerId : '';
    if (!playerId || firstName.length < 2 || lastName.length < 2) return null;
    return {
      playerId,
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function savePlayerProfile(
  rawFirstName: string,
  rawLastName: string,
  existing?: PlayerProfile | null
): PlayerProfile | null {
  const firstName = sanitizePersonName(rawFirstName);
  const lastName = sanitizePersonName(rawLastName);
  if (firstName.length < 2 || lastName.length < 2) return null;

  const profile: PlayerProfile = {
    playerId: existing?.playerId || generateUuid(),
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    createdAt: existing?.createdAt || new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }

  return profile;
}
