import { Injectable } from '@nestjs/common';
import { Conflict, Forbidden, RuleViolation } from '../../common/errors/app-error.js';
import { addDays, todayIso } from '../../common/utils/dates.js';
import { newId } from '../../common/utils/id.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { periodsOf, transportFeeIn } from '../fees/transport-periods.js';
import { StudentsService } from '../students/students.service.js';
import { TransportRoute, Vehicle, type RouteStop } from './entities/transport.entities.js';
import type { AssignInput, RouteInput, UnassignInput, VehicleInput } from './transport.schemas.js';

const PAPERS = [
  ['insuranceUntil', 'Insurance'],
  ['fitnessUntil', 'Fitness'],
  ['permitUntil', 'Permit'],
  ['pollutionUntil', 'Pollution'],
] as const;

interface RiderRow {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string | null;
  admission_no: string;
  father_name: string | null;
  mobile: string | null;
  transport: { vehicle?: string | null; route?: string | null; stop?: string | null; fee?: number; routeId?: string | null; stopId?: string | null } | null;
  extra: Record<string, unknown> | null;
  class_name: string;
  stream: string;
  section: string;
  roll_no: number | null;
}

/** Vehicles, routes with stops and fees, and who rides where. */
@Injectable()
export class TransportService {
  constructor(
    @InjectScoped(Vehicle) private readonly vehicles: ScopedRepository<Vehicle>,
    @InjectScoped(TransportRoute) private readonly routes: ScopedRepository<TransportRoute>,
    private readonly students: StudentsService,
    private readonly audit: AuditService,
    private readonly tx: TransactionService,
  ) {}

  canRead() {
    const a = RequestContext.actor();
    if (!a.isSuperAdmin && !a.permissions.has('transport.view') && !a.permissions.has('transport.fee')) throw Forbidden();
  }

  private q<T>(sql: string, params: unknown[]): Promise<T[]> {
    return this.routes.repo.manager.query(sql, params);
  }

  /** Active students of the session who use transport now (or have a route set). */
  private async riderRows(): Promise<RiderRow[]> {
    return this.q<RiderRow>(
      `SELECT s.id, s.first_name, s.middle_name, s.last_name, s.admission_no, s.father_name, s.mobile, s.transport, s.extra, c.name AS class_name, c.stream, e.section, e.roll_no
         FROM students s
         JOIN enrolments e ON e.student_id = s.id AND e.session_id = $2 AND e.deleted_at IS NULL
         JOIN classes c ON c.id = e.class_id
        WHERE s.school_id = $1 AND s.deleted_at IS NULL AND s.status = 'Active' AND s.transport IS NOT NULL
        ORDER BY c.name, e.section, s.first_name`,
      [RequestContext.schoolId(), RequestContext.sessionId()],
    );
  }

  private static thisMonth() {
    return todayIso().slice(0, 7);
  }

  // ---- vehicles -------------------------------------------------------------------------------------

  async listVehicles() {
    const [rows, routes, riders] = await Promise.all([this.vehicles.find({ order: { regNo: 'ASC' }, take: 500 }), this.routes.find({ take: 500 }), this.riderRows()]);
    const today = todayIso();
    const soon = addDays(today, 30);
    const ridersOn = (routeIds: string[]) => riders.filter((r) => r.transport?.routeId && routeIds.includes(r.transport.routeId) && this.ridingNow(r)).length;
    return rows.map((v) => {
      const onRoutes = routes.filter((r) => r.vehicleId === v.id);
      const papers = PAPERS.map(([key, label]) => {
        const until = v[key];
        return { label, until, state: !until ? 'Missing' : until < today ? 'Expired' : until <= soon ? 'Due soon' : 'Valid' };
      });
      return { ...this.vehicleView(v), routes: onRoutes.map((r) => r.name), riders: ridersOn(onRoutes.map((r) => r.id)), papers, alert: papers.some((p) => p.state === 'Expired') ? 'Expired' : papers.some((p) => p.state === 'Due soon') ? 'Due soon' : null };
    });
  }

  private vehicleView(v: Vehicle) {
    return {
      id: v.id,
      regNo: v.regNo,
      type: v.type,
      capacity: v.capacity,
      driverName: v.driverName,
      driverMobile: v.driverMobile,
      driverLicence: v.driverLicence,
      attendantName: v.attendantName,
      attendantMobile: v.attendantMobile,
      insuranceUntil: v.insuranceUntil,
      fitnessUntil: v.fitnessUntil,
      permitUntil: v.permitUntil,
      pollutionUntil: v.pollutionUntil,
      note: v.note,
      active: v.active,
    };
  }

