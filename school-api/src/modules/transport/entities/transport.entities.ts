import { Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, DateColumn, IntColumn, JsonColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

export const VEHICLE_TYPES = ['Bus', 'Mini Bus', 'Van', 'Magic', 'Jeep', 'E-Rickshaw', 'Tempo', 'Other'] as const;

/** A school vehicle with its crew and the papers that must stay valid. */
@Entity('vehicles')
@Index('uq_vehicle_reg', ['schoolId', 'regNo'], { unique: true, where: 'deleted_at IS NULL' })
export class Vehicle extends TenantEntity {
  @VarcharColumn(20)
  regNo: string;

  @VarcharColumn(20)
  type: string;

  @IntColumn()
  capacity: number;

  @VarcharColumn(120, { nullable: true })
  driverName: string | null;

  @VarcharColumn(15, { nullable: true })
  driverMobile: string | null;

  @VarcharColumn(40, { nullable: true })
  driverLicence: string | null;

  @VarcharColumn(120, { nullable: true })
  attendantName: string | null;

  @VarcharColumn(15, { nullable: true })
  attendantMobile: string | null;

  @DateColumn({ nullable: true })
  insuranceUntil: string | null;

  @DateColumn({ nullable: true })
  fitnessUntil: string | null;

  @DateColumn({ nullable: true })
  permitUntil: string | null;

  @DateColumn({ nullable: true })
  pollutionUntil: string | null;

  @TextColumn({ nullable: true })
  note: string | null;

  @BoolColumn(true)
  active: boolean;
}

export interface RouteStop {
  id: string;
  name: string;
  /** HH:MM, morning pickup and afternoon drop. */
  pickup: string | null;
  drop: string | null;
  /** Monthly transport fee for students boarding here. */
  fee: number;
}

/** A route: its vehicle and its stops in order, each with a monthly fee. */
@Entity('transport_routes')
@Index('uq_transport_route_name', ['schoolId', 'name'], { unique: true, where: 'deleted_at IS NULL' })
export class TransportRoute extends TenantEntity {
  @VarcharColumn(80)
  name: string;

  @UuidColumn({ nullable: true })
  vehicleId: string | null;

  @JsonColumn<RouteStop[]>([])
  stops: RouteStop[];

  @BoolColumn(true)
  active: boolean;
}
