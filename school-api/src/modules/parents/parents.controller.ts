import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Public, RequirePermissions } from '../../common/auth/decorators.js';
import { idParam } from '../../common/http/schemas.js';
import { assertCsrfHeader } from '../auth/auth.cookies.js';
import { clearParentCookie, readParentCookie, setParentCookie } from './parent.cookies.js';
import { ParentGuard, ParentPasswordChange } from './parent.guard.js';
import { ParentsService } from './parents.service.js';
import {
  codeParam,
  parentChangePasswordSchema,
  parentListQuerySchema,
  parentLoginSchema,
  parentUpdateSchema,
  type ParentChangePasswordInput,
  type ParentListQuery,
  type ParentLoginInput,
  type ParentUpdateInput,
  parentAppNameSchema,
  type ParentAppNameInput,
} from './parents.schemas.js';

const client = (req: Request) => ({ ip: req.ip ?? null, userAgent: req.header('user-agent') ?? null });

/**
 * The parent app, opened at /p/<school code>. Every route is @Public (the staff guard steps aside);
 * signed-in routes use ParentGuard, which only accepts a parent token for that same school.
 */
@Public()
@Controller('parent/:code')
export class ParentAppController {
  constructor(private readonly parents: ParentsService) {}

  @Get('brand')
  brand(@Param('code', codeParam) code: string) {
    return this.parents.brand(code);
  }

  @Get('logo')
  async logo(@Param('code', codeParam) code: string, @Res({ passthrough: true }) res: Response) {
    const img = await this.parents.logo(code);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return new StreamableFile(img.data, { type: img.mime, length: img.bytes, disposition: 'inline' });
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('auth/login')
  @HttpCode(200)
  async login(@Param('code', codeParam) code: string, @Body({ schema: parentLoginSchema }) body: ParentLoginInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { refreshToken, ...rest } = await this.parents.login(code, body, client(req));
    setParentCookie(res, code, refreshToken);
    return rest;
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('auth/refresh')
  @HttpCode(200)
  async refresh(@Param('code', codeParam) code: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    assertCsrfHeader(req);
    try {
      const { refreshToken, ...rest } = await this.parents.refresh(code, readParentCookie(req, code), client(req));
      setParentCookie(res, code, refreshToken);
      return rest;
    } catch (err) {
      clearParentCookie(res, code);
      throw err;
    }
  }

  @Post('auth/logout')
  @HttpCode(204)
  async logout(@Param('code', codeParam) code: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    assertCsrfHeader(req);
    await this.parents.logout(readParentCookie(req, code));
    clearParentCookie(res, code);
  }

  @UseGuards(ParentGuard)
  @ParentPasswordChange()
  @Get('me')
  me() {
    return this.parents.me();
  }

  @UseGuards(ParentGuard)
  @ParentPasswordChange()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('auth/change-password')
  @HttpCode(200)
  async changePassword(@Param('code', codeParam) code: string, @Body({ schema: parentChangePasswordSchema }) body: ParentChangePasswordInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { refreshToken, ...rest } = await this.parents.changePassword(body, client(req));
    setParentCookie(res, code, refreshToken);
    return rest;
  }
}

/** The office's tools: create parent logins for the whole school, reset a password, block a sign-in. */
@RequirePermissions('students.parents')
@Controller('parents')
export class ParentsAdminController {
  constructor(private readonly parents: ParentsService) {}

  @Get()
  overview(@Query({ schema: parentListQuerySchema }) q: ParentListQuery) {
    return this.parents.overview(q);
  }

  @Get('without-mobile')
  withoutMobile() {
    return this.parents.withoutMobile();
  }

  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @Post('sync')
  @HttpCode(200)
  sync() {
    return this.parents.sync();
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  resetPassword(@Param('id', idParam) id: string) {
    return this.parents.resetPassword(id);
  }

  @Put('app-name')
  setAppName(@Body({ schema: parentAppNameSchema }) body: ParentAppNameInput) {
    return this.parents.setAppName(body.name);
  }

  @Put(':id')
  update(@Param('id', idParam) id: string, @Body({ schema: parentUpdateSchema }) body: ParentUpdateInput) {
    return this.parents.setActive(id, body.active);
  }
}
