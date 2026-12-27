export type RoleMode = 'manage' | 'monitor' | 'explore';
export type UserRole = 'admin' | 'viewer' | 'student' | 'guest';
export type ResourceType = 'electricity' | 'water' | 'waste';
export type DepartmentCode = 'CSE' | 'ENV' | 'SCI' | 'MEC' | 'ADM' | 'FAC';

export type BuildingCategory =
  | 'admin'
  | 'academic'
  | 'science_lab'
  | 'computer_lab'
  | 'library'
  | 'auditorium'
  | 'cafeteria'
  | 'garden'
  | 'sports'
  | 'hostel'
  | 'solar'
  | 'recycling'
  | 'water_zone';

export interface CampusBuilding {
  id: string;
  code: string;
  name: string;
  shortName: string;
  category: BuildingCategory;
  floors: number;
  floorAreaSqm: number;
  occupancy: number;
  description: string;
  isConcept?: boolean;
  isNearCampusRef?: boolean;
  baselineElectricityKwh: number;
  baselineWaterKl: number;
  baselineWasteKg: number;
  interiorRooms: string[];
  tips: string[];
  // Map placement on 1600x900 aerial map
  mapX: number;
  mapY: number;
  mapWidth: number;
  mapHeight: number;
  // Home panorama hotspot (percent 0..100)
  homeHotspot?: { x: number; y: number };
  // CSS background crop for zoomed map portraits (LIB, CPL, HST, SPT)
  mapCrop?: { posX: string; posY: string; zoom: string };
}