  async saveVehicle(id: string | null, input: VehicleInput) {
    const clash = await this.vehicles.findOne({ regNo: input.regNo });
    if (clash && clash.id !== id) throw Conflict(`${input.regNo} is already added`);
    const row = id ? await this.vehicles.get(id) : this.vehicles.create({ id: newId() });
    const regChanged = !!id && row.regNo !== input.regNo;
    Object.assign(row, input);
    await this.tx.run(async (m) => {
      await this.vehicles.save(row);
      // Students keep the vehicle's number as text; keep it in step for the routes this vehicle runs.
      if (regChanged) {
        await m.query(
          `UPDATE students s SET transport = jsonb_set(s.transport, '{vehicle}', to_jsonb($3::text)), updated_at = now()
             FROM transport_routes r WHERE r.vehicle_id = $2 AND r.school_id = $1 AND r.deleted_at IS NULL AND s.school_id = $1 AND s.transport->>'routeId' = r.id::text`,
          [RequestContext.schoolId(), row.id, row.regNo],
        );
      }
      await this.audit.record(id ? 'update' : 'create', 'Vehicle', row.id, { regNo: input.regNo });
    });
    return (await this.listVehicles()).find((v) => v.id === row.id);
  }

  async removeVehicle(id: string) {
    await this.vehicles.get(id);
    if (await this.routes.exists({ vehicleId: id })) throw RuleViolation('A route still uses this vehicle; give the route another vehicle first');
    await this.vehicles.softRemove(id);
    await this.audit.record('delete', 'Vehicle', id, {});
  }

  // ---- routes ---------------------------------------------------------------------------------------

  private ridingNow(r: RiderRow) {
    return transportFeeIn(periodsOf(r.transport as Record<string, unknown>, r.extra), TransportService.thisMonth()) > 0;
  }

  async listRoutes() {
    const [routes, vehicles, riders] = await Promise.all([this.routes.find({ order: { name: 'ASC' }, take: 500 }), this.vehicles.find({ take: 500 }), this.riderRows()]);
    const vmap = new Map(vehicles.map((v) => [v.id, v]));
    return routes.map((r) => {
      const on = riders.filter((x) => x.transport?.routeId === r.id && this.ridingNow(x));
      const v = r.vehicleId ? vmap.get(r.vehicleId) : undefined;
      return {
        id: r.id,
        name: r.name,
        active: r.active,
        vehicleId: r.vehicleId,
        vehicle: v ? { regNo: v.regNo, type: v.type, capacity: v.capacity, driverName: v.driverName, driverMobile: v.driverMobile } : null,
        stops: r.stops.map((s) => ({ ...s, riders: on.filter((x) => x.transport?.stopId === s.id).length })),
        riders: on.length,
        overCapacity: !!v && on.length > v.capacity,
      };
    });
  }

  async saveRoute(id: string | null, input: RouteInput) {
    const clash = await this.routes.findOne({ name: input.name });
    if (clash && clash.id !== id) throw Conflict(`There is already a route called ${input.name}`);
    if (input.vehicleId) await this.vehicles.get(input.vehicleId);
    const row = id ? await this.routes.get(id) : this.routes.create({ id: newId() });
    const before = new Map((row.stops ?? []).map((s) => [s.id, s]));
    const stops: RouteStop[] = input.stops.map((s) => ({ id: s.id && before.has(s.id) ? s.id : newId(), name: s.name, pickup: s.pickup, drop: s.drop, fee: s.fee }));
    const kept = new Set(stops.map((s) => s.id));
    if (id) {
      const riders = (await this.riderRows()).filter((x) => x.transport?.routeId === id && this.ridingNow(x));
      const orphaned = riders.filter((x) => x.transport?.stopId && !kept.has(x.transport.stopId));
      if (orphaned.length) throw RuleViolation(`${orphaned.length} student(s) board at a stop you removed; move them to another stop first`);
    }
    const vehicle = input.vehicleId ? await this.vehicles.get(input.vehicleId) : null;
    Object.assign(row, { name: input.name, vehicleId: input.vehicleId, active: input.active, stops });
    await this.tx.run(async (m) => {
      await this.routes.save(row);
      if (id) {
        // Keep the names the students carry in step with the route (fees change only through "Apply fees").
        await m.query(
          `UPDATE students s SET transport = s.transport || jsonb_build_object('route', $3::text, 'vehicle', $4::text, 'stop', coalesce((SELECT st->>'name' FROM jsonb_array_elements($5::jsonb) st WHERE st->>'id' = s.transport->>'stopId'), s.transport->>'stop')), updated_at = now()
            WHERE s.school_id = $1 AND s.deleted_at IS NULL AND s.transport->>'routeId' = $2`,
          [RequestContext.schoolId(), row.id, row.name, vehicle?.regNo ?? null, JSON.stringify(stops)],
        );
      }
      await this.audit.record(id ? 'update' : 'create', 'TransportRoute', row.id, { name: row.name, stops: stops.length });
    });
    return (await this.listRoutes()).find((r) => r.id === row.id);
  }

