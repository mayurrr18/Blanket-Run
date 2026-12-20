import crypto from 'node:crypto';
import type {
  AppNotification,
  CollectionCentre,
  ConcurrencyAuditEvent,
  Delivery,
  District,
  Donation,
  ProofOfDelivery,
  ShelterRequest,
  UserRole,
} from '../src/types';

export function buildProofOfDelivery(params: {
  deliveryId: string;
  donationId: string;
  quantity: number;
  shelterName: string;
  recipientName: string;
  conditionNote: string;
  deliveredAt: string;
  verifiedBy: string;
}): ProofOfDelivery {
  const canonical = `${params.deliveryId}|${params.donationId}|${params.quantity}|${params.shelterName}|${params.deliveredAt}`;
  const verificationHash = crypto.createHash('sha256').update(canonical).digest('hex');
  const shortHash = verificationHash.slice(0, 12).toUpperCase();
  return {
    recipientName: params.recipientName,
    conditionNote: params.conditionNote,
    deliveredAt: params.deliveredAt,
    verificationHash,
    qrPayload: `BR-POD|${params.deliveryId}|${params.quantity}|${shortHash}`,
    verifiedBy: params.verifiedBy,
  };
}

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  title: string;
  district: District;
  centreId?: string;
  avatarUrl?: string;
  initials: string;
}

export interface StoreSchema {
  users: StoredUser[];
  centres: CollectionCentre[];
  donations: Donation[];
  requests: ShelterRequest[];
  deliveries: Delivery[];
  concurrencyEvents: ConcurrencyAuditEvent[];
  notifications: AppNotification[];
  idempotencyCache: Record<string, { deliveryId: string; statusCode: number; createdAt: string }>;
  counters: {
    donation: number;
    request: number;
    delivery: number;
  };
}

