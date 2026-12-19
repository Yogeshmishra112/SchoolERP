import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AllowDuringPasswordChange, NoSchool, Public } from '../../common/auth/decorators.js';
import { AuthService } from './auth.service.js';
import { assertCsrfHeader, clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './auth.cookies.js';
import {
  changePasswordSchema,
  loginSchema,
  selectSchoolSchema,
  type ChangePasswordInput,
  type LoginInput,
  type SelectSchoolInput,
} from './auth.schemas.js';

const client = (req: Request) => ({ ip: req.ip ?? null, userAgent: req.header('user-agent') ?? null });

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body({ schema: loginSchema }) body: LoginInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { refreshToken, ...rest } = await this.auth.login(body, client(req));
    setRefreshCookie(res, refreshToken);
    return rest;
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    assertCsrfHeader(req);
    try {
      const { refreshToken, ...rest } = await this.auth.refresh(readRefreshCookie(req), client(req));
      setRefreshCookie(res, refreshToken);
      return rest;
    } catch (err) {
      clearRefreshCookie(res);
      throw err;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    assertCsrfHeader(req);
    await this.auth.logout(readRefreshCookie(req));
    clearRefreshCookie(res);
  }

  @NoSchool()
  @AllowDuringPasswordChange()
  @Get('me')
  me() {
    return this.auth.me();
  }

  @NoSchool()
  @Get('schools')
  schools() {
    return this.auth.mySchools();
  }

  @NoSchool()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('select-school')
  @HttpCode(200)
  async selectSchool(@Body({ schema: selectSchoolSchema }) body: SelectSchoolInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { refreshToken, ...rest } = await this.auth.selectSchool(body.schoolId, readRefreshCookie(req), client(req));
    setRefreshCookie(res, refreshToken);
    return rest;
  }

  @NoSchool()
  @AllowDuringPasswordChange()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('change-password')
  @HttpCode(204)
  async changePassword(@Body({ schema: changePasswordSchema }) body: ChangePasswordInput, @Res({ passthrough: true }) res: Response) {
    await this.auth.changePassword(body);
    clearRefreshCookie(res);
  }
}
