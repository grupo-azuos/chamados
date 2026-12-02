import { Module } from '@nestjs/common';

import { ComputersModule } from '../computers/computers.module';
import { DisposalsController } from './controller/disposals.controller';
import { DisposalsRepository } from './repository/disposals.repository';
import { DisposalsService } from './service/disposals.service';

/** O Descarte unificado da Infraestrutura: inventário (PC), depósito (peças) e itens livres. */
@Module({
  imports: [ComputersModule],
  controllers: [DisposalsController],
  providers: [DisposalsRepository, DisposalsService],
  exports: [DisposalsService],
})
export class DisposalsModule {}