export function hashPassword(password: string, existingSalt?: string): string {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

const DEMO_CREDENTIAL = 'Winter2026!';

function isoDaysAgo(days: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function createSeedStore(): StoreSchema {
  const users: StoredUser[] = [
    {
      id: 'USR-ADMIN',
      name: 'Ananya Sharma',
      email: 'admin@blanketrun.org',
      passwordHash: hashPassword(DEMO_CREDENTIAL),
      role: 'admin',
      title: 'Delhi NCR Operations Lead',
      district: 'Connaught Place',
      avatarUrl: '/src/assets/images/avatar_admin_elena_1797703159658.jpg',
      initials: 'AS',
    },
    {
      id: 'USR-CENTRE',
      name: 'Rohan Verma',
      email: 'centre@blanketrun.org',
      passwordHash: hashPassword(DEMO_CREDENTIAL),
      role: 'centre',
      title: 'Rohini Civic Depot Lead',
      district: 'Rohini',
      centreId: 'CTR-ROH',
      avatarUrl: '/src/assets/images/avatar_centre_marcus_1797703161121.jpg',
      initials: 'RV',
    },
    {
      id: 'USR-VOL-1',
      name: 'Priya Nair',
      email: 'volunteer@blanketrun.org',
      passwordHash: hashPassword(DEMO_CREDENTIAL),
      role: 'volunteer',
      title: 'Lead Courier Volunteer',
      district: 'Yamuna Bazaar',
      avatarUrl: '/src/assets/images/avatar_volunteer_priya_1797703158824.jpg',
      initials: 'PN',
    },
    {
      id: 'USR-DONOR',
      name: 'Vikram Mehta',
      email: 'donor@blanketrun.org',
      passwordHash: hashPassword(DEMO_CREDENTIAL),
      role: 'donor',
      title: 'Community Donor',
      district: 'Dwarka',
      avatarUrl: '/src/assets/images/avatar_donor_david_1797703159326.jpg',
      initials: 'VM',
    },
    {
      id: 'USR-VOL-2',
      name: 'Kabir Singh',
      email: 'kabir.singh@blanketrun.org',
      passwordHash: hashPassword(DEMO_CREDENTIAL),
      role: 'volunteer',
      title: 'Night Drive Volunteer',
      district: 'Noida Sec 18',
      initials: 'KS',
    },
    {
      id: 'USR-VOL-3',
      name: 'Meera Iyer',
      email: 'meera.iyer@blanketrun.org',
      passwordHash: hashPassword(DEMO_CREDENTIAL),
      role: 'volunteer',
      title: 'Weekend Dispatch Volunteer',
      district: 'Dwarka',
      initials: 'MI',
    },
  ];

  const centres: CollectionCentre[] = [
    {
      id: 'CTR-ROH',
      name: 'Rohini Civic Depot',
      district: 'Rohini',
      address: 'Sector 7 Community Hall, Outer Ring Rd, New Delhi',
      hours: '07:00 – 21:00 daily',
      capacity: 600,
      managerName: 'Rohan Verma',
    },
    {
      id: 'CTR-YAM',
      name: 'Yamuna Bazaar Hub',
      district: 'Yamuna Bazaar',
      address: '14 Ring Rd, Near Nigambodh Ghat, Delhi',
      hours: '06:30 – 22:00 daily',
      capacity: 450,
      managerName: 'Arjun Kulkarni',
    },
    {
      id: 'CTR-DWK',
      name: 'Dwarka Sec 10 Annex',
      district: 'Dwarka',
      address: 'Plot 8, Sector 10 Market, New Delhi',
      hours: '08:30 – 19:30 Tue–Sun',
      capacity: 380,
      managerName: 'Neha Deshmukh',
    },
    {
      id: 'CTR-NOI',
      name: 'Noida Sec 18 Warehouse',
      district: 'Noida Sec 18',
      address: 'B-22 Atta Market Logistics Lane, Noida',
      hours: '07:00 – 21:30 daily',
      capacity: 700,
      managerName: 'Siddharth Rao',
    },
  ];

  const donations: Donation[] = [
    {
      id: 'DON-2401',
      itemType: 'Blankets',
      description: 'Heavyweight virgin wool blankets (sealed bales of 10)',
      donorId: 'USR-DONOR',
      donorName: 'Vikram Mehta',
      centreId: 'CTR-ROH',
      totalQuantity: 80,
      availableQuantity: 42,
      reservedQuantity: 18,
      deliveredQuantity: 20,
      status: 'Partially Allocated',
      version: 4,
      createdAt: isoDaysAgo(9, 9, 15),
      updatedAt: isoDaysAgo(1, 14, 20),
      history: [
        {
          id: 'HIS-101',
          timestamp: isoDaysAgo(9, 9, 15),
          actor: 'Vikram Mehta',
          role: 'donor',
          action: 'Donation registered',
          deltaAvailable: 80,
          note: 'Initial pledge logged for Rohini Civic Depot intake.',
        },
        {
          id: 'HIS-102',
          timestamp: isoDaysAgo(7, 11, 0),
          actor: 'Rohan Verma',
          role: 'centre',
          action: 'Inspected and prepared',
          note: 'Moisture-checked and bundled in dry tarpaulin totes.',
        },
        {
          id: 'HIS-103',
          timestamp: isoDaysAgo(4, 15, 30),
          actor: 'Priya Nair',
          role: 'volunteer',
          action: 'Delivery completed',
          deltaAvailable: -20,
          note: '20 blankets delivered to Rohini Sector 3 Rain Basera (DEL-501).',
        },
        {
          id: 'HIS-104',
          timestamp: isoDaysAgo(1, 14, 20),
          actor: 'Kabir Singh',
          role: 'volunteer',
          action: 'Inventory reserved',
          deltaAvailable: -18,
          note: '18 blankets reserved for Yamuna Pushta Night Shelter (DEL-505).',
        },
      ],
    },
    {
      id: 'DON-2402',
      itemType: 'Winter Coats',
      description: 'Quilted winter jackets (mixed adult sizes M–XXL)',
      donorId: 'USR-DONOR',
      donorName: 'Ludhiana Woollen Co-op',
      centreId: 'CTR-YAM',
      totalQuantity: 60,
      availableQuantity: 35,
      reservedQuantity: 10,
      deliveredQuantity: 15,
      status: 'Partially Allocated',
      version: 3,
      createdAt: isoDaysAgo(8, 13, 0),
      updatedAt: isoDaysAgo(1, 9, 45),
      history: [
        {
          id: 'HIS-201',
          timestamp: isoDaysAgo(8, 13, 0),
          actor: 'Ludhiana Woollen Co-op',
          role: 'donor',
          action: 'Donation registered',
          deltaAvailable: 60,
          note: 'Surplus winter jacket batch unloaded at Yamuna Bazaar bay B.',
        },
        {
          id: 'HIS-202',
          timestamp: isoDaysAgo(3, 16, 10),
          actor: 'Meera Iyer',
          role: 'volunteer',
          action: 'Delivery completed',
          deltaAvailable: -15,
          note: 'Delivered to Yamuna Pushta Night Shelter (DEL-502).',
        },
      ],
    },
    {
      id: 'DON-2403',
      itemType: 'Thermal Kits',
      description: 'Foil emergency blankets, hand warmers, and woollen monkey caps',
      donorId: 'USR-DONOR',
      donorName: 'Vikram Mehta',
      centreId: 'CTR-DWK',
      totalQuantity: 120,
      availableQuantity: 76,
      reservedQuantity: 24,
      deliveredQuantity: 20,
      status: 'Partially Allocated',
      version: 3,
      createdAt: isoDaysAgo(6, 10, 30),
      updatedAt: isoDaysAgo(0, 11, 15),
      history: [
        {
          id: 'HIS-301',
          timestamp: isoDaysAgo(6, 10, 30),
          actor: 'Vikram Mehta',
          role: 'donor',
          action: 'Donation registered',
          deltaAvailable: 120,
          note: 'Assembled by Dwarka Sector 10 RWA winter drive.',
        },
      ],
    },
    {
      id: 'DON-2404',
      itemType: 'Sleeping Bags',
      description: 'Insulated cold-wave sleeping bags (0°C comfort rating)',
      donorId: 'USR-DONOR',
      donorName: 'Delhi Winter Relief Trust',
      centreId: 'CTR-NOI',
      totalQuantity: 40,
      availableQuantity: 10,
      reservedQuantity: 12,
      deliveredQuantity: 18,
      status: 'Partially Allocated',
      version: 5,
      createdAt: isoDaysAgo(10, 8, 40),
      updatedAt: isoDaysAgo(0, 8, 50),
      history: [
        {
          id: 'HIS-401',
          timestamp: isoDaysAgo(10, 8, 40),
          actor: 'Delhi Winter Relief Trust',
          role: 'donor',
          action: 'Donation registered',
          deltaAvailable: 40,
          note: 'Direct tempo delivery to Noida Sec 18 Warehouse.',
        },
      ],
    },
    {
      id: 'DON-2405',
      itemType: 'Blankets',
      description: 'Double-layer mink fleece blankets (new, washed & bagged)',
      donorId: 'USR-DONOR',
      donorName: 'Gurudwara Seva Collective',
      centreId: 'CTR-YAM',
      totalQuantity: 55,
      availableQuantity: 55,
      reservedQuantity: 0,
      deliveredQuantity: 0,
      status: 'Prepared',
      version: 2,
      createdAt: isoDaysAgo(3, 14, 10),
      updatedAt: isoDaysAgo(2, 10, 0),
      history: [
        {
          id: 'HIS-501',
          timestamp: isoDaysAgo(3, 14, 10),
          actor: 'Gurudwara Seva Collective',
          role: 'donor',
          action: 'Donation registered',
          deltaAvailable: 55,
          note: 'Ready for assignment to Yamuna Bazaar or Connaught Place shelters.',
        },
      ],
    },
    {
      id: 'DON-2406',
      itemType: 'Socks & Gloves',
      description: 'Woollen thermal socks and insulated knit gloves (pairs)',
      donorId: 'USR-DONOR',
      donorName: 'Vikram Mehta',
      centreId: 'CTR-ROH',
      totalQuantity: 150,
      availableQuantity: 98,
      reservedQuantity: 22,
      deliveredQuantity: 30,
      status: 'Partially Allocated',
      version: 3,
      createdAt: isoDaysAgo(5, 11, 20),
      updatedAt: isoDaysAgo(1, 17, 5),
      history: [
        {
          id: 'HIS-601',
          timestamp: isoDaysAgo(5, 11, 20),
          actor: 'Vikram Mehta',
          role: 'donor',
          action: 'Donation registered',
          deltaAvailable: 150,
          note: 'Sorted by size into labeled weatherproof crates.',
        },
      ],
    },
    {
      id: 'DON-2407',
      itemType: 'Blankets',
      description: 'Emergency wool-blend camp blankets (fresh intake batch)',
      donorId: 'USR-DONOR',
      donorName: 'Rotary Club Connaught Place',
      centreId: 'CTR-ROH',
      totalQuantity: 10,
      availableQuantity: 10,
      reservedQuantity: 0,
      deliveredQuantity: 0,
      status: 'Prepared',
      version: 1,
      createdAt: isoDaysAgo(1, 16, 0),
      updatedAt: isoDaysAgo(1, 16, 0),
      history: [
        {
          id: 'HIS-701',
          timestamp: isoDaysAgo(1, 16, 0),
          actor: 'Rotary Club Connaught Place',
          role: 'donor',
          action: 'Donation registered',
          deltaAvailable: 10,
          note: 'Small high-demand lot — ideal for concurrency reservation verification.',
        },
      ],
    },
    {
      id: 'DON-2408',
      itemType: 'Winter Coats',
      description: 'Children and youth insulated jackets (ages 6–14)',
      donorId: 'USR-DONOR',
      donorName: 'Dwarka Parents Welfare Forum',
      centreId: 'CTR-DWK',
      totalQuantity: 45,
      availableQuantity: 45,
      reservedQuantity: 0,
      deliveredQuantity: 0,
      status: 'Incoming',
      version: 1,
      createdAt: isoDaysAgo(0, 8, 15),
      updatedAt: isoDaysAgo(0, 8, 15),
      history: [
        {
          id: 'HIS-801',
          timestamp: isoDaysAgo(0, 8, 15),
          actor: 'Dwarka Parents Welfare Forum',
          role: 'donor',
          action: 'Donation registered',
          deltaAvailable: 45,
          note: 'Awaiting intake sorting at Dwarka Sec 10 Annex.',
        },
      ],
    },
    {
      id: 'DON-2409',
      itemType: 'Thermal Kits',
      description: 'Compact night-shift cold-wave kits with pocket warmers',
      donorId: 'USR-DONOR',
      donorName: 'Noida Tech Campus Drive',
      centreId: 'CTR-NOI',
      totalQuantity: 30,
      availableQuantity: 0,
      reservedQuantity: 0,
      deliveredQuantity: 30,
      status: 'Depleted',
      version: 2,
      createdAt: isoDaysAgo(12, 9, 0),
      updatedAt: isoDaysAgo(6, 18, 20),
      history: [
        {
          id: 'HIS-901',
          timestamp: isoDaysAgo(12, 9, 0),
          actor: 'Noida Tech Campus Drive',
          role: 'donor',
          action: 'Donation registered',
          deltaAvailable: 30,
          note: 'Full lot earmarked for Noida Sector 18 Night Refuge.',
        },
      ],
    },
  ];

  const requests: ShelterRequest[] = [
    {
      id: 'REQ-108',
      shelterName: 'Rohini Sector 3 Rain Basera',
      district: 'Rohini',
      itemType: 'Blankets',
      requiredQuantity: 40,
      fulfilledQuantity: 20,
      reservedQuantity: 0,
      priority: 'Critical',
      requestedDate: isoDaysAgo(4, 7, 30),
      neededBy: 'Tonight, 22:00 IST',
      status: 'Partially Fulfilled',
      notes: 'IMD cold-wave alert forecasts 3°C overnight; extra floor mats opened.',
      createdBy: 'USR-ADMIN',
      version: 2,
    },
    {
      id: 'REQ-109',
      shelterName: 'Yamuna Pushta Night Shelter',
      district: 'Yamuna Bazaar',
      itemType: 'Blankets',
      requiredQuantity: 30,
      fulfilledQuantity: 0,
      reservedQuantity: 18,
      priority: 'Critical',
      requestedDate: isoDaysAgo(2, 11, 0),
      neededBy: 'Tonight, 21:00 IST',
      status: 'Matched',
      notes: '18 blankets reserved in transit; 12 more required before river fog sets in.',
      createdBy: 'USR-ADMIN',
      version: 2,
    },
    {
      id: 'REQ-110',
      shelterName: 'Dwarka Mor Family Shelter',
      district: 'Dwarka',
      itemType: 'Winter Coats',
      requiredQuantity: 28,
      fulfilledQuantity: 0,
      reservedQuantity: 0,
      priority: 'High',
      requestedDate: isoDaysAgo(2, 15, 20),
      neededBy: 'Tomorrow, 16:00 IST',
      status: 'Open',
      notes: 'Priority on children and adult medium/large quilted jackets.',
      createdBy: 'USR-ADMIN',
      version: 1,
    },
    {
      id: 'REQ-111',
      shelterName: 'Noida Sector 18 Night Refuge',
      district: 'Noida Sec 18',
      itemType: 'Sleeping Bags',
      requiredQuantity: 25,
      fulfilledQuantity: 18,
      reservedQuantity: 7,
      priority: 'High',
      requestedDate: isoDaysAgo(5, 9, 45),
      neededBy: 'Tomorrow, 18:00 IST',
      status: 'Partially Fulfilled',
      notes: 'Remaining 7 units assigned to evening mobile outreach van.',
      createdBy: 'USR-ADMIN',
      version: 2,
    },
    {
      id: 'REQ-112',
      shelterName: 'CP Hanuman Mandir Outreach Hub',
      district: 'Connaught Place',
      itemType: 'Thermal Kits',
      requiredQuantity: 50,
      fulfilledQuantity: 20,
      reservedQuantity: 24,
      priority: 'Standard',
      requestedDate: isoDaysAgo(3, 10, 0),
      neededBy: 'Dec 21, 14:00 IST',
      status: 'Partially Fulfilled',
      notes: 'Distributing near Baba Kharak Singh Marg & metro gates.',
      createdBy: 'USR-ADMIN',
      version: 2,
    },
    {
      id: 'REQ-113',
      shelterName: 'Kashmere Gate Emergency Lodge',
      district: 'Yamuna Bazaar',
      itemType: 'Socks & Gloves',
      requiredQuantity: 45,
      fulfilledQuantity: 0,
      reservedQuantity: 22,
      priority: 'Standard',
      requestedDate: isoDaysAgo(1, 12, 10),
      neededBy: 'Dec 22, 12:00 IST',
      status: 'Matched',
      notes: 'Heavy woollen socks requested for ISBT night-shift intake queue.',
      createdBy: 'USR-ADMIN',
      version: 1,
    },
  ];

  const deliveries: Delivery[] = [
    {
      id: 'DEL-501',
      donationId: 'DON-2401',
      requestId: 'REQ-108',
      centreId: 'CTR-ROH',
      shelterName: 'Rohini Sector 3 Rain Basera',
      district: 'Rohini',
      itemType: 'Blankets',
      quantity: 20,
      volunteerId: 'USR-VOL-1',
      volunteerName: 'Priya Nair',
      status: 'Delivered',
      version: 5,
      createdAt: isoDaysAgo(5, 8, 30),
      updatedAt: isoDaysAgo(4, 15, 30),
      history: [
        { status: 'Available', actor: 'System', role: 'system', timestamp: isoDaysAgo(5, 8, 30), note: 'Run created from matched request REQ-108.' },
        { status: 'Reserved', actor: 'Priya Nair', role: 'volunteer', timestamp: isoDaysAgo(4, 12, 10), note: 'Volunteer claimed delivery run.' },
        { status: 'Picked Up', actor: 'Priya Nair', role: 'volunteer', timestamp: isoDaysAgo(4, 13, 45), note: 'Loaded 2 bales at Rohini Civic Depot dock.' },
        { status: 'In Transit', actor: 'Priya Nair', role: 'volunteer', timestamp: isoDaysAgo(4, 14, 15), note: 'Departed Outer Ring Rd southbound.' },
        { status: 'Delivered', actor: 'Priya Nair', role: 'volunteer', timestamp: isoDaysAgo(4, 15, 30), note: 'Signed off by DUSIB caretaker.' },
      ],
      proofOfDelivery: buildProofOfDelivery({
        deliveryId: 'DEL-501',
        donationId: 'DON-2401',
        quantity: 20,
        shelterName: 'Rohini Sector 3 Rain Basera',
        recipientName: 'Rajesh Tiwari (Night Caretaker)',
        conditionNote: '2 sealed moisture-proof bales received intact.',
        deliveredAt: isoDaysAgo(4, 15, 30),
        verifiedBy: 'Priya Nair',
      }),
    },
    {
      id: 'DEL-502',
      donationId: 'DON-2402',
      centreId: 'CTR-YAM',
      shelterName: 'Yamuna Pushta Night Shelter',
      district: 'Yamuna Bazaar',
      itemType: 'Winter Coats',
      quantity: 15,
      volunteerId: 'USR-VOL-3',
      volunteerName: 'Meera Iyer',
      status: 'Delivered',
      version: 5,
      createdAt: isoDaysAgo(4, 9, 0),
      updatedAt: isoDaysAgo(3, 16, 10),
      history: [
        { status: 'Available', actor: 'System', role: 'system', timestamp: isoDaysAgo(4, 9, 0), note: 'Prepared by Yamuna Bazaar Hub.' },
        { status: 'Reserved', actor: 'Meera Iyer', role: 'volunteer', timestamp: isoDaysAgo(3, 13, 0), note: 'Claimed for afternoon route.' },
        { status: 'Picked Up', actor: 'Meera Iyer', role: 'volunteer', timestamp: isoDaysAgo(3, 14, 20), note: '15 jackets confirmed at hub.' },
        { status: 'In Transit', actor: 'Meera Iyer', role: 'volunteer', timestamp: isoDaysAgo(3, 15, 0), note: 'En route along Ring Rd near Nigambodh.' },
        { status: 'Delivered', actor: 'Meera Iyer', role: 'volunteer', timestamp: isoDaysAgo(3, 16, 10), note: 'Handed over to shelter intake coordinator.' },
      ],
      proofOfDelivery: buildProofOfDelivery({
        deliveryId: 'DEL-502',
        donationId: 'DON-2402',
        quantity: 15,
        shelterName: 'Yamuna Pushta Night Shelter',
        recipientName: 'Sunita Devi (Intake Coordinator)',
        conditionNote: '15 quilted jackets counted and stored in dry locker.',
        deliveredAt: isoDaysAgo(3, 16, 10),
        verifiedBy: 'Meera Iyer',
      }),
    },
    {
      id: 'DEL-503',
      donationId: 'DON-2403',
      requestId: 'REQ-112',
      centreId: 'CTR-DWK',
      shelterName: 'CP Hanuman Mandir Outreach Hub',
      district: 'Connaught Place',
      itemType: 'Thermal Kits',
      quantity: 24,
      volunteerId: 'USR-VOL-1',
      volunteerName: 'Priya Nair',
      status: 'In Transit',
      version: 4,
      createdAt: isoDaysAgo(1, 10, 0),
      updatedAt: isoDaysAgo(0, 9, 10),
      history: [
        { status: 'Available', actor: 'Ananya Sharma', role: 'admin', timestamp: isoDaysAgo(1, 10, 0), note: 'Matched to CP Hanuman Mandir Outreach Hub.' },
        { status: 'Reserved', actor: 'Priya Nair', role: 'volunteer', timestamp: isoDaysAgo(0, 7, 45), note: 'Claimed morning van run.' },
        { status: 'Picked Up', actor: 'Priya Nair', role: 'volunteer', timestamp: isoDaysAgo(0, 8, 30), note: 'Picked up 2 sealed crates at Dwarka Sec 10 Annex.' },
        { status: 'In Transit', actor: 'Priya Nair', role: 'volunteer', timestamp: isoDaysAgo(0, 9, 10), note: 'ETA 18 minutes via Sardar Patel Marg.' },
      ],
    },
    {
      id: 'DEL-504',
      donationId: 'DON-2404',
      requestId: 'REQ-111',
      centreId: 'CTR-NOI',
      shelterName: 'Noida Sector 18 Night Refuge',
      district: 'Noida Sec 18',
      itemType: 'Sleeping Bags',
      quantity: 12,
      volunteerId: 'USR-VOL-2',
      volunteerName: 'Kabir Singh',
      status: 'Picked Up',
      version: 3,
      createdAt: isoDaysAgo(1, 11, 20),
      updatedAt: isoDaysAgo(0, 8, 55),
      history: [
        { status: 'Available', actor: 'Ananya Sharma', role: 'admin', timestamp: isoDaysAgo(1, 11, 20), note: 'Dispatched from Noida Sec 18 Warehouse.' },
        { status: 'Reserved', actor: 'Kabir Singh', role: 'volunteer', timestamp: isoDaysAgo(0, 7, 20), note: 'Claimed for Noida Sector 18 morning loop.' },
        { status: 'Picked Up', actor: 'Kabir Singh', role: 'volunteer', timestamp: isoDaysAgo(0, 8, 55), note: 'Loaded 12 sleeping bags; securing cargo strap.' },
      ],
    },
    {
      id: 'DEL-505',
      donationId: 'DON-2401',
      requestId: 'REQ-109',
      centreId: 'CTR-ROH',
      shelterName: 'Yamuna Pushta Night Shelter',
      district: 'Yamuna Bazaar',
      itemType: 'Blankets',
      quantity: 18,
      volunteerId: 'USR-VOL-2',
      volunteerName: 'Kabir Singh',
      status: 'Reserved',
      version: 2,
      createdAt: isoDaysAgo(1, 14, 20),
      updatedAt: isoDaysAgo(1, 15, 0),
      history: [
        { status: 'Available', actor: 'Ananya Sharma', role: 'admin', timestamp: isoDaysAgo(1, 14, 20), note: 'Reserved atomically from DON-2401 (v3→v4).' },
        { status: 'Reserved', actor: 'Kabir Singh', role: 'volunteer', timestamp: isoDaysAgo(1, 15, 0), note: 'Confirmed pickup window 11:30 IST.' },
      ],
    },
    {
      id: 'DEL-506',
      donationId: 'DON-2406',
      requestId: 'REQ-113',
      centreId: 'CTR-ROH',
      shelterName: 'Kashmere Gate Emergency Lodge',
      district: 'Yamuna Bazaar',
      itemType: 'Socks & Gloves',
      quantity: 22,
      status: 'Available',
      version: 1,
      createdAt: isoDaysAgo(0, 7, 50),
      updatedAt: isoDaysAgo(0, 7, 50),
      history: [
        { status: 'Available', actor: 'Rohan Verma', role: 'centre', timestamp: isoDaysAgo(0, 7, 50), note: 'Staged at Rohini Civic Depot rack C2; ready for volunteer claim.' },
      ],
    },
    {
      id: 'DEL-507',
      donationId: 'DON-2402',
      requestId: 'REQ-110',
      centreId: 'CTR-YAM',
      shelterName: 'Dwarka Mor Family Shelter',
      district: 'Dwarka',
      itemType: 'Winter Coats',
      quantity: 10,
      status: 'Available',
      version: 1,
      createdAt: isoDaysAgo(0, 8, 30),
      updatedAt: isoDaysAgo(0, 8, 30),
      history: [
        { status: 'Available', actor: 'Ananya Sharma', role: 'admin', timestamp: isoDaysAgo(0, 8, 30), note: 'Urgent jacket run ready for pickup at Yamuna Bazaar Hub.' },
      ],
    },
    {
      id: 'DEL-508',
      donationId: 'DON-2405',
      requestId: 'REQ-108',
      centreId: 'CTR-YAM',
      shelterName: 'Rohini Sector 3 Rain Basera',
      district: 'Rohini',
      itemType: 'Blankets',
      quantity: 12,
      status: 'Available',
      version: 1,
      createdAt: isoDaysAgo(0, 9, 5),
      updatedAt: isoDaysAgo(0, 9, 5),
      history: [
        { status: 'Available', actor: 'Ananya Sharma', role: 'admin', timestamp: isoDaysAgo(0, 9, 5), note: 'Supplemental mink blankets ready for pickup.' },
      ],
    },
  ];

  const concurrencyEvents: ConcurrencyAuditEvent[] = [
    {
      id: 'CON-901',
      runId: 'SIM-SEED-1',
      scenario: 'Baseline Demo · 10 blankets (6 vs 5)',
      donationId: 'DON-2407',
      actor: 'Volunteer A (Priya Nair)',
      requestedQuantity: 6,
      outcome: 'Committed',
      httpStatus: 201,
      availableBefore: 10,
      availableAfter: 4,
      versionBefore: 1,
      versionAfter: 2,
      latencyMs: 2.4,
      reason: 'Conditional check passed (available 10 ≥ 6, version 1 = 1).',
      timestamp: isoDaysAgo(0, 8, 12),
    },
    {
      id: 'CON-902',
      runId: 'SIM-SEED-1',
      scenario: 'Baseline Demo · 10 blankets (6 vs 5)',
      donationId: 'DON-2407',
      actor: 'Volunteer B (Kabir Singh)',
      requestedQuantity: 5,
      outcome: 'Rejected',
      httpStatus: 409,
      availableBefore: 4,
      availableAfter: 4,
      versionBefore: 2,
      versionAfter: 2,
      latencyMs: 3.1,
      reason: 'ConditionalCheckFailedException: requested 5 exceeds available 4.',
      timestamp: isoDaysAgo(0, 8, 12),
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'NOT-1',
      title: 'Critical request open at Rohini Sec 3',
      message: '20 additional blankets needed before tonight’s 22:00 IST cold-wave drop (3°C).',
      category: 'request',
      createdAt: isoDaysAgo(0, 9, 15),
      read: false,
      link: '/requests',
    },
    {
      id: 'NOT-2',
      title: '3 delivery runs awaiting volunteers',
      message: 'Staged supplies at Rohini Civic Depot and Yamuna Bazaar Hub are ready for pickup.',
      category: 'delivery',
      createdAt: isoDaysAgo(0, 8, 35),
      read: false,
      link: '/volunteers',
    },
    {
      id: 'NOT-3',
      title: 'New children’s jacket batch arrived',
      message: 'DON-2408 (45 Winter Coats) is awaiting intake inspection at Dwarka Sec 10 Annex.',
      category: 'donation',
      createdAt: isoDaysAgo(0, 8, 16),
      read: false,
      link: '/donations',
    },
    {
      id: 'NOT-4',
      title: 'Oversell prevented automatically',
      message: 'Concurrent reservation for 5 blankets on DON-2407 was rejected (HTTP 409) with 4 left.',
      category: 'concurrency',
      createdAt: isoDaysAgo(0, 8, 12),
      read: true,
      link: '/concurrency',
    },
  ];

  return {
    users,
    centres,
    donations,
    requests,
    deliveries,
    concurrencyEvents,
    notifications,
    idempotencyCache: {},
    counters: {
      donation: 2410,
      request: 114,
      delivery: 509,
    },
  };
}
