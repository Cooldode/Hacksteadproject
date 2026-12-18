import { CaptainView } from '../features/captain/CaptainView'
import { CaregiverView } from '../features/caregiver/CaregiverView'
import { NeighborView } from '../features/neighbor/NeighborView'
import { ResidentView } from '../features/resident/ResidentView'
import type { Role } from '../lib/types'
import type { ViewCtx } from '../state/viewContext'

export function RoleView({ ctx, role }: { ctx: ViewCtx; role: Role }) {
  switch (role) {
    case 'resident':
      return <ResidentView ctx={ctx} />
    case 'caregiver':
      return <CaregiverView ctx={ctx} />
    case 'neighbor':
      return <NeighborView ctx={ctx} />
    case 'captain':
      return <CaptainView ctx={ctx} />
  }
}
