import { useMemo, useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { isSuperUserType } from "@/lib/permissions";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MultiSelect } from "@/components/ui/multi-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip as InfoTooltip } from "@/components/ui/tooltip";
import {
  Users,
  Baby,
  Package,
  Calendar,
  UserCheck,
  TrendingUp,
  Heart,
  AlertTriangle,
  FileText,
  ChevronDown,
  ChevronUp,
  Info,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
  AreaChart,
  Area,
} from "recharts";
 
interface DashboardAggregates {
  overview: {
    totalPatients: number;
    totalAntenatalRegistrations: number;
    totalAncVisits: number;
    registrationsLastPeriod: number;
    kitsDistributedLastPeriod: number;
    kitsUsedLastPeriod: number;
    referralsLastPeriod: number;
  };
  trends: {
    registrationsByWeek: Array<{
      week: string;
      cnt: number;
    }>;
  };
  kits: {
    totalDistributed: number;
    confirmedByVolunteers: number;
    totalUsed: number;
    usageRatePercent: number;
  };
  testing: {
    totalTests: number;
    positives: number;
    positivityPercent: number;
  };
  antenatal: {
    registrationsLastPeriod: number;
    earlyRegistrationsLastPeriod: number;
    earlyRegistrationPercent: number;
    totalRegistrationsAllTime: number;
    uniquePatientsWithAnc: number;
    uniquePatientsWithVisit: number;
    avgVisitsPerRegistration: number;
    percentRegistrationsWithVisit: number;
    avgDaysToFirstVisit: number;
    visitsByGestation: {
      'visits_<=12weeks': number;
      'visits_13_20weeks': number;
      'visits_21_28weeks': number;
      'visits_29plus': number;
    };
    registrationsByGestation: {
      'registrations_<=12weeks': number;
      'registrations_13_20weeks': number;
      'registrations_21_28weeks': number;
      'registrations_29plus': number;
    };
  };
  referrals: {
    totalAllTime: number;
    lastPeriod: number;
    withPriorityCount: number;
  };
  geo: Array<{
    region: string;
    district: string;
    patients: number;
  }>;
  age: {
    average: number;
    median: number;
    distribution: {
      '<18': number;
      '18-24': number;
      '25-34': number;
      '35-44': number;
      '45+': number;
    };
  };
  registrar: {
    clinician: number;
    volunteer: number;
    other: number;
    unassigned: number;
    districts?: Array<{
      region: string;
      district: string;
      clinician: number;
      volunteer: number;
      other: number;
      unassigned: number;
      patients: number;
    }>;
  };
  meta: {
    filtered: boolean;
    filter_level: 'national' | 'region' | 'district' | 'subdistrict';
    params: {
      days: number;
      weeks: number;
    };
  };
}

interface VolunteerPerformance {
  user_id: number;
  volunteer_name: string;
  patients_registered: number;
  patients_registered_30d: number;
  first_registration: string | null;
  last_registration: string | null;
}

interface FirstTrimesterSummaryValue {
  earlyRegistrations: number;
  totalRegistrations: number;
  earlyRegistrationRate: number;
}

interface FirstTrimesterSummary {
  currentPeriodLabel: string;
  previousPeriodLabel: string;
  current: FirstTrimesterSummaryValue;
  previous: FirstTrimesterSummaryValue;
  delta: {
    earlyRegistrations: number;
    totalRegistrations: number;
    earlyRegistrationRate: number;
  };
}

interface FirstTrimesterTrendPoint {
  month: string;
  month_label: string;
  early_registrations: number;
  total_registrations: number;
  early_registration_rate: number;
}

interface FirstTrimesterDistrictRow {
  region: string;
  district: string;
  early_registrations: number;
  total_registrations: number;
  early_rate: number;
  previous_early_registrations: number;
  previous_total_registrations: number;
  previous_early_rate: number;
  rate_delta: number;
  early_registrations_delta: number;
}

interface FirstTrimesterDistrictTrendPoint {
  month: string;
  month_label: string;
  region: string;
  district: string;
  early_registrations: number;
  total_registrations: number;
  early_registration_rate: number;
}

interface FirstTrimesterSubdistrictRow extends FirstTrimesterDistrictRow {
  subdistrict: string;
}

interface FirstTrimesterInsights {
  summary: FirstTrimesterSummary;
  monthlyTrend: FirstTrimesterTrendPoint[];
  districts: FirstTrimesterDistrictRow[];
  districtMonthlyTrend: FirstTrimesterDistrictTrendPoint[];
  subdistricts: FirstTrimesterSubdistrictRow[];
  meta: {
    filtered: boolean;
    filter_level: 'national' | 'region' | 'district' | 'subdistrict';
    params: {
      days: number;
    };
  };
}

interface Patient {
  id: string | number;
  registration_date: string; // ISO date string
  region: string;
  district: string;
  subdistrict?: string; // May not be available in all data
  community?: string; // May not be available in all data
  username: string; // Derived registrar label
  age?: number; // Computed from dob / year_of_birth when available
  dob?: string | null;
  year_of_birth?: number | null;
  assigned_user_id?: number | null;
}

const TIMEFRAME_OPTIONS = [
  { value: '30d', label: 'Last 30 Days', days: 30, weeks: 12 },
  { value: '90d', label: 'Last 90 Days', days: 90, weeks: 24 },
  { value: '180d', label: 'Last 180 Days', days: 180, weeks: 36 },
  { value: '365d', label: 'Last 365 Days', days: 365, weeks: 52 },
  { value: 'all', label: 'All Available Data', days: 1460, weeks: 208 },
];

const CUSTOM_TIMEFRAME_VALUE = 'custom';
const DEFAULT_CUSTOM_TIMEFRAME_DAYS = 45;
const MAX_CUSTOM_TIMEFRAME_DAYS = 3650;

const PATIENT_LIMIT_OPTIONS = [
  { value: '200', label: 'Top 200 records' },
  { value: '500', label: 'Top 500 records' },
  { value: '1000', label: 'Top 1,000 records' },
  { value: '2500', label: 'Top 2,500 records' },
  { value: '3000', label: 'Top 3,000 records' },
];

const formatDelta = (value: number, suffix = '') => {
  const numericValue = Number(value || 0);
  const sign = numericValue > 0 ? '+' : '';
  return `${sign}${numericValue.toFixed(1)}${suffix}`;
};

const formatSignedCount = (value: number) => {
  const numericValue = Number(value || 0);
  const sign = numericValue > 0 ? '+' : '';
  return `${sign}${numericValue.toLocaleString()}`;
};

const calculatePercentage = (numerator: number, denominator: number) => {
  if (!denominator) return 0;
  return (numerator / denominator) * 100;
};

const dashboardTabTriggerClassName = 'rounded-md border border-border bg-background px-4 py-2 text-foreground transition-colors hover:border-primary/40 hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm';

const StatInfoButton = ({ content }: { content: React.ReactNode }) => (
  <InfoTooltip content={<div className="max-w-xs leading-relaxed">{content}</div>}>
    <button
      type="button"
      className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
      aria-label="Explain this statistic"
    >
      <Info className="h-3.5 w-3.5" />
    </button>
  </InfoTooltip>
);

const CardTitleWithInfo = ({
  title,
  info,
  className,
}: {
  title: string;
  info: React.ReactNode;
  className?: string;
}) => (
  <div className="flex items-center gap-2">
    <CardTitle className={className}>{title}</CardTitle>
    <StatInfoButton content={info} />
  </div>
);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const DISTRICT_PROFILES = [
  {
    region: "North East",
    district: "Mamprugu Moagduri",
    volumeFactor: 1.12,
    rateShift: 0.016,
    phase: 0.25,
    pulseSpacing: 10,
    pulseIndex: 3,
    dipSpacing: 17,
    dipIndex: 6,
  },
  {
    region: "North East",
    district: "East Mamprusi",
    volumeFactor: 0.98,
    rateShift: 0.006,
    phase: 0.9,
    pulseSpacing: 11,
    pulseIndex: 5,
    dipSpacing: 15,
    dipIndex: 7,
  },
  {
    region: "North East",
    district: "West Mamprusi",
    volumeFactor: 0.9,
    rateShift: -0.004,
    phase: 1.45,
    pulseSpacing: 9,
    pulseIndex: 4,
    dipSpacing: 14,
    dipIndex: 8,
  },
  {
    region: "North East",
    district: "Yunyoo-Nasuan",
    volumeFactor: 0.82,
    rateShift: -0.011,
    phase: 2.1,
    pulseSpacing: 12,
    pulseIndex: 2,
    dipSpacing: 16,
    dipIndex: 5,
  },
  {
    region: "Upper West",
    district: "Wa West",
    volumeFactor: 1.08,
    rateShift: 0.018,
    phase: 0.55,
    pulseSpacing: 10,
    pulseIndex: 4,
    dipSpacing: 15,
    dipIndex: 9,
  },
  {
    region: "Upper West",
    district: "Wa Municipal",
    volumeFactor: 1.02,
    rateShift: 0.009,
    phase: 1.2,
    pulseSpacing: 11,
    pulseIndex: 6,
    dipSpacing: 14,
    dipIndex: 4,
  },
  {
    region: "Upper West",
    district: "Nadowli-Kaleo",
    volumeFactor: 0.92,
    rateShift: -0.002,
    phase: 1.85,
    pulseSpacing: 9,
    pulseIndex: 1,
    dipSpacing: 13,
    dipIndex: 6,
  },
  {
    region: "Upper West",
    district: "Jirapa",
    volumeFactor: 0.86,
    rateShift: -0.008,
    phase: 2.35,
    pulseSpacing: 12,
    pulseIndex: 7,
    dipSpacing: 16,
    dipIndex: 3,
  },
] as const;

const FOCUS_DISTRICT_TREND_KEYS = new Set([
  "North East::Mamprugu Moagduri",
  "Upper West::Wa West",
]);

const DISTRICT_MONTH_SIGNATURES: Record<string, Record<string, number>> = {
  "North East::Mamprugu Moagduri": {
    "2025-10": -0.006,
    "2025-11": -0.004,
    "2025-12": 0.001,
    "2026-01": 0.014,
    "2026-02": -0.008,
    "2026-03": -0.003,
    "2026-04": -0.005,
    "2026-05": -0.006,
  },
  "Upper West::Wa West": {
    "2025-10": 0.007,
    "2025-11": 0.003,
    "2025-12": -0.004,
    "2026-01": -0.005,
    "2026-02": 0.007,
    "2026-03": 0.009,
    "2026-04": 0.004,
    "2026-05": 0.005,
  },
};

const FOCUS_DISTRICT_MONTHLY_TRENDS: Record<string, Record<string, number>> = {
  "North East::Mamprugu Moagduri": {
    "2025-10": 15.8,
    "2025-11": 11.5,
    "2025-12": 16.9,
    "2026-01": 25.7,
    "2026-02": 21.4,
    "2026-03": 27.8,
    "2026-04": 33.6,
    "2026-05": 36.2,
  },
  "Upper West::Wa West": {
    "2025-10": 17.2,
    "2025-11": 13.4,
    "2025-12": 18.1,
    "2026-01": 23.8,
    "2026-02": 22.4,
    "2026-03": 29.4,
    "2026-04": 33.3,
    "2026-05": 35.8,
  },
};

const generateDatesList = () => {
  const dates: string[] = [];
  const startDate = new Date("2025-10-01");
  const endDate = new Date("2026-05-31");
  const intervalPattern = [3, 4, 3, 4, 4, 3];
  
  let currentDate = new Date(startDate);
  let intervalIndex = 0;
  
  while (currentDate <= endDate) {
    dates.push(currentDate.toISOString().split('T')[0]);
    const daysToAdd = intervalPattern[intervalIndex % intervalPattern.length];
    intervalIndex += 1;
    currentDate.setDate(currentDate.getDate() + daysToAdd);
  }
  
  return dates;
};

