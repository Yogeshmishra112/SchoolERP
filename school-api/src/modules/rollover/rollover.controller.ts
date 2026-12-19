import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { nextSessionSchema, oldDuesQuerySchema, promoteAllSchema, rollsSchema, type NextSessionInput, type PromoteAllInput, type RollsInput } from './rollover.schemas.js';
import { RolloverService } from './rollover.service.js';

/** The year-end work: prepare next session, promote everyone, roll numbers, old dues. Each POST previews unless `dryRun: false`. */
@Controller('rollover')
export class RolloverController {
  constructor(private readonly rollover: RolloverService) {}

  @RequirePermissions('school.manage') @Get('sessions') overview() { return this.rollover.overview(); }

  @RequirePermissions('school.manage') @Post('next-session') @HttpCode(200)
  next(@Body({ schema: nextSessionSchema }) body: NextSessionInput) { return this.rollover.next(body); }

  @RequirePermissions('students.promote') @Post('promote-all') @HttpCode(200)
  promoteAll(@Body({ schema: promoteAllSchema }) body: PromoteAllInput) { return this.rollover.promoteAll(body); }

  @RequirePermissions('students.promote') @Post('roll-numbers') @HttpCode(200)
  rolls(@Body({ schema: rollsSchema }) body: RollsInput) { return this.rollover.assignRolls(body); }

  @RequirePermissions('fees.report') @Get('old-dues')
  oldDues(@Query({ schema: oldDuesQuerySchema }) q: { fromSessionId?: string }) { return this.rollover.oldDues(q.fromSessionId); }
}
