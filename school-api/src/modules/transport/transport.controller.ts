import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { idParam } from '../../common/http/schemas.js';
import { applyFeesSchema, assignSchema, ridersSchema, routeSchema, unassignSchema, vehicleSchema, type AssignInput, type RouteInput, type UnassignInput, type VehicleInput } from './transport.schemas.js';
import { TransportService } from './transport.service.js';

/**
 * Lists need transport.view or transport.fee (the accountant has only the latter); every change sets
 * fees or the fleet, so it needs transport.fee. The service checks the either-or for reads.
 */
@Controller('transport')
export class TransportController {
  constructor(private readonly transport: TransportService) {}

  @Get('vehicles')
  vehicles() {
    this.transport.canRead();
    return this.transport.listVehicles();
  }

  @RequirePermissions('transport.fee')
  @Post('vehicles')
  addVehicle(@Body({ schema: vehicleSchema }) b: VehicleInput) {
    return this.transport.saveVehicle(null, b);
  }

  @RequirePermissions('transport.fee')
  @Put('vehicles/:id')
  updateVehicle(@Param('id', idParam) id: string, @Body({ schema: vehicleSchema }) b: VehicleInput) {
    return this.transport.saveVehicle(id, b);
  }

  @RequirePermissions('transport.fee')
  @Delete('vehicles/:id')
  @HttpCode(204)
  async removeVehicle(@Param('id', idParam) id: string) {
    await this.transport.removeVehicle(id);
  }

  @Get('routes')
  routes() {
    this.transport.canRead();
    return this.transport.listRoutes();
  }

  @RequirePermissions('transport.fee')
  @Post('routes')
  addRoute(@Body({ schema: routeSchema }) b: RouteInput) {
    return this.transport.saveRoute(null, b);
  }

  @RequirePermissions('transport.fee')
  @Put('routes/:id')
  updateRoute(@Param('id', idParam) id: string, @Body({ schema: routeSchema }) b: RouteInput) {
    return this.transport.saveRoute(id, b);
  }

  @RequirePermissions('transport.fee')
  @Delete('routes/:id')
  @HttpCode(204)
  async removeRoute(@Param('id', idParam) id: string) {
    await this.transport.removeRoute(id);
  }

  @RequirePermissions('transport.fee')
  @Post('routes/import')
  @HttpCode(200)
  importRoutes() {
    return this.transport.importFromStudents();
  }

  @RequirePermissions('transport.fee')
  @Post('routes/:id/apply-fees')
  @HttpCode(200)
  applyFees(@Param('id', idParam) id: string, @Body({ schema: applyFeesSchema }) b: { from: string }) {
    return this.transport.applyFees(id, b.from);
  }

  @Get('riders')
  riders(@Query({ schema: ridersSchema }) q: { routeId?: string }) {
    this.transport.canRead();
    return this.transport.riders(q.routeId);
  }

  @RequirePermissions('transport.fee')
  @Post('assign')
  @HttpCode(200)
  assign(@Body({ schema: assignSchema }) b: AssignInput) {
    return this.transport.assign(b);
  }

  @RequirePermissions('transport.fee')
  @Post('unassign')
  @HttpCode(200)
  unassign(@Body({ schema: unassignSchema }) b: UnassignInput) {
    return this.transport.unassign(b);
  }
}
