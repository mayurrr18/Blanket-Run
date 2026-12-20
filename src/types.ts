export type UserRole = 'donor' | 'centre' | 'volunteer' | 'admin';

export type ItemType =
  | 'Blankets'
  | 'Winter Coats'
  | 'Thermal Kits'
  | 'Sleeping Bags'
  | 'Socks & Gloves';

export type District =
  | 'Rohini'
  | 'Yamuna Bazaar'
  | 'Dwarka'
  | 'Noida Sec 18'
  | 'Connaught Place';

export type DonationStatus =
  | 'Incoming'
  | 'Prepared'
  | 'Partially Allocated'
  | 'Depleted';

export type RequestPriority = 'Critical' | 'High' | 'Standard';

export type RequestStatus =
  | 'Open'
  | 'Matched'
  | 'Partially Fulfilled'
  | 'Fulfilled'
  | 'Cancelled';

export type DeliveryStatus =
  | 'Available'
  | 'Reserved'
  | 'Picked Up'
  | 'In Transit'
  | 'Delivered'
  | 'Cancelled';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
  district: District;
  centreId?: string;
  avatarUrl?: string;
  initials: string;
}

export interface CollectionCentre {
  id: string;
  name: string;
  district: District;
  address: string;
  hours: string;
  capacity: number;
  managerName: string;
}

export interface DonationHistoryEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: UserRole | 'system';
  action: string;
  deltaAvailable?: number;
  note: string;
}

export interface Donation {
  id: string;
  itemType: ItemType;
  description: string;
  donorId: string;
  donorName: string;
  centreId: string;
  totalQuantity: number;
  availableQuantity: number;
  reservedQuantity: number;
  deliveredQuantity: number;
  status: DonationStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
  history: DonationHistoryEntry[];
}

export interface ShelterRequest {
  id: string;
  shelterName: string;
  district: District;
  itemType: ItemType;
  requiredQuantity: number;
  fulfilledQuantity: number;
  reservedQuantity: number;
  priority: RequestPriority;
  requestedDate: string;
  neededBy: string;
  status: RequestStatus;
  notes: string;
  createdBy: string;
  version: number;
}

export interface DeliveryHistoryEntry {
  status: DeliveryStatus;
  actor: string;
  role: UserRole | 'system';
  timestamp: string;
  note: string;
}

export interface ProofOfDelivery {
  recipientName: string;
  conditionNote: string;
  deliveredAt: string;
  verificationHash: string;
  qrPayload: string;
  verifiedBy: string;
}

export interface Delivery {
  id: string;
  donationId: string;
  requestId?: string;
  centreId: string;
  shelterName: string;
  district: District;
  itemType: ItemType;
  quantity: number;
  volunteerId?: string;
  volunteerName?: string;
  status: DeliveryStatus;
  version: number;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
  history: DeliveryHistoryEntry[];
  proofOfDelivery?: ProofOfDelivery;
}

export interface SmartMatchCandidate {
  donationId: string;
  centreId: string;
  centreName: string;
  centreDistrict: District;
  itemType: ItemType;
  availableQuantity: number;
  suggestedQuantity: number;
  donationStatus: DonationStatus;
  score: number;
  distanceLabel: string;
  reasons: string[];
}

export interface ConcurrencyAuditEvent {
  id: string;
  runId: string;
  scenario: string;
  donationId: string;
  actor: string;
  requestedQuantity: number;
  outcome: 'Committed' | 'Rejected' | 'Replayed';
  httpStatus: number;
  availableBefore: number;
  availableAfter: number;
  versionBefore: number;
  versionAfter: number;
  latencyMs: number;
  reason: string;
  timestamp: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: 'donation' | 'request' | 'delivery' | 'concurrency';
  createdAt: string;
  read: boolean;
  link?: string;
}