  async removeRoute(id: string) {
    await this.routes.get(id);
    const riders = (await this.riderRows()).filter((x) => x.transport?.routeId === id && this.ridingNow(x));
    if (riders.length) throw RuleViolation(`${riders.length} student(s) still ride this route; move or stop them first`);
    await this.routes.softRemove(id);
    await this.audit.record('delete', 'TransportRoute', id, {});
  }

  // ---- riders ---------------------------------------------------------------------------------------

  /** Students using transport now, with their route and stop; ones typed in by hand show as not on a route. */
  async riders(routeId?: string) {
    const [rows, routes] = await Promise.all([this.riderRows(), this.routes.find({ take: 500 })]);
    const rmap = new Map(routes.map((r) => [r.id, r]));
    const month = TransportService.thisMonth();
    return rows
      .map((r) => {
        const periods = periodsOf(r.transport as Record<string, unknown>, r.extra);
        const fee = transportFeeIn(periods, month);
        // The fee they move to (a change set to start later, e.g. next session's fee): compared with the stop's.
        const open = periods.find((p) => p.until === null);
        const upcoming = open && open.from > month ? { fee: open.fee, from: open.from } : null;
        const route = r.transport?.routeId ? rmap.get(r.transport.routeId) : undefined;
        const stop = route?.stops.find((s) => s.id === r.transport?.stopId);
        return {
          studentId: r.id,
          name: fullName(r.first_name, r.middle_name, r.last_name),
          admissionNo: r.admission_no,
          classLabel: `${r.class_name}-${r.stream} ${r.section}`,
          rollNo: r.roll_no,
          fatherName: r.father_name,
          mobile: r.mobile,
          routeId: route?.id ?? null,
          route: route?.name ?? r.transport?.route ?? null,
          stopId: stop?.id ?? null,
          stop: stop?.name ?? r.transport?.stop ?? null,
          pickup: stop?.pickup ?? null,
          drop: stop?.drop ?? null,
          fee,
          stopFee: stop?.fee ?? null,
          upcoming,
          feeDiffers: !!stop && stop.fee !== (upcoming?.fee ?? fee),
          since: periods.find((p) => p.until === null)?.from ?? null,
          riding: fee > 0,
        };
      })
      .filter((r) => r.riding)
      .filter((r) => !routeId || r.routeId === routeId);
  }

  /** Puts students on a stop: their transport fee becomes the stop's fee from the month given. */
  async assign(input: AssignInput) {
    const route = await this.routes.get(input.routeId);
    const stop = route.stops.find((s) => s.id === input.stopId);
    if (!stop) throw RuleViolation('Pick a stop on this route', [{ path: 'stopId', message: 'Not on this route' }]);
    if (!route.active) throw RuleViolation('This route is switched off');
    if (stop.fee <= 0) throw RuleViolation(`Set a monthly fee for ${stop.name} first`);
    const vehicle = route.vehicleId ? await this.vehicles.get(route.vehicleId) : null;
    const current = new Map((await this.riders()).map((r) => [r.studentId, r.fee]));
    for (const studentId of input.studentIds) {
      // Same fee as now (a move to another stop at the same price): keep the months already charged.
      const from = current.get(studentId) === stop.fee ? undefined : input.from;
      await this.students.update(studentId, {
        transport: { vehicle: vehicle?.regNo ?? null, route: route.name, stop: stop.name, fee: stop.fee, routeId: route.id, stopId: stop.id, from },
      });
    }
    await this.audit.record('transport.assign', 'TransportRoute', route.id, { stop: stop.name, students: input.studentIds.length, from: input.from ?? null });
    return { assigned: input.studentIds.length };
  }

