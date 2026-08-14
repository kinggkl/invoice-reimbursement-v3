import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { CanRole, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import {
  ALL_APP_ROLES,
  type InvoiceDuplicateResponse,
  type InvoiceListQuery,
  type InvoiceListResponse,
  type InvoiceOcrResult,
  type Invoice,
} from '@shared/api.interface';
import type { Request } from 'express';

import { InvoicesService } from './invoices.service';
import { CheckDuplicateQueryDto } from './dto/check-duplicate-query.dto';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { InvoiceListQueryDto } from './dto/invoice-list-query.dto';
import { InvoiceOcrRequestDto } from './dto/invoice-ocr-request.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';

interface AuthenticatedRequest extends Request {
  userContext: Request['userContext'] & { userId: string; roles?: string[] };
}

@Controller('api/invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @CanRole(ALL_APP_ROLES)
  @Get('duplicate-check')
  async checkDuplicate(
    @Req() req: AuthenticatedRequest,
    @Query() query: CheckDuplicateQueryDto,
  ): Promise<InvoiceDuplicateResponse> {
    return this.invoicesService.checkDuplicate(
      query.keyword,
      req.userContext.userId,
      req.userContext.roles ?? [],
    );
  }

  @CanRole(ALL_APP_ROLES)
  @Get()
  async list(
    @Req() req: AuthenticatedRequest,
    @Query() query: InvoiceListQueryDto,
  ): Promise<InvoiceListResponse> {
    const normalizedQuery: InvoiceListQuery = {
      usage: query.usage,
      category: query.category,
      keyword: query.keyword,
      page: query.page === undefined ? undefined : Number(query.page),
      pageSize:
        query.pageSize === undefined ? undefined : Number(query.pageSize),
    };
    return this.invoicesService.list(
      normalizedQuery,
      req.userContext.userId,
      req.userContext.roles ?? [],
    );
  }

  @CanRole(ALL_APP_ROLES)
  @Get(':id')
  async getById(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ): Promise<Invoice> {
    return this.invoicesService.getById(
      id,
      req.userContext.userId,
      req.userContext.roles ?? [],
    );
  }

  @CanRole(ALL_APP_ROLES)
  @NeedLogin()
  @Post('ocr')
  async recognize(
    @Body() dto: InvoiceOcrRequestDto,
  ): Promise<InvoiceOcrResult> {
    return this.invoicesService.recognize(dto);
  }

  @CanRole(ALL_APP_ROLES)
  @NeedLogin()
  @Post()
  async create(@Body() dto: CreateInvoiceDto): Promise<Invoice> {
    return this.invoicesService.create(dto);
  }

  @CanRole(ALL_APP_ROLES)
  @NeedLogin()
  @Patch(':id')
  async update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateInvoiceDto,
  ): Promise<Invoice> {
    const userId: string = req.userContext.userId;
    return this.invoicesService.update(id, dto, userId);
  }
}