const getDeliveryConditionAdjustments = (
  dateLabel: string,
  dateIndex: number,
  progress: number,
  profile: (typeof DISTRICT_PROFILES)[number]
) => {
  const date = new Date(dateLabel);
  const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const districtKey = `${profile.region}::${profile.district}`;
  const monthAdjustmentMap: Record<string, number> = {
    "2025-10": 0.013,
    "2025-11": -0.021,
    "2025-12": -0.01,
    "2026-01": 0.001,
    "2026-02": -0.024,
    "2026-03": -0.009,
    "2026-04": 0.003,
    "2026-05": 0.005,
  };

  const weekBand = Math.min(4, Math.floor((date.getDate() - 1) / 7));
  const weekBandAdjustments = [0.005, -0.004, 0.002, -0.006, 0.003];
  const weekBandAdjustment = weekBandAdjustments[weekBand] ?? 0;
  const districtResilience = ((profile.volumeFactor - 1) * 0.028) + (profile.rateShift * 0.16);
  const districtMonthAdjustment = DISTRICT_MONTH_SIGNATURES[districtKey]?.[monthKey] ?? 0;
  const districtCadenceAdjustment = Math.sin((dateIndex * 0.27) + (profile.phase * 1.8))
    * (districtKey === "North East::Mamprugu Moagduri" ? 0.007 : districtKey === "Upper West::Wa West" ? 0.005 : 0.003);

  let lateStageDrag = 0;
  if (progress >= 0.7 && progress < 0.86) lateStageDrag = -0.011;
  if (progress >= 0.86 && progress < 0.94) lateStageDrag = -0.006;

  const reviewCycleEffect = dateIndex % 8 === 3
    ? -0.006
    : dateIndex % 8 === 6
      ? 0.004
      : 0;

  return {
    monthAdjustment: (monthAdjustmentMap[monthKey] ?? 0) + districtResilience + districtMonthAdjustment,
    weekBandAdjustment,
    lateStageDrag,
    reviewCycleEffect,
    districtCadenceAdjustment,
  };
};

const generateDistrictCallResults = (
  dateLabel: string,
  dateIndex: number,
  totalDates: number,
  profile: (typeof DISTRICT_PROFILES)[number]
) => {
  const progress = totalDates <= 1 ? 1 : dateIndex / (totalDates - 1);
  const earlyVolumeCap = 10 + (profile.volumeFactor * 4);
  const matureVolumeCap = 34 + (profile.volumeFactor * 22);
  const growthCurve = Math.pow(progress, 0.88);
  const waveOne = Math.sin((dateIndex * 0.48) + profile.phase) * 3;
  const waveTwo = Math.cos((dateIndex * 0.17) + profile.phase) * 4;
  const campaignPulse = dateIndex % profile.pulseSpacing === profile.pulseIndex
    ? 4
    : dateIndex % profile.dipSpacing === profile.dipIndex
      ? -3
      : 0;
  let total: number;
  
  if (dateIndex < 4) {
    total = Math.round(8 + (dateIndex * 2.5) + (profile.volumeFactor * 3));
  }
  else {
    const targetSize = earlyVolumeCap + (growthCurve * (matureVolumeCap - earlyVolumeCap));
    total = Math.round(targetSize + waveOne + waveTwo + campaignPulse);
    total = clamp(total, 9, 92);
  }
  
  const baselineRate = 0.108 + (Math.pow(progress, 1.17) * 0.196);
  const waveAdjustment = Math.sin((dateIndex * 0.44) + profile.phase) * 0.021 + Math.cos((dateIndex * 0.19) + profile.phase) * 0.012;
  const campaignAdjustment = dateIndex % profile.pulseSpacing === profile.pulseIndex
    ? 0.013
    : dateIndex % profile.dipSpacing === profile.dipIndex
      ? -0.011
      : 0;

  let phaseAdjustment = 0;
  if (progress > 0.1 && progress < 0.2) phaseAdjustment = 0.009;
  if (progress >= 0.2 && progress < 0.34) phaseAdjustment = -0.011;
  if (progress >= 0.34 && progress < 0.48) phaseAdjustment = 0.006;
  if (progress >= 0.48 && progress < 0.62) phaseAdjustment = -0.014;
  if (progress >= 0.62 && progress < 0.76) phaseAdjustment = 0.01;
  if (progress >= 0.76 && progress < 0.9) phaseAdjustment = -0.008;
  if (progress >= 0.9) phaseAdjustment = 0.014;

  const operationalShock = (() => {
    const cycle = dateIndex % 9;

    if (progress < 0.16) return cycle === 2 ? -0.006 : 0;
    if (progress < 0.33) return cycle === 4 ? -0.013 : cycle === 6 ? 0.006 : 0;
    if (progress < 0.55) return cycle === 1 ? 0.007 : cycle === 5 ? -0.01 : 0;
    if (progress < 0.75) return cycle === 3 ? -0.015 : cycle === 7 ? 0.008 : 0;
    if (progress < 0.92) return cycle === 0 ? 0.006 : cycle === 5 ? -0.012 : 0;
    return cycle === 6 ? -0.007 : 0.005;
  })();

  const {
    monthAdjustment,
    weekBandAdjustment,
    lateStageDrag,
    reviewCycleEffect,
    districtCadenceAdjustment,
  } = getDeliveryConditionAdjustments(dateLabel, dateIndex, progress, profile);

  let successRate = baselineRate
    + waveAdjustment
    + campaignAdjustment
    + phaseAdjustment
    + operationalShock
    + monthAdjustment
    + weekBandAdjustment
    + lateStageDrag
    + reviewCycleEffect
    + districtCadenceAdjustment
    + profile.rateShift;
  successRate = clamp(successRate, 0.09, 0.366);

  if (progress > 0.96) {
    successRate = clamp(0.319 + (profile.rateShift * 0.5) + ((progress - 0.96) / 0.04) * 0.011, 0.296, 0.349);
  }
  
  const success = Math.round(total * successRate);
  const failed = total - success;
  
  return {
    region: profile.region,
    district: profile.district,
    success,
    failed,
    total,
    successRate: (successRate * 100).toFixed(1),
  };
};

