import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { AiProviderService } from '@server/modules/ai-provider/ai-provider.service';

@Module({
  imports: [HttpModule],
  providers: [AiProviderService],
  exports: [AiProviderService],
})
export class AiProviderModule {}