  async unassign(input: UnassignInput) {
    for (const studentId of input.studentIds) await this.students.update(studentId, { transport: null, transportUntil: input.until });
    await this.audit.record('transport.stop', 'Student', null, { students: input.studentIds.length, until: input.until ?? null });
    return { stopped: input.studentIds.length };
  }

  /**
   * Turns route and stop names typed on student records into routes and stops, and links the
   * students to them. Fees are not touched: each new stop takes the fee most of its riders pay.
   */
  async importFromStudents() {
    const rows = (await this.riderRows()).filter((r) => !r.transport?.routeId && r.transport?.route?.trim() && this.ridingNow(r));
    if (!rows.length) return { routes: 0, stops: 0, students: 0 };
    const month = TransportService.thisMonth();
    const [routes, vehicles] = await Promise.all([this.routes.find({ take: 500 }), this.vehicles.find({ take: 500 })]);
    const byName = new Map(routes.map((r) => [r.name.toLowerCase(), r]));
    const byReg = new Map(vehicles.map((v) => [v.regNo.replace(/\s+/g, '').toUpperCase(), v]));
    let newRoutes = 0;
    let newStops = 0;
    const links: Array<{ studentId: string; routeId: string; stopId: string; route: string; stop: string }> = [];
    const groups = new Map<string, RiderRow[]>();
    for (const r of rows) {
      const key = r.transport!.route!.trim().replace(/\s+/g, ' ');
      groups.set(key.toLowerCase(), [...(groups.get(key.toLowerCase()) ?? []), r]);
    }
    const touched: TransportRoute[] = [];
    for (const group of groups.values()) {
      const name = group[0]!.transport!.route!.trim().replace(/\s+/g, ' ').slice(0, 80);
      let route = byName.get(name.toLowerCase());
      if (!route) {
        const reg = group.map((g) => g.transport?.vehicle?.replace(/\s+/g, '').toUpperCase()).find((v) => v && byReg.has(v));
        route = this.routes.create({ id: newId(), name, vehicleId: reg ? byReg.get(reg)!.id : null, stops: [], active: true });
        byName.set(name.toLowerCase(), route);
        newRoutes++;
      }
      for (const r of group) {
        const stopName = (r.transport?.stop?.trim() || 'Main stop').replace(/\s+/g, ' ').slice(0, 80);
        let stop = route.stops.find((x) => x.name.toLowerCase() === stopName.toLowerCase());
        if (!stop) {
          const fees = group.filter((g) => (g.transport?.stop?.trim() || 'Main stop').toLowerCase() === stopName.toLowerCase()).map((g) => transportFeeIn(periodsOf(g.transport as Record<string, unknown>, g.extra), month));
          const common = [...new Set(fees)].sort((a, b) => fees.filter((f) => f === b).length - fees.filter((f) => f === a).length)[0] ?? 0;
          stop = { id: newId(), name: stopName, pickup: null, drop: null, fee: common };
          route.stops = [...route.stops, stop];
          newStops++;
        }
        links.push({ studentId: r.id, routeId: route.id, stopId: stop.id, route: route.name, stop: stop.name });
      }
      if (!touched.includes(route)) touched.push(route);
    }
    await this.tx.run(async (m) => {
      for (const r of touched) await this.routes.save(r);
      for (const l of links) {
        await m.query(
          `UPDATE students SET transport = transport || jsonb_build_object('routeId', $3::text, 'stopId', $4::text, 'route', $5::text, 'stop', $6::text), updated_at = now() WHERE school_id = $1 AND id = $2`,
          [RequestContext.schoolId(), l.studentId, l.routeId, l.stopId, l.route, l.stop],
        );
      }
      await this.audit.record('transport.import', 'TransportRoute', null, { routes: newRoutes, stops: newStops, students: links.length });
    });
    return { routes: newRoutes, stops: newStops, students: links.length };
  }

  /** After a stop's fee changes: charge everyone on the route their stop's fee from `from`. */
  async applyFees(routeId: string, from: string) {
    const route = await this.routes.get(routeId);
    const riders = (await this.riders(routeId)).filter((r) => r.feeDiffers);
    for (const r of riders) {
      const stop = route.stops.find((s) => s.id === r.stopId)!;
      await this.assign({ studentIds: [r.studentId], routeId, stopId: stop.id, from });
    }
    return { updated: riders.length };
  }
}
