import { Module } from '@nestjs/common';
import { AiProviderModule } from '@server/modules/ai-provider/ai-provider.module';
import { PolicyController } from './policy.controller';
import { PolicyService } from './policy.service';

@Module({
  imports: [AiProviderModule],
  controllers: [PolicyController],
  providers: [PolicyService],
})
export class PolicyModule {}
