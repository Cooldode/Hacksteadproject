// Tunable defaults in one place. Every number here is a product decision,
// not a medical fact. Change them here, not scattered through the UI.

export interface Config {
  /** Default check-in interval during an outage. */
  checkInIntervalMin: number
  /** How long the caregiver has to respond before neighbors are asked. */
  caregiverTimeoutMin: number
  /** A caregiver's "I'm handling it" stops escalation for this long, then it re-escalates. */
  caregiverAckValidMin: number
  /** Show "phone last synced X ago" as information once a device is this quiet. */
  staleDeviceInfoMin: number
  /** Share of check-in households that are overdue AND silent that suggests a network outage. */
  areaOutageThreshold: number
  /** Don't call it an area outage unless at least this many households are silent. */
  areaOutageMinHouseholds: number
  /** Wellness-check requests go to verified, opted-in neighbors within this radius. */
  neighborRadiusM: number
  /** Default safety buffer subtracted from leave-by. */
  safetyBufferMin: number
  /** Rough winter driving speed for the travel estimate. */
  travelSpeedKmh: number
  /** Fixed extra minutes for getting out the door, loading equipment, etc. */
  travelFixedMin: number
}

export const DEFAULT_CONFIG: Config = {
  checkInIntervalMin: 120,
  caregiverTimeoutMin: 15,
  caregiverAckValidMin: 60,
  staleDeviceInfoMin: 30,
  areaOutageThreshold: 0.4,
  areaOutageMinHouseholds: 3,
  neighborRadiusM: 800,
  safetyBufferMin: 90,
  travelSpeedKmh: 30,
  travelFixedMin: 15,
}

export const MIN = 60_000
export const HOUR = 60 * MIN
