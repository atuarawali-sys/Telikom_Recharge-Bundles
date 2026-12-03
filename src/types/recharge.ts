export type Granularity = 'day' | 'week' | 'month';
export type NetworkFilter = 'mobile' | 'fixed' | 'all';
export type TabId = 'overview' | 'plans' | 'amounts' | 'channels' | 'freq';
export type MetricMode = 'a' | 'q' | 'rps';

export type PresetKey =
  | '7'
  | '28'
  | 'mtd'
  | 'lm'
  | 'ytd'
  | 'py'
  | 'ppy'
  | 'all'
  | 'custom';

export type SortKey = 'name' | 'a' | 'sh' | 'q' | 'avg' | 'dp' | 'dl';

export interface SortState {
  k: SortKey;
  dir: 1 | -1;
}

export interface RechDataset {
  nets: string[];
  // [dayIdx, netIdx (0=Mob, 1=FBB, 2=FWB), amount, qty]
  rows: [number, number, number, number][];
}

export interface ChanL3Item {
  l2: string;
  l3: string;
}

export interface ChanDataset {
  nets: string[];
  l3: ChanL3Item[];
  // [dayIdx, l3Idx, netIdx (0=Mob, 1=FBB, 2=FWB, 3=Other), amount]
  rows: [number, number, number, number][];
}

export interface CardDataset {
  values: number[];
  types: string[];
  // [dayIdx, cardValueIdx, cardTypeIdx, amount, qty]
  rows: [number, number, number, number, number][];
}

export interface BundlePlan {
  c: number;
  n: string;
  net: number; // 0 = Mobile, 1 = Fixed
}

export interface BundDataset {
  cats: string[];
  plans: BundlePlan[];
  // [dayIdx, planIdx, amount, qty]
  rows: [number, number, number, number][];
}

export interface SubsDataset {
  // [dayIdx, netIdx, count]
  daily: [number, number, number][];
  // [yyyymm, netIdx, count]
  monthly: [number, number, number][];
}

export interface RechargeData {
  rech?: RechDataset;
  chan?: ChanDataset;
  card?: CardDataset;
  bund?: BundDataset;
  subs?: SubsDataset;
}

export interface StoredDataset {
  d0: number;
  out: RechargeData;
  isSample?: boolean;
}

export interface DrillRow {
  id: number;
  name: string;
  sub?: string;
  a: number;
  q: number;
  pa: number;
  la: number;
}