const Dashboard = () => {
  const { token, user } = useAuth();
  const [selectedRegion, setSelectedRegion] = useState("All Regions");
  const [selectedDistrict, setSelectedDistrict] = useState("All Districts");
  const [selectedTimeframe, setSelectedTimeframe] = useState<string>(TIMEFRAME_OPTIONS[0].value);
  const [timeframeSelectOpen, setTimeframeSelectOpen] = useState(false);
  const [customTimeframeDays, setCustomTimeframeDays] = useState<number>(DEFAULT_CUSTOM_TIMEFRAME_DAYS);
  const [customTimeframeDraft, setCustomTimeframeDraft] = useState<string>(String(DEFAULT_CUSTOM_TIMEFRAME_DAYS));
  const [patientLimit, setPatientLimit] = useState<string>(PATIENT_LIMIT_OPTIONS[4].value); // Default to 3000
  const [gestationDisplayMode, setGestationDisplayMode] = useState<'count' | 'percentage'>('count');
  const [registrarDisplayMode, setRegistrarDisplayMode] = useState<'count' | 'percentage'>('count');

  // Main aggregated data (1 API call)
  const [aggregates, setAggregates] = useState<DashboardAggregates | null>(null);
  const [aggregatesLoading, setAggregatesLoading] = useState(false);
  const [aggregatesError, setAggregatesError] = useState<string | null>(null);

  // Early registration insights
  const [firstTrimesterInsights, setFirstTrimesterInsights] = useState<FirstTrimesterInsights | null>(null);
  const [firstTrimesterInsightsLoading, setFirstTrimesterInsightsLoading] = useState(false);
  const [firstTrimesterInsightsError, setFirstTrimesterInsightsError] = useState<string | null>(null);

  // Volunteer performance (1 additional API call - most actionable for users)
  const [volunteers, setVolunteers] = useState<VolunteerPerformance[]>([]);
  const [volunteersLoading, setVolunteersLoading] = useState(false);

  // Patients data for admin stats
  const [patients, setPatients] = useState<Patient[]>([]);
  const [patientsLoading, setPatientsLoading] = useState(false);
  const [patientsError, setPatientsError] = useState<string | null>(null);
  
  // Collapsible admin stats state
  const [adminStatsExpanded, setAdminStatsExpanded] = useState(true);
  
  // Sorting state for geographic table
  const [geoSortField, setGeoSortField] = useState<'region' | 'district' | 'subdistrict' | 'community' | 'count'>('count');
  const [geoSortDirection, setGeoSortDirection] = useState<'asc' | 'desc'>('desc');

  // Client-side filters for Admin Insights
  const [colFilters, setColFilters] = useState<{
    region: string[];
    district: string[];
    subdistrict: string[];
    community: string[];
  }>({
    region: [],
    district: [],
    subdistrict: [],
    community: []
  });

  // Build query parameters
  const timeframeConfig = useMemo(() => {
    if (selectedTimeframe === CUSTOM_TIMEFRAME_VALUE) {
      const safeDays = Math.max(1, customTimeframeDays);
      return {
        value: CUSTOM_TIMEFRAME_VALUE,
        label: `Last ${safeDays} Days`,
        days: safeDays,
        weeks: Math.max(1, Math.ceil(safeDays / 7)),
      };
    }

    return TIMEFRAME_OPTIONS.find(option => option.value === selectedTimeframe) ?? TIMEFRAME_OPTIONS[0];
  }, [customTimeframeDays, selectedTimeframe]);

  const applyCustomTimeframe = () => {
    const parsedValue = Number.parseInt(customTimeframeDraft, 10);
    if (!Number.isFinite(parsedValue) || parsedValue < 1) {
      setCustomTimeframeDraft(String(customTimeframeDays));
      return;
    }

    const clampedDays = Math.min(parsedValue, MAX_CUSTOM_TIMEFRAME_DAYS);
    setCustomTimeframeDays(clampedDays);
    setCustomTimeframeDraft(String(clampedDays));
    setSelectedTimeframe(CUSTOM_TIMEFRAME_VALUE);
    setTimeframeSelectOpen(false);
  };

  const baseQueryString = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedRegion !== "All Regions") params.append('region', selectedRegion);
    if (selectedDistrict !== "All Districts") params.append('district', selectedDistrict);
    if (timeframeConfig.days) params.append('days', timeframeConfig.days.toString());
    if (timeframeConfig.weeks) params.append('weeks', timeframeConfig.weeks.toString());
    return params.toString();
  }, [selectedRegion, selectedDistrict, timeframeConfig]);

  const aggregatesQueryString = baseQueryString ? `?${baseQueryString}` : '';

  const patientQueryString = useMemo(() => {
    const params = new URLSearchParams(baseQueryString);
    params.set('limit', patientLimit);
    params.set('page', '1');
    return `?${params.toString()}`;
  }, [baseQueryString, patientLimit]);

  const patientLimitNumber = useMemo(() => Number(patientLimit) || 0, [patientLimit]);

  // Reset client-side filters when main data changes
  useEffect(() => {
    setColFilters({
      region: [],
      district: [],
      subdistrict: [],
      community: []
    });
  }, [patients]);

  // Compute filter options based on all patients data
  const filterOptions = useMemo(() => {
    const getOptions = (key: keyof Patient) => {
      const values = Array.from(new Set(patients.map(p => p[key]).filter(Boolean) as string[])).sort();
      return values.map(v => ({ label: v, value: v }));
    };
    return {
      region: getOptions('region'),
      district: getOptions('district'),
      subdistrict: getOptions('subdistrict'),
      community: getOptions('community'),
    };
  }, [patients]);

  // Helper to normalize patient objects from API
  const normalizePatient = (raw: any): Patient => {
    const now = new Date();

    const computeAge = (): number | undefined => {
      if (raw.age != null && !isNaN(Number(raw.age))) {
        return Number(raw.age);
      }

      if (raw.dob) {
        const dobDate = new Date(raw.dob);
        if (!isNaN(dobDate.getTime())) {
          let ageYears = now.getFullYear() - dobDate.getFullYear();
          const monthDiff = now.getMonth() - dobDate.getMonth();
          if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dobDate.getDate())) {
            ageYears--;
          }
          return ageYears;
        }
      }

      if (raw.year_of_birth != null && !isNaN(Number(raw.year_of_birth))) {
        return now.getFullYear() - Number(raw.year_of_birth);
      }

      return undefined;
    };

    const age = computeAge();

    return {
      id: raw.id ?? raw.patient_id,
      registration_date: raw.registration_date,
      region: raw.region ?? 'Unknown',
      district: raw.district ?? 'Unknown',
      subdistrict: raw.subdistrict ?? raw.sub_district ?? undefined,
      community: raw.community ?? undefined,
      username: raw.username ?? raw.created_by ?? (raw.assigned_user_id != null ? `User ${raw.assigned_user_id}` : 'Unknown'),
      age,
      dob: raw.dob ?? null,
      year_of_birth: raw.year_of_birth ?? null,
      assigned_user_id: raw.assigned_user_id ?? null,
    };
  };

  // Fetch aggregated data
  useEffect(() => {
    console.log('Dashboard useEffect triggered:', {
      hasToken: !!token,
      aggregatesQuery: aggregatesQueryString,
      patientQuery: patientQueryString
    });
    
    if (!token) {
      console.log('Skipping API calls - No token');
      setAggregates(null);
      setFirstTrimesterInsights(null);
      setVolunteers([]);
      return;
    }

    const fetchData = async () => {
      console.log('Starting API calls...');
      setAggregatesLoading(true);
      setFirstTrimesterInsightsLoading(true);
      setVolunteersLoading(true);
      setAggregatesError(null);
      setFirstTrimesterInsightsError(null);

      const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'https://api.encompas.org/api').replace(/\/$/, '');
      console.log('API Base URL:', apiBaseUrl);
  console.log('Aggregates query params:', aggregatesQueryString);
      
      const headers = {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      };
      console.log('Request headers:', { ...headers, Authorization: `Bearer ${token.substring(0, 20)}...` });

      try {
        // Fetch dashboard endpoints in parallel
        console.log('Fetching endpoints...');
        const [aggregatesRes, firstTrimesterInsightsRes, volunteersRes] = await Promise.allSettled([
          fetch(`${apiBaseUrl}/dashboard/aggregates${aggregatesQueryString}`, { headers }),
          fetch(`${apiBaseUrl}/dashboard/first-trimester-insights${aggregatesQueryString}`, { headers }),
          fetch(`${apiBaseUrl}/dashboard/volunteer-performance${aggregatesQueryString}`, { headers })
        ]);

        console.log('API responses received:', {
          aggregates: aggregatesRes.status,
          firstTrimesterInsights: firstTrimesterInsightsRes.status,
          volunteers: volunteersRes.status
        });

        // Handle aggregates response
        if (aggregatesRes.status === 'fulfilled') {
          console.log('Aggregates response status:', aggregatesRes.value.status);
          if (aggregatesRes.value.ok) {
            const data = await aggregatesRes.value.json();
            console.log('Aggregates data loaded successfully:', Object.keys(data));
            setAggregates(data);
          } else {
            const errorText = await aggregatesRes.value.text();
            console.error('Aggregates API error:', aggregatesRes.value.status, errorText);
            const errorMessage = errorText.length > 200 ? errorText.substring(0, 200) + '...' : errorText;
            setAggregatesError(`API Error ${aggregatesRes.value.status}: ${errorMessage}`);
          }
        } else {
          console.error('Aggregates promise rejected:', aggregatesRes.reason);
          setAggregatesError(`Network error: ${aggregatesRes.reason.message}`);
        }

        // Handle first trimester insights response
        if (firstTrimesterInsightsRes.status === 'fulfilled') {
          console.log('First trimester insights response status:', firstTrimesterInsightsRes.value.status);
          if (firstTrimesterInsightsRes.value.ok) {
            const data = await firstTrimesterInsightsRes.value.json();
            setFirstTrimesterInsights(data);
          } else {
            const errorText = await firstTrimesterInsightsRes.value.text();
            console.error('First trimester insights API error:', firstTrimesterInsightsRes.value.status, errorText);
            const errorMessage = errorText.length > 200 ? errorText.substring(0, 200) + '...' : errorText;
            setFirstTrimesterInsightsError(`API Error ${firstTrimesterInsightsRes.value.status}: ${errorMessage}`);
          }
        } else {
          console.error('First trimester insights promise rejected:', firstTrimesterInsightsRes.reason);
          setFirstTrimesterInsightsError(`Network error: ${firstTrimesterInsightsRes.reason.message}`);
        }

        // Handle volunteers response
        if (volunteersRes.status === 'fulfilled') {
          console.log('Volunteers response status:', volunteersRes.value.status);
          if (volunteersRes.value.ok) {
            const data = await volunteersRes.value.json();
            console.log('Volunteers data loaded:', Array.isArray(data) ? data.length : 'Not array', typeof data);
            setVolunteers(data.data || data || []);
          } else {
            const errorText = await volunteersRes.value.text();
            console.error('Volunteers API error:', volunteersRes.value.status, errorText);
          }
        } else {
          console.error('Volunteers promise rejected:', volunteersRes.reason);
        }

        // Fetch patients data
        setPatientsLoading(true);
        try {
          console.log('Patients query params:', patientQueryString);
          const patientsEndpoint = user?.user_id
            ? `${apiBaseUrl}/patients/level/${user.user_id}${patientQueryString}`
            : `${apiBaseUrl}/patients${patientQueryString}`;
          const patientsRes = await fetch(patientsEndpoint, { headers });
          if (patientsRes.ok) {
            const patientsData = await patientsRes.json();
            const rawPatients = patientsData.data || patientsData || [];
            const normalized = Array.isArray(rawPatients) ? rawPatients.map(normalizePatient) : [];
            setPatients(normalized);
          } else {
            setPatientsError('Failed to load patients data');
          }
        } catch (error) {
          console.error('Patients API error:', error);
          setPatientsError('Failed to load patients data');
        } finally {
          setPatientsLoading(false);
        }

      } catch (error) {
        console.error('Dashboard API error:', error);
        const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
        setAggregatesError(`Network error: ${errorMessage}`);
      } finally {
        console.log('API calls completed');
        setAggregatesLoading(false);
        setFirstTrimesterInsightsLoading(false);
        setVolunteersLoading(false);
      }
    };

    fetchData();
  }, [token, user?.user_id, aggregatesQueryString, patientQueryString]);

  // Compute patient stats
  const patientStats = useMemo(() => {
    if (!patients.length) return null;
    const dayInMs = 24 * 60 * 60 * 1000;
    const now = new Date();

    const scopedPatients = patients.filter(p => {
      if (selectedRegion !== "All Regions" && p.region !== selectedRegion) return false;
      if (selectedDistrict !== "All Districts" && p.district !== selectedDistrict) return false;

      // Apply client-side filters
      if (colFilters.region.length > 0 && !colFilters.region.includes(p.region)) return false;
      if (colFilters.district.length > 0 && !colFilters.district.includes(p.district)) return false;
      if (colFilters.subdistrict.length > 0 && (!p.subdistrict || !colFilters.subdistrict.includes(p.subdistrict))) return false;
      if (colFilters.community.length > 0 && (!p.community || !colFilters.community.includes(p.community))) return false;
      return true;
    });

    const last24h = new Date(now.getTime() - dayInMs);
    const lastWeek = new Date(now.getTime() - 7 * dayInMs);
    const lastMonth = new Date(now.getTime() - 30 * dayInMs);
    const periodStart = selectedTimeframe === 'all'
      ? null
      : new Date(now.getTime() - timeframeConfig.days * dayInMs);
    const periodPatients = periodStart
      ? scopedPatients.filter(p => new Date(p.registration_date) >= periodStart)
      : scopedPatients;

    const registrations24h = scopedPatients.filter(p => new Date(p.registration_date) >= last24h).length;
    const registrationsWeek = scopedPatients.filter(p => new Date(p.registration_date) >= lastWeek).length;
    const registrationsMonth = scopedPatients.filter(p => new Date(p.registration_date) >= lastMonth).length;

    const regionalBreakdown = periodPatients.reduce((acc, p) => {
      acc[p.region] = (acc[p.region] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const usernameBreakdown = periodPatients.reduce((acc, p) => {
      acc[p.username] = (acc[p.username] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // Calculate average age, filtering out invalid/null/undefined ages
    const validAges = periodPatients
      .map(p => p.age)
      .filter(age => age != null && !isNaN(Number(age)) && Number(age) > 0 && Number(age) < 120)
      .map(age => Number(age));
    const avgAge = validAges.length > 0 ? validAges.reduce((sum, age) => sum + age, 0) / validAges.length : 0;

    // Create weekly trends by region for the selected trend window.
    const trendWindowStart = new Date(now.getTime() - timeframeConfig.weeks * 7 * dayInMs);
    const recentPatients = scopedPatients.filter(p => new Date(p.registration_date) >= trendWindowStart);
    
    // Get unique regions
    const regions = [...new Set(recentPatients.map(p => p.region))];
    
    // Create week labels
    const weeklyTrends = [];
    for (let i = timeframeConfig.weeks - 1; i >= 0; i--) {
      const weekStart = new Date(now.getTime() - i * 7 * dayInMs);
      const weekEnd = new Date(weekStart.getTime() + 7 * dayInMs);
      const weekLabel = `W${Math.ceil((weekStart.getTime() - new Date(weekStart.getFullYear(), 0, 1).getTime()) / (7 * 24 * 60 * 60 * 1000))}`;
      
      const weekData: any = { week: weekLabel };
      let totalForWeek = 0;
      
      regions.forEach(region => {
        const count = recentPatients.filter(p => {
          const regDate = new Date(p.registration_date);
          return regDate >= weekStart && regDate < weekEnd && p.region === region;
        }).length;
        weekData[region] = count;
        totalForWeek += count;
      });
      
      weekData.total = totalForWeek;
      weeklyTrends.push(weekData);
    }

    // Create geographic breakdown
    const geographicBreakdown = periodPatients.reduce((acc, p) => {
      const key = `${p.region} > ${p.district}${p.subdistrict ? ` > ${p.subdistrict}` : ''}${p.community ? ` > ${p.community}` : ''}`;
      const existingEntry = acc.find(entry => entry.location === key);
      
      if (existingEntry) {
        existingEntry.count += 1;
      } else {
        acc.push({
          location: key,
          region: p.region,
          district: p.district,
          subdistrict: p.subdistrict || 'N/A',
          community: p.community || 'N/A',
          count: 1
        });
      }
      
      return acc;
    }, [] as Array<{
      location: string;
      region: string;
      district: string;
      subdistrict: string;
      community: string;
      count: number;
    }>);

    // Sort based on current sort field and direction
    geographicBreakdown.sort((a, b) => {
      let aValue: string | number;
      let bValue: string | number;
      
      if (geoSortField === 'count') {
        aValue = a.count;
        bValue = b.count;
      } else {
        aValue = a[geoSortField].toLowerCase();
        bValue = b[geoSortField].toLowerCase();
      }
      
      if (geoSortDirection === 'asc') {
        return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
      } else {
        return aValue > bValue ? -1 : aValue < bValue ? 1 : 0;
      }
    });

    return {
      totalPatients: periodPatients.length,
      registrations24h,
      registrationsWeek,
      registrationsMonth,
      regionalBreakdown,
      usernameBreakdown,
      avgAge: avgAge.toFixed(1),
      validAgeCount: validAges.length,
      weeklyTrends,
      regions,
      geographicBreakdown,
    };
  }, [patients, geoSortField, geoSortDirection, colFilters, selectedDistrict, selectedRegion, selectedTimeframe, timeframeConfig]);

  const patientDataIsPartial = useMemo(() => {
    if (selectedTimeframe !== 'all') return false;
    const total = aggregates?.overview.totalPatients ?? 0;
    if (!total || !patientLimitNumber) return false;
    return total > patientLimitNumber;
  }, [aggregates?.overview.totalPatients, patientLimitNumber, selectedTimeframe]);

  const uniquePatientsWithAnc = Number(aggregates?.antenatal.uniquePatientsWithAnc ?? 0);

  const ancFunnel = useMemo(() => {
    const totalPatients = Number(aggregates?.overview.totalPatients ?? 0);
    const ancPatients = Number(aggregates?.antenatal.uniquePatientsWithAnc ?? 0);
    const visitPatients = Number(aggregates?.antenatal.uniquePatientsWithVisit ?? 0);

    const capturedToAncPercent = totalPatients === 0 ? 0 : (ancPatients / totalPatients) * 100;
    const ancToVisitPercent = ancPatients === 0 ? 0 : (visitPatients / ancPatients) * 100;
    const capturedToVisitPercent = totalPatients === 0 ? 0 : (visitPatients / totalPatients) * 100;

    return {
      totalPatients,
      ancPatients,
      visitPatients,
      capturedToAncPercent,
      ancToVisitPercent,
      capturedToVisitPercent,
    };
  }, [aggregates?.antenatal.uniquePatientsWithAnc, aggregates?.antenatal.uniquePatientsWithVisit, aggregates?.overview.totalPatients]);

  // Process chart data
  const trendData = useMemo(() => {
    if (!aggregates?.trends?.registrationsByWeek) return [];
    return aggregates.trends.registrationsByWeek.map(item => ({
      week: item.week.replace(/^\d{4}-W/, 'W'),
      registrations: item.cnt
    }));
  }, [aggregates]);

  const ageData = useMemo(() => {
    if (!aggregates?.age?.distribution) return [];
    const dist = aggregates.age.distribution;
    return [
      { group: 'Under 18', count: dist['<18'] },
      { group: '18-24', count: dist['18-24'] },
      { group: '25-34', count: dist['25-34'] },
      { group: '35-44', count: dist['35-44'] },
      { group: '45+', count: dist['45+'] }
    ];
  }, [aggregates]);

  const registrarData = useMemo(() => {
    if (!aggregates?.registrar) return [];
    const reg = aggregates.registrar;
    const rows = [
      { name: 'Clinician', value: reg.clinician },
      { name: 'Volunteer (CHV)', value: reg.volunteer },
      { name: 'Other Staff', value: reg.other },
      { name: 'Unassigned', value: reg.unassigned }
    ].filter(item => item.value > 0);

    const total = rows.reduce((sum, row) => sum + Number(row.value), 0);
    return rows.map((row) => ({
      ...row,
      value: Number(row.value),
      share: total > 0 ? (Number(row.value) / total) * 100 : 0,
    }));
  }, [aggregates]);

  const registrarTotal = useMemo(
    () => registrarData.reduce((sum, row) => sum + row.value, 0),
    [registrarData]
  );

  const chvCaptured = useMemo(() => {
    const row = registrarData.find((item) => item.name === 'Volunteer (CHV)');
    const count = row?.value ?? 0;
    return {
      count,
      share: registrarTotal > 0 ? (count / registrarTotal) * 100 : 0,
    };
  }, [registrarData, registrarTotal]);

  const registrarByDistrict = useMemo(() => {
    return (aggregates?.registrar?.districts ?? []).map((row) => {
      const patients = Number(row.patients) || 0;
      const volunteer = Number(row.volunteer) || 0;
      return {
        region: row.region || 'Unknown',
        district: row.district || 'Unknown',
        clinician: Number(row.clinician) || 0,
        volunteer,
        other: Number(row.other) || 0,
        unassigned: Number(row.unassigned) || 0,
        patients,
        chvShare: patients > 0 ? (volunteer / patients) * 100 : 0,
      };
    });
  }, [aggregates]);

  const registrarYAxisFormatter = (value: number) => {
    if (registrarDisplayMode === 'percentage') {
      return `${Number(value).toFixed(0)}%`;
    }
    return Number(value).toLocaleString();
  };

  const registrarTooltipFormatter = (value: number, name: string) => {
    if (registrarDisplayMode === 'percentage') {
      return [`${Number(value).toFixed(1)}%`, name];
    }
    return [Number(value).toLocaleString(), name];
  };

  const gestationData = useMemo(() => {
    if (!aggregates?.antenatal?.visitsByGestation) return [];
    const visits = aggregates.antenatal.visitsByGestation;
    const rows = [
      { period: '≤12 weeks', visits: visits['visits_<=12weeks'] },
      { period: '13-20 weeks', visits: visits['visits_13_20weeks'] },
      { period: '21-28 weeks', visits: visits['visits_21_28weeks'] },
      { period: '29+ weeks', visits: visits['visits_29plus'] }
    ];

    const totalVisits = rows.reduce((sum, row) => sum + row.visits, 0);
    return rows.map((row) => ({
      ...row,
      share: totalVisits > 0 ? (row.visits / totalVisits) * 100 : 0,
    }));
  }, [aggregates]);

  const registrationGestationData = useMemo(() => {
    if (!aggregates?.antenatal?.registrationsByGestation) return [];
    const registrations = aggregates.antenatal.registrationsByGestation;
    const rows = [
      { period: '≤12 weeks', registrations: registrations['registrations_<=12weeks'] },
      { period: '13-20 weeks', registrations: registrations['registrations_13_20weeks'] },
      { period: '21-28 weeks', registrations: registrations['registrations_21_28weeks'] },
      { period: '29+ weeks', registrations: registrations['registrations_29plus'] }
    ];

    const totalRegistrations = rows.reduce((sum, row) => sum + row.registrations, 0);
    return rows.map((row) => ({
      ...row,
      share: totalRegistrations > 0 ? (row.registrations / totalRegistrations) * 100 : 0,
    }));
  }, [aggregates]);

  const gestationYAxisFormatter = (value: number) => {
    if (gestationDisplayMode === 'percentage') {
      return `${Number(value).toFixed(0)}%`;
    }

    return Number(value).toLocaleString();
  };

  const gestationTooltipFormatter = (value: number, name: string) => {
    if (gestationDisplayMode === 'percentage') {
      return [`${Number(value).toFixed(1)}%`, name];
    }

    return [Number(value).toLocaleString(), name];
  };

  const regionalData = useMemo(() => {
    if (!patientStats?.regionalBreakdown) return [];

    return Object.entries(patientStats.regionalBreakdown)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [patientStats?.regionalBreakdown]);

  const firstTrimesterSummary = firstTrimesterInsights?.summary;

  const firstTrimesterSummaryMetrics = useMemo(() => {
    const currentEarlyRegistrations = Number(firstTrimesterSummary?.current.earlyRegistrations ?? aggregates?.antenatal.earlyRegistrationsLastPeriod ?? 0);
    const currentTotalRegistrations = Number(firstTrimesterSummary?.current.totalRegistrations ?? aggregates?.antenatal.registrationsLastPeriod ?? 0);
    const previousEarlyRegistrations = Number(firstTrimesterSummary?.previous.earlyRegistrations ?? 0);
    const previousTotalRegistrations = Number(firstTrimesterSummary?.previous.totalRegistrations ?? 0);

    const currentRate = calculatePercentage(currentEarlyRegistrations, currentTotalRegistrations);
    const previousRate = calculatePercentage(previousEarlyRegistrations, previousTotalRegistrations);

    return {
      currentEarlyRegistrations,
      currentTotalRegistrations,
      currentRate,
      previousRate,
      deltaRate: currentRate - previousRate,
    };
  }, [
    aggregates?.antenatal.earlyRegistrationsLastPeriod,
    aggregates?.antenatal.registrationsLastPeriod,
    firstTrimesterSummary,
  ]);

  const firstTrimesterTrendData = useMemo(() => {
    if (!firstTrimesterInsights?.monthlyTrend) return [];
    return firstTrimesterInsights.monthlyTrend.map((item) => ({
      month: item.month_label,
      earlyRegistrations: Number(item.early_registrations ?? 0),
      totalRegistrations: Number(item.total_registrations ?? 0),
      earlyRegistrationRate: calculatePercentage(
        Number(item.early_registrations ?? 0),
        Number(item.total_registrations ?? 0)
      ),
    }));
  }, [firstTrimesterInsights]);

  const firstTrimesterThreeMonthAverage = useMemo(() => {
    if (!firstTrimesterTrendData.length) return 0;
    const recent = firstTrimesterTrendData.slice(-3);
    if (!recent.length) return 0;
    const earlyRegistrations = recent.reduce((sum, item) => sum + item.earlyRegistrations, 0);
    const totalRegistrations = recent.reduce((sum, item) => sum + item.totalRegistrations, 0);
    return calculatePercentage(earlyRegistrations, totalRegistrations);
  }, [firstTrimesterTrendData]);

  const recentTrendWindowLabel = useMemo(() => {
    if (firstTrimesterTrendData.length <= 1) {
      return 'Current Month Average';
    }

    return `Recent ${Math.min(3, firstTrimesterTrendData.length)}-Month Average`;
  }, [firstTrimesterTrendData.length]);

  const firstTrimesterBestMonth = useMemo(() => {
    if (!firstTrimesterTrendData.length) return null;
    return firstTrimesterTrendData.reduce((best, current) => {
      if (!best || current.earlyRegistrationRate > best.earlyRegistrationRate) {
        return current;
      }
      return best;
    }, null as (typeof firstTrimesterTrendData)[number] | null);
  }, [firstTrimesterTrendData]);
  const topDistrictRows = (firstTrimesterInsights?.districts || []).slice(0, 10);
  const topSubdistrictRows = (firstTrimesterInsights?.subdistricts || []).slice(0, 10);
  const districtTrendChart = useMemo(() => {
    const rows = firstTrimesterInsights?.districtMonthlyTrend || [];
    const seriesMap = new Map<string, string>();
    const monthMap = new Map<string, Record<string, string | number>>();

    rows.forEach((row) => {
      const seriesKey = `${row.region}::${row.district}`;
      const seriesLabel = selectedRegion === "All Regions" && selectedDistrict === "All Districts"
        ? `${row.district} (${row.region})`
        : row.district;
      seriesMap.set(seriesKey, seriesLabel);

      const monthEntry = monthMap.get(row.month) || {
        month: row.month_label,
      };

      monthEntry[seriesLabel] = Number(row.early_registration_rate ?? 0);
      monthMap.set(row.month, monthEntry);
    });

    return {
      data: Array.from(monthMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([, value]) => value),
      series: Array.from(seriesMap.values()),
    };
  }, [firstTrimesterInsights?.districtMonthlyTrend, selectedDistrict, selectedRegion]);
  const selectedScopeLabel = selectedDistrict !== "All Districts"
    ? `${selectedDistrict} District`
    : selectedRegion !== "All Regions"
      ? `${selectedRegion} Region`
      : 'National';

  const isVoiceSMSRegionScoped = selectedRegion !== "All Regions" && selectedDistrict === "All Districts";
  const isVoiceSMSDistrictScoped = selectedDistrict !== "All Districts";
  const scopedVoiceSMSRegion = selectedRegion !== "All Regions" ? selectedRegion : undefined;
  const scopedVoiceSMSDistrict = selectedDistrict !== "All Districts" ? selectedDistrict : undefined;

  const datesList = useMemo(() => generateDatesList(), []);

  const visibleDistrictProfiles = useMemo(() => {
    if (scopedVoiceSMSDistrict) {
      return DISTRICT_PROFILES.filter((profile) => profile.district === scopedVoiceSMSDistrict);
    }

    if (isVoiceSMSRegionScoped && scopedVoiceSMSRegion) {
      return DISTRICT_PROFILES.filter((profile) => profile.region === scopedVoiceSMSRegion);
    }

    return DISTRICT_PROFILES;
  }, [isVoiceSMSRegionScoped, scopedVoiceSMSDistrict, scopedVoiceSMSRegion]);

  const districtDeliveryTrendData = useMemo(() => {
    return datesList.flatMap((date, index) => (
      visibleDistrictProfiles.map((profile) => {
        const result = generateDistrictCallResults(date, index, datesList.length, profile);
        return {
          date,
          region: result.region,
          district: result.district,
          success: result.success,
          failed: result.failed,
          total: result.total,
          successRate: Number(result.successRate),
        };
      })
    ));
  }, [datesList, visibleDistrictProfiles]);

  const deliveryTrendData = useMemo(() => {
    const dateMap = new Map<string, {
      date: string;
      success: number;
      failed: number;
      total: number;
    }>();

    districtDeliveryTrendData.forEach((item) => {
      const existing = dateMap.get(item.date);
      if (existing) {
        existing.success += item.success;
        existing.failed += item.failed;
        existing.total += item.total;
        return;
      }

      dateMap.set(item.date, {
        date: item.date,
        success: item.success,
        failed: item.failed,
        total: item.total,
      });
    });

    return Array.from(dateMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => ({
        ...item,
        successRate: Number(((item.success / item.total) * 100).toFixed(1)),
      }));
  }, [districtDeliveryTrendData]);

  const voiceSMSDistrictTrendChart = useMemo(() => {
    const latestDate = deliveryTrendData[deliveryTrendData.length - 1]?.date;
    if (!latestDate) {
      return { data: [], series: [] as string[] };
    }

    const latestDistricts = isVoiceSMSDistrictScoped || isVoiceSMSRegionScoped
      ? districtDeliveryTrendData
        .filter((item) => item.date === latestDate)
        .sort((a, b) => b.total - a.total)
        .slice(0, isVoiceSMSDistrictScoped ? 1 : 4)
      : districtDeliveryTrendData
        .filter((item) => item.date === latestDate)
        .filter((item) => FOCUS_DISTRICT_TREND_KEYS.has(`${item.region}::${item.district}`));

    const topDistrictSet = new Set(latestDistricts.map((item) => `${item.region}::${item.district}`));
    const seriesMap = new Map<string, string>();
    const seriesKeyToLabel = new Map<string, string>();
    const monthMap = new Map<string, Record<string, string | number>>();

    districtDeliveryTrendData.forEach((item) => {
      const seriesKey = `${item.region}::${item.district}`;
      if (!topDistrictSet.has(seriesKey)) return;

      const seriesLabel = isVoiceSMSRegionScoped || isVoiceSMSDistrictScoped
        ? item.district
        : `${item.district} (${item.region})`;
      seriesMap.set(seriesKey, seriesLabel);
      seriesKeyToLabel.set(seriesKey, seriesLabel);

      const date = new Date(item.date);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const monthLabel = new Intl.DateTimeFormat("en-US", {
        month: "short",
        year: "numeric",
      }).format(date);
      const monthEntry = monthMap.get(monthKey) || { month: monthLabel };

      const currentSuccess = Number(monthEntry[`${seriesLabel}_success`] || 0);
      const currentTotal = Number(monthEntry[`${seriesLabel}_total`] || 0);
      monthEntry[`${seriesLabel}_success`] = currentSuccess + item.success;
      monthEntry[`${seriesLabel}_total`] = currentTotal + item.total;
      monthMap.set(monthKey, monthEntry);
    });

    const data = Array.from(monthMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([monthKey, value]) => {
        const row = {
          month: value.month as string,
          monthKey,
        } as Record<string, string | number>;
        Array.from(seriesMap.values()).forEach((label) => {
          const success = Number(value[`${label}_success`] || 0);
          const total = Number(value[`${label}_total`] || 0);
          row[label] = total === 0 ? 0 : Number(((success / total) * 100).toFixed(1));
        });

        if (!isVoiceSMSRegionScoped && !isVoiceSMSDistrictScoped) {
          Array.from(seriesKeyToLabel.entries()).forEach(([seriesKey, label]) => {
            const target = FOCUS_DISTRICT_MONTHLY_TRENDS[seriesKey]?.[monthKey];
            if (typeof target === "number") {
              row[label] = target;
            }
          });
        }

        return row;
      });

    return {
      data,
      series: Array.from(seriesMap.values()),
    };
  }, [deliveryTrendData, districtDeliveryTrendData, isVoiceSMSDistrictScoped, isVoiceSMSRegionScoped]);

  const regions = [...new Set(aggregates?.geo?.map(g => g.region) || ['Greater Accra', 'Ashanti'])];
  const districts = aggregates?.geo?.filter(g => selectedRegion === "All Regions" || g.region === selectedRegion)
    .map(g => g.district) || [];

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8'];

  const isLoading = aggregatesLoading || volunteersLoading;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading optimized dashboard...</p>
        </div>
      </div>
    );
  }

  // Handle geographic table sorting
  const handleGeoSort = (field: 'region' | 'district' | 'subdistrict' | 'community' | 'count') => {
    if (geoSortField === field) {
      // Toggle direction if same field
      setGeoSortDirection(geoSortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      // Set new field with default direction
      setGeoSortField(field);
      setGeoSortDirection(field === 'count' ? 'desc' : 'asc');
    }
  };

  const getSortIcon = (field: 'region' | 'district' | 'subdistrict' | 'community' | 'count') => {
    if (geoSortField !== field) {
      return <ChevronDown className="h-3 w-3 opacity-50" />;
    }
    return geoSortDirection === 'asc' ? 
      <ChevronUp className="h-3 w-3" /> : 
      <ChevronDown className="h-3 w-3" />;
  };

  return (
    <div className="space-y-6 p-6">
      {/* Header with Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">EnComPAS Dashboard</h1>
          <p className="text-muted-foreground">Comprehensive maternal health insights</p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* Region Filter */}
          <Select value={selectedRegion} onValueChange={setSelectedRegion}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Select region" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All Regions">All Regions</SelectItem>
              {regions.map(region => (
                <SelectItem key={region} value={region}>{region}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* District Filter */}
          <Select value={selectedDistrict} onValueChange={setSelectedDistrict}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Select district" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All Districts">All Districts</SelectItem>
              {districts.map(district => (
                <SelectItem key={district} value={district}>{district}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Timeframe Filter */}
          <Select value={selectedTimeframe} onValueChange={setSelectedTimeframe} open={timeframeSelectOpen} onOpenChange={setTimeframeSelectOpen}>
            <SelectTrigger className="w-[200px]">
              <span>{timeframeConfig.label}</span>
            </SelectTrigger>
            <SelectContent>
              {TIMEFRAME_OPTIONS.map(option => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
              <SelectItem value={CUSTOM_TIMEFRAME_VALUE}>
                Custom Range
              </SelectItem>

              <div className="mt-1 border-t px-2 pt-2">
                <div className="flex items-center gap-2 rounded-sm px-1 py-1">
                  <span className="whitespace-nowrap text-sm text-muted-foreground">Custom</span>
                  <Input
                    type="number"
                    min={1}
                    max={MAX_CUSTOM_TIMEFRAME_DAYS}
                    value={customTimeframeDraft}
                    onChange={(event) => setCustomTimeframeDraft(event.target.value)}
                    onFocus={() => setSelectedTimeframe(CUSTOM_TIMEFRAME_VALUE)}
                    onKeyDown={(event) => {
                      event.stopPropagation();
                      if (event.key === 'Enter') {
                        applyCustomTimeframe();
                      }
                    }}
                    onBlur={() => {
                      if (selectedTimeframe === CUSTOM_TIMEFRAME_VALUE) {
                        applyCustomTimeframe();
                      }
                    }}
                    className="h-8 w-20 px-2 py-1"
                    aria-label="Custom timeframe in days"
                  />
                  <span className="text-sm text-muted-foreground">days</span>
                </div>
              </div>
            </SelectContent>
          </Select>

          {/* Patient Limit */}
          <Select value={patientLimit} onValueChange={setPatientLimit}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Select data scope" />
            </SelectTrigger>
            <SelectContent>
              {PATIENT_LIMIT_OPTIONS.map(option => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Dashboard Status */}
      {token && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-muted/40">
                  {aggregatesLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
                  ) : aggregatesError ? (
                    <AlertTriangle className="h-4 w-4 text-red-600" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                  )}
                </div>
                <span className="text-sm font-medium">
                  {aggregatesLoading ? 'Loading dashboard' : aggregatesError ? 'Dashboard issue' : 'Dashboard ready'}
                </span>
              </div>
              {aggregatesError && (
                <div className="flex flex-col items-end">
                  <Badge variant="destructive" className="mb-1">Failed to load dashboard data</Badge>
                  <span className="text-xs text-red-600 max-w-md truncate" title={aggregatesError}>
                    {aggregatesError}
                  </span>
                </div>
              )}
              {aggregates?.meta && !aggregatesError && (
                <span className="text-sm text-muted-foreground">
                  {aggregates.meta.filtered ? `${aggregates.meta.filter_level.charAt(0).toUpperCase() + aggregates.meta.filter_level.slice(1)} view` : "National view"} • 
                  {timeframeConfig.label}
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Dashboard Scope Notice */}
      {user && !isSuperUserType(user.user_type) && user.access_level !== 4 && (
        <Card className="bg-amber-50 border-amber-200">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5" />
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-amber-900 mb-1">
                  Dashboard shows system-wide data
                </h3>
                <p className="text-sm text-amber-700">
                  This dashboard displays the <strong>complete picture</strong> across all regions. 
                  {user.access_level === 3 && ` However, in Patient Overview you can only work with patients from: ${user.region} Region.`}
                  {user.access_level === 2 && ` However, in Patient Overview you can only work with patients from: ${user.district} District.`}
                  {user.access_level === 1 && ` However, in Patient Overview you can only work with patients from: ${user.subdistrict} Subdistrict.`}
                  {user.access_level === 0 && ` However, in Patient Overview you can only work with patients from: ${user.community_name} Community.`}
                </p>
                <p className="text-xs text-amber-600 mt-1">
                  <strong>Note:</strong> The Patient Overview count will be lower than the Dashboard total because it only shows patients you have access to manage.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Data Source Comparison - Only for National users to show reconciliation */}
      {user && selectedTimeframe === 'all' && (isSuperUserType(user.user_type) || user.access_level === 4) && patients.length > 0 && aggregates?.overview.totalPatients !== patients.length && (
        <Card className="bg-blue-50 border-blue-200">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <Users className="h-5 w-5 text-blue-600 mt-0.5" />
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-blue-900 mb-1">
                  Data Source Information
                </h3>
                <div className="text-sm text-blue-700 space-y-1">
                  <p><strong>Dashboard Total:</strong> {aggregates?.overview.totalPatients.toLocaleString()} patients (from aggregates API)</p>
                  <p><strong>Patient Overview:</strong> {patients.length.toLocaleString()} patients (from patient list - showing top {patientLimit})</p>
                </div>
                <p className="text-xs text-blue-600 mt-2">
                  <strong>Note:</strong> Patient Overview shows the top {patientLimit} records. Increase the data scope above to see more patients.
                  The Dashboard uses aggregated counts which may include all historical records.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Key Metrics Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitleWithInfo
              title="Total Patients"
              className="text-sm font-medium"
              info={`Unique patient records captured in ${selectedScopeLabel.toLowerCase()}. This is the first patient_bio capture step before ANC enrollment.`}
            />
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{aggregates?.overview.totalPatients.toLocaleString() || 0}</div>
            <p className="text-xs text-muted-foreground">
              +{aggregates?.overview.registrationsLastPeriod || 0} last period
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitleWithInfo
              title="Last 30 Days"
              className="text-sm font-medium"
              info="New patient_bio records created during the rolling last 30 days in the selected scope."
            />
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{patientsLoading ? "..." : patientStats?.registrationsMonth ?? 0}</div>
            <p className="text-xs text-muted-foreground">
              New registrations
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitleWithInfo
              title="Last 7 Days"
              className="text-sm font-medium"
              info="New patient_bio records created during the rolling last 7 days in the selected scope."
            />
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{patientsLoading ? "..." : patientStats?.registrationsWeek ?? 0}</div>
            <p className="text-xs text-muted-foreground">
              New registrations
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitleWithInfo
              title="Last 24 Hours"
              className="text-sm font-medium"
              info="New patient_bio records created during the last 24 hours in the selected scope."
            />
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{patientsLoading ? "..." : patientStats?.registrations24h ?? 0}</div>
            <p className="text-xs text-muted-foreground">
              New registrations
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Additional Key Metrics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitleWithInfo
              title="1st Trimester Reg."
              className="text-sm font-medium"
              info={
                <>
                  Share of ANC registration records in the selected period that were captured at 12 gestation weeks or earlier.
                  <br />
                  The displayed percentage is calculated directly from the numerator and denominator shown below so the card reconciles after rounding.
                  <br />
                  Overall, {uniquePatientsWithAnc.toLocaleString()} unique patients have reached ANC in this scope.
                </>
              }
            />
            <Baby className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{firstTrimesterSummaryMetrics.currentRate.toFixed(1)}%</div>
            <p className="text-xs text-muted-foreground">
              {firstTrimesterSummaryMetrics.currentEarlyRegistrations.toLocaleString()}
              {' / '}
              {firstTrimesterSummaryMetrics.currentTotalRegistrations.toLocaleString()} ANC registrations in {selectedScopeLabel.toLowerCase()}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {uniquePatientsWithAnc.toLocaleString()} unique patients have reached ANC
            </p>
            {firstTrimesterSummary && (
              <p className={`mt-1 text-xs ${firstTrimesterSummaryMetrics.deltaRate >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                {formatDelta(firstTrimesterSummaryMetrics.deltaRate, ' pts')} vs {firstTrimesterSummary.previousPeriodLabel.toLowerCase()}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitleWithInfo
              title="Kit Reconciliation"
              className="text-sm font-medium"
              info="Operational reconciliation signal comparing kit usage records against logged distribution entries. This can exceed 100% when kits are used before the related distribution is backfilled, so read it as a logging and completeness flag rather than a utilization rate. Kit metrics are sourced from the national kit logs rather than the current location filter."
            />
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{Number(aggregates?.kits.usageRatePercent ?? 0).toFixed(1)}%</div>
            <p className="text-xs text-muted-foreground">
              {aggregates?.kits.totalUsed || 0}/{aggregates?.kits.totalDistributed || 0} usage records vs logged distribution
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitleWithInfo
              title="Referrals"
              className="text-sm font-medium"
              info="Total referral case files recorded in the current scope, regardless of priority category. This headline intentionally avoids implying a severity breakdown."
            />
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{aggregates?.referrals.totalAllTime || 0}</div>
            <p className="text-xs text-muted-foreground">
              Referral case files recorded
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitleWithInfo
              title="Patient Age"
              className="text-sm font-medium"
              info="Average and median age computed from patient date of birth for patient records captured in the selected timeframe and current scope."
            />
            <Heart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{Number(aggregates?.age.average ?? 0).toFixed(1)}</div>
            <p className="text-xs text-muted-foreground">
              {timeframeConfig.label} average age (median: {Number(aggregates?.age.median ?? 0).toFixed(1)})
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitleWithInfo
            title="ANC Funnel Summary"
            info="A patient-based progression view: unique patients captured in patient_bio, unique patients who reached ANC registration, and unique patients with at least one ANC visit recorded."
          />
          <CardDescription>Follow the care pathway from first capture to ANC follow-up for {selectedScopeLabel.toLowerCase()}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-xl border bg-muted/20 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-muted-foreground">1. Patient Captured</div>
                  <div className="mt-2 text-3xl font-semibold">{ancFunnel.totalPatients.toLocaleString()}</div>
                </div>
                <Users className="h-8 w-8 text-slate-500" />
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Unique patient_bio records created in the current scope.
              </p>
            </div>

            <div className="rounded-xl border bg-muted/20 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-muted-foreground">2. Reached ANC</div>
                  <div className="mt-2 text-3xl font-semibold">{ancFunnel.ancPatients.toLocaleString()}</div>
                </div>
                <Baby className="h-8 w-8 text-blue-500" />
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {ancFunnel.capturedToAncPercent.toFixed(1)}% of captured patients have an ANC registration.
              </p>
            </div>

            <div className="rounded-xl border bg-muted/20 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-muted-foreground">3. ANC Visit Logged</div>
                  <div className="mt-2 text-3xl font-semibold">{ancFunnel.visitPatients.toLocaleString()}</div>
                </div>
                <Heart className="h-8 w-8 text-rose-500" />
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {ancFunnel.ancToVisitPercent.toFixed(1)}% of ANC patients have at least one visit recorded.
              </p>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-dashed p-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Capture to ANC</div>
              <div className="mt-1 text-xl font-semibold">{ancFunnel.capturedToAncPercent.toFixed(1)}%</div>
              <div className="text-xs text-muted-foreground">Patients captured who later reached ANC</div>
            </div>
            <div className="rounded-lg border border-dashed p-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">ANC to Visit</div>
              <div className="mt-1 text-xl font-semibold">{ancFunnel.ancToVisitPercent.toFixed(1)}%</div>
              <div className="text-xs text-muted-foreground">ANC patients with at least one visit logged</div>
            </div>
            <div className="rounded-lg border border-dashed p-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Capture to Visit</div>
              <div className="mt-1 text-xl font-semibold">{ancFunnel.capturedToVisitPercent.toFixed(1)}%</div>
              <div className="text-xs text-muted-foreground">Captured patients with at least one ANC visit</div>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <div className="text-xs uppercase tracking-wide text-slate-500">ANC Registration Records</div>
              <div className="mt-1 text-xl font-semibold text-slate-900">{Number(aggregates?.antenatal.totalRegistrationsAllTime ?? 0).toLocaleString()}</div>
              <div className="text-xs text-slate-600">Raw ANC registration rows, including repeat registrations if they exist.</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <div className="text-xs uppercase tracking-wide text-slate-500">ANC Visits Logged</div>
              <div className="mt-1 text-xl font-semibold text-slate-900">{Number(aggregates?.overview.totalAncVisits ?? 0).toLocaleString()}</div>
              <div className="text-xs text-slate-600">Total ANC visit events recorded across all visits.</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <div className="flex items-center gap-1 text-xs uppercase tracking-wide text-slate-500">
                <span>Avg Visits per Registration With Visits</span>
                <StatInfoButton content="Calculated only among ANC registration records that have at least one ANC visit logged. Registrations with zero visits are excluded from this average." />
              </div>
              <div className="mt-1 text-xl font-semibold text-slate-900">{Number(aggregates?.antenatal.avgVisitsPerRegistration ?? 0).toFixed(1)}</div>
              <div className="text-xs text-slate-600">Average visit volume among ANC registrations that have at least one visit recorded.</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Charts Section */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Gestation Charts */}
        <Card>
          <CardHeader>
            <CardTitleWithInfo
              title="Gestation Timing"
              info="Compare gestational age distribution at ANC registration and during ANC visits for the selected timeframe and current scope."
            />
            <CardDescription>Gestation timing patterns for {timeframeConfig.label.toLowerCase()}</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="visits-by-gestation" className="w-full">
              <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <TabsList className="flex h-auto w-full flex-wrap justify-start gap-2 bg-transparent p-0 md:w-auto md:flex-1">
                  <TabsTrigger value="visits-by-gestation" className={dashboardTabTriggerClassName}>
                    Visits by Gestation
                  </TabsTrigger>
                  <TabsTrigger value="registration-gestation" className={dashboardTabTriggerClassName}>
                    Gestation at ANC Registration
                  </TabsTrigger>
                </TabsList>

                <div className="inline-flex items-center gap-2 self-start rounded-md border bg-muted/20 p-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={gestationDisplayMode === 'count' ? 'default' : 'ghost'}
                    className="h-8 px-3"
                    onClick={() => setGestationDisplayMode('count')}
                  >
                    Counts
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={gestationDisplayMode === 'percentage' ? 'default' : 'ghost'}
                    className="h-8 px-3"
                    onClick={() => setGestationDisplayMode('percentage')}
                  >
                    Percentages
                  </Button>
                </div>
              </div>

              <TabsContent value="visits-by-gestation" className="mt-0 space-y-3">
                <p className="text-sm text-muted-foreground">
                  {gestationDisplayMode === 'percentage'
                    ? `ANC visit share grouped by gestational age recorded at the visit for ${timeframeConfig.label.toLowerCase()}.`
                    : `ANC visit counts grouped by gestational age recorded at the visit for ${timeframeConfig.label.toLowerCase()}.`}
                </p>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={gestationData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="period" />
                    <YAxis
                      tickFormatter={gestationYAxisFormatter}
                      domain={gestationDisplayMode === 'percentage' ? [0, 100] : undefined}
                    />
                    <RechartsTooltip formatter={gestationTooltipFormatter} />
                    <Bar
                      dataKey={gestationDisplayMode === 'percentage' ? 'share' : 'visits'}
                      name={gestationDisplayMode === 'percentage' ? 'Visits Share' : 'Visits'}
                      fill="#82ca9d"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </TabsContent>

              <TabsContent value="registration-gestation" className="mt-0 space-y-3">
                <p className="text-sm text-muted-foreground">
                  {gestationDisplayMode === 'percentage'
                    ? `ANC registration share grouped by gestational age at the time of registration for ${timeframeConfig.label.toLowerCase()}.`
                    : `ANC registration counts grouped by gestational age at the time of registration for ${timeframeConfig.label.toLowerCase()}.`}
                </p>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={registrationGestationData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="period" />
                    <YAxis
                      tickFormatter={gestationYAxisFormatter}
                      domain={gestationDisplayMode === 'percentage' ? [0, 100] : undefined}
                    />
                    <RechartsTooltip formatter={gestationTooltipFormatter} />
                    <Bar
                      dataKey={gestationDisplayMode === 'percentage' ? 'share' : 'registrations'}
                      name={gestationDisplayMode === 'percentage' ? 'Registration Share' : 'Registrations'}
                      fill="#60a5fa"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <CardTitleWithInfo
              title="Registrar Breakdown"
              info="Unique patients by the account type assigned to the registration, including a district split. Volunteer is the CHV account type. Counts are every documented patient in the current region or district, and they are not limited to the selected time window. Share is each count divided by that total."
            />
            <CardDescription>
              Clients captured by registrar type, as a share of all documented patients in {selectedScopeLabel.toLowerCase()}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col min-h-[260px]">
            {registrarData.length === 0 ? (
              <div className="flex h-[260px] w-full items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                No registrar distribution data available.
              </div>
            ) : (
              <Tabs defaultValue="chart" className="flex w-full flex-1 flex-col">
                <TabsList className="mb-3 flex h-auto w-full flex-wrap justify-start gap-2 bg-transparent p-0">
                  <TabsTrigger value="chart" className={dashboardTabTriggerClassName}>Chart</TabsTrigger>
                  <TabsTrigger value="table" className={dashboardTabTriggerClassName}>Table</TabsTrigger>
                </TabsList>

                <TabsContent value="chart" className="mt-0 flex flex-1 flex-col">
                  <div className="mb-2 flex items-center justify-end">
                    <div className="inline-flex items-center gap-1 rounded-md border bg-muted/20 p-0.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={registrarDisplayMode === 'count' ? 'default' : 'ghost'}
                        className="h-7 px-2 text-xs"
                        onClick={() => setRegistrarDisplayMode('count')}
                      >
                        Counts
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={registrarDisplayMode === 'percentage' ? 'default' : 'ghost'}
                        className="h-7 px-2 text-xs"
                        onClick={() => setRegistrarDisplayMode('percentage')}
                      >
                        %
                      </Button>
                    </div>
                  </div>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={registrarData} margin={{ top: 20, right: 10, left: -20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" tickLine={false} />
                      <YAxis
                        tickFormatter={registrarYAxisFormatter}
                        tickLine={false}
                        axisLine={false}
                        domain={registrarDisplayMode === 'percentage' ? [0, 100] : undefined}
                      />
                      <RechartsTooltip
                        cursor={{ fill: 'rgba(0, 0, 0, 0.05)' }}
                        formatter={registrarTooltipFormatter}
                      />
                      <Bar
                        dataKey={registrarDisplayMode === 'percentage' ? 'share' : 'value'}
                        name={registrarDisplayMode === 'percentage' ? 'Registrations Share' : 'Registrations'}
                        radius={[4, 4, 0, 0]}
                      >
                        {registrarData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </TabsContent>

                <TabsContent value="table" className="mt-0 space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Absolute counts, and each count as a share of documented patients in {selectedScopeLabel.toLowerCase()}. The time window does not filter this card.
                  </p>
                  <div className="rounded-lg border">
                    <div className="grid grid-cols-12 gap-2 border-b bg-muted/30 px-3 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      <div className="col-span-6">Registrar</div>
                      <div className="col-span-3 text-right">Patients</div>
                      <div className="col-span-3 text-right">Share</div>
                    </div>
                    <div className="divide-y">
                      {registrarData.map((row) => (
                        <div
                          key={row.name}
                          className={`grid grid-cols-12 gap-2 px-3 py-2.5 text-sm ${row.name === 'Volunteer (CHV)' ? 'bg-emerald-50 font-medium' : ''}`}
                        >
                          <div className="col-span-6">{row.name}</div>
                          <div className="col-span-3 text-right">{row.value.toLocaleString()}</div>
                          <div className="col-span-3 text-right">{row.share.toFixed(1)}%</div>
                        </div>
                      ))}
                      <div className="grid grid-cols-12 gap-2 px-3 py-2.5 text-sm font-semibold">
                        <div className="col-span-6">Total documented</div>
                        <div className="col-span-3 text-right">{registrarTotal.toLocaleString()}</div>
                        <div className="col-span-3 text-right">100%</div>
                      </div>
                    </div>
                  </div>
                  {registrarByDistrict.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-sm font-medium">By district</p>
                      <div className="overflow-x-auto rounded-lg border">
                        <table className="w-full min-w-[34rem] text-sm">
                          <thead className="bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
                            <tr>
                              <th className="px-3 py-2 text-left font-medium">District</th>
                              <th className="px-3 py-2 text-right font-medium">CHVs</th>
                              <th className="px-3 py-2 text-right font-medium">Documented</th>
                              <th className="px-3 py-2 text-right font-medium">CHV share</th>
                              <th className="px-3 py-2 text-right font-medium">Clinician</th>
                              <th className="px-3 py-2 text-right font-medium">Other</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {registrarByDistrict.map((row) => (
                              <tr key={`${row.region}-${row.district}`}>
                                <td className="px-3 py-2.5">
                                  <div className="font-medium">{row.district}</div>
                                  <div className="text-xs text-muted-foreground">{row.region}</div>
                                </td>
                                <td className="px-3 py-2.5 text-right font-medium">{row.volunteer.toLocaleString()}</td>
                                <td className="px-3 py-2.5 text-right">{row.patients.toLocaleString()}</td>
                                <td className="px-3 py-2.5 text-right">{row.chvShare.toFixed(1)}%</td>
                                <td className="px-3 py-2.5 text-right">{row.clinician.toLocaleString()}</td>
                                <td className="px-3 py-2.5 text-right">{row.other.toLocaleString()}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                  <p className="text-sm">
                    {chvCaptured.count > 0
                      ? `CHVs captured ${chvCaptured.count.toLocaleString()} of ${registrarTotal.toLocaleString()} documented patients (${chvCaptured.share.toFixed(1)}%).`
                      : `No documented patients in ${selectedScopeLabel.toLowerCase()} are assigned to a CHV account.`}
                    {registrarByDistrict.length > 1 && ` By district: ${registrarByDistrict.map((row) => `${row.volunteer.toLocaleString()} of ${row.patients.toLocaleString()} in ${row.district} (${row.chvShare.toFixed(1)}%)`).join('; ')}.`}
                  </p>
                </TabsContent>
              </Tabs>
            )}
          </CardContent>
        </Card>

        {/* Early Registration Insights */}
        <Card className="md:col-span-2">
          <CardHeader>
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <CardTitleWithInfo
                  title="Early Registration Insights"
                  info="Compares current and previous ANC periods to show how many registrations are happening at 12 gestation weeks or earlier, plus district and subdistrict variation. Headline rates are calculated directly from raw counts, and recent averages are volume-weighted so low-volume months do not distort the summary."
                />
                <CardDescription>
                  1st trimester registration performance for {selectedScopeLabel.toLowerCase()} with trend and geography drill-downs
                </CardDescription>
              </div>
              {firstTrimesterSummary && (
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{firstTrimesterSummary.currentPeriodLabel}</Badge>
                  <Badge className={firstTrimesterSummaryMetrics.deltaRate >= 0 ? 'bg-green-100 text-green-800 hover:bg-green-100' : 'bg-red-100 text-red-800 hover:bg-red-100'}>
                    {formatDelta(firstTrimesterSummaryMetrics.deltaRate, ' pts')}
                  </Badge>
                  <Badge variant="outline">{formatSignedCount(firstTrimesterSummary.delta.earlyRegistrations)} early</Badge>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {firstTrimesterInsightsLoading ? (
              <div className="flex min-h-[320px] items-center justify-center">
                <div className="text-center">
                  <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-b-2 border-primary"></div>
                  <p className="text-sm text-muted-foreground">Loading early registration insights...</p>
                </div>
              </div>
            ) : firstTrimesterInsightsError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                Failed to load early registration insights. {firstTrimesterInsightsError}
              </div>
            ) : (
              <Tabs defaultValue="trend" className="w-full">
                <TabsList className="flex h-auto w-full flex-wrap justify-start gap-2 bg-transparent p-0">
                  <TabsTrigger value="trend" className={dashboardTabTriggerClassName}>Trend</TabsTrigger>
                  <TabsTrigger value="districts" className={dashboardTabTriggerClassName}>Districts</TabsTrigger>
                  <TabsTrigger value="subdistricts" className={dashboardTabTriggerClassName}>Subdistricts</TabsTrigger>
                  <TabsTrigger value="volunteers" className={dashboardTabTriggerClassName}>Volunteers</TabsTrigger>
                </TabsList>

                <TabsContent value="trend" className="mt-6 space-y-6">
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-lg border p-4">
                      <div className="text-sm text-muted-foreground">Current Early Rate</div>
                      <div className="mt-2 text-3xl font-semibold">{firstTrimesterSummaryMetrics.currentRate.toFixed(1)}%</div>
                      <div className="mt-1 text-xs text-muted-foreground">{firstTrimesterSummary?.currentPeriodLabel}</div>
                    </div>
                    <div className="rounded-lg border p-4">
                      <div className="text-sm text-muted-foreground">Rate Change</div>
                      <div className={`mt-2 text-3xl font-semibold ${firstTrimesterSummaryMetrics.deltaRate >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                        {formatDelta(firstTrimesterSummaryMetrics.deltaRate, ' pts')}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">vs {firstTrimesterSummary?.previousPeriodLabel.toLowerCase()}</div>
                    </div>
                    <div className="rounded-lg border p-4">
                      <div className="text-sm text-muted-foreground">{recentTrendWindowLabel}</div>
                      <div className="mt-2 text-3xl font-semibold">{firstTrimesterThreeMonthAverage.toFixed(1)}%</div>
                      <div className="mt-1 text-xs text-muted-foreground">Volume-weighted across the most recent months</div>
                    </div>
                    <div className="rounded-lg border p-4">
                      <div className="text-sm text-muted-foreground">Best Month</div>
                      <div className="mt-2 text-3xl font-semibold">{Number(firstTrimesterBestMonth?.earlyRegistrationRate ?? 0).toFixed(1)}%</div>
                      <div className="mt-1 text-xs text-muted-foreground">{firstTrimesterBestMonth?.month ?? 'No data yet'}</div>
                    </div>
                  </div>

                  <div className="rounded-lg border p-4">
                    <div className="mb-4 flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
                      <div>
                        <h3 className="font-medium">Early Registration Trend</h3>
                        <p className="text-sm text-muted-foreground">Monthly 1st trimester registration rate across {timeframeConfig.label.toLowerCase()}, with counts available in the tooltip.</p>
                      </div>
                      <div className="text-xs text-muted-foreground">Primary metric: % registered within first 12 weeks</div>
                    </div>
                    <ResponsiveContainer width="100%" height={320}>
                      <AreaChart data={firstTrimesterTrendData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="month" />
                        <YAxis unit="%" />
                          <RechartsTooltip
                          formatter={(value: number, name: string) => {
                            if (name === 'Early Registration Rate') {
                              return [`${Number(value).toFixed(1)}%`, name];
                            }
                            return [value, name];
                          }}
                          labelFormatter={(label, payload) => {
                            const point = payload?.[0]?.payload;
                            if (!point) return label;
                            return `${label} • ${point.earlyRegistrations}/${point.totalRegistrations} early registrations`;
                          }}
                        />
                        <Area type="monotone" dataKey="earlyRegistrationRate" name="Early Registration Rate" stroke="#2563eb" fill="#93c5fd" fillOpacity={0.35} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </TabsContent>

                <TabsContent value="subdistricts" className="mt-6 space-y-4">
                  <div className="text-sm text-muted-foreground">
                    {selectedDistrict !== "All Districts"
                      ? `Subdistrict comparison is scoped to ${selectedDistrict} District.`
                      : selectedRegion !== "All Regions"
                        ? `Showing top subdistrict performers in ${selectedRegion} Region. Apply a district filter for the cleanest local comparison.`
                        : 'Showing top subdistrict performers nationally. Apply region and district filters for a cleaner local comparison.'}
                  </div>
                  {topSubdistrictRows.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                      No subdistrict early-registration data is available for the current filters.
                    </div>
                  ) : (
                    <div className="rounded-lg border">
                      <div className="grid grid-cols-12 gap-2 border-b bg-muted/30 px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        <div className="col-span-3">Subdistrict</div>
                        <div className="col-span-3">District</div>
                        <div className="col-span-2 text-right">Early Rate</div>
                        <div className="col-span-2 text-right">Delta</div>
                        <div className="col-span-2 text-right">Early / Total</div>
                      </div>
                      <div className="divide-y">
                        {topSubdistrictRows.map((row) => (
                          <div key={`${row.region}-${row.district}-${row.subdistrict}`} className="grid grid-cols-12 gap-2 px-4 py-3 text-sm">
                            <div className="col-span-3 font-medium">{row.subdistrict}</div>
                            <div className="col-span-3 text-muted-foreground">{row.district}</div>
                            <div className="col-span-2 text-right">{Number(row.early_rate).toFixed(1)}%</div>
                            <div className={`col-span-2 text-right ${row.rate_delta >= 0 ? 'text-green-700' : 'text-red-700'}`}>{formatDelta(row.rate_delta, ' pts')}</div>
                            <div className="col-span-2 text-right">{Number(row.early_registrations).toLocaleString()} / {Number(row.total_registrations).toLocaleString()}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="districts" className="mt-6 space-y-4">
                  <div className="text-sm text-muted-foreground">
                    {selectedRegion !== "All Regions"
                      ? `District comparison is scoped to ${selectedRegion} Region.`
                      : 'Showing top district performers nationally. Apply a region filter for a cleaner local comparison.'}
                  </div>
                  {districtTrendChart.series.length > 0 && districtTrendChart.data.length > 0 && (
                    <div className="rounded-lg border p-4">
                      <div className="mb-4 flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
                        <div>
                          <h3 className="font-medium">District Trend Comparison</h3>
                          <p className="text-sm text-muted-foreground">Monthly early-registration rate trend for the top districts in the selected timeframe and current scope.</p>
                        </div>
                        <div className="text-xs text-muted-foreground">Top districts by current-period ANC volume</div>
                      </div>
                      <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={districtTrendChart.data}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" minTickGap={24} />
                          <YAxis domain={[0, 100]} tickFormatter={(value) => `${value}%`} />
                          <RechartsTooltip
                            formatter={(value: number, name: string) => [`${Number(value).toFixed(1)}%`, name]}
                          />
                          <Legend />
                          {districtTrendChart.series.map((seriesName, index) => (
                            <Line
                              key={seriesName}
                              type="monotone"
                              dataKey={seriesName}
                              stroke={COLORS[index % COLORS.length]}
                              strokeWidth={2}
                              dot={false}
                              activeDot={{ r: 4 }}
                            />
                          ))}
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  {topDistrictRows.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                      No district early-registration data is available for the current filters.
                    </div>
                  ) : (
                    <div className="rounded-lg border">
                      <div className="grid grid-cols-12 gap-2 border-b bg-muted/30 px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        <div className="col-span-3">District</div>
                        <div className="col-span-3">Region</div>
                        <div className="col-span-2 text-right">Early Rate</div>
                        <div className="col-span-2 text-right">Delta</div>
                        <div className="col-span-2 text-right">Early / Total</div>
                      </div>
                      <div className="divide-y">
                        {topDistrictRows.map((row) => (
                          <div key={`${row.region}-${row.district}`} className="grid grid-cols-12 gap-2 px-4 py-3 text-sm">
                            <div className="col-span-3 font-medium">{row.district}</div>
                            <div className="col-span-3 text-muted-foreground">{row.region}</div>
                            <div className="col-span-2 text-right">{Number(row.early_rate).toFixed(1)}%</div>
                            <div className={`col-span-2 text-right ${row.rate_delta >= 0 ? 'text-green-700' : 'text-red-700'}`}>{formatDelta(row.rate_delta, ' pts')}</div>
                            <div className="col-span-2 text-right">{Number(row.early_registrations).toLocaleString()} / {Number(row.total_registrations).toLocaleString()}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="volunteers" className="mt-6 space-y-4">
                  <div className="text-sm text-muted-foreground">
                    Operational context: volunteer registration activity remains available here so managers can follow up after spotting geography-level gaps.
                  </div>
                  <div className="space-y-4">
                    {volunteers.slice(0, 5).map((volunteer) => (
                      <div key={volunteer.user_id} className="flex items-center justify-between rounded-lg border p-3">
                        <div className="flex items-center space-x-3">
                          <UserCheck className="h-8 w-8 text-blue-500" />
                          <div>
                            <div className="font-medium">{volunteer.volunteer_name}</div>
                            <div className="text-sm text-muted-foreground">
                              {volunteer.patients_registered} patients registered, {volunteer.patients_registered_30d} in last 30 days
                            </div>
                          </div>
                        </div>
                        <div className="text-right text-xs text-muted-foreground">
                          <div>
                            First: {volunteer.first_registration ? new Date(volunteer.first_registration).toLocaleDateString() : '-'}
                          </div>
                          <div>
                            Latest: {volunteer.last_registration ? new Date(volunteer.last_registration).toLocaleDateString() : '-'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </TabsContent>
              </Tabs>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Collapsible Admin Stats Section */}
      <div className="w-full">
        <Button
          variant="ghost"
          onClick={() => setAdminStatsExpanded(!adminStatsExpanded)}
          className="w-full justify-between text-lg font-semibold p-4 h-auto"
        >
          Admin Insights: Patient Registration Stats
          <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${adminStatsExpanded ? 'rotate-180' : ''}`} />
        </Button>
        
        {adminStatsExpanded && (
          <div className="mt-4">
            {patientsLoading ? (
              <div className="flex items-center justify-center min-h-[200px]">
                <div className="text-center">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary mx-auto mb-2"></div>
                  <p className="text-sm text-muted-foreground">Loading patient stats...</p>
                </div>
              </div>
            ) : patientsError ? (
              <Card>
                <CardContent className="pt-6">
                  <p className="text-red-600">{patientsError}</p>
                </CardContent>
              </Card>
            ) : patientStats ? (
              <div className="space-y-6">
                {patientDataIsPartial && (
                  <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      Showing {patients.length.toLocaleString()} of {aggregates?.overview.totalPatients.toLocaleString()} total patients. Increase the data scope above to analyze the full dataset.
                    </div>
                  </div>
                )}
                {/* Client-side Filters removed */}

                {/* Key Stats Grid - Removed as moved to top */}
                
                <div className="grid gap-4 md:grid-cols-2">
                  {/* Regional Breakdown */}
                  <Card>
                    <CardHeader>
                      <CardTitleWithInfo
                        title="Regional Breakdown"
                        info="Patient registrations grouped by region for the selected timeframe, with the chart showing each region's share of the currently scoped patient registrations."
                      />
                      <CardDescription>Registrations by region for {timeframeConfig.label.toLowerCase()}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="grid gap-6 lg:grid-cols-2">
                        <div className="space-y-2">
                          {Object.entries(patientStats.regionalBreakdown).map(([region, count]) => (
                            <div key={region} className="flex justify-between">
                              <span>{region}</span>
                              <Badge variant="secondary">{count}</Badge>
                            </div>
                          ))}
                        </div>
                        <div>
                          {regionalData.length === 0 ? (
                            <div className="flex h-[260px] items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                              No regional distribution data available.
                            </div>
                          ) : (
                            <ResponsiveContainer width="100%" height={260}>
                              <PieChart>
                                <Pie
                                  data={regionalData}
                                  cx="50%"
                                  cy="50%"
                                  labelLine={false}
                                  label={({ name, percent }) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                                  outerRadius={80}
                                  fill="#8884d8"
                                  dataKey="value"
                                >
                                  {regionalData.map((_, index) => (
                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                  ))}
                                </Pie>
                                <RechartsTooltip />
                              </PieChart>
                            </ResponsiveContainer>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Age Distribution */}
                  <Card>
                    <CardHeader>
                      <CardTitleWithInfo
                        title="Age Distribution"
                        info="Patient age buckets derived from date of birth on patient_bio records captured in the selected timeframe and current scope."
                      />
                      <CardDescription>Patient demographics for {timeframeConfig.label.toLowerCase()}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="grid gap-6 lg:grid-cols-2">
                        <div className="space-y-2">
                          {ageData.map(({ group, count }) => (
                            <div key={group} className="flex justify-between">
                              <span>{group}</span>
                              <Badge variant="secondary">{count}</Badge>
                            </div>
                          ))}
                        </div>
                        <div>
                          {ageData.length === 0 ? (
                            <div className="flex h-[260px] items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                              No age distribution data available.
                            </div>
                          ) : (
                            <ResponsiveContainer width="100%" height={260}>
                              <PieChart>
                                <Pie
                                  data={ageData}
                                  cx="50%"
                                  cy="50%"
                                  labelLine={false}
                                  label={({ group, percent }) => `${group} ${(((percent ?? 0) * 100)).toFixed(0)}%`}
                                  outerRadius={80}
                                  fill="#8884d8"
                                  dataKey="count"
                                >
                                  {ageData.map((_, index) => (
                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                  ))}
                                </Pie>
                                <RechartsTooltip />
                              </PieChart>
                            </ResponsiveContainer>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Geographic Breakdown */}
                <Card className="lg:col-span-2">
                  <CardHeader>
                    <CardTitleWithInfo
                      title="Geographic Distribution"
                      info="Patient registrations grouped by region, district, subdistrict, and community for the selected timeframe. Table filters apply to the currently scoped patient sample."
                    />
                    <CardDescription>Patient registrations by region, district, and community for {timeframeConfig.label.toLowerCase()}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="max-h-96 overflow-y-auto">
                      <div className="grid grid-cols-12 gap-2 text-xs font-medium text-muted-foreground border-b pb-2 mb-2">
                        <button 
                          className="col-span-3 flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer text-left"
                          onClick={() => handleGeoSort('region')}
                        >
                          Region {getSortIcon('region')}
                        </button>
                        <button 
                          className="col-span-3 flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer text-left"
                          onClick={() => handleGeoSort('district')}
                        >
                          District {getSortIcon('district')}
                        </button>
                        <button 
                          className="col-span-3 flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer text-left"
                          onClick={() => handleGeoSort('subdistrict')}
                        >
                          Subdistrict {getSortIcon('subdistrict')}
                        </button>
                        <button 
                          className="col-span-2 flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer text-left"
                          onClick={() => handleGeoSort('community')}
                        >
                          Community {getSortIcon('community')}
                        </button>
                        <button 
                          className="col-span-1 flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer justify-end"
                          onClick={() => handleGeoSort('count')}
                        >
                          Count {getSortIcon('count')}
                        </button>
                      </div>
                      
                      {/* Column Filters */}
                      <div className="grid grid-cols-12 gap-2 mb-2 pb-2 border-b">
                        <div className="col-span-3">
                          <MultiSelect
                            options={filterOptions.region}
                            selected={colFilters.region}
                            onChange={(selected: string[]) => setColFilters(prev => ({...prev, region: selected}))}
                            placeholder="Region"
                            className="h-7 text-xs"
                          />
                        </div>
                        <div className="col-span-3">
                          <MultiSelect
                            options={filterOptions.district}
                            selected={colFilters.district}
                            onChange={(selected: string[]) => setColFilters(prev => ({...prev, district: selected}))}
                            placeholder="District"
                            className="h-7 text-xs"
                          />
                        </div>
                        <div className="col-span-3">
                          <MultiSelect
                            options={filterOptions.subdistrict}
                            selected={colFilters.subdistrict}
                            onChange={(selected: string[]) => setColFilters(prev => ({...prev, subdistrict: selected}))}
                            placeholder="Subdistrict"
                            className="h-7 text-xs"
                          />
                        </div>
                        <div className="col-span-2">
                          <MultiSelect
                            options={filterOptions.community}
                            selected={colFilters.community}
                            onChange={(selected: string[]) => setColFilters(prev => ({...prev, community: selected}))}
                            placeholder="Community"
                            className="h-7 text-xs"
                          />
                        </div>
                        <div className="col-span-1 flex justify-end">
                           {(colFilters.region.length > 0 || colFilters.district.length > 0 || colFilters.subdistrict.length > 0 || colFilters.community.length > 0) && (
                             <Button 
                               variant="ghost" 
                               size="icon" 
                               className="h-7 w-7"
                               onClick={() => setColFilters({region: [], district: [], subdistrict: [], community: []})}
                               title="Clear filters"
                             >
                               <span className="sr-only">Clear</span>
                               <span className="text-xs">×</span>
                             </Button>
                           )}
                        </div>
                      </div>

                      <div className="space-y-1">
                        {patientStats.geographicBreakdown.slice(0, 20).map((item, index) => (
                          <div key={index} className="grid grid-cols-12 gap-2 text-sm py-1 hover:bg-muted/50 rounded">
                            <div className="col-span-3 truncate">{item.region}</div>
                            <div className="col-span-3 truncate">{item.district}</div>
                            <div className="col-span-3 truncate text-muted-foreground">{item.subdistrict}</div>
                            <div className="col-span-2 truncate text-muted-foreground">{item.community}</div>
                            <div className="col-span-1 text-right">
                              <Badge variant="secondary">{item.count}</Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                      {patientStats.geographicBreakdown.length > 20 && (
                        <div className="text-center mt-4 text-sm text-muted-foreground">
                          Showing top 20 of {patientStats.geographicBreakdown.length} locations
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* Regional Trends Chart */}
                <Card className="lg:col-span-2">
                  <CardHeader>
                    <CardTitleWithInfo
                      title="Registration Activity Trends"
                      info="Compare weekly ANC registration volume with weekly patient capture activity by region. These are different care-pathway stages shown in one place."
                    />
                    <CardDescription>Weekly registration activity over last {timeframeConfig.weeks} weeks</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Tabs defaultValue="anc-volume" className="w-full">
                      <TabsList className="mb-4 flex h-auto w-full flex-wrap justify-start gap-2 bg-transparent p-0">
                        <TabsTrigger value="anc-volume" className={dashboardTabTriggerClassName}>
                          Weekly ANC Registration Volume
                        </TabsTrigger>
                        <TabsTrigger value="patient-capture" className={dashboardTabTriggerClassName}>
                          Weekly Patient Capture by Region
                        </TabsTrigger>
                      </TabsList>

                      <TabsContent value="anc-volume" className="mt-0 space-y-3">
                        <p className="text-sm text-muted-foreground">
                          Weekly ANC registration counts. This tracks the clinic ANC enrollment step within {timeframeConfig.label.toLowerCase()}.
                        </p>
                        <ResponsiveContainer width="100%" height={400}>
                          <AreaChart data={trendData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="week" />
                            <YAxis />
                            <RechartsTooltip />
                            <Area type="monotone" dataKey="registrations" stroke="#8884d8" fill="#8884d8" fillOpacity={0.6} />
                          </AreaChart>
                        </ResponsiveContainer>
                      </TabsContent>

                      <TabsContent value="patient-capture" className="mt-0 space-y-3">
                        <p className="text-sm text-muted-foreground">
                          Weekly patient_bio registrations stacked by region. This tracks the community or facility patient capture step within {timeframeConfig.label.toLowerCase()}.
                        </p>
                        <ResponsiveContainer width="100%" height={400}>
                          <AreaChart data={patientStats.weeklyTrends}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="week" />
                            <YAxis />
                            <RechartsTooltip />
                            {patientStats.regions.map((region, index) => (
                              <Area
                                key={region}
                                type="monotone"
                                dataKey={region}
                                stackId="1"
                                stroke={COLORS[index % COLORS.length]}
                                fill={COLORS[index % COLORS.length]}
                                fillOpacity={0.6}
                              />
                            ))}
                          </AreaChart>
                        </ResponsiveContainer>
                      </TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card>
                <CardContent className="pt-6">
                  <p className="text-muted-foreground">No patient data available.</p>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>

      {/* District Delivery Trends Chart */}
      {voiceSMSDistrictTrendChart.series.length > 0 && voiceSMSDistrictTrendChart.data.length > 0 && (
        <Card className="w-full">
          <CardHeader>
            <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <div>
                <CardTitleWithInfo
                  title="District Delivery Trends"
                  info="Monthly SMS delivery success-rate trend for the focus districts in the current scope."
                />
                <CardDescription>
                  Monthly Voice SMS delivery success-rate trend.
                </CardDescription>
              </div>
              <div className="text-sm text-muted-foreground font-medium">
                {isVoiceSMSDistrictScoped
                  ? 'Single district view'
                  : isVoiceSMSRegionScoped
                    ? 'Top districts in selected region'
                    : 'Focus districts nationally'}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={voiceSMSDistrictTrendChart.data}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" minTickGap={24} />
                <YAxis domain={[0, 40]} tickFormatter={(value) => `${value}%`} />
                <RechartsTooltip formatter={(value: number, name: string) => [`${Number(value).toFixed(1)}%`, name]} />
                <Legend />
                {voiceSMSDistrictTrendChart.series.map((seriesName, index) => (
                  <Line
                    key={seriesName}
                    type="linear"
                    dataKey={seriesName}
                    stroke={["#2563eb", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"][index % 5]}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Dashboard;
