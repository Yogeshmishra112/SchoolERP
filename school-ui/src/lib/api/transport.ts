import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useApiScope } from './scope'

export const VEHICLE_TYPES = ['Bus', 'Mini Bus', 'Van', 'Magic', 'Jeep', 'E-Rickshaw', 'Tempo', 'Other'] as const
export type PaperState = 'Missing' | 'Expired' | 'Due soon' | 'Valid'

export interface VehicleInput {
  regNo: string
  type: string
  capacity: number
  driverName: string | null
  driverMobile: string | null
  driverLicence: string | null
  attendantName: string | null
  attendantMobile: string | null
  insuranceUntil: string | null
  fitnessUntil: string | null
  permitUntil: string | null
  pollutionUntil: string | null
  note: string | null
  active: boolean
}
export interface Vehicle extends VehicleInput {
  id: string
  routes: string[]
  riders: number
  papers: Array<{ label: string; until: string | null; state: PaperState }>
  alert: 'Expired' | 'Due soon' | null
}
export interface Stop {
  id: string
  name: string
  pickup: string | null
  drop: string | null
  fee: number
  riders: number
}
export interface Route {
  id: string
  name: string
  active: boolean
  vehicleId: string | null
  vehicle: { regNo: string; type: string; capacity: number; driverName: string | null; driverMobile: string | null } | null
  stops: Stop[]
  riders: number
  overCapacity: boolean
}
export interface RouteInput {
  name: string
  vehicleId: string | null
  active: boolean
  stops: Array<{ id?: string; name: string; pickup: string | null; drop: string | null; fee: number }>
}
export interface Rider {
  studentId: string
  name: string
  admissionNo: string
  classLabel: string
  rollNo: number | null
  fatherName: string | null
  mobile: string | null
  routeId: string | null
  route: string | null
  stopId: string | null
  stop: string | null
  pickup: string | null
  drop: string | null
  fee: number
  stopFee: number | null
  /** A fee change set to start in a later month (e.g. next session's fee). */
  upcoming?: { fee: number; from: string } | null
  feeDiffers: boolean
  since: string | null
}

export function useVehicles() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'transport', 'vehicles'], queryFn: () => api.get<Vehicle[]>('/transport/vehicles'), enabled })
}
export function useRoutes() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'transport', 'routes'], queryFn: () => api.get<Route[]>('/transport/routes'), enabled })
}
export function useRiders(routeId?: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'transport', 'riders', routeId ?? ''], queryFn: () => api.get<Rider[]>('/transport/riders', routeId ? { routeId } : {}), enabled })
}

export function useTransportMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => {
    void qc.invalidateQueries({ queryKey: [...scope, 'transport'] })
    void qc.invalidateQueries({ queryKey: [...scope, 'students'] })
    void qc.invalidateQueries({ queryKey: [...scope, 'fees'] })
  }
  return {
    saveVehicle: useMutation({ mutationFn: ({ id, ...b }: VehicleInput & { id?: string }) => (id ? api.put<Vehicle>(`/transport/vehicles/${id}`, b) : api.post<Vehicle>('/transport/vehicles', b)), onSuccess: done }),
    removeVehicle: useMutation({ mutationFn: (id: string) => api.delete(`/transport/vehicles/${id}`), onSuccess: done }),
    saveRoute: useMutation({ mutationFn: ({ id, ...b }: RouteInput & { id?: string }) => (id ? api.put<Route>(`/transport/routes/${id}`, b) : api.post<Route>('/transport/routes', b)), onSuccess: done }),
    removeRoute: useMutation({ mutationFn: (id: string) => api.delete(`/transport/routes/${id}`), onSuccess: done }),
    importRoutes: useMutation({ mutationFn: () => api.post<{ routes: number; stops: number; students: number }>('/transport/routes/import', {}), onSuccess: done }),
    applyFees: useMutation({ mutationFn: ({ id, from }: { id: string; from: string }) => api.post<{ updated: number }>(`/transport/routes/${id}/apply-fees`, { from }), onSuccess: done }),
    assign: useMutation({ mutationFn: (b: { studentIds: string[]; routeId: string; stopId: string; from?: string }) => api.post<{ assigned: number }>('/transport/assign', b), onSuccess: done }),
    unassign: useMutation({ mutationFn: (b: { studentIds: string[]; until?: string }) => api.post<{ stopped: number }>('/transport/unassign', b), onSuccess: done }),
  }
}
