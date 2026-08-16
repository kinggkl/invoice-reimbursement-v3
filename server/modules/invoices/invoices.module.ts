import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';

import { AiProviderModule } from '@server/modules/ai-provider/ai-provider.module';
import { InvoicesController } from './invoices.controller';
import { InvoicesService } from './invoices.service';

@Module({
  imports: [AiProviderModule, HttpModule],
  controllers: [InvoicesController],
  providers: [InvoicesService],
})
export class InvoicesModule {}
