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
  verificationStatus?: 'unverified' | 'pending_review' | 'verified';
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

export type AppPage = 'home' | 'explore' | 'platform' | 'any_campus';

export type NormalizationBasis = 'occupancy' | 'floor_area';

export interface AuditAssumptions {
  electricityTariffInr: number;
  waterTariffInr: number;
  gridEmissionFactorKgPerKwh: number;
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
  photoDataUrl?: string;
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
  areas: CustomCampusArea[];
  updatedAt: string;
}

export type PlatformModule =
  | 'overview'
  | 'approvals'
  | 'heatmap'
  | 'digest'
  | 'campaigns'
  | 'carbon_ledger'
  | 'tariff_optimizer'
  | 'kiosk'
  | 'capex_planner'
  | 'impact_studio'
  | 'campus_3d'
  | 'general_campus'
  | 'audit_workflow'
  | 'bill_scanner'
  | 'solar_rainwater'
  | 'net_zero'
  | 'qr_log'
  | 'buildings'
  | 'electricity'
  | 'water'
  | 'waste'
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
  | 'settings';

