export type PinCoord = { x: number; y: number };
export type PinMap = Record<string, PinCoord>;

export type RealPinCoord = { lat: number; lng: number };
export type RealPinMap = Record<string, RealPinCoord>;

export type NodePositionsStore = {
  campus: PinMap;
  explore: PinMap;
  real: RealPinMap;
};

export const KIET_REAL_CENTER: [number, number] = [16.81192, 82.23975];

export const DEFAULT_CAMPUS_POSITIONS: PinMap = {
  "1": { x: 8, y: 58 },
  "2": { x: 28, y: 28 },
  "3": { x: 56, y: 24 },
  "4": { x: 76, y: 34 },
  "5": { x: 20, y: 84 },
  "6": { x: 88, y: 58 },
  "7": { x: 43, y: 66 },
  "8": { x: 56, y: 48 },
  "9": { x: 78, y: 84 },
};

export const DEFAULT_EXPLORE_POSITIONS: PinMap = {
  "1": { x: 36, y: 74 },
  "2": { x: 38, y: 24 },
  "3": { x: 56, y: 24 },
  "4": { x: 68, y: 44 },
  "5": { x: 34, y: 48 },
  "6": { x: 68, y: 60 },
  "7": { x: 50, y: 50 },
  "8": { x: 56, y: 66 },
  "9": { x: 68, y: 76 },
};

export const DEFAULT_REAL_POSITIONS: RealPinMap = {
  "1": { lat: 16.81105, lng: 82.23935 }, // Main Gate
  "2": { lat: 16.81228, lng: 82.23895 }, // CSE Block
  "3": { lat: 16.81275, lng: 82.23965 }, // Library
  "4": { lat: 16.81282, lng: 82.24045 }, // Hostel
  "5": { lat: 16.81168, lng: 82.23895 }, // Admin Block
  "6": { lat: 16.81192, lng: 82.24082 }, // Workshops
  "7": { lat: 16.81188, lng: 82.23982 }, // Playground
  "8": { lat: 16.81228, lng: 82.23992 }, // Canteen
  "9": { lat: 16.81118, lng: 82.24055 }, // Bus Stop / Parking
};

export const DEFAULT_NODE_POSITIONS: NodePositionsStore = {
  campus: DEFAULT_CAMPUS_POSITIONS,
  explore: DEFAULT_EXPLORE_POSITIONS,
  real: DEFAULT_REAL_POSITIONS,
};
