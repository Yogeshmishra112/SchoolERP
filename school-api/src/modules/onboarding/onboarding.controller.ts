import { Controller, Get } from '@nestjs/common';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { OnboardingService } from './onboarding.service.js';

@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly service: OnboardingService) {}

  @RequirePermissions('school.manage')
  @Get('checklist')
  checklist() {
    return this.service.checklist();
  }
}