export interface AuditLog {
  id: string;
  buildingId: string;
  month: string; // YYYY-MM
  resource: ResourceType;
  value: number;
  unit: 'kWh' | 'kL' | 'kg';
  notes?: string;
  verified: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface ConservationTask {
  id: string;
  title: string;
  buildingId: string;
  departmentCode: DepartmentCode;
  priority: 'low' | 'medium' | 'high';
  status: 'planned' | 'in_progress' | 'completed';
  ownerName: string;
  estimatedSavings: string;
  dueDate: string;
}

export interface Intervention {
  id: string;
  title: string;
  buildingId: string;
  category: 'energy' | 'water' | 'waste' | 'mobility';
  status: 'proposed' | 'active' | 'verified';
  beforeMetric: string;
  afterMetric: string;
  annualSavingInr: number;
  co2SavedKg: number;
  verificationStatus?: 'pending_review' | 'verified' | 'rejected';
}

export interface DepartmentRecord {
  code: DepartmentCode;
  name: string;
  head: string;
  membersCount: number;
  points: number;
  focusArea: string;
}

export interface OccupancyPeriod {
  id: string;
  label: string;
  dateRange: string;
  activeStudents: number;
  activeStaff: number;
  operatingDays: number;
  notes: string;
}

export interface AnomalyAlert {
  id: string;
  buildingId: string;
  resource: ResourceType;
  severity: 'low' | 'medium' | 'high';
  summary: string;
  deviationPct: number;
  status: 'open' | 'investigating' | 'resolved';
  detectedAt: string;
}

export interface HistoryEntry {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  entity: string;
  summary: string;
  timestamp: string;
}

export interface CampusNotification {
  id: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'success';
  read: boolean;
  createdAt: string;
}

export interface CampusSettings {
  campusName: string;
  location: string;
  academicYear: string;
  electricityTariffInr: number;
  waterTariffInr: number;
  gridEmissionFactorKgPerKwh: number;
  wasteRecyclingTargetPct: number;
}

export interface GuideNPC {
  id: string;
  name: string;
  title: string;
  buildingId: string;
  color: string;
  accent: string;
  x: number;
  y: number;
  greeting: string;
  tips: string[];
  patrolRadius: number;
}

export interface AvatarConfig {
  skinTone: string;
  hairColor: string;
  outfitColor: string;
  accessory: 'none' | 'leaf_cap' | 'backpack' | 'tote';
}

export type AppPage = 'home' | 'explore' | 'platform' | 'field_mode' | 'kiosk';

export type SpotIssueType =
  | 'ac_left_on'
  | 'water_leak'
  | 'lights_empty_room'
  | 'waste_overflow';

export interface SpotIssue {
  id: string;
  buildingId: string;
  buildingCode: string;
  issueType: SpotIssueType;
  locationHint: string;
  status: 'open' | 'fixed';
  photoDataUrl?: string;
  reportedByUid: string;
  reportedByName: string;
  fixedByName?: string;
  createdAt: string;
  fixedAt?: string;
}

export type NormalizationBasis = 'occupancy' | 'floor_area';

export type BescomTariffCategory = 'ht2b_institutional' | 'lt3a_commercial' | 'custom_flat';
export type CeaGridPresetId = 'cea_v21_national' | 'cea_v20_baseline' | 'bescom_green_oa' | 'custom';

export interface AuditAssumptions {
  electricityTariffInr: number;
  waterTariffInr: number;
  gridEmissionFactorKgPerKwh: number;
  tariffCategory?: BescomTariffCategory;
  contractDemandKva?: number;
  powerFactor?: number;
  peakSharePct?: number;
  offPeakSharePct?: number;
  ceaPresetId?: CeaGridPresetId;
  compostDiversionTargetPct: number;
  wetWasteSharePct: number;
  landfillHaulEnergyKwhPerKg: number;
  fertilizerEnergySavedKwhPerKg: number;
  irrigationPumpEnergyKwhPerKg: number;
  biogasSharePct: number;
  biogasKwhPerKg: number;
  weatherNote: string;
  occupancyBasisNote: string;
}

export interface BeforeAfterChangeRecord {
  id: string;
  title: string;
  buildingId: string;
  resource: ResourceType;
  baselinePeriod: string;
  afterPeriod: string;
  beforeValue: number;
  afterValue: number;
  unit: 'kWh' | 'kL' | 'kg';
  occupancyAtBaseline: number;
  occupancyAtAfter: number;
  floorAreaSqm: number;
  actionSummary: string;
  ownerName: string;
  departmentCode: DepartmentCode;
  status: 'planned' | 'in_progress' | 'verified';
  assumptionsNote: string;
  isDemoEvidence?: boolean;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  submittedByUid?: string;
  submittedByName?: string;
  reviewedBy?: string;
  reviewedNote?: string;
  updatedAt: string;
}

export interface GeoTag {
  lat: number;
  lng: number;
  accuracyMeters?: number;
}

export interface FieldMeterReading {
  id: string;
  buildingId: string;
  buildingCode: string;
  resource: ResourceType;
  month: string;
  value: number;
  unit: 'kWh' | 'kL' | 'kg';
  notes: string;
  hasPhotoProof: boolean;
  photoFileName?: string;
  photoMimeType?: string;
  photoUrl?: string;
  photoDataUrl?: string;
  storagePath?: string;
  geoTag?: GeoTag;
  geofenceDistanceMeters?: number;
  geofenceStatus?: 'verified_on_site' | 'off_site' | 'unverified';
  capturedAt?: string;
  reviewedBy?: string;
  reviewedNote?: string;
  source: 'qr_scan' | 'bill_scan' | 'manual';
  approvalStatus: 'pending' | 'approved' | 'rejected';
  submittedByUid: string;
  submittedByName: string;
  createdAt: string;
}

export interface CompostEnergyImpact {
  totalOrganicWasteKg: number;
  divertedWetWasteKg: number;
  compostYieldKg: number;
  haulageEnergySavedKwh: number;
  fertilizerEnergySavedKwh: number;
  irrigationEnergySavedKwh: number;
  biogasEnergyKwh: number;
  totalEnergyEquivalentKwh: number;
  annualEnergyEquivalentKwh: number;
  estimatedAnnualSavingInr: number;
  estimatedCo2AvoidedKgPerYear: number;
}

export interface Scope3MobilityLog {
  id: string;
  month: string; // YYYY-MM
  mode: 'bicycle' | 'ev_shuttle' | 'campus_bus' | 'carpool' | 'petrol_two_wheeler' | 'solo_car';
  participants: number;
  tripsPerWeek: number;
  avgDistanceKm: number;
  notes?: string;
  submittedByUid: string;
  submittedByName: string;
  updatedAt: string;
}

export interface EwasteManifest {
  id: string;
  manifestCode: string;
  buildingId: string;
  category: 'desktops_monitors' | 'batteries_ups' | 'lab_pcb_network' | 'printers_toner';
  weightKg: number;
  recyclerName: string;
  form6Status: 'logged' | 'manifest_issued' | 'recycled_certified';
  disposalDate: string;
  hazardousRecoveryNote?: string;
  submittedByUid: string;
  updatedAt: string;
}

export type AlertChannelType = 'slack' | 'teams' | 'webhook';

export interface AlertChannelConfig {
  channelType: AlertChannelType;
  webhookUrl: string;
  channelLabel: string;
  autoDispatchOnScan: boolean;
}

export interface AlertDispatchRecord {
  id: string;
  channelType: AlertChannelType | 'email';
  targetSummary: string;
  spikesCount: number;
  status: 'sent' | 'failed';
  httpStatus?: number;
  dispatchedAt: string;
  detail: string;
}

export interface TelemetryIngestRecord {
  id: string;
  deviceId: string;
  tokenId?: string;
  buildingCode: string;
  resource: ResourceType;
  month: string;
  value: number;
  unit: 'kWh' | 'kL' | 'kg';
  receivedAt: string;
  notes?: string;
  syncedToAudit?: boolean;
  autoAlertTriggered?: boolean;
  autoAlertStatus?: string;
}

export interface TelemetryDeviceRecord {
  deviceId: string;
  label: string;
  buildingCode?: string;
  status: 'active' | 'revoked';
  tokenId: string;
  issuedByUid: string;
  issuedAt: string;
  expiresAt: string;
  revokedAt?: string;
  lastSeenAt?: string;
  lastReadingSummary?: string;
}

export interface UnattendedSpikeRule {
  enabled: boolean;
  thresholdPct: number;
  channelType: AlertChannelType | 'email';
  webhookUrl: string;
  emailTo: string;
  buildingBaselines?: Record<string, Partial<Record<ResourceType, number>>>;
  updatedAt: string;
}

export type EcoCheckinActivity =
  | 'bicycle_commute'
  | 'ev_commute'
  | 'ewaste_drop'
  | 'qr_audit_walk'
  | 'lights_off_pledge';

export interface EcoCheckinRecord {
  id: string;
  departmentCode: DepartmentCode;
  activityType: EcoCheckinActivity;
  points: number;
  note: string;
  submittedByUid: string;
  submittedByName: string;
  createdAt: string;
}

export interface EcoMindExecutedAction {
  type: 'create_task' | 'update_anomaly' | 'log_meter_reading' | 'prepare_spike_alert';
  summary: string;
  targetModule: PlatformModule;
  payload: Record<string, unknown>;
}

export interface CustomCampusArea {
  id: string;
  name: string;
  category:
    | 'Academic Block'
    | 'Library'
    | 'Hostel'
    | 'Cafeteria / Mess'
    | 'Laboratories'
    | 'Administrative'
    | 'Auditorium'
    | 'Sports / Outdoor'
    | 'Other';
  areaSqm: number;
  occupants: number;
  electricityKwh: number;
  waterKl: number;
  wasteKg: number;
  recycledPct: number;
}

export interface CustomCampus {
  id: string;
  name: string;
  location: string;
  campusType: string;
  academicYear: string;
  totalStudents: number;
  electricityTariffInr: number;
  waterTariffInr: number;
  gridEmissionFactorKgPerKwh: number;
  wasteTargetPct: number;
  updatedAt: string;
  areas: CustomCampusArea[];
}

export type PlatformModule =
  | 'overview'
  | 'green_grades'
  | 'board_brief'
  | 'war_room'
  | 'approvals'
  | 'heatmap'
  | 'digest'
  | 'campaigns'
  | 'power_down'
  | 'eco_rewards'
  | 'carbon_ledger'
  | 'tariff_optimizer'
  | 'calendar_tariff'
  | 'water_simulator'
  | 'kiosk'
  | 'public_scorecard'
  | 'capex_planner'
  | 'impact_studio'
  | 'campus_3d'
  | 'general_campus'
  | 'multi_campus_bench'
  | 'audit_workflow'
  | 'review_inbox'
  | 'bill_scanner'
  | 'bill_reconciliation'
  | 'solar_rainwater'
  | 'solar_battery'
  | 'net_zero'
  | 'qr_log'
  | 'qr_signage'
  | 'bms_telemetry'
  | 'scope3'
  | 'mobility_planner'
  | 'buildings'
  | 'electricity'
  | 'water'
  | 'waste'
  | 'canteen_waste'
  | 'waste_sorter'
  | 'zero_waste_events'
  | 'shutdown_sweep'
  | 'data_manager'
  | 'occupancy'
  | 'analytics'
  | 'normalization'
  | 'ecomind'
  | 'anomalies'
  | 'tasks'
  | 'interventions'
  | 'gamification'
  | 'achievements'
  | 'reports'
  | 'history'
  | 'users'
  | 'departments'
  | 'guidebook'
  | 'notifications'
  | 'settings'
  | 'forecasting'
  | 'fault_tree'
  | 'audit_verifier'
  | 'naac_binder'
  | 'monte_carlo'
  | 'peer_benchmark';