export interface DashboardSummary {
  kpis: {
    totalDonations: number;
    totalUnitsReceived: number;
    availableInventory: number;
    reservedInventory: number;
    pendingRequests: number;
    urgentRequestsCount: number;
    activeDeliveries: number;
    deliveredUnits: number;
    fulfillmentRate: number;
  };
  inventoryByItem: Array<{
    itemType: ItemType;
    available: number;
    reserved: number;
    delivered: number;
    total: number;
  }>;
  inventoryByCentre: Array<{
    centreId: string;
    centreName: string;
    district: District;
    available: number;
    reserved: number;
    capacity: number;
  }>;
  activitySeries: Array<{
    date: string;
    label: string;
    donated: number;
    delivered: number;
  }>;
  recentDeliveries: Delivery[];
  urgentRequests: ShelterRequest[];
  availableTasks: Delivery[];
  isSampleData: boolean;
}

export interface SimulatorResult {
  runId: string;
  scenario: string;
  initialStock: number;
  finalAvailable: number;
  finalReserved: number;
  totalCommitted: number;
  invariantsPassed: boolean;
  invariants: Array<{
    label: string;
    passed: boolean;
    detail: string;
  }>;
  events: ConcurrencyAuditEvent[];
}

export interface AutomatedTestCaseResult {
  id: string;
  name: string;
  description: string;
  passed: boolean;
  durationMs: number;
  assertions: string[];
  detail: string;
}

export interface AutomatedTestSuiteResult {
  ranAt: string;
  totalTests: number;
  passedCount: number;
  failedCount: number;
  allPassed: boolean;
  results: AutomatedTestCaseResult[];
}

export interface SwimlaneStep {
  actor: string;
  requestedQuantity: number;
  phase: 'read' | 'wait' | 'write' | 'rejected';
  startPct: number;
  widthPct: number;
  readValue: number;
  writeValue?: number;
  httpStatus: number;
  note: string;
}

export interface RaceComparisonResult {
  runId: string;
  initialStock: number;
  requests: Array<{ actor: string; quantity: number }>;
  unsafe: {
    finalStock: number;
    totalCommitted: number;
    oversoldUnits: number;
    corrupted: boolean;
    swimlanes: SwimlaneStep[];
    summary: string;
  };
  atomic: {
    finalAvailable: number;
    finalReserved: number;
    totalCommitted: number;
    rejectedCount: number;
    invariantsPassed: boolean;
    swimlanes: SwimlaneStep[];
    events: ConcurrencyAuditEvent[];
    summary: string;
  };
}

export interface NetworkNode {
  id: string;
  kind: 'centre' | 'shelter';
  name: string;
  district: District;
  x: number;
  y: number;
  availableUnits?: number;
  reservedUnits?: number;
  capacity?: number;
  openShortfall?: number;
  highestPriority?: RequestPriority;
  openRequestsCount?: number;
  managerOrNote: string;
}

export interface NetworkRoute {
  id: string;
  deliveryId: string;
  fromId: string;
  toId: string;
  shelterName: string;
  itemType: ItemType;
  quantity: number;
  status: DeliveryStatus;
  volunteerName?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface NetworkTopology {
  centres: NetworkNode[];
  shelters: NetworkNode[];
  routes: NetworkRoute[];
  summary: {
    activeCorridors: number;
    criticalShelters: number;
    totalOpenShortfall: number;
    totalHubStock: number;
  };
}

export type ForecastSeverity = 'mild' | 'hard' | 'arctic';

export interface ForecastItemProjection {
  itemType: ItemType;
  currentAvailable: number;
  currentReserved: number;
  baselineDemand: number;
  surgeDemand: number;
  deficit: number;
  recommendedRestock: number;
}

export interface ForecastDistrictAlert {
  district: District;
  projectedLowC: number;
  extraCotsNeeded: number;
  currentAvailable: number;
  projectedDemand: number;
  deficit: number;
  riskLevel: RequestPriority;
  primaryShelter: string;
}

export interface ForecastDayPoint {
  day: string;
  tempC: number;
  projectedDemand: number;
  availableBuffer: number;
}

export interface ForecastReport {
  severity: ForecastSeverity;
  label: string;
  minTempC: number;
  demandMultiplier: number;
  generatedAt: string;
  totalDeficitUnits: number;
  districtsAtRisk: number;
  byItem: ForecastItemProjection[];
  byDistrict: ForecastDistrictAlert[];
  dailyCurve: ForecastDayPoint[];
  isSimulatedModel: boolean;
}

