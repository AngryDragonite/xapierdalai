import { Global, Module } from '@nestjs/common';
import { AiController, OnboardingController } from './ai.controller';
import { AiService } from './ai.service';
import { AiContextBuilder } from './context/context-builder';
import { LlmRegistry } from './providers/llm-registry';

@Global()
@Module({
  controllers: [AiController, OnboardingController],
  providers: [AiService, LlmRegistry, AiContextBuilder],
  exports: [AiService, LlmRegistry, AiContextBuilder],
})
export class AiModule {}
