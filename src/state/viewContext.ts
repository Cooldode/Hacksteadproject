// Everything a role screen needs, passed down as one object.

import type { Config } from '../lib/config'
import type { GroupModel } from '../lib/householdModel'
import type { GroupData, HouseholdPrivate, Member } from '../lib/types'
import type { Mode, PorchlightDB } from '../db/schema'

export interface PrivateDataApi {
  /**
   * Exact address, access notes, landline. Demo: read locally (fictional data).
   * Live: a database function that only answers for the household's caregiver or
   * resident, or a verified neighbor with an accepted wellness check.
   */
  get(householdId: string): Promise<HouseholdPrivate | null>
}

export interface ViewCtx {
  mode: Mode
  db: PorchlightDB
  data: GroupData
  group: GroupModel
  me: Member
  now: number
  config: Config
  privateData: PrivateDataApi
}
